import OpenAI from "openai";
import type { ZodType } from "zod";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export interface LLMResult<T = string> {
  data: T;
  requestedModel: string;
  servedModel: string;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface SendOptions {
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  model?: string;
}

function numberEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function requestedModel(): string {
  return process.env.LLM_MODEL?.trim() || "auto";
}

export function computeCostUsd(inputTokens: number, outputTokens: number): number {
  const perMInput = numberEnv("USD_PER_M_INPUT", 0.5);
  const perMOutput = numberEnv("USD_PER_M_OUTPUT", 1.5);
  return (inputTokens / 1_000_000) * perMInput + (outputTokens / 1_000_000) * perMOutput;
}

export function usdToNgn(usd: number): number {
  return usd * numberEnv("USD_NGN", 1550);
}

export async function sendMessages(
  messages: ChatMessage[],
  options: SendOptions = {}
): Promise<LLMResult<string>> {
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("LLM_API_KEY is not set. Copy .env.example to .env.local and add your Fireworks API key.");
  }

  const baseURL = process.env.LLM_BASE_URL?.trim() || "https://api.fireworks.ai/inference/v1";
  const model = options.model?.trim() || requestedModel();

  const client = new OpenAI({
    apiKey,
    baseURL,
    timeout: 60_000,
    maxRetries: 1,
  });

  const started = Date.now();
  let response;
  try {
    response = await client.chat.completions.create({
      model,
      messages,
      temperature: options.temperature ?? 0.2,
      max_tokens: options.maxTokens ?? 1200,
      ...(options.json ? { response_format: { type: "json_object" as const } } : {}),
    });
  } catch (error) {
    if (error instanceof OpenAI.APIError) {
      throw new Error(
        `AI model request failed${error.status ? ` (HTTP ${error.status})` : ""}: ${error.message}`
      );
    }
    throw error instanceof Error ? error : new Error("AI model request failed.");
  }
  const ms = Date.now() - started;

  const content = response.choices?.[0]?.message?.content ?? "";
  const inputTokens = response.usage?.prompt_tokens ?? 0;
  const outputTokens = response.usage?.completion_tokens ?? 0;

  return {
    data: content,
    requestedModel: model,
    servedModel: response.model || model,
    ms,
    inputTokens,
    outputTokens,
    costUsd: computeCostUsd(inputTokens, outputTokens),
  };
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function parseJsonLoose(raw: string): unknown {
  const cleaned = stripCodeFences(raw);
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Response was not valid JSON.");
  }
}

export async function sendJson<T>(
  messages: ChatMessage[],
  schema: ZodType<T>,
  options: Omit<SendOptions, "json"> = {}
): Promise<LLMResult<T>> {
  const totalStarted = Date.now();
  let inputTokens = 0;
  let outputTokens = 0;
  let servedModel = "";
  let requested = requestedModel();

  let attemptMessages = messages;
  let lastError = "";

  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await sendMessages(attemptMessages, {
      ...options,
      json: true,
      maxTokens: options.maxTokens ?? 1600,
    });

    requested = result.requestedModel;
    servedModel = result.servedModel;
    inputTokens += result.inputTokens;
    outputTokens += result.outputTokens;

    try {
      const parsed = parseJsonLoose(result.data);
      const validated = schema.safeParse(parsed);
      if (!validated.success) {
        const issues = validated.error.issues
          .slice(0, 5)
          .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
          .join("; ");
        throw new Error(`JSON did not match the expected schema: ${issues}`);
      }
      return {
        data: validated.data,
        requestedModel: requested,
        servedModel,
        ms: Date.now() - totalStarted,
        inputTokens,
        outputTokens,
        costUsd: computeCostUsd(inputTokens, outputTokens),
      };
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Invalid JSON.";
      if (attempt === 0) {
        attemptMessages = [
          ...messages,
          { role: "assistant", content: result.data },
          {
            role: "user",
            content: `Your previous response was invalid: ${lastError}. Reply again with ONLY valid JSON matching the required schema, with no markdown or extra text.`,
          },
        ];
      }
    }
  }

  throw new Error(`The model did not return valid JSON after two attempts. ${lastError}`);
}

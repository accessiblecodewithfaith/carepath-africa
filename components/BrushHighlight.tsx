import type { ReactNode } from "react";

interface BrushHighlightProps {
  children: ReactNode;
  color?: "ochre" | "leaf";
  className?: string;
}

export default function BrushHighlight({
  children,
  color = "ochre",
  className = "",
}: BrushHighlightProps) {
  const fill = color === "leaf" ? "#3E8E41" : "#F2B705";

  return (
    <span className={`relative isolate inline-block ${className}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 220 34"
        preserveAspectRatio="none"
        className="absolute bottom-[-0.06em] left-[-3%] z-0 h-[0.34em] w-[106%]"
        fill="none"
      >
        <path
          d="M3 21 C 20 10, 44 25, 73 16 C 101 7, 126 22, 154 14 C 176 8, 199 12, 217 17 C 207 27, 181 31, 153 28 C 122 34, 94 27, 64 31 C 40 34, 19 29, 3 21 Z"
          fill={fill}
          opacity="0.92"
        />
        <path
          d="M9 25 C 42 18, 75 29, 112 22 C 149 15, 183 23, 211 20"
          stroke={fill}
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.6"
        />
      </svg>
      <span className="relative z-10">{children}</span>
    </span>
  );
}

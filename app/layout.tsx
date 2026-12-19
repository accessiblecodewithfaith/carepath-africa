import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CarePath Africa",
  description: "Referral decision support for health workers in Lagos",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

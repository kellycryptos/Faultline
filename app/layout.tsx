import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Faultline — Australian Cyber-Impact Intelligence",
  description:
    "Faultline: Continuous Australian cyber-impact intelligence powered by Telegraph Protocol.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

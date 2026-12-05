import type { Metadata, Viewport } from "next";
import "./globals.css";
import { asset } from "../lib/edition";

export const metadata: Metadata = {
  title: "Sentinel Market Monitor",
  description:
    "Trend direction from EMA 5, the Bollinger middle line and the MACD line, on completed candles. Live futures-market information, not financial advice.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Sentinel Monitor",
  },
  icons: {
    icon: asset("/favicon.svg"),
    shortcut: asset("/favicon.svg"),
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#090909",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}

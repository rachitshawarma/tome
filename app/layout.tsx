import type { Metadata, Viewport } from "next";
import { fontVariables } from "./fonts";
import "./globals.css";
import { LAMP_SCRIPT } from "@/lib/lamp-script";

export const metadata: Metadata = {
  title: "Tome",
  description: "Every book you've ever lived.",
  appleWebApp: { capable: true, title: "Tome", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#17120d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LAMP_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

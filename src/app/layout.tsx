import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "UmmahSpendings — Ummah University Expense Tracker",
  description:
    "Simple, fast, mobile-friendly expense tracker for Ummah University of Nigeria (ummahuniversity.edu.ng).",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "UmmahSpendings",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#065f46",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} antialiased min-h-screen`}>
        {children}
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";
import PageTransition from "@/components/page-transition";

export const metadata: Metadata = {
  title: "超级地产大亨 · 城市桌游",
  description: "橙白色的轻松桌游时光，与电脑玩家一起开启城市冒险。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased"><PageTransition>{children}</PageTransition></body>
    </html>
  );
}

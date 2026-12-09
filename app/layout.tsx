import type { Metadata, Viewport } from "next";
import SwRegister from "./sw-register";
import "./globals.css";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "行记 · 北欧沉浸式个人工作台",
  description: "面向手机、平板与桌面的离线北欧实景个人工作台，数据存于本机设备，记录每日工作进展、项目动态与下一步跟进。",
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  icons: {
    icon: [
      { url: `${BASE_PATH}/favicon.svg?v=2`, type: "image/svg+xml" },
      { url: `${BASE_PATH}/favicon-32x32.png?v=2`, sizes: "32x32", type: "image/png" },
      { url: `${BASE_PATH}/favicon.ico?v=2`, sizes: "any" },
    ],
    shortcut: `${BASE_PATH}/favicon.ico?v=2`,
    apple: [{ url: `${BASE_PATH}/apple-touch-icon.png?v=2`, sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "行记",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#151822" },
    { media: "(prefers-color-scheme: light)", color: "#eef2f6" },
  ],
  interactiveWidget: "resizes-content",
};

const THEME_INIT_SCRIPT = `(function(){try{var saved=localStorage.getItem('xingji-theme');if(saved==='light'){document.documentElement.setAttribute('data-theme','light');}else{document.documentElement.setAttribute('data-theme','dark');}}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" data-theme="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Wix+Madefor+Display:wght@400;500;600&family=Wix+Madefor+Text:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        {children}
        <SwRegister />
      </body>
    </html>
  );
}

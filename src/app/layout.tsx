import type { Metadata } from "next";
import "./globals.css";
import { AuthHashHandler } from "@/components/auth-hash-handler";

export const metadata: Metadata = {
  title: { default: "LEAFS OS", template: "%s · LEAFS OS" },
  description: "LEAFS Company Command Center",
  robots: { index: false, follow: false },
};

// Applies the saved theme before first paint, so there is no light flash in dark mode.
const themeScript = `try{var t=localStorage.getItem('leafs-theme');if(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='dark'}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="antialiased">
        <AuthHashHandler />
        {children}
      </body>
    </html>
  );
}

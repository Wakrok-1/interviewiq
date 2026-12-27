import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const literata = localFont({
  src: "../node_modules/@fontsource-variable/literata/files/literata-latin-wght-normal.woff2",
  variable: "--font-literata",
  weight: "200 900",
  fallback: ["Georgia", "serif"],
});

const pen = localFont({
  src: "../node_modules/@fontsource/nanum-pen-script/files/nanum-pen-script-latin-400-normal.woff2",
  variable: "--font-pen-script",
  weight: "400",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "InterviewIQ | Practise job interviews",
  description: "Answer interview questions out loud and get your own words back, marked.",
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${literata.variable} ${pen.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}


import type { Metadata } from "next";
import { Arvo, Geist } from "next/font/google";
import AuthProvider from "@/components/auth/AuthProvider";
import CivicAssistant from "@/components/global/CivicAssistant";
import { QueryProvider } from "./providers";
import { Toaster } from "sonner";
import { cn } from "@/lib/utils";
import ThemeProvider from "@/components/theme/ThemeProvider";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
});

const arvo = Arvo({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-arvo",
});

export const metadata: Metadata = {
  title: {
    default: "CivicOS",
    template: "%s | CivicOS",
  },
  description: "AI-powered civic governance accountability platform",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={cn("font-sans", geist.variable)}
      suppressHydrationWarning
    >
      <body className={`${arvo.className} antialiased`}>
        <ThemeProvider>
          <QueryProvider>
            <AuthProvider>
              {children}
              <CivicAssistant />
              <Toaster position="top-right" richColors />
            </AuthProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

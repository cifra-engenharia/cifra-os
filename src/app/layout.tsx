import type { Metadata } from "next";

import { Toaster } from "@/components/ui/toast";
import { ThemeProvider, ThemeToggle } from "@/core/theme/theme-provider";
import { THEME_INITIALIZATION_SCRIPT } from "@/core/theme/theme";

import "./globals.css";

export const metadata: Metadata = {
  title: "CIFRA OS",
  description: "Sistema interno da CIFRA Engenharia e Serviços",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: THEME_INITIALIZATION_SCRIPT }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          {children}
          <ThemeToggle />
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}

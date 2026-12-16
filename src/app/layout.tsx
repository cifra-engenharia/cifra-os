import type { Metadata } from "next";

import { Toaster } from "@/components/ui/toast";
import { ThemeProvider } from "@/core/theme/theme-provider";
import { THEME_INITIALIZATION_SCRIPT } from "@/core/theme/theme";

import { EntradaCifra } from "./entrada-cifra";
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
          <EntradaCifra />
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { Providers } from "./providers";
import { AppShell } from "@/components/shell";

/** Prose, labels, controls. A grotesk with enough spine to look engineered. */
const archivo = Archivo({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-archivo",
  weight: ["400", "500", "600", "700"],
});

/** Every number, symbol and timestamp. The app has readouts, not paragraphs
 *  with digits in them. */
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-plex-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Stocker",
  description: "A paper-trading sandbox: real market data, virtual money.",
};

export const viewport: Viewport = {
  themeColor: "#0a0e15",
  colorScheme: "dark light",
};

/**
 * Applies a stored theme before first paint. Without it a light-mode user gets
 * a dark flash on every navigation that touches the document.
 */
const THEME_SCRIPT = `try{var t=localStorage.getItem("stocker:theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script stamps `data-theme` before React hydrates, so the
    // attribute legitimately differs between the server HTML and the first
    // client render.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${archivo.variable} ${plexMono.variable}`}
    >
      <body className="bg-bg text-text antialiased">
        <Script id="stocker-theme" strategy="beforeInteractive">
          {THEME_SCRIPT}
        </Script>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[80] focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-ink"
        >
          Skip to content
        </a>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}

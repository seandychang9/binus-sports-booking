import type { Metadata, Viewport } from "next";
import { Open_Sans, Plus_Jakarta_Sans } from "next/font/google";
import { PreferencesProvider } from "@/components/providers/PreferencesProvider";
import { PageTransitionProvider } from "@/components/providers/PageTransitionProvider";
import { CourtStageProvider } from "@/components/court/CourtStage";
import { getPreferences } from "@/lib/preferences";
import "./globals.css";

// Open Sans, the BINUS Maya typeface, for everything.
const body = Plus_Jakarta_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

// Only for the landing headline: Open Sans's width axis gives the condensed sport look.
const condensed = Open_Sans({
  variable: "--font-condensed-face",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  title: "BINUS SPORT · Multipurpose Hall BINUS @Malang",
  description:
    "Book basketball, futsal, volleyball and badminton courts at the BINUS @Malang Multipurpose Hall.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0095d9" },
    { media: "(prefers-color-scheme: dark)", color: "#121417" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { lang, theme } = await getPreferences();

  return (
    <html
      lang={lang}
      suppressHydrationWarning
      className={`${body.variable} ${condensed.variable} h-full antialiased ${
        theme === "dark" ? "dark" : ""
      }`}
    >
      <body className="min-h-full bg-canvas text-ink">
        {/* Marks that JS runs, so reveal animations never hide content when it doesn't. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js-motion')" }} />
        <PreferencesProvider initialLang={lang} initialTheme={theme}>
          <CourtStageProvider>
            <PageTransitionProvider>{children}</PageTransitionProvider>
          </CourtStageProvider>
        </PreferencesProvider>
      </body>
    </html>
  );
}

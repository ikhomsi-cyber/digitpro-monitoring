import "./globals.css";
import "./monitoring.css";
import "./hiway-clone.css";
import "./workspaces.css";
import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { HiwayWorkspaceSession } from "@/components/hiway/HiwayWorkspaceSession";
import { AppLaunchOverlay } from "@/components/ui/AppLaunchOverlay";
import { APP_APPEARANCE_BOOTSTRAP } from "@/lib/app-color-theme";


export const metadata: Metadata = {
  title: "DigitPro Monitoring | DigitPro Consulting",
  description:
    "Pilotage financier DigitPro — transactions, indicateurs et simulation. Interface SaaS premium.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "DigitPro"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: APP_APPEARANCE_BOOTSTRAP }} />
        <link rel="icon" href="/icons/favicon.svg" type="image/svg+xml" />
        <link rel="manifest" href="/site.webmanifest" />
        <link rel="apple-touch-icon" href="/icons/digitpro-icon.svg" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body
        className="font-sans text-ink-900 transition-colors duration-200 dark:text-ink-50"
        suppressHydrationWarning
      >
        <div className="app-page-background" aria-hidden />
        <AppLaunchOverlay />
        <div className="app-shell relative z-[1] min-h-dvh min-h-[100dvh] bg-transparent"><HiwayWorkspaceSession>{children}</HiwayWorkspaceSession></div>
        <Toaster
          position="top-center"
          closeButton
          toastOptions={{
            classNames: {
              toast:
                "rounded-2xl border border-ink-200 bg-white shadow-card dark:border-[var(--dp-line)] dark:bg-[var(--dp-surface)] dark:shadow-[0_24px_80px_-28px_rgba(0,22,28,0.72)]",
              title: "font-semibold text-ink-900 dark:text-white",
              description: "text-ink-600 dark:text-white/55"
            }
          }}
        />
      </body>
    </html>
  );
}

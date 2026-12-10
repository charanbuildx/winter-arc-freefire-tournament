import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { PerformanceProvider } from "@/components/providers/PerformanceProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "WINTER ARC — Free Fire Esports Tournament Platform",
  description:
    "Prove Your Skills. Own The Battle. Official WINTER ARC tournament registration, UPI QR payment verification, live leaderboard, and player dashboard.",
};

export const viewport: Viewport = {
  themeColor: "#050608",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

  return (
    <html lang="en">
      <body className="font-sans antialiased selection:bg-sky-500/30 selection:text-sky-100">
        {gaId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
              strategy="afterInteractive"
            />
            <Script id="ga-init" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${gaId}');`}
            </Script>
          </>
        )}
        <PerformanceProvider>{children}</PerformanceProvider>
      </body>
    </html>
  );
}

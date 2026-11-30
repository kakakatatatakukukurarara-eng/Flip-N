import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata = {
  title: 'Flip-N | AI単語帳',
  description: 'AIで単語やフレーズを整理して学習できる、間隔反復対応の単語帳アプリ。',
  keywords: ['Flip-N', 'フリップエヌ', '単語帳', 'フラッシュカード', '暗記アプリ', 'AI学習'],
  applicationName: 'Flip-N',
  alternates: {
    canonical: 'https://flip-n.vercel.app/',
  },
  openGraph: {
    type: 'website',
    locale: 'ja_JP',
    url: 'https://flip-n.vercel.app/',
    siteName: 'Flip-N',
    title: 'Flip-N | AI単語帳',
    description: 'AIで単語やフレーズを整理して学習できる、間隔反復対応の単語帳アプリ。',
  },
  twitter: {
    card: 'summary',
    title: 'Flip-N | AI単語帳',
    description: 'AIで単語やフレーズを整理して学習できる、間隔反復対応の単語帳アプリ。',
  },
};

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="google-site-verification" content="a9d1ACZSw9i3cW483QCIuHXaIu6_sxAjQDCvpKJVFWQ" />
        <meta property="og:site_name" content="Flip-N" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              "name": "Flip-N",
              "url": "https://flip-n.vercel.app/"
            })
          }}
        />
        <link rel="icon" href="/icon.png" type="image/png" />
        {/* サイズ違い（48x48pxなど）やapple用もあるとより確実です */}
        <link rel="apple-touch-icon" href="/icon.png" />
      </head>
      <body className="min-h-full flex flex-col">
        <a
          href="#main-content"
          className="fixed left-3 top-3 z-[10000] -translate-y-20 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-lg transition focus:translate-y-0"
        >
          本文へスキップ
        </a>
        {children}
      </body>
    </html>
  );
}

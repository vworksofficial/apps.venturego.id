import React from 'react'
import type { Metadata, Viewport } from 'next'
import { Poppins } from 'next/font/google'
import '@fontsource-variable/inter'
import './styles.css'
import { ServiceWorkerRegister } from './_components/service-worker-register'

// Poppins paling dekat dengan huruf logo venturego; dipakai untuk judul lewat --font-display.
const poppins = Poppins({
  subsets: ['latin'],
  variable: '--font-poppins',
  weight: ['500', '600', '700'],
  display: 'swap',
})

const title = 'VentureGo VSV'
const description = 'Pengajuan pembiayaan syariah Wakalah bil Ujrah untuk siswa VSV'

export const viewport: Viewport = {
  themeColor: '#1f55e6',
  width: 'device-width',
  initialScale: 1,
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title,
  description,
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'VentureGo',
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
  manifest: '/manifest.webmanifest',
  openGraph: {
    title,
    description,
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html className={poppins.variable} lang="id" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(location.pathname.startsWith('/admin'))document.documentElement.classList.add('admin-compact-scale')}catch{}",
          }}
        />
      </head>
      <body className="min-h-screen bg-white text-slate-950 antialiased" suppressHydrationWarning>
        <ServiceWorkerRegister />
        <div id="root" tabIndex={-1}>
          {children}
        </div>
      </body>
    </html>
  )
}

import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Yumi — sua inteligência, do seu jeito',
  description: 'Converse por texto ou voz, envie imagens e guarde memórias com a Yumi. Ouça respostas com voz feminina via Fish Audio.',
  applicationName: 'Yumi',
  icons: { icon: '/icon.svg' },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#111111',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className="bg-background">
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}

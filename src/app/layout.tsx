import type { Metadata } from "next"
import "@fontsource/manrope/400.css"
import "@fontsource/manrope/500.css"
import "@fontsource/manrope/600.css"
import "@fontsource/manrope/700.css"
import "./globals.css"

export const metadata: Metadata = {
  title: "Эскиз душевого ограждения — Гласс Арт",
  description: "Лист эскиза душевого ограждения для сметы и договора. Считается в браузере, без сервера.",
}

const fontBase = process.env.NEXT_PUBLIC_BASE_PATH || ""

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <head>
        <style>{`
          @font-face { font-family: "Liberation Sans"; src: url("${fontBase}/fonts/LiberationSans-Regular.ttf") format("truetype"); font-weight: 400; font-style: normal; }
          @font-face { font-family: "Liberation Sans"; src: url("${fontBase}/fonts/LiberationSans-Bold.ttf") format("truetype"); font-weight: 700; font-style: normal; }
        `}</style>
      </head>
      <body className="antialiased">{children}</body>
    </html>
  )
}

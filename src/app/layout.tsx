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

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body className="antialiased">{children}</body>
    </html>
  )
}

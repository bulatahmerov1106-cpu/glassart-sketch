import { sheet } from "@/config"

/** Размер PNG в пикселях при заданном dpi. A4 книжная. */
export function pngPixelSize(dpi = sheet.dpi): { width: number; height: number } {
  return {
    width: Math.round((sheet.widthMm / 25.4) * dpi),
    height: Math.round((sheet.heightMm / 25.4) * dpi),
  }
}

export function pdfPageMm(): { width: number; height: number; format: "a4"; orientation: "portrait" } {
  return { width: sheet.widthMm, height: sheet.heightMm, format: "a4", orientation: "portrait" }
}

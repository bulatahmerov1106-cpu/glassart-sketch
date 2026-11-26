import { sheet } from "@/config"
import { pdfPageMm, pngPixelSize } from "@/draw/paper"

const fontBase = process.env.NEXT_PUBLIC_BASE_PATH || ""

const faces = [
  { url: `${fontBase}/fonts/manrope-latin-500-normal.woff2`, weight: 500, range: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  { url: `${fontBase}/fonts/manrope-cyrillic-500-normal.woff2`, weight: 500, range: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116" },
  { url: `${fontBase}/fonts/manrope-latin-700-normal.woff2`, weight: 700, range: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  { url: `${fontBase}/fonts/manrope-cyrillic-700-normal.woff2`, weight: 700, range: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116" },
]

let fontCssPromise: Promise<string> | null = null

async function fontCss(): Promise<string> {
  if (!fontCssPromise) {
    fontCssPromise = Promise.all(faces.map(async (face) => {
      const response = await fetch(face.url)
      if (!response.ok) throw new Error("Не удалось загрузить шрифт для картинки.")
      const buffer = await response.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      let binary = ""
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
      const b64 = btoa(binary)
      return `@font-face{font-family:'Manrope';font-style:normal;font-weight:${face.weight};src:url(data:font/woff2;base64,${b64}) format('woff2');unicode-range:${face.range};}`
    })).then((rules) => rules.join(""))
  }
  return fontCssPromise
}

function svgForRaster(svg: string, css: string, width: number, height: number): string {
  const style = `<style>${css} text{font-family:Manrope, Arial, sans-serif;}</style>`
  return svg
    .replace("width=\"100%\"", `width="${width}"`)
    .replace("height=\"100%\"", `height="${height}"`)
    .replace("<defs>", `<defs>${style}`)
}

export async function svgToPngBlob(svg: string, dpi = sheet.dpi): Promise<Blob> {
  const { width, height } = pngPixelSize(dpi)
  const css = await fontCss()
  const marked = svgForRaster(svg, css, width, height)
  const url = URL.createObjectURL(new Blob([marked], { type: "image/svg+xml;charset=utf-8" }))
  try {
    const image = await loadImage(url)
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Не удалось подготовить изображение.")
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
    if (!blob) throw new Error("Не удалось собрать PNG.")
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("Не удалось нарисовать лист."))
    image.src = url
  })
}

export async function copyPng(svg: string): Promise<void> {
  if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
    throw new Error("Этот браузер не умеет копировать картинку. Скачайте PNG.")
  }
  const blob = await svgToPngBlob(svg, sheet.dpi)
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
}

export async function downloadPng(svg: string, filename: string): Promise<void> {
  const blob = await svgToPngBlob(svg, sheet.dpi)
  saveBlob(blob, filename)
}

export async function downloadPdf(svg: string, filename: string): Promise<void> {
  const blob = await svgToPngBlob(svg, sheet.dpi)
  const dataUrl = await blobToDataUrl(blob)
  const { jsPDF } = await import("jspdf")
  const page = pdfPageMm()
  const pdf = new jsPDF({ orientation: page.orientation, unit: "mm", format: page.format })
  pdf.addImage(dataUrl, "PNG", 0, 0, page.width, page.height)
  pdf.save(filename)
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error("Не удалось прочитать PNG."))
    reader.readAsDataURL(blob)
  })
}

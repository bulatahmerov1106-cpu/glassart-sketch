import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { projection, sheet } from "./config"
import { examples } from "./domain/examples"
import { hingeCount } from "./domain/hinges"
import { STEPS } from "./domain/text"
import type { BarAngle, Sketch } from "./domain/types"
import { validate } from "./domain/validate"
import { barSegments, framesOf } from "./draw/frames"
import { pdfPageMm, pngPixelSize } from "./draw/paper"
import { project } from "./draw/project"
import { renderSheet } from "./draw/svg"
import { dot3, len3 } from "./draw/vec"

const forbidden = ["цена", "руб", "инн", "ооо", "реквизит", "спецификация", "зазор", "допуск", "гласс арт"]

test("AC-01 статическая сборка без сервера и базы", () => {
  const config = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8")
  assert.match(config, /output:\s*"export"/)
  const pkg = readFileSync(new URL("../package.json", import.meta.url), "utf8")
  assert.doesNotMatch(pkg, /prisma|mongodb|postgres|sqlite/i)
})

test("AC-02 интерфейс на русском, восемь шагов по порядку", () => {
  assert.deepEqual(
    STEPS.map((step) => step.title),
    ["Форма", "Размеры", "Двери и глухие", "Открывание", "Фурнитура", "Ручка", "Стекло", "Предпросмотр"],
  )
  const ui = readFileSync(new URL("./components/app/studio.tsx", import.meta.url), "utf8")
  assert.match(ui, /Скопировать картинку/)
  assert.match(ui, /Скачать PNG/)
  assert.match(ui, /Скачать PDF A4/)
  assert.doesNotMatch(ui, /Welcome|Lorem|Submit|Dashboard/)
})

test("AC-03 в объёме v1 три формы", () => {
  const forms = new Set(examples.map((example) => example.sketch.form))
  assert.ok(forms.has("corner-swing"))
  assert.ok(forms.has("inline-sliding"))
  assert.ok(forms.has("walk-in"))
})

test("AC-04 раздвижная: 1 и 2 створки, сбоку и по центру", () => {
  const sliding = examples.filter((example) => example.sketch.form === "inline-sliding").map((example) => example.sketch.sliding)
  assert.ok(sliding.some((item) => item.movingCount === 1 && item.position === "side"))
  assert.ok(sliding.some((item) => item.movingCount === 1 && item.position === "centre"))
  assert.ok(sliding.some((item) => item.movingCount === 2 && item.position === "centre"))
  const sideTwo = structuredClone(examples[1].sketch)
  sideTwo.sliding.movingCount = 2
  sideTwo.sliding.position = "side"
  sideTwo.sliding.panels = []
  const svg = renderSheet(sideTwo)
  assert.equal(count(svg, 'data-role="door"'), 2)
})

test("AC-05 кабинетная проекция K=0.5 под 45°", () => {
  assert.equal(projection.k, 0.5)
  assert.equal(projection.angleDeg, 45)
  const origin = { x: 0, y: 0 }
  const start = project({ x: 0, y: 0, z: 0 }, origin, 1)
  const end = project({ x: 0, y: 0, z: 1000 }, origin, 1)
  const dx = end.x - start.x
  const dy = end.y - start.y
  assert.ok(Math.abs(Math.hypot(dx, dy) - 500) < 1e-6)
  assert.ok(dx < 0 && dy < 0)
  assert.ok(Math.abs(Math.abs(dx) - Math.abs(dy)) < 1e-6)
})

test("AC-06 размерные линии несут истинные миллиметры", () => {
  const svg = renderSheet(examples[0].sketch)
  assert.equal(count(svg, 'data-value="970"'), 2)
  assert.ok(svg.includes('data-value="2050"'))
  assert.match(svg, />970</)
  assert.match(svg, />2050</)
  const walk = renderSheet(examples[4].sketch)
  assert.ok(walk.includes('data-value="620"'))
  assert.ok(walk.includes('data-value="2085"'))
})

test("AC-07 число петель по правилам из config", () => {
  assert.equal(hingeCount(2050, 970), 3)
  assert.equal(hingeCount(2000, 700), 2)
  assert.equal(hingeCount(2500, 1200), 4)
  const svg = renderSheet(examples[0].sketch)
  assert.equal(count(svg, 'data-part="hinge"'), 3)
  const narrow = structuredClone(examples[0].sketch)
  narrow.widthMm = 700
  narrow.depthMm = 700
  assert.equal(count(renderSheet(narrow), 'data-part="hinge"'), 2)
})

test("AC-08 штанга 90° перпендикулярна стеклу и идёт к стене", () => {
  const sketch = walk(90)
  const [bar] = barSegments(framesOf(sketch), sketch.heightMm)
  assert.equal(bar.angle, 90)
  assert.ok(Math.abs(dot3(bar.dir, { x: 1, y: 0, z: 0 })) < 1e-6)
  assert.ok(Math.abs(bar.to.x - 620) < 1e-6)
  assert.ok(Math.abs(bar.to.z - sketch.walkIn.barLengthMm) < 1e-6)
  const svg = renderSheet(sketch)
  assert.match(svg, /data-part="bar" data-angle="90"/)
  assert.match(svg, /data-part="bar-wall"/)
})

test("AC-09 штанга 45° идёт по диагонали к боковой стене", () => {
  const sketch = walk(45)
  const [bar] = barSegments(framesOf(sketch), sketch.heightMm)
  const axis = { x: 1, y: 0, z: 0 }
  const normal = { x: 0, y: 0, z: 1 }
  assert.ok(Math.abs(dot3(bar.dir, axis) + Math.SQRT1_2) < 1e-6)
  assert.ok(Math.abs(dot3(bar.dir, normal) - Math.SQRT1_2) < 1e-6)
  assert.ok(Math.abs(bar.to.x) < 1e-6)
  assert.ok(Math.abs(bar.to.z - 620) < 1e-6)
})

test("AC-10 штанга 180° лежит вдоль верхней кромки", () => {
  const sketch = walk(180)
  const [bar] = barSegments(framesOf(sketch), sketch.heightMm)
  assert.ok(Math.abs(Math.abs(dot3(bar.dir, { x: 1, y: 0, z: 0 })) - 1) < 1e-6)
  assert.ok(Math.abs(bar.from.z) < 1e-6 && Math.abs(bar.to.z) < 1e-6)
  assert.ok(Math.abs(bar.from.y - bar.to.y) < 1e-6)
  assert.ok(Math.abs(len3({ x: bar.to.x - bar.from.x, y: 0, z: 0 }) - 620) < 1e-6)
})

test("AC-11 у раздвижной есть верхняя направляющая и нижний П-профиль", () => {
  for (const example of examples.filter((item) => item.sketch.form === "inline-sliding")) {
    const svg = renderSheet(example.sketch)
    assert.ok(svg.includes('data-part="track"'), example.id)
    assert.ok(svg.includes('data-part="u-profile"'), example.id)
    assert.equal(count(svg, 'data-part="hinge"'), 0)
  }
  const corner = renderSheet(examples[0].sketch)
  assert.equal(count(corner, 'data-part="track"'), 0)
  assert.equal(count(corner, 'data-part="u-profile"'), 0)
})

test("AC-12 ручка: типы и длина только 200–500 мм", () => {
  const bad = structuredClone(examples[0].sketch)
  bad.handle = { type: "bar", lengthMm: 100 }
  assert.ok(validate(bad).some((error) => error.includes("200")))
  bad.handle.lengthMm = 600
  assert.ok(validate(bad).some((error) => error.includes("500")))
  bad.handle.lengthMm = 400
  assert.equal(validate(bad).length, 0)
  const svg = renderSheet(examples[0].sketch)
  assert.match(svg, /data-part="handle" data-type="bar" data-length="400"/)
  const knob = structuredClone(examples[1].sketch)
  assert.match(renderSheet(knob), /data-type="knob"/)
})

test("AC-13 пять примеров рисуются и содержат свои размеры", () => {
  assert.equal(examples.length, 5)
  const expectSize: Record<string, string[]> = {
    "g90-970": ["970", "2050"],
    "slide-1-side": ["1400", "2000"],
    "slide-2-centre": ["1700", "2000"],
    "slide-1-centre": ["1500", "2100"],
    "walkin-620": ["620", "2085"],
  }
  for (const example of examples) {
    const errors = validate(example.sketch)
    assert.deepEqual(errors, [], example.id)
    const svg = renderSheet(example.sketch)
    assert.ok(svg.includes('data-part="sheet"'), example.id)
    for (const token of expectSize[example.id]) assert.ok(svg.includes(token), `${example.id} ${token}`)
  }
})

test("AC-14 пример 970×970 — Г-образная распашная высотой 2050", () => {
  const sketch = examples[0].sketch
  assert.equal(sketch.id, "g90-970")
  assert.equal(sketch.form, "corner-swing")
  assert.equal(sketch.widthMm, 970)
  assert.equal(sketch.depthMm, 970)
  assert.equal(sketch.heightMm, 2050)
  assert.equal(sketch.corner.front.role, "door")
  assert.equal(sketch.corner.side.role, "fixed")
  const svg = renderSheet(sketch)
  assert.match(svg, /Г-образная распашная/)
  assert.match(svg, /970 × 970 × 2050/)
})

test("AC-15 лист — книжный A4", () => {
  const svg = renderSheet(examples[0].sketch)
  assert.match(svg, /viewBox="0 0 210 297"/)
  assert.equal(sheet.widthMm, 210)
  assert.equal(sheet.heightMm, 297)
  const page = pdfPageMm()
  assert.equal(page.format, "a4")
  assert.equal(page.orientation, "portrait")
  assert.equal(page.width, 210)
  assert.equal(page.height, 297)
})

test("AC-16 PNG 300 dpi и PDF на страницу A4", () => {
  assert.equal(sheet.dpi, 300)
  const pixels = pngPixelSize(300)
  assert.equal(pixels.width, 2480)
  assert.equal(pixels.height, 3508)
  const source = readFileSync(new URL("./draw/export.ts", import.meta.url), "utf8")
  assert.match(source, /format: page\.format/)
  assert.match(source, /page\.width, page\.height/)
})

test("AC-17 на листе нет реквизитов компании", () => {
  for (const example of examples) {
    const svg = renderSheet(example.sketch).toLowerCase()
    assert.doesNotMatch(svg, /гласс арт|инн|ооо|реквизит|адрес|телефон/)
  }
})

test("AC-18 на листе нет цены", () => {
  for (const example of examples) {
    const svg = renderSheet(example.sketch).toLowerCase()
    assert.doesNotMatch(svg, /цена|руб|скидк|итого/)
  }
})

test("AC-19 на листе нет таблицы спецификации", () => {
  for (const example of examples) {
    const svg = renderSheet(example.sketch).toLowerCase()
    assert.doesNotMatch(svg, /<table|спецификац/)
  }
})

test("AC-20 на листе нет зазоров и допусков", () => {
  for (const example of examples) {
    const svg = renderSheet(example.sketch).toLowerCase()
    for (const word of forbidden) assert.equal(svg.includes(word), false, word)
  }
})

test("AC-21 настраиваемые величины лежат в config.ts", () => {
  const source = readFileSync(new URL("./config.ts", import.meta.url), "utf8")
  assert.match(source, /k:\s*0\.5/)
  assert.match(source, /angleDeg:\s*45/)
  assert.match(source, /hingeRules/)
  assert.match(source, /handleLengthMm:\s*\{\s*min:\s*200,\s*max:\s*500\s*\}/)
  assert.match(source, /dpi:\s*300/)
  const drawer = readFileSync(new URL("./draw/svg.ts", import.meta.url), "utf8")
  assert.match(drawer, /from "@\/config"/)
  assert.doesNotMatch(drawer, /const k = 0\.5/)
})

function count(svg: string, token: string): number {
  return svg.split(token).length - 1
}

function walk(angle: BarAngle): Sketch {
  const sketch = structuredClone(examples.find((example) => example.id === "walkin-620")!.sketch)
  sketch.walkIn.barAngle = angle
  return sketch
}

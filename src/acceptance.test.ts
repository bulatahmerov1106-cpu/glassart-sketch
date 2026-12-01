import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { cornerHandle, projection, sheet, slide, slideHandle, style } from "./config"
import {
  exampleCorner900,
  exampleL970,
  exampleLMirror,
  exampleNicheCenter,
  exampleNicheSide,
  exampleSlideDoorLeft,
  exampleSlideSide,
  exampleTrapFull,
  exampleTrapSplit,
  exampleUCenter,
  exampleULeft,
  exampleWalk,
  examples,
} from "./domain/examples"
import { autoHingeCount } from "./domain/hinges"
import { applyDoorScheme, setFrontFixed } from "./domain/l-scheme"
import { applyNicheScheme, applyUScheme, scaleNiche } from "./domain/schemes"
import { sideDepth } from "./domain/resolve-forms"
import { parseMillimetres } from "./domain/millimetres"
import { parseSketch } from "./domain/parse"
import { enclosureOf, insideEnclosure } from "./domain/enclosure"
import { cornerGlasses, cornerSideGlass, resolve, slidingGlassWidth, slidingOverall } from "./domain/resolve"
import { STEPS } from "./domain/steps"
import { validate, warnings } from "./domain/validate"
import { pdfPageMm, pngPixelSize } from "./draw/paper"
import { arrowHeadConflicts, dimensionConflicts, graphicClashes, hardwareConflicts, hardwareOutside, overlappingTexts, renderSheet, textBoxes } from "./draw/svg"

test("AC-01 лист эталона №1 — A4, Liberation Sans, PNG 300 dpi", () => {
  const svg = renderSheet(exampleL970)
  assert.match(svg, /viewBox="0 0 210 297"/)
  assert.match(svg, /Liberation Sans/)
  assert.equal(pngPixelSize(300).width, 2480)
  assert.equal(pngPixelSize(300).height, 3508)
  assert.ok(pngPixelSize().width >= 1240 && pngPixelSize().height >= 1754)
  const page = pdfPageMm()
  assert.equal(page.format, "a4")
  assert.equal(page.orientation, "portrait")
  assert.equal(page.width, 210)
  assert.equal(page.height, 297)
  assert.equal(sheet.dpi, 300)
  const exporter = readFileSync(new URL("./draw/export.ts", import.meta.url), "utf8")
  assert.match(exporter, /pdf\.svg\(/)
})

test("AC-02 геометрия эталона №1 совпадает с чертежом 970 ±1 мм", () => {
  const model = resolve(exampleL970)
  assert.deepEqual(model.hinges.map((p) => [p.x, p.y, p.z]), [[0, 0, 300], [0, 0, 1750]])
  assert.equal(model.handle?.type, "horizontal")
  if (model.handle?.type === "horizontal") {
    const center = (model.handle.a.x + model.handle.b.x) / 2
    assert.ok(Math.abs(center - 325) <= 1)
    assert.ok(Math.abs(model.handle.b.x - model.handle.a.x - 470) <= 1)
    assert.ok(Math.abs(model.handle.a.z - 1025) <= 1)
  }
  const connectors = model.fittings.filter((item) => item.size === 2.7).map((item) => [item.at.x, item.at.y, item.at.z])
  assert.deepEqual(connectors, [[785, 0, 2100], [0, 485, 2100]])
  const ends = model.bars.flatMap((bar) => [bar.a, bar.b]).map((p) => [p.x, p.y, p.z])
  assert.ok(ends.some((p) => near(p, [970, 0, 2100])))
  assert.ok(ends.some((p) => near(p, [0, 0, 2100])))
  assert.ok(ends.some((p) => near(p, [0, 970, 2100])))
})

test("AC-03 на листе №1 нужные размеры и подписи, без реквизитов и «40»", () => {
  const words = texts(renderSheet(exampleL970))
  for (const token of ["600", "370", "970", "2050", "470", "дверь 600", "глухая 370", "глухая 970", "труба", "коннектор", "наружу"]) {
    assert.ok(words.some((word) => word.includes(token)), token)
  }
  assert.ok(words.filter((word) => word === "970").length >= 2)
  assert.equal(words.includes("275"), false)
  assert.equal(words.includes("1025"), false)
  assert.ok(!words.some((word) => /2\/0|реквизит|инн|ооо|адрес|телефон/i.test(word)))
})

test("AC-04…07 петли слева у угла, скоба 470 в 40 мм от притвора, штанга 180°, коннекторы не у двери", () => {
  const model = resolve(exampleL970)
  assert.ok(model.hinges.every((hinge) => hinge.x === 0))
  assert.equal(model.hinges.length, 2)
  if (model.handle && model.handle.type !== "knob") {
    const center = (model.handle.a.x + model.handle.b.x) / 2
    assert.equal(center, 325)
    assert.equal(600 - (center + model.handle.length / 2), 40)
    assert.equal(model.handle.length, 470)
  }
  assert.ok(model.bars.every((bar) => bar.a.z === 2100 && bar.b.z === 2100))
  const onDoor = model.fittings.filter((item) => item.size === 2.7 && item.at.y === 0 && item.at.x > 0 && item.at.x < 600)
  assert.equal(onDoor.length, 0)
})

test("AC-08 автопетли и ручные 4", () => {
  assert.equal(autoHingeCount(600, 2050), 2)
  assert.equal(autoHingeCount(700, 2000), 3)
  assert.equal(autoHingeCount(600, 2200), 3)
  assert.equal(autoHingeCount(700, 2200), 3)
  const manual = structuredClone(exampleL970)
  manual.hinges_count = 4
  manual.height = 2050
  assert.equal(resolve(manual).hinges.length, 4)
})

test("AC-09 двери 400 и 1100 строятся, 0 — E-POS, скоба 199/501 — E-RANGE, 200 и 500 допустимы", () => {
  for (const width of [400, 1100]) {
    const sketch = structuredClone(exampleL970)
    sketch.front.panels[0].width = width
    assert.equal(validate(sketch).length, 0)
  }
  const zero = structuredClone(exampleL970)
  zero.front.panels[0].width = 0
  assert.ok(validate(zero).some((issue) => issue.code === "E-POS"))
  const tight = structuredClone(exampleL970)
  tight.front.panels = [{ kind: "door", width: 500, swing: { hinge_edge: "left", direction: "out", angle: 90 } }, { kind: "fixed", width: 370 }]
  tight.handle = { type: "horizontal", length: 470, edge_offset: 40, edge_manual: true, center_height: 1025 }
  assert.equal(validate(tight).length, 0)
  const pulled = resolve(tight)
  if (pulled.handle && pulled.handle.type !== "knob") {
    const min = Math.min(pulled.handle.a.x, pulled.handle.b.x)
    const max = Math.max(pulled.handle.a.x, pulled.handle.b.x)
    assert.ok(min >= -1 && max <= 501, "ручка остаётся на стекле")
  }
  for (const length of [199, 801]) {
    const sketch = structuredClone(exampleL970)
    sketch.handle = { ...sketch.handle!, length }
    assert.ok(validate(sketch).some((issue) => issue.code === "E-RANGE"))
  }
  for (const length of [200, 620, 800]) {
    const sketch = structuredClone(exampleL970)
    sketch.handle = { ...sketch.handle!, length }
    assert.equal(validate(sketch).some((issue) => issue.code === "E-RANGE"), false)
  }
})

test("AC-10 проекция K=0,5 под 45°, глубина подписана целиком", () => {
  assert.equal(projection.k, 0.5)
  assert.equal(projection.angleDeg, 45)
  const words = texts(renderSheet(exampleL970))
  assert.ok(words.includes("970"))
  assert.equal(words.includes("485"), false)
})

test("AC-11 без штанги её нет; 45° — диагональ, L=D/cos45, коннектор у свободного края, профиль", () => {
  const none = structuredClone(exampleL970)
  none.bar = { mode: "none" }
  assert.equal(resolve(none).bars.length, 0)
  const angled = structuredClone(exampleWalk)
  angled.bar = { mode: "wall_45", wall_distance: 620, profile: "round_d19", from: "free_top_corner" }
  const model = resolve(angled)
  const bar = model.bars[0]
  const length = Math.hypot(bar.b.x - bar.a.x, bar.b.y - bar.a.y, bar.b.z - bar.a.z)
  assert.ok(Math.abs(length - 620 * Math.SQRT2) < 1)
  assert.ok(Math.abs(bar.a.x - 620) < 1 && Math.abs(bar.a.z - (2085 + style.tubeAboveMm)) < 1)
  assert.ok(Math.abs(bar.a.z - bar.b.z) < 1)
  assert.ok(model.profile)
  const svg = renderSheet(angled)
  assert.match(svg, /data-part="profile"/)
  assert.match(svg, /data-part="clamp"/)
})

test("AC-12 мастер из 8 шагов и три кнопки", () => {
  assert.deepEqual(STEPS.map((step) => step.title), [
    "Форма", "Двери и глухие", "Размеры", "Открывание", "Фурнитура", "Ручки", "Стекло", "Предпросмотр",
  ])
  const ui = readFileSync(new URL("./components/app/studio.tsx", import.meta.url), "utf8")
  assert.match(ui, /Скопировать картинку/)
  assert.match(ui, /Скачать PNG/)
  assert.match(ui, /Скачать PDF A4/)
  assert.match(ui, /moving_count/)
  assert.match(ui, /horizontal/)
})

test("AC-13 зеркальная Г 1200×900", () => {
  const model = resolve(exampleLMirror)
  assert.equal(model.depthSign, 1)
  assert.ok(model.hinges.every((hinge) => hinge.x === 1200))
  assert.equal(model.hinges.length, 2)
  if (model.handle && model.handle.type !== "knob") {
    const center = (model.handle.a.x + model.handle.b.x) / 2
    assert.ok(center > 600)
    assert.equal(center - 600, 275)
  }
  const centers = model.fittings.filter((item) => item.size === 2.7).map((item) => [item.at.x, item.at.y])
  assert.ok(centers.some((p) => p[0] === 300 && p[1] === 0))
  assert.ok(centers.some((p) => p[0] === 1200 && p[1] === 450))
})

test("AC-14 генерация примеров быстрее 3 с", () => {
  const started = Date.now()
  for (const sketch of [exampleL970, exampleLMirror, exampleWalk, exampleSlideSide, exampleSlideDoorLeft, exampleCorner900]) {
    renderSheet(sketch)
  }
  assert.ok(Date.now() - started < 3000)
})

test("подписи не пересекаются с текстом, петлями, коннекторами, роликами, ручками, стрелками и линиями", () => {
  for (const example of examples) {
    const svg = renderSheet(example.sketch)
    const hits = overlappingTexts(svg)
    assert.deepEqual(hits, [], `${example.id}: ${hits.map((pair) => pair.join(" × ")).join("; ")}`)
    const graphics = graphicClashes(svg)
    assert.deepEqual(graphics, [], `${example.id}: ${graphics.join("; ")}`)
    assert.equal(texts(svg).includes("449"), false, example.id)
  }
  for (const sketch of [exampleSlideSide, exampleSlideDoorLeft]) {
    const model = resolve(sketch)
    const moving = model.panes.find((pane) => pane.kind === "sliding")
    const fixed = model.panes.find((pane) => pane.kind === "fixed")
    assert.ok(moving && fixed)
    const overlap = Math.min(moving.b.x, fixed.b.x) - Math.max(moving.a.x, fixed.a.x)
    assert.ok(Math.abs(overlap - 40) < 1, sketch.slide?.fixed_side)
    assert.ok(moving.a.y > fixed.a.y)
  }
})

test("в зоне нахлёста глухое отрисовано поверх двери", () => {
  for (const sketch of [exampleSlideSide, exampleSlideDoorLeft, exampleCorner900]) {
    const svg = renderSheet(sketch)
    const kinds = [...svg.matchAll(/data-kind="(sliding|fixed)"/g)].map((match) => match[1])
    const lastDoor = kinds.lastIndexOf("sliding")
    const firstFixed = kinds.indexOf("fixed")
    assert.ok(lastDoor >= 0 && firstFixed > lastDoor, sketch.layout)
    assert.match(svg, /data-part="hidden-edge"/)
    assert.match(svg, /data-part="hidden-edge"[^>]*stroke-dasharray/)
  }
  const side = resolve(exampleSlideSide)
  const door = side.panes.find((pane) => pane.kind === "sliding")
  const fixed = side.panes.find((pane) => pane.kind === "fixed")
  assert.ok(door && fixed && door.a.y > fixed.a.y)
  const corner = resolve(exampleCorner900)
  const frontDoor = corner.panes.find((pane) => pane.kind === "sliding" && pane.role === "front")
  const frontFixed = corner.panes.find((pane) => pane.kind === "fixed" && pane.role === "front")
  const sideDoor = corner.panes.find((pane) => pane.kind === "sliding" && pane.role === "return")
  const sideFixed = corner.panes.find((pane) => pane.kind === "fixed" && pane.role === "return")
  assert.ok(frontDoor && frontFixed && frontDoor.a.y > frontFixed.a.y)
  assert.ok(sideDoor && sideFixed && sideDoor.a.x > sideFixed.a.x)
})

test("AC-15 только 2D, без теней", () => {
  const svg = renderSheet(exampleL970)
  assert.doesNotMatch(svg, /feDropShadow|filter=|box-shadow/)
})

test("AC-16 эталон №3 walk-in 620×2085, штанга 90°", () => {
  const model = resolve(exampleWalk)
  const words = texts(renderSheet(exampleWalk))
  assert.ok(words.includes("620"))
  assert.ok(words.includes("2085"))
  assert.ok(model.profile)
  const connector = model.fittings.find((item) => item.size < 3)
  assert.ok(connector)
  assert.ok(Math.abs(connector.at.x - 620) < 1 && Math.abs(connector.at.z - 2085) < 1 && connector.at.y === 0)
  const bar = model.bars[0]
  assert.equal(bar.a.x, bar.b.x)
  assert.ok(Math.abs(bar.b.y - 800) < 1)
  assert.ok(Math.abs(bar.b.y - bar.a.y - 800) < 1)
})

test("AC-17 раздвижная, 1 створка сбоку", () => {
  assert.equal(slidingOverall(exampleSlideSide), 1200)
  assert.equal(slidingGlassWidth(exampleSlideSide), 640)
  const svg = renderSheet(exampleSlideSide)
  const words = texts(svg)
  assert.ok(words.some((word) => word.includes("640")))
  assert.ok(words.some((word) => word.includes("1200")))
  assert.ok(words.some((word) => word.includes("2000")))
  assert.ok(words.includes("трек"))
  assert.ok(words.includes("П-профиль"))
  assert.equal(words.includes("40"), false)
  assert.ok(!words.some((word) => word.includes("4 см")))
  assert.match(svg, /data-part="track"/)
  assert.match(svg, /data-part="u-profile"/)
  assert.match(svg, /data-part="roller"/)
  const side = resolve(exampleSlideSide)
  assert.equal(side.panes.filter((pane) => pane.kind === "sliding").length, 1)
  assert.ok(side.track)
  assert.equal(side.track.a.y, slide.trackDepthMm)
  assert.equal(side.track.a.z, exampleSlideSide.height - slide.trackBelowTopMm)
  assert.equal(side.trackNear?.a.z, exampleSlideSide.height - slide.trackTopBelowMm)
  assert.ok((side.trackNear?.a.z ?? 0) < exampleSlideSide.height)
  const lift = projection.k * side.track.a.y * Math.sin((projection.angleDeg * Math.PI) / 180)
  assert.ok((side.trackNear?.a.z ?? 0) + lift <= exampleSlideSide.height)
  assert.ok(side.rollers.every((roller) => roller.y === side.track!.a.y && roller.z === side.track!.a.z))
  assert.equal(svg.includes('data-part="seal"'), false)
  assert.match(svg, /data-type="knob"/)
  assert.match(svg, /data-part="slide-arrow"/)
  assert.equal(svg.includes('data-part="hinge"'), false)
})

test("AC-18 раздвижная, дверь слева", () => {
  assert.equal(slidingOverall(exampleSlideDoorLeft), 1200)
  assert.equal(slidingGlassWidth(exampleSlideDoorLeft), 640)
  const model = resolve(exampleSlideDoorLeft)
  const moving = model.panes.find((pane) => pane.kind === "sliding")
  const fixed = model.panes.find((pane) => pane.kind === "fixed")
  assert.ok(moving && fixed)
  assert.equal(moving.a.x, 0)
  assert.equal(fixed.a.x, 600)
  assert.ok(model.slideArrows[0].b.x > model.slideArrows[0].a.x)
  const words = texts(renderSheet(exampleSlideDoorLeft))
  assert.ok(words.some((word) => word.includes("640")))
  assert.ok(words.some((word) => word.includes("1200")))
  assert.equal(words.includes("40"), false)
  assert.equal(words.includes("449"), false)
  assert.ok(words.includes("трек"))
  assert.ok(words.includes("П-профиль"))
})

test("AC-19 без нижнего П-профиля низ как на учебной схеме", () => {
  const sketch = structuredClone(exampleSlideSide)
  sketch.slide!.bottom_u_profile = false
  const svg = renderSheet(sketch)
  assert.equal(svg.includes('data-part="u-profile"'), false)
  assert.match(svg, /101-А|101-2/)
})

test("AC-20 в линии одна глухая и одна дверь", () => {
  assert.equal(examples.some((item) => item.id === "slide-two" || item.id === "slide-center"), false)
  for (const sketch of [exampleSlideSide, exampleSlideDoorLeft]) {
    const panes = resolve(sketch).panes
    assert.equal(panes.filter((pane) => pane.kind === "sliding").length, 1)
    assert.equal(panes.filter((pane) => pane.kind === "fixed").length, 1)
  }
  const two = structuredClone(exampleSlideSide)
  two.slide = { ...two.slide!, moving_count: 2 as unknown as 1 }
  assert.ok(validate(two).some((issue) => issue.code === "E-CFG"))
  const center = structuredClone(exampleSlideSide)
  center.slide = { ...center.slide!, position: "center" } as typeof center.slide
  center.front.panels = [{ kind: "fixed", width: 500 }, { kind: "fixed", width: 500 }]
  assert.ok(validate(center).some((issue) => issue.code === "E-CFG"))
})

test("угловая раздвижная 900×900: две двери к своим глухим", () => {
  const front = cornerSideGlass(900)
  const side = cornerSideGlass(900)
  assert.equal(front.fixed, 450)
  assert.equal(front.door, 490)
  assert.deepEqual(side, front)
  const model = resolve(exampleCorner900)
  const fixed = model.panes.filter((pane) => pane.kind === "fixed")
  const doors = model.panes.filter((pane) => pane.kind === "sliding")
  assert.equal(fixed.length, 2)
  assert.equal(doors.length, 2)
  assert.ok(fixed.every((pane) => pane.width === 450))
  assert.ok(doors.every((pane) => pane.width === 490))
  const frontDoor = doors.find((pane) => pane.role === "front")
  const sideDoor = doors.find((pane) => pane.role === "return")
  assert.ok(frontDoor && sideDoor)
  assert.equal(frontDoor.a.x, 0)
  assert.equal(sideDoor.a.y, 0)
  assert.equal(model.bars.length, 0)
  assert.equal(model.hinges.length, 0)
  assert.ok(model.track && model.returnTrack)
  assert.equal(model.track.a.z, 2000 - slide.trackBelowTopMm)
  assert.equal(model.returnTrack.a.z, model.track.a.z)
  assert.equal(model.track.a.x, model.returnTrack.a.x)
  assert.equal(model.track.a.y, model.returnTrack.a.y)
  assert.ok(model.track.a.x > 0)
  assert.equal(model.rollers.length, 2)
  assert.ok(model.rollers.every((roller) => roller.z === model.track!.a.z))
  const frontArrow = model.slideArrows.find((arrow) => arrow.a.y === arrow.b.y)
  const sideArrow = model.slideArrows.find((arrow) => arrow.a.x === arrow.b.x)
  assert.ok(frontArrow && frontArrow.b.x > frontArrow.a.x)
  assert.ok(sideArrow && sideArrow.b.y > sideArrow.a.y)
  assert.ok(model.uProfile && model.returnUProfile)
  assert.ok(model.handle && model.handle.type === "knob" && model.handle.at.length === 2)
  const words = texts(renderSheet(exampleCorner900))
  assert.ok(words.includes("900"))
  assert.ok(words.includes("2000"))
  assert.equal(words.filter((word) => word === "трек").length, 1)
  assert.ok(words.includes("П-профиль"))
  assert.equal(words.includes("40"), false)
  assert.equal(words.includes("штанга"), false)
  const svg = renderSheet(exampleCorner900)
  assert.equal(svg.includes('data-part="hinge"'), false)
  assert.ok((svg.match(/data-part="track"/g) ?? []).length >= 2)
  assert.equal(validate(exampleCorner900).length, 0)
})

test("угловая раздвижная 900×900 с одной дверью", () => {
  const rightSketch = structuredClone(exampleCorner900)
  rightSketch.corner = { ...rightSketch.corner, doors: 1, doorSide: "front" }
  const right = resolve(rightSketch)
  const rightDoor = right.panes.find((pane) => pane.kind === "sliding")
  const rightFixed = right.panes.find((pane) => pane.kind === "fixed" && pane.role === "front")
  const rightSide = right.panes.find((pane) => pane.kind === "fixed" && pane.role === "return")
  assert.equal(right.panes.filter((pane) => pane.kind === "sliding").length, 1)
  assert.equal(rightDoor?.role, "front")
  assert.equal(rightDoor?.width, 490)
  assert.equal(rightDoor?.b.x, 900)
  assert.equal(rightFixed?.width, 450)
  assert.equal(rightFixed?.a.x, 0)
  assert.equal(rightSide?.width, 900)
  assert.equal(rightSide?.a.x, 900)
  assert.equal(right.depthSign, 1)
  assert.equal(cornerGlasses(rightSketch).sideDoor, null)
  assert.equal(cornerGlasses(rightSketch).frontDoor, 490)
  assert.ok(right.track && !right.returnTrack)
  assert.ok(right.uProfile && !right.returnUProfile)
  assert.equal(right.slideArrows.length, 1)
  assert.ok(right.slideArrows[0].b.x < right.slideArrows[0].a.x)
  assert.equal(validate(rightSketch).length, 0)
  const rightSvg = renderSheet(rightSketch)
  assert.match(rightSvg, /Раздвижная Г-образная\s+·\s+900×900×2000/)
  assert.equal((rightSvg.match(/data-part="track"/g) ?? []).length, 1)
  assert.ok(texts(rightSvg).includes("ширина стекла 900"))
  assert.equal(dimensionConflicts(rightSvg).length, 0)
  assert.deepEqual(textCrossesLines(rightSvg), [])

  const leftSketch = structuredClone(exampleCorner900)
  leftSketch.corner = { ...leftSketch.corner, doors: 1, doorSide: "return" }
  const left = resolve(leftSketch)
  const leftDoor = left.panes.find((pane) => pane.kind === "sliding")
  const leftSide = left.panes.find((pane) => pane.kind === "fixed" && pane.role === "return")
  assert.equal(leftDoor?.role, "front")
  assert.equal(leftDoor?.a.x, 0)
  assert.equal(leftDoor?.width, 490)
  assert.equal(leftSide?.a.x, 0)
  assert.equal(leftSide?.width, 900)
  assert.equal(left.depthSign, -1)
  assert.equal(cornerGlasses(leftSketch).sideDoor, null)
  assert.equal(cornerGlasses(leftSketch).frontDoor, 490)
  assert.ok(left.track && !left.returnTrack)
  assert.ok(left.slideArrows[0].b.x > left.slideArrows[0].a.x)
  const leftSvg = renderSheet(leftSketch)
  assert.equal(dimensionConflicts(leftSvg).length, 0)
  assert.deepEqual(textCrossesLines(leftSvg), [])
  assert.ok(texts(leftSvg).includes("490"))
  assert.ok(texts(leftSvg).includes("450"))
  const ui = readFileSync(new URL("./components/app/studio.tsx", import.meta.url), "utf8")
  assert.match(ui, /Глухая фронт, мм/)
  assert.match(ui, /Дверь фронт, мм/)
  assert.match(ui, /Глухая бок, мм/)
  assert.match(ui, /Дверь бок, мм/)
  assert.match(ui, /Дверь всегда во фронте/)
  assert.equal(ui.includes("Слева — бок, справа — фронт"), false)
  assert.match(ui, /\["return", "Слева"\]/)
  assert.match(ui, /\["front", "Справа"\]/)
  assert.equal(ui.includes("Фронт А"), false)
  assert.equal(ui.includes("минус нахлёст"), false)
})

test("ручка раздвижной у ведущего края, не по центру", () => {
  const rightDoor = resolve(exampleSlideSide).panes.find((pane) => pane.kind === "sliding")!
  const right = resolve(exampleSlideSide)
  assert.equal(right.handle?.type, "knob")
  if (right.handle?.type === "knob") {
    assert.ok(Math.abs(right.handle.at[0].x - (rightDoor.b.x - slideHandle.edgeOffsetMm)) < 1)
    assert.equal(right.handle.at[0].z, slideHandle.heightMm)
    assert.equal(right.handle.at[0].y, rightDoor.a.y)
  }
  const leftDoor = resolve(exampleSlideDoorLeft).panes.find((pane) => pane.kind === "sliding")!
  const left = resolve(exampleSlideDoorLeft)
  if (left.handle?.type === "knob") {
    assert.ok(Math.abs(left.handle.at[0].x - (leftDoor.a.x + slideHandle.edgeOffsetMm)) < 1)
    assert.equal(left.handle.at[0].z, slideHandle.heightMm)
  }
  const corner = resolve(exampleCorner900)
  const front = corner.panes.find((pane) => pane.kind === "sliding" && pane.role === "front")!
  const side = corner.panes.find((pane) => pane.kind === "sliding" && pane.role === "return")!
  assert.equal(corner.handle?.type, "knob")
  if (corner.handle?.type === "knob") {
    const frontKnob = corner.handle.at.find((point) => Math.abs(point.y - front.a.y) < 1)
    const sideKnob = corner.handle.at.find((point) => Math.abs(point.x - side.a.x) < 1)
    assert.ok(frontKnob && Math.abs(frontKnob.x - (front.a.x + cornerHandle.edgeOffsetMm)) < 1)
    assert.ok(sideKnob && Math.abs(sideKnob.y - (side.a.y + cornerHandle.edgeOffsetMm)) < 1)
    assert.equal(frontKnob?.z, slideHandle.heightMm)
    assert.equal(sideKnob?.z, slideHandle.heightMm)
  }
  const barred = structuredClone(exampleSlideSide)
  barred.handle = { type: "horizontal", length: 300, edge_offset: 60, center_height: 1000 }
  const bar = resolve(barred)
  assert.equal(bar.handle?.type, "horizontal")
  if (bar.handle?.type === "horizontal") {
    const center = (bar.handle.a.x + bar.handle.b.x) / 2
    assert.ok(Math.abs(center - (rightDoor.b.x - 60)) < 1)
    assert.equal(bar.handle.a.z, 1000)
    assert.ok(Math.abs(Math.abs(bar.handle.b.x - bar.handle.a.x) - 300) < 1)
  }
  assert.ok(warnings(barred).some((note) => note.includes("выходит за стекло")))
  const overlap = structuredClone(exampleSlideSide)
  overlap.handle = { type: "knob", edge_offset: 620, center_height: 1000 }
  assert.ok(warnings(overlap).some((note) => note.includes("нахлёст")))
  assert.equal(warnings(exampleSlideSide).some((note) => note.startsWith("Ручка")), false)
  const slideSvg = renderSheet(exampleSlideSide)
  assert.equal(texts(slideSvg).includes("ручка"), false)
  const slideKnob = [...slideSvg.matchAll(/<circle\b([^>]*)\/>/g)].find((match) => /data-type="knob"/.test(match[1]))
  assert.ok(slideKnob)
  assert.ok(Math.abs(attr(slideKnob![1], "r") * 2 - 4.4) < 0.05)
  assert.match(slideKnob![1], /fill="#C5CDD4"/)
  assert.match(renderSheet(barred), /data-type="bar"/)
  assert.equal((renderSheet(barred).match(/data-type="knob"/g) ?? []).length, 0)
  const ui = readFileSync(new URL("./components/app/studio.tsx", import.meta.url), "utf8")
  assert.match(ui, /От края стекла, мм/)
  assert.match(ui, /Высота от пола, мм/)
  assert.match(ui, /Горизонтальная планка/)
  assert.match(ui, /Вертикальная планка/)
})

test("центр подписи стекла лежит внутри его полигона", () => {
  for (const sketch of [exampleSlideSide, exampleSlideDoorLeft, exampleCorner900]) {
    const svg = renderSheet(sketch)
    const polys = new Map<string, { x: number; y: number }[]>()
    for (const match of svg.matchAll(/<polygon\b([^>]*)\/>/g)) {
      const attrs = match[1]
      if (!attrs.includes('data-part="glass"')) continue
      const id = /data-pane="([^"]+)"/.exec(attrs)?.[1]
      const raw = /points="([^"]+)"/.exec(attrs)?.[1] ?? ""
      if (!id) continue
      polys.set(id, raw.trim().split(/\s+/).map((pair) => {
        const [x, y] = pair.split(",").map(Number)
        return { x, y }
      }))
    }
    for (const match of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
      const attrs = match[1]
      if (!attrs.includes('data-part="panel-label"')) continue
      const id = /data-pane="([^"]+)"/.exec(attrs)?.[1] ?? ""
      const x = Number(/x="([^"]+)"/.exec(attrs)?.[1])
      const y = Number(/y="([^"]+)"/.exec(attrs)?.[1])
      const poly = polys.get(id)
      assert.ok(poly, `${id} нет полигона`)
      assert.ok(pointInPolygon(x, y, poly!), `${sketch.layout} ${match[2].trim()} вне стекла`)
    }
  }
})

test("подписи ручек целиком внутри своего стекла", () => {
  const towel = structuredClone(exampleSlideSide)
  towel.handles = [
    { target: "door", type: "vertical", length: 620, model: "R 620", edge_offset: 60, edge_manual: true, center_height: 1000 },
    { target: "fixed", type: "horizontal", length: 470, model: "W Paterno 470", edge_offset: 300, edge_manual: true, center_height: 1200 },
  ]
  for (const sketch of [towel, exampleL970, exampleCorner900, exampleSlideSide]) {
    const svg = renderSheet(sketch)
    const polys = glassById(svg)
    for (const match of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
      if (!match[1].includes('data-part="handle-label"')) continue
      const id = /data-id="([^"]+)"/.exec(match[1])?.[1] ?? ""
      const poly = polys.get(id)
      assert.ok(poly, `${id} нет стекла`)
      const box = textBoxes(svg).find((item) => item.text === match[2].trim())
      assert.ok(box, match[2])
      const margin = 1.2
      const corners = [
        [box!.x - margin, box!.y - margin],
        [box!.x + box!.w + margin, box!.y - margin],
        [box!.x + box!.w + margin, box!.y + box!.h + margin],
        [box!.x - margin, box!.y + box!.h + margin],
      ]
      for (const [x, y] of corners) {
        assert.ok(pointInPolygon(x, y, poly!), `${sketch.layout} «${match[2].trim()}» выходит за стекло`)
      }
    }
  }
})

function attr(attrs: string, name: string): number {
  return Number(new RegExp(`${name}="([^"]+)"`).exec(attrs)?.[1])
}

function knobClearance(svg: string): number[] {
  const glasses = glassById(svg)
  const gaps: number[] = []
  for (const match of svg.matchAll(/<circle\b([^>]*)\/>/g)) {
    if (!/data-type="knob"/.test(match[1])) continue
    const id = /data-id="([^"]+)"/.exec(match[1])?.[1] ?? ""
    const poly = glasses.get(id)
    if (!poly) continue
    const cx = attr(match[1], "cx")
    const cy = attr(match[1], "cy")
    const r = attr(match[1], "r")
    let min = Infinity
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len2 = dx * dx + dy * dy || 1
      const t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy) / len2))
      min = Math.min(min, Math.hypot(a.x + dx * t - cx, a.y + dy * t - cy))
    }
    gaps.push(min - r)
  }
  return gaps
}

function glassById(svg: string): Map<string, { x: number; y: number }[]> {
  const polys = new Map<string, { x: number; y: number }[]>()
  for (const match of svg.matchAll(/<polygon\b([^>]*)\/>/g)) {
    if (!match[1].includes('data-part="glass"')) continue
    const id = /data-id="([^"]+)"/.exec(match[1])?.[1]
    const raw = /points="([^"]+)"/.exec(match[1])?.[1] ?? ""
    if (!id) continue
    polys.set(id, raw.trim().split(/\s+/).map((pair) => {
      const [x, y] = pair.split(",").map(Number)
      return { x, y }
    }))
  }
  return polys
}

function pointInPolygon(x: number, y: number, poly: { x: number; y: number }[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    const cross = (a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    if (cross) inside = !inside
  }
  return inside
}

test("выноски ручки и полотенцесушителя, без подписи прохода", () => {
  const sketch = structuredClone(exampleSlideSide)
  sketch.handles = [
    { target: "door", type: "vertical", length: 620, model: "R 620", edge_offset: 60, edge_manual: true, center_height: 1000 },
    { target: "fixed", type: "horizontal", length: 470, model: "W Paterno 470", edge_offset: 300, edge_manual: true, center_height: 1200 },
  ]
  const svg = renderSheet(sketch)
  const words = texts(svg)
  assert.ok(words.some((word) => word.includes("ширина двери 640")))
  assert.ok(words.some((word) => word.includes("ширина стекла 600")))
  assert.equal(words.some((word) => word.toLowerCase().includes("проход")), false)
  assert.equal(words.includes("1000"), false)
  assert.equal(words.includes("60"), false)
  assert.ok(words.includes("620"))
  assert.ok(words.includes("R 620"))
  assert.equal(words.some((word) => word.toLowerCase().includes("полотенце")), false)
  assert.ok(words.includes("W Paterno 470"))
  assert.equal(dimensionConflicts(svg).length, 0, dimensionConflicts(svg).join("; "))
  assert.equal(validate(sketch).length, 0)
  assert.equal(graphicClashes(svg).length, 0)
})

test("размерные линии и стрелки не пересекают фурнитуру, кнопки не наезжают", () => {
  const svg = renderSheet(exampleCorner900)
  const hits = hardwareConflicts(svg)
  assert.deepEqual(hits, [], hits.join("; "))
  const outside = hardwareOutside(svg)
  assert.deepEqual(outside, [], outside.join("; "))
  assert.equal(svg.includes("от края"), false)
  assert.equal((svg.match(/data-shelf="1"/g) ?? []).length, 0)
  assert.equal((svg.match(/<ellipse\b/g) ?? []).length, 0)
  const gaps = knobClearance(svg)
  assert.ok(gaps.length >= 2, "обе кнопки")
  for (const gap of gaps) assert.ok(gap >= 2.5, `зазор ${gap.toFixed(2)} мм`)
  const knobs = [...svg.matchAll(/<circle\b([^>]*)\/>/g)].filter((match) => /data-type="knob"/.test(match[1]))
  assert.ok(knobs.length >= 2)
  for (const knob of knobs) {
    const diameter = attr(knob[1], "r") * 2
    assert.ok(diameter >= 4 && diameter <= 4.5, `диаметр ${diameter}`)
    assert.match(knob[1], /fill="#C5CDD4"/)
    assert.equal(/fill="#(?:F7F7F7|fff|ffffff)"/i.test(knob[1]), false)
  }
  assert.ok((svg.match(/data-part="knob-shine"/g) ?? []).length >= 2)
  const jointX = attr([...svg.matchAll(/<line\b([^>]*)\/>/g)].find((match) => /data-part="joint"/.test(match[1]))?.[1] ?? "", "x1")
  const sideKnob = knobs.find((match) => /return-door/.test(match[1]))
  assert.ok(sideKnob)
  const jointGap = jointX - (attr(sideKnob![1], "cx") + attr(sideKnob![1], "r"))
  assert.ok(jointGap >= 2.5, `зазор до стыка ${jointGap.toFixed(2)} мм`)
  const sideArrow = [...svg.matchAll(/<line\b([^>]*)\/>/g)].find((match) => /data-part="slide-arrow"/.test(match[1]) && Math.abs(attr(match[1], "y1") - attr(match[1], "y2")) < 0.4)
  assert.ok(sideArrow, "стрелка боковой двери горизонтальная")
  const model = resolve(exampleCorner900)
  assert.equal(model.handle?.type, "knob")
  if (model.handle?.type === "knob") {
    const [a, b] = model.handle.at
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1)
    assert.equal(a.z, b.z)
  }
})

test("размерные линии не пересекаются и не заходят на стену", () => {
  const towel = structuredClone(exampleSlideSide)
  towel.handles = [
    { target: "door", type: "vertical", length: 620, model: "R 620", edge_offset: 60, edge_manual: true, center_height: 1000 },
    { target: "fixed", type: "horizontal", length: 470, model: "W Paterno 470", edge_offset: 300, edge_manual: true, center_height: 1200 },
  ]
  for (const sketch of [towel, exampleL970, exampleWalk, exampleCorner900, exampleSlideSide, exampleSlideDoorLeft]) {
    const hits = dimensionConflicts(renderSheet(sketch))
    assert.deepEqual(hits, [], hits.join("; "))
  }
})

test("наконечники одного размера не перекрываются и не касаются фурнитуры", () => {
  for (const item of examples) {
    const hits = arrowHeadConflicts(renderSheet(item.sketch))
    assert.deepEqual(hits, [], `${item.id}: ${hits.join("; ")}`)
  }
})

test("короткая выноска не пересекает стрелку и ручку", () => {
  const sketch = structuredClone(exampleSlideSide)
  sketch.handles = [
    { target: "door", type: "vertical", length: 620, model: "R 620", edge_offset: 60, edge_manual: true, center_height: 1000 },
    { target: "fixed", type: "horizontal", length: 470, model: "W Paterno 470", edge_offset: 300, edge_manual: true, center_height: 1200 },
  ]
  const clashes = graphicClashes(renderSheet(sketch))
  assert.deepEqual(clashes.filter((item) => /стрелка|ручка/.test(item)), [], clashes.join("; "))
})

test("распашная планка держит край в 40 мм от притвора и пересчитывает отступ с длиной", () => {
  const longer = structuredClone(exampleL970)
  longer.handle = { type: "horizontal", length: 620, center_height: 1025 }
  const grown = resolve(longer)
  if (grown.handle && grown.handle.type !== "knob") {
    const center = (grown.handle.a.x + grown.handle.b.x) / 2
    assert.equal(600 - (center + 620 / 2), 40)
  }
  const manual = structuredClone(exampleL970)
  manual.handle = { type: "horizontal", length: 620, edge_offset: 80, edge_manual: true, center_height: 1025 }
  const held = resolve(manual)
  if (held.handle && held.handle.type !== "knob") {
    const center = (held.handle.a.x + held.handle.b.x) / 2
    assert.equal(600 - center, 80)
  }
})

test("AC-21 скоба 200–800 строится, вне диапазона нет", () => {
  for (const type of ["horizontal", "vertical"] as const) {
    const sketch = structuredClone(exampleSlideSide)
    sketch.handle = { type, length: 300, center_height: "mid" }
    assert.equal(validate(sketch).length, 0)
    assert.match(renderSheet(sketch), /data-part="handle"/)
  }
  for (const length of [199, 801]) {
    const sketch = structuredClone(exampleL970)
    sketch.handle = { type: "horizontal", length, edge_offset: 40, center_height: 1025 }
    assert.ok(validate(sketch).some((issue) => issue.code === "E-RANGE"))
  }
})

test("вид сверху показывает штангу трубкой и угол", () => {
  const straight = structuredClone(exampleNicheSide)
  straight.bar = { mode: "wall_90", wall_distance: 900 }
  const right = renderSheet(straight)
  assert.match(right, /Вид сверху/)
  assert.match(right, /штанга 90°/)
  assert.match(right, /data-part="plan"/)
  assert.match(right, /data-part="clamp"/)
  assert.match(right, /data-plan="clamp"/)
  assert.match(right, /на кромку стекла/)
  assert.match(right, /штанга на коннекторе на верхнюю кромку/)
  const ui = readFileSync(new URL("./components/app/studio.tsx", import.meta.url), "utf8")
  assert.match(ui, /Глубина до задней стены, мм/)
  const angled = structuredClone(exampleNicheSide)
  angled.bar = { mode: "wall_45", wall_distance: 900 }
  const sheet45 = renderSheet(angled)
  assert.match(sheet45, /Вид сверху/)
  assert.match(sheet45, /45°/)
  assert.equal(sheet45.includes('data-part="flange-ring"'), false)
  assert.equal(sheet45.includes('data-part="bar-highlight"'), false)
  assert.match(sheet45, /data-part="clamp"/)
  const bar = resolve(angled).bars.find((item) => item.profile === "tube")
  assert.ok(bar)
  assert.ok(Math.abs(Math.abs(bar.a.x - bar.b.x) - Math.abs(bar.a.y - bar.b.y)) < 1)
  const upright = resolve(straight).bars.find((item) => item.profile === "tube")
  assert.ok(upright && Math.abs(upright.a.x - upright.b.x) < 1 && upright.b.y === 900)
  const side = structuredClone(exampleULeft)
  side.bar = { mode: "stabilizer" }
  const stab = renderSheet(side)
  assert.match(stab, /Вид сверху/)
  assert.match(stab, /стабилизатор/)
})

test("чертёж и врезка внутри рамки, подписи не наезжают на заголовок", () => {
  const forms = [exampleNicheSide, exampleL970, exampleUCenter, exampleULeft, exampleTrapFull, exampleWalk, exampleCorner900]
  const modes = ["none", "along_180", "wall_90", "wall_45", "stabilizer"] as const
  const heights = [1900, 2400]
  for (const base of forms) {
    for (const mode of modes) {
      if (base.layout === "slide_line") continue
      for (const height of heights) {
        const sketch = structuredClone(base)
        sketch.height = height
        sketch.bar = { ...sketch.bar, mode, wall_distance: sketch.bar?.wall_distance ?? 900 }
        if (mode === "none") sketch.bar = { mode: "none" }
        const svg = renderSheet(sketch)
        const outside = outsideFrame(svg)
        assert.deepEqual(outside, [], `${sketch.layout} ${mode} h${height}: ${outside.join("; ")}`)
        const headerHits = labelsOnHeader(svg)
        assert.deepEqual(headerHits, [], `${sketch.layout} ${mode} h${height} заголовок: ${headerHits.join("; ")}`)
      }
    }
  }
  const one = structuredClone(exampleCorner900)
  one.corner = { ...one.corner, doors: 1, doorSide: "return" }
  one.bar = { mode: "wall_90", wall_distance: 900 }
  assert.deepEqual(outsideFrame(renderSheet(one)), [])
})

test("врезка вида сверху не пересекает размеры и штанга остаётся внутри", () => {
  const sheets = [
    { ...structuredClone(exampleNicheSide), bar: { mode: "wall_90" as const, wall_distance: 900 } },
    { ...structuredClone(exampleNicheSide), bar: { mode: "wall_45" as const, wall_distance: 900 } },
    { ...structuredClone(exampleL970), bar: { mode: "wall_90" as const } },
    { ...structuredClone(exampleUCenter), bar: { mode: "wall_90" as const } },
    { ...structuredClone(exampleULeft), bar: { mode: "stabilizer" as const } },
    { ...structuredClone(exampleL970), bar: { mode: "wall_45" as const } },
    { ...structuredClone(exampleTrapFull), bar: { mode: "stabilizer" as const } },
  ]
  for (const sketch of sheets) {
    const svg = renderSheet(sketch)
    const hits = planHitsDrawing(svg)
    assert.deepEqual(hits, [], `${sketch.layout} ${sketch.bar?.mode}: ${hits.join("; ")}`)
    assert.match(svg, /стекло/)
    assert.match(svg, /стена/)
    assert.match(svg, /внутри/)
    const enc = enclosureOf(sketch)
    const model = resolve(sketch)
    for (const bar of model.bars.filter((item) => item.profile === "tube" || item.profile === "stabilizer")) {
      for (let step = 0; step <= 8; step++) {
        const t = step / 8
        const point = {
          x: bar.a.x + (bar.b.x - bar.a.x) * t,
          y: bar.a.y + (bar.b.y - bar.a.y) * t,
        }
        assert.equal(insideEnclosure(point, enc.polygon, 1.5), true, `${sketch.layout} ${sketch.bar?.mode} ${point.x.toFixed(0)},${point.y.toFixed(0)}`)
      }
    }
    const ink = planInkOutside(svg)
    assert.deepEqual(ink, [], `${sketch.layout} ${sketch.bar?.mode} штрих: ${ink.join("; ")}`)
    const crowded = planTextHits(svg)
    assert.deepEqual(crowded, [], `${sketch.layout} ${sketch.bar?.mode} текст: ${crowded.join("; ")}`)
    const crossed = textCrossesLines(svg)
    assert.deepEqual(crossed, [], `${sketch.layout} ${sketch.bar?.mode} линия: ${crossed.join("; ")}`)
    if (sketch.bar?.mode === "wall_45" && sketch.layout === "L") {
      const bar = model.bars.find((item) => item.profile === "tube")!
      const run = Math.hypot(bar.b.x - bar.a.x, bar.b.y - bar.a.y)
      assert.ok(Math.abs(run - 185 * Math.SQRT2) < 1)
      assert.match(svg, />262</)
    }
    if (sketch.bar?.mode === "wall_45" && sketch.layout === "niche") {
      const bar = model.bars.find((item) => item.profile === "tube")!
      const span = sketch.front.panels.reduce((sum, panel) => sum + panel.width, 0)
      assert.ok(Math.abs(bar.b.x) < 1 || Math.abs(bar.b.x - span) < 1)
      assert.ok(bar.b.y > 1 && bar.a.y === 0)
      const length = Math.round(Math.hypot(bar.b.x - bar.a.x, bar.b.y - bar.a.y))
      assert.match(svg, new RegExp(`>${length}<`))
    }
  }
})

test("штанга Г-образной: труба, 90°, 45° к стене, стабилизатор и отсутствие", () => {
  const labels: Record<string, string> = {
    along_180: "труба",
    wall_90: "штанга 90°",
    wall_45: "штанга 45°",
    stabilizer: "стабилизатор",
  }
  for (const mode of ["along_180", "wall_90", "wall_45", "stabilizer", "none"] as const) {
    const sketch = structuredClone(exampleL970)
    sketch.bar = { mode, wall_distance: 400 }
    const model = resolve(sketch)
    const words = texts(renderSheet(sketch))
    if (mode === "none") {
      assert.equal(model.bars.length, 0)
      continue
    }
    assert.ok(model.bars.length > 0, mode)
    assert.ok(words.includes(labels[mode]), `${mode}: ${words.join(" | ")}`)
    if (mode === "wall_45") {
      const bar = model.bars[0]
      const onGlass = bar.a.y === 0 || bar.b.y === 0
      const onWall = Math.abs(bar.a.x - 970) < 1 || Math.abs(bar.b.x - 970) < 1
      assert.ok(onGlass && onWall)
      assert.ok(Math.abs(Math.abs(bar.a.x - bar.b.x) - Math.abs(bar.a.y - bar.b.y)) < 1)
    }
    if (mode === "stabilizer") {
      const channel = model.bars.find((bar) => bar.profile === "stabilizer" && bar.a.y === 0 && bar.b.y === 0)
      const arm = model.bars.find((bar) => bar.profile === "stabilizer" && Math.abs(bar.a.x - 970) < 1 && Math.abs(bar.b.x - 970) < 1)
      assert.ok(channel && arm)
      assert.ok(Math.min(channel.a.x, channel.b.x) > 600)
      assert.ok(Math.max(channel.a.x, channel.b.x) <= 970)
      assert.ok(Math.abs(Math.abs(channel.b.x - channel.a.x) - 260) < 2)
      assert.ok(arm.b.y > 200 && arm.b.y < 280 && arm.a.y === 0)
      assert.ok(model.fittings.some((item) => Math.abs(item.at.x - 970) < 1 && Math.abs(item.at.y - arm.b.y) < 1 && item.plate))
      assert.ok(model.bars.every((bar) => bar.a.x <= 970 && bar.b.x <= 970))
    }
  }
  const corner = structuredClone(exampleCorner900)
  corner.bar = { mode: "wall_45", wall_distance: 300 }
  const angled = resolve(corner).bars[0]
  assert.ok(Math.abs(angled.b.x - 900) < 1 && angled.a.y === 0)
})

test("штанга и стабилизатор не крепятся к двери", () => {
  const insideDoor = (point: { x: number; y: number }, doors: { role: string; a: { x: number; y: number }; b: { x: number; y: number } }[]) =>
    doors.some((door) => {
      const along = door.role === "return" ? "y" : "x"
      const cross = door.role === "return" ? "x" : "y"
      const lo = Math.min(door.a[along], door.b[along])
      const hi = Math.max(door.a[along], door.b[along])
      const at = point[along as "x" | "y"]
      return Math.abs(point[cross as "x" | "y"] - door.a[cross as "x" | "y"]) < 2 && at > lo + 1 && at < hi - 1
    })
  for (const scheme of ["corner", "wall", "full"] as const) {
    for (const mode of ["along_180", "wall_90", "wall_45", "stabilizer"] as const) {
      const sketch = applyDoorScheme(exampleL970, scheme)
      sketch.bar = { mode, wall_distance: 400 }
      const model = resolve(sketch)
      const doors = model.panes.filter((pane) => pane.kind === "door")
      for (const bar of model.bars) {
        assert.ok(!insideDoor(bar.a, doors), `${scheme} ${mode} начало на двери`)
        assert.ok(!insideDoor(bar.b, doors), `${scheme} ${mode} конец на двери`)
      }
      for (const fit of model.fittings) {
        assert.ok(!insideDoor(fit.at, doors), `${scheme} ${mode} крепление на двери`)
      }
      if (mode === "stabilizer") {
        const shelf = model.bars.find((bar) => bar.profile === "stabilizer")
        const arm = model.bars.filter((bar) => bar.profile === "stabilizer")[1]
        assert.ok(shelf && arm)
        const onPane = (point: { x: number; y: number }, pane: { a: { x: number; y: number }; b: { x: number; y: number }; role: string }) => {
          const axis = pane.role === "front" ? "x" : "y"
          const cross = axis === "x" ? "y" : "x"
          const lo = Math.min(pane.a[axis], pane.b[axis])
          const hi = Math.max(pane.a[axis], pane.b[axis])
          return Math.abs(point[cross] - pane.a[cross]) < 2 && point[axis] >= lo - 1 && point[axis] <= hi + 1
        }
        const host = model.panes.find((pane) => pane.kind === "fixed" && onPane(shelf.a, pane) && onPane(shelf.b, pane))
        assert.ok(host, scheme)
        assert.ok(Math.hypot(shelf.b.x - shelf.a.x, shelf.b.y - shelf.a.y) > 40)
        assert.ok(Math.abs(arm.a.x - arm.b.x) < 1 || Math.abs(arm.a.y - arm.b.y) < 1)
        assert.ok(model.bars.every((bar) => bar.a.x >= -1 && bar.b.x >= -1))
      }
    }
  }
})

test("крепления внутри контура душевой и не на двери", () => {
  const samples = [
    exampleL970,
    exampleLMirror,
    exampleWalk,
    exampleNicheSide,
    exampleNicheCenter,
    exampleUCenter,
    exampleULeft,
    exampleTrapFull,
    exampleTrapSplit,
    exampleCorner900,
  ]
  const modes = ["none", "along_180", "wall_90", "wall_45", "stabilizer"] as const
  for (const base of samples) {
    for (const mode of modes) {
      if (base.layout === "niche" && mode !== "none" && !base.front.panels.some((panel) => panel.kind === "fixed")) continue
      const sketch = structuredClone(base)
      sketch.bar = { ...sketch.bar, mode, wall_distance: sketch.bar?.wall_distance ?? 400 }
      const model = resolve(sketch)
      const { polygon } = enclosureOf(sketch)
      const doors = model.panes.filter((pane) => pane.kind === "door" || pane.kind === "sliding")
      const points = [
        ...model.bars.flatMap((bar) => [bar.a, bar.b]),
        ...model.fittings.filter((fit) => fit.plate || fit.label || fit.size <= 3.05).map((fit) => fit.at),
      ]
      for (const point of points) {
        assert.ok(insideEnclosure(point, polygon), `${base.layout} ${mode} снаружи ${point.x.toFixed(0)},${point.y.toFixed(0)}`)
        assert.equal(insideDoor(point, doors), false, `${base.layout} ${mode} на двери`)
      }
    }
  }
})

test("эталон Г 970 держит дверь 600, глухую 370 и две петли при любой штанге", () => {
  for (const mode of ["none", "along_180", "wall_90", "wall_45", "stabilizer"] as const) {
    const sketch = structuredClone(exampleL970)
    sketch.bar = { ...sketch.bar, mode }
    const door = sketch.front.panels.find((panel) => panel.kind === "door")
    const fixed = sketch.front.panels.find((panel) => panel.kind === "fixed")
    assert.equal(door?.width, 600, mode)
    assert.equal(fixed?.width, 370, mode)
    assert.equal(resolve(sketch).hinges.length, 2, mode)
    assert.equal(resolve(sketch).panes.find((pane) => pane.kind === "door")?.width, 600, mode)
  }
  const kept = applyDoorScheme(exampleL970, "corner")
  assert.equal(kept.front.panels.find((panel) => panel.kind === "door")?.width, 600)
  assert.equal(kept.front.panels.find((panel) => panel.kind === "fixed")?.width, 370)
})

test("поле миллиметров не превращает пустое в 0 и снимает ведущие нули", () => {
  assert.equal(parseMillimetres(""), null)
  assert.equal(parseMillimetres("054"), 54)
  assert.equal(parseMillimetres("0"), 0)
  assert.equal(parseMillimetres("800"), 800)
})

test("схема не делит фронт на дверь и глухую сама", () => {
  const onlyDoor = structuredClone(exampleNicheSide)
  onlyDoor.front.panels = [{ kind: "door", width: 1200, swing: { hinge_edge: "left", direction: "out", angle: 90 } }]
  const split = applyNicheScheme(onlyDoor, "door-fixed")
  assert.equal(split.front.panels.find((panel) => panel.kind === "door")?.width, 1200)
  assert.equal(split.front.panels.find((panel) => panel.kind === "fixed")?.width, 400)
  const fresh = applyNicheScheme({ ...onlyDoor, front: { ...onlyDoor.front, panels: [] } }, "fixed-door-fixed")
  assert.deepEqual(fresh.front.panels.map((panel) => panel.width), [400, 600, 400])
  const kept = applyDoorScheme(exampleL970, "wall")
  assert.equal(kept.front.panels.find((panel) => panel.kind === "door")?.width, 600)
  assert.equal(kept.front.panels.find((panel) => panel.kind === "fixed")?.width, 370)
  const wide = structuredClone(exampleNicheSide)
  wide.front.panels[0].width = 960
  assert.ok(warnings(wide).some((note) => note.includes("шире 900")))
  assert.equal(validate(wide).length, 0)
  const narrow = structuredClone(exampleNicheSide)
  narrow.front.panels[0].width = 480
  assert.ok(warnings(narrow).some((note) => note.includes("уже 500")))
  const thin = structuredClone(exampleNicheSide)
  thin.front.panels[1].width = 180
  assert.ok(warnings(thin).some((note) => note.includes("уже 200")))
})

test("схема Г-образной не даёт дверь нулевой ширины и две глухие", () => {
  const full = applyDoorScheme(exampleL970, "full")
  assert.equal(full.front.panels.filter((panel) => panel.kind === "door").length, 1)
  assert.ok(full.front.panels[0].width > 0)
  const sized = structuredClone(exampleL970)
  sized.front.panels = [
    { kind: "door", width: 400, swing: { hinge_edge: "left", direction: "out", angle: 90 } },
    { kind: "fixed", width: 400 },
  ]
  const blocked = setFrontFixed(sized, 800)
  assert.ok(blocked.message?.includes("не может быть 0"))
  const door = blocked.sketch.front.panels.find((panel) => panel.kind === "door")
  assert.ok(door && door.width >= 200)
  const none = structuredClone(exampleL970)
  none.front.panels = [{ kind: "fixed", width: 800 }, { kind: "fixed", width: 170 }]
  assert.ok(validate(none).some((issue) => issue.message.includes("нужна дверь")))
})

test("сторона петель переносит петли, ручка остаётся на стекле", () => {
  const right = structuredClone(exampleL970)
  right.front.panels[0] = { ...right.front.panels[0], swing: { hinge_edge: "right", direction: "out", angle: 90 } }
  const model = resolve(right)
  assert.ok(model.hinges.every((hinge) => hinge.x === 600))
  if (model.handle && model.handle.type !== "knob") {
    const min = Math.min(model.handle.a.x, model.handle.b.x)
    const max = Math.max(model.handle.a.x, model.handle.b.x)
    assert.ok(min >= -1 && max <= 601)
  }
  const left = resolve(exampleL970)
  assert.ok(left.hinges.every((hinge) => hinge.x === 0))
})

test("ручка берёт введённые высоту и длину, без выносок положения, размеры не залипают", () => {
  const sketch = structuredClone(exampleNicheSide)
  sketch.height = 2200
  sketch.front.panels = [
    { kind: "door", width: 700, swing: { hinge_edge: "left", direction: "out", angle: 90 } },
    { kind: "fixed", width: 909 },
  ]
  sketch.handle = { type: "horizontal", length: 470, center_height: 1025 }
  const first = resolve(sketch)
  if (first.handle && first.handle.type !== "knob") {
    assert.equal(Math.round((first.handle.a.z + first.handle.b.z) / 2), 1025)
    assert.equal(first.handle.length, 470)
  }
  const firstWords = texts(renderSheet(sketch))
  assert.ok(firstWords.includes("470"))
  assert.equal(firstWords.includes("1025"), false)
  assert.equal(firstWords.includes("275"), false)

  sketch.handles = [{ target: "front-0", type: "horizontal", length: 330, center_height: 1180 }]
  sketch.handle = undefined
  const second = resolve(sketch)
  if (second.handle && second.handle.type !== "knob") {
    assert.equal(Math.round((second.handle.a.z + second.handle.b.z) / 2), 1180)
    assert.equal(second.handle.length, 330)
  }
  const secondWords = texts(renderSheet(sketch))
  assert.ok(secondWords.includes("330"))
  assert.equal(secondWords.includes("470"), false)
  assert.equal(secondWords.includes("1180"), false)
  assert.equal(secondWords.includes("1025"), false)

  sketch.front.panels[0] = { kind: "door", width: 800, swing: { hinge_edge: "left", direction: "out", angle: 90 } }
  sketch.front.panels[1] = { kind: "fixed", width: 809 }
  const third = resolve(sketch)
  if (third.handle && third.handle.type !== "knob") {
    assert.equal(Math.round((third.handle.a.z + third.handle.b.z) / 2), 1180)
    assert.equal(third.handle.length, 330)
  }
  const thirdWords = texts(renderSheet(sketch))
  assert.ok(thirdWords.includes("330"))
  assert.ok(thirdWords.includes("800"))
  assert.equal(thirdWords.includes("470"), false)
  assert.equal(thirdWords.includes("1180"), false)
  assert.equal(thirdWords.includes("700"), false)
})

test("полотенцесушитель из старого JSON становится горизонтальной планкой", () => {
  const parsed = parseSketch({
    layout: "slide_line",
    handles: [{ target: "fixed", type: "towel", length: 470, model: "W Paterno 470", edge_offset: 300, center_height: 1200 }],
  })
  assert.equal(parsed.sketch?.handles?.[0].type, "horizontal")
  assert.equal(texts(renderSheet(parsed.sketch!)).some((word) => word.toLowerCase().includes("полотенце")), false)
})

test("цвет фурнитуры и вид стекла видны на листе, трек контрастнее стекла", () => {
  const gold = structuredClone(exampleL970)
  gold.hardware.color = "GL"
  assert.match(renderSheet(gold), /#C6A15B/)
  const bronze = structuredClone(exampleWalk)
  bronze.glass.type = "bronze"
  assert.match(renderSheet(bronze), /#F0D7C0/)
  const frosted = structuredClone(exampleSlideSide)
  frosted.glass.type = "frosted"
  const svg = renderSheet(frosted)
  assert.match(svg, /id="frost"/)
  assert.match(svg, /data-part="track-face"[^>]*#3E6278|fill="#3E6278"/)
})

test("новые формы: составы валидны, ширины пересчитываются, нулевой створки нет", () => {
  for (const sketch of [exampleNicheSide, exampleNicheCenter, exampleUCenter, exampleULeft, exampleTrapFull, exampleTrapSplit, exampleCorner900]) {
    assert.equal(validate(sketch).length, 0, sketch.layout)
    assert.ok(sketch.front.panels.every((panel) => panel.width > 0))
  }
  const grown = scaleNiche(exampleNicheSide, 1400)
  assert.equal(grown.front.panels.reduce((sum, panel) => sum + panel.width, 0), 1400)
  assert.ok(grown.front.panels.find((panel) => panel.kind === "door")!.width >= 200)
  const onlyDoor = applyNicheScheme(exampleNicheSide, "door")
  assert.equal(onlyDoor.front.panels.length, 1)
  assert.equal(onlyDoor.bar?.mode, "none")
  assert.equal(validate(onlyDoor).length, 0)
  const zero = structuredClone(exampleUCenter)
  zero.front.panels[1].width = 0
  assert.ok(validate(zero).some((issue) => issue.message.includes("0")))
  const centered = applyUScheme(exampleULeft, "center")
  assert.equal(centered.front.panels.filter((panel) => panel.kind === "fixed").length, 2)
  assert.ok(centered.front.panels.every((panel) => panel.width > 0))
})

test("новые формы: петли по правилу, на дверь ничего не крепится, трапеция 135°", () => {
  const side = resolve(exampleNicheSide)
  assert.equal(side.hinges.length, autoHingeCount(600, 2000))
  assert.ok(side.hinges.every((hinge) => hinge.x === 0))
  const wide = structuredClone(exampleNicheSide)
  wide.front.panels[0].width = 700
  wide.front.panels[1].width = 300
  assert.equal(resolve(wide).hinges.length, 3)
  const center = resolve(exampleNicheCenter)
  assert.equal(center.hinges.length, 2)
  assert.ok(center.hinges.every((hinge) => Math.abs(hinge.x - 300) < 1))
  for (const sketch of [exampleNicheSide, exampleNicheCenter, exampleUCenter, exampleULeft, exampleTrapFull]) {
    const model = resolve(sketch)
    const doors = model.panes.filter((pane) => pane.kind === "door")
    for (const fit of model.fittings) {
      assert.equal(insideDoor(fit.at, doors), false, sketch.layout)
    }
    for (const bar of model.bars) {
      assert.equal(insideDoor(bar.a, doors), false)
      assert.equal(insideDoor(bar.b, doors), false)
    }
  }
  const trap = resolve(exampleTrapFull)
  const left = trap.panes.find((pane) => pane.role === "return")!
  const front = trap.panes.find((pane) => pane.kind === "door")!
  const doorDir = { x: front.b.x - front.a.x, y: 0 }
  const sideDir = { x: left.b.x - left.a.x, y: left.b.y - left.a.y }
  const dot = doorDir.x * sideDir.x + doorDir.y * sideDir.y
  const cos = dot / (Math.hypot(doorDir.x, doorDir.y) * Math.hypot(sideDir.x, sideDir.y))
  assert.ok(Math.abs(cos - -Math.SQRT1_2) < 1e-6)
  assert.equal(Math.round(sideDepth(800)), Math.round(800 / Math.SQRT2))
  const sheet = renderSheet(exampleTrapSplit)
  assert.match(sheet, /план/)
  assert.match(sheet, /135°/)
  assert.match(renderSheet(exampleUCenter), /П-образная\s+·\s+1200×900×900×2000/)
  assert.match(renderSheet(exampleCorner900), /Раздвижная Г-образная\s+·\s+900×900×2000/)
})

function insideDoor(point: { x: number; y: number }, doors: { a: { x: number; y: number }; b: { x: number; y: number }; role: string }[]): boolean {
  return doors.some((door) => {
    const axis = door.role === "front" ? "x" : "y"
    const cross = door.role === "front" ? "y" : "x"
    const lo = Math.min(door.a[axis], door.b[axis])
    const hi = Math.max(door.a[axis], door.b[axis])
    return point[axis] > lo + 1 && point[axis] < hi - 1 && Math.abs(point[cross] - door.a[cross]) < 2
  })
}

function outsideFrame(svg: string): string[] {
  const limit = { x: 8.2, y: 8.2, r: 201.8, b: 288.8 }
  const hits: string[] = []
  const out = (x: number, y: number, name: string) => {
    if (x < limit.x || x > limit.r || y < limit.y || y > limit.b) hits.push(name)
  }
  for (const item of labeledBoxes(svg)) {
    out(item.x, item.y, item.text)
    out(item.x + item.w, item.y + item.h, item.text)
  }
  for (const line of svg.matchAll(/<line\b([^>]*)\/>/g)) {
    if (!line[1].includes("data-part=")) continue
    out(numAttr(line[1], "x1"), numAttr(line[1], "y1"), "линия")
    out(numAttr(line[1], "x2"), numAttr(line[1], "y2"), "линия")
  }
  for (const poly of svg.matchAll(/<(?:polygon|polyline)\b([^>]*)\/>/g)) {
    for (const pair of (/points="([^"]+)"/.exec(poly[1])?.[1] ?? "").trim().split(/\s+/)) {
      const [x, y] = pair.split(",").map(Number)
      if (Number.isFinite(x)) out(x, y, "контур")
    }
  }
  return [...new Set(hits)].slice(0, 6)
}

function labelsOnHeader(svg: string): string[] {
  const boxes = labeledBoxes(svg)
  const header = boxes.filter((item) => item.header && !item.plan)
  const hits: string[] = []
  for (const label of boxes) {
    if (label.header) continue
    if (header.some((item) => boxesMeet(label, item))) hits.push(label.text)
  }
  return hits
}

function planInkOutside(svg: string): string[] {
  const room = pointsOf(svg, "room")
  if (room.length < 3) return []
  const hits: string[] = []
  for (const line of svg.matchAll(/<line\b([^>]*data-plan="bar"[^>]*)\/>/g)) {
    const attrs = line[1]
    const a = { x: numAttr(attrs, "x1"), y: numAttr(attrs, "y1") }
    const b = { x: numAttr(attrs, "x2"), y: numAttr(attrs, "y2") }
    const half = numAttr(attrs, "data-stroke") / 2
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len
    const ny = dx / len
    for (let step = 0; step <= 10; step++) {
      const t = step / 10
      const c = { x: a.x + dx * t, y: a.y + dy * t }
      for (const side of [-1, 0, 1]) {
        const point = { x: c.x + nx * half * side, y: c.y + ny * half * side }
        if (!pointInside(point, room, 0.2)) hits.push(`${point.x.toFixed(1)},${point.y.toFixed(1)}`)
      }
    }
  }
  return hits.slice(0, 4)
}

function textCrossesLines(svg: string): string[] {
  const labels = labeledBoxes(svg).filter((item) => item.plan || !item.header)
  const hits: string[] = []
  const lines: { x1: number; y1: number; x2: number; y2: number; name: string }[] = []
  for (const match of svg.matchAll(/<line\b([^>]*)\/>/g)) {
    const attrs = match[1]
    if (!attrs.includes("data-part=") || attrs.includes('data-part="header-rule"')) continue
    const plan = /data-plan="([^"]+)"/.exec(attrs)?.[1]
    const part = /data-part="([^"]+)"/.exec(attrs)?.[1] ?? "линия"
    lines.push({
      x1: numAttr(attrs, "x1"),
      y1: numAttr(attrs, "y1"),
      x2: numAttr(attrs, "x2"),
      y2: numAttr(attrs, "y2"),
      name: plan === "glass" || part === "glass" ? "контур стекла" : part === "dim-line" || part === "dim-ext" || plan === "length" || plan === "ext" ? "размерная линия" : part,
    })
  }
  for (const match of svg.matchAll(/<polygon\b([^>]*)\/>/g)) {
    if (!match[1].includes('data-part="glass"')) continue
    const raw = /points="([^"]+)"/.exec(match[1])?.[1] ?? ""
    const points = raw.trim().split(/\s+/).map((pair) => {
      const [x, y] = pair.split(",").map(Number)
      return { x, y }
    })
    for (let i = 0; i < points.length; i++) {
      const a = points[i]
      const b = points[(i + 1) % points.length]
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, name: "контур стекла" })
    }
  }
  for (const label of labels) {
    for (const line of lines) {
      if (segmentMeetsBox(line.x1, line.y1, line.x2, line.y2, label)) hits.push(`${label.text} × ${line.name}`)
    }
  }
  return [...new Set(hits)].slice(0, 8)
}

function planTextHits(svg: string): string[] {
  const labels = labeledBoxes(svg).filter((item) => item.plan)
  const hits: string[] = []
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      if (boxesMeet(labels[i], labels[j])) hits.push(`${labels[i].text}×${labels[j].text}`)
    }
  }
  const walls = polygonsOfAttr(svg, "plan")
  for (const label of labels) {
    if (walls.some((poly) => boxHitsPoly(label, poly))) hits.push(`${label.text}×стена`)
    for (const line of svg.matchAll(/<line\b([^>]*data-plan="bar"[^>]*)\/>/g)) {
      const half = numAttr(line[1], "data-stroke") / 2 + 0.3
      if (segmentNearBox(numAttr(line[1], "x1"), numAttr(line[1], "y1"), numAttr(line[1], "x2"), numAttr(line[1], "y2"), label, half)) {
        hits.push(`${label.text}×трубка`)
      }
    }
  }
  return [...new Set(hits)].slice(0, 6)
}

function pointsOf(svg: string, plan: string): { x: number; y: number }[] {
  const match = new RegExp(`<polygon\\b([^>]*data-plan="${plan}"[^>]*)\\/>`).exec(svg)
  if (!match) return []
  return (/points="([^"]+)"/.exec(match[1])?.[1] ?? "").trim().split(/\s+/).map((pair) => {
    const [x, y] = pair.split(",").map(Number)
    return { x, y }
  })
}

function polygonsOfAttr(svg: string, part: string): { x: number; y: number }[][] {
  const found = []
  for (const match of svg.matchAll(/<polygon\b([^>]*)\/>/g)) {
    if (!match[1].includes(`data-part="${part}"`) || match[1].includes('data-plan="room"')) continue
    if (!/fill="(?!none)/.test(match[1]) && !match[1].includes("url(#hatch)")) continue
    const raw = /points="([^"]+)"/.exec(match[1])?.[1] ?? ""
    if (!raw) continue
    found.push(raw.trim().split(/\s+/).map((pair) => {
      const [x, y] = pair.split(",").map(Number)
      return { x, y }
    }))
  }
  return found
}

function pointInside(point: { x: number; y: number }, poly: { x: number; y: number }[], eps: number): boolean {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2))
    if (Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)) <= eps) return true
  }
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    const cross = (a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / ((b.y - a.y) || 1e-9) + a.x
    if (cross) inside = !inside
  }
  return inside
}

function boxHitsPoly(box: { x: number; y: number; w: number; h: number }, poly: { x: number; y: number }[]): boolean {
  const corners = [
    { x: box.x, y: box.y },
    { x: box.x + box.w, y: box.y },
    { x: box.x + box.w, y: box.y + box.h },
    { x: box.x, y: box.y + box.h },
  ]
  if (corners.some((point) => pointInside(point, poly, 0))) return true
  return poly.some((point) => point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h)
}

function segmentNearBox(x1: number, y1: number, x2: number, y2: number, box: { x: number; y: number; w: number; h: number }, pad: number): boolean {
  const grown = { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 }
  return segmentMeetsBox(x1, y1, x2, y2, grown)
}

function planHitsDrawing(svg: string): string[] {
  const frame = /<rect\b([^>]*data-part="plan"[^>]*)\/>/.exec(svg)
  if (!frame) return ["нет врезки"]
  const box = {
    x: numAttr(frame[1], "x"),
    y: numAttr(frame[1], "y"),
    w: numAttr(frame[1], "width"),
    h: numAttr(frame[1], "height"),
  }
  const labels = labeledBoxes(svg)
  for (const item of labels) {
    if (!item.plan) continue
    box.x = Math.min(box.x, item.x)
    box.y = Math.min(box.y, item.y)
    const right = Math.max(box.x + box.w, item.x + item.w)
    const bottom = Math.max(box.y + box.h, item.y + item.h)
    box.w = right - box.x
    box.h = bottom - box.y
  }
  const hits: string[] = []
  for (const line of svg.matchAll(/<line\b([^>]*)\/>/g)) {
    if (!/data-part="dim-line"/.test(line[1])) continue
    const x1 = numAttr(line[1], "x1")
    const y1 = numAttr(line[1], "y1")
    const x2 = numAttr(line[1], "x2")
    const y2 = numAttr(line[1], "y2")
    if (segmentMeetsBox(x1, y1, x2, y2, box)) hits.push("размер")
  }
  for (const item of labels) {
    if (item.plan || item.header) continue
    if (boxesMeet(box, item)) hits.push(item.text)
  }
  return [...new Set(hits)]
}

function labeledBoxes(svg: string): { text: string; x: number; y: number; w: number; h: number; plan: boolean; header: boolean }[] {
  const boxes = []
  for (const match of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
    const attrs = match[1]
    const x = numAttr(attrs, "x")
    const y = numAttr(attrs, "y")
    const rawW = numAttr(attrs, "data-box-w")
    const rawH = numAttr(attrs, "data-box-h")
    const upright = Math.abs(Number(/data-rotate="([^"]+)"/.exec(attrs)?.[1] ?? 0)) % 180 === 90
    const w = upright ? rawH : rawW
    const h = upright ? rawW : rawH
    boxes.push({
      text: match[2].trim(),
      x: x - w / 2,
      y: y - h / 2,
      w,
      h,
      plan: attrs.includes('data-part="plan"'),
      header: attrs.includes('data-role="header"'),
    })
  }
  return boxes
}

function numAttr(source: string, name: string): number {
  return Number(new RegExp(`${name}="([^"]+)"`).exec(source)?.[1] ?? "NaN")
}

function boxesMeet(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

function segmentMeetsBox(x1: number, y1: number, x2: number, y2: number, box: { x: number; y: number; w: number; h: number }): boolean {
  const inside = (x: number, y: number) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h
  if (inside(x1, y1) || inside(x2, y2)) return true
  const edges = [
    [box.x, box.y, box.x + box.w, box.y],
    [box.x + box.w, box.y, box.x + box.w, box.y + box.h],
    [box.x + box.w, box.y + box.h, box.x, box.y + box.h],
    [box.x, box.y + box.h, box.x, box.y],
  ]
  return edges.some(([ax, ay, bx, by]) => segmentsCross(x1, y1, x2, y2, ax, ay, bx, by))
}

function segmentsCross(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number): boolean {
  const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
  if (Math.abs(den) < 1e-8) return false
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
  const u = ((x1 - x3) * (y1 - y2) - (y1 - y3) * (x1 - x2)) / den
  return t >= 0 && t <= 1 && u >= 0 && u <= 1
}

function texts(svg: string): string[] {
  return [...svg.matchAll(/>([^<]+)</g)].map((match) => match[1].trim()).filter(Boolean)
}

function near(actual: number[], expected: number[]): boolean {
  return actual.every((value, index) => Math.abs(value - expected[index]) <= 1)
}

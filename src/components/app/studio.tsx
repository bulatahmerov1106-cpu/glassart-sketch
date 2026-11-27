"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { glassThicknesses, glassTypes, hardwareColors, handleLimits, slide as slideCfg, slideHandle } from "@/config"
import { exampleById, examples } from "@/domain/examples"
import { blankHandle, glassChoices, handlesOf } from "@/domain/handles"
import { applyDoorScheme, doorScheme, frontTotal } from "@/domain/l-scheme"
import { applyNicheScheme, applyTrapScheme, applyUScheme, nicheScheme, setHingeSide, trapScheme, uScheme } from "@/domain/schemes"
import { sideDepth } from "@/domain/resolve-forms"
import { parseMillimetres } from "@/domain/millimetres"
import { viewName } from "@/domain/filename"
import { autoHingeCount } from "@/domain/hinges"
import { parseSketch } from "@/domain/parse"
import { cornerGlasses, slidingOverall, swingBarOffset } from "@/domain/resolve"
import { STEPS } from "@/domain/steps"
import type { BarMode, HandleSpec, HandleType, Layout, Panel, Side, Sketch } from "@/domain/types"
import { validate, warnings } from "@/domain/validate"
import { copyPng, downloadPdf, downloadPng } from "@/draw/export"
import { renderSheet } from "@/draw/svg"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"

type Busy = "copy" | "png" | "pdf" | null

export function Studio() {
  const [sketch, setSketch] = useState<Sketch>(() => exampleById("g90-970")!)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState<Busy>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const svg = useMemo(() => renderSheet(sketch), [sketch])
  const issues = useMemo(() => validate(sketch), [sketch])
  const notes = useMemo(() => warnings(sketch), [sketch])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const id = params.get("example")
    const requested = Number(params.get("step"))
    if (id === "contracts") {
      const loaded = exampleById("slide-side")
      if (loaded) {
        loaded.handles = [
          { target: "door", type: "vertical", length: 620, model: "R 620", edge_offset: 60, edge_manual: true, center_height: 1000 },
          { target: "fixed", type: "horizontal", length: 470, model: "W Paterno 470", edge_offset: 300, edge_manual: true, center_height: 1200 },
        ]
        setSketch(loaded)
      }
    } else if (id) {
      const loaded = exampleById(id)
      if (loaded) setSketch(loaded)
    }
    if (requested >= 1 && requested <= STEPS.length) setStep(requested - 1)
  }, [])

  function patch(next: Sketch) {
    setSketch(next)
    setStatus(null)
    setProblem(null)
  }

  async function run(kind: Busy, action: () => Promise<void>, ok: string) {
    setBusy(kind)
    setProblem(null)
    try {
      await action()
      setStatus(ok)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Не удалось подготовить файл.")
    } finally {
      setBusy(null)
    }
  }

  const blocked = issues.length > 0
  const filename = viewName(sketch)

  return (
    <div className="min-h-screen">
      <header className="border-b border-border/80 bg-[#f7f3ec]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-3 px-4 py-5">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[#1e4f5f] uppercase">Гласс Арт</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Эскиз душевого ограждения</h1>
            <p className="mt-1 max-w-xl text-sm text-[#6d665c]">
              Соберите конфигурацию и вставьте лист в смету или договор. На листе нет реквизитов и цены.
            </p>
          </div>
          <p className="text-sm text-[#6d665c]">Лист А4, книжная ориентация</p>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-6 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
        <section className="space-y-4">
          <ol className="flex flex-wrap gap-1.5">
            {STEPS.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setStep(index)}
                  className={`flex h-9 items-center gap-2 rounded-full border px-3 text-sm ${
                    index === step ? "border-[#1e4f5f] bg-[#1e4f5f] text-[#f6f3ec]" : "border-border bg-white text-[#6d665c]"
                  }`}
                >
                  <span className="font-semibold">{index + 1}</span>
                  {item.title}
                </button>
              </li>
            ))}
          </ol>
          <Card className="shadow-sm">
            <CardHeader>
              <p className="text-xs font-medium tracking-wide text-[#6d665c] uppercase">Шаг {step + 1} из {STEPS.length}</p>
              <CardTitle className="text-xl">{STEPS[step].title}</CardTitle>
              <p className="text-sm text-[#6d665c]">{STEPS[step].lead}</p>
            </CardHeader>
            <CardContent className="space-y-5">
              {step === 0 && <FormStep sketch={sketch} onChange={patch} />}
              {step === 1 && <PanelsStep sketch={sketch} onChange={patch} onEditing={setEditing} />}
              {step === 2 && <SizeStep sketch={sketch} onChange={patch} onEditing={setEditing} />}
              {step === 3 && <OpeningStep sketch={sketch} onChange={patch} />}
              {step === 4 && <HardwareStep sketch={sketch} onChange={patch} onEditing={setEditing} />}
              {step === 5 && <HandleStep sketch={sketch} onChange={patch} onEditing={setEditing} />}
              {step === 6 && <GlassStep sketch={sketch} onChange={patch} />}
              {step === 7 && (
                <div className="space-y-3 text-sm">
                  <p>Проверьте размеры, открывание и штангу.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" className="h-9 bg-white" onClick={() => downloadJson(sketch)}>Скачать JSON</Button>
                    <Button type="button" variant="outline" className="h-9 bg-white" onClick={() => fileRef.current?.click()}>Загрузить JSON</Button>
                  </div>
                </div>
              )}
              {issues.length > 0 && !editing && (
                <ul className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {issues.map((issue) => <li key={issue.message}>{issue.message}</li>)}
                </ul>
              )}
              {notes.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {notes.map((note) => <li key={note}>{note}</li>)}
                </ul>
              )}
              <div className="flex items-center justify-between gap-3">
                <Button type="button" variant="outline" className="h-10 px-4" disabled={step === 0} onClick={() => setStep((value) => value - 1)}>Назад</Button>
                {step < STEPS.length - 1 ? (
                  <Button type="button" className="h-10 px-4" disabled={blocked} onClick={() => setStep((value) => value + 1)}>Далее</Button>
                ) : (
                  <span className="text-sm text-[#6d665c]">Лист справа</span>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
        <aside ref={previewRef} className="space-y-3 lg:sticky lg:top-4">
          <div className="mx-auto w-full max-w-[440px] overflow-hidden rounded-xl bg-white shadow-[0_12px_40px_rgba(40,32,20,0.12)] ring-1 ring-black/5">
            <div className="aspect-[210/297] w-full" dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Button type="button" data-testid="copy-png" className="h-10" disabled={busy !== null || blocked} onClick={() => run("copy", () => copyPng(svg), "Картинка скопирована. Вставьте её в смету или договор.")}>
              {busy === "copy" ? "Готовим…" : "Скопировать картинку"}
            </Button>
            <Button type="button" variant="outline" data-testid="download-png" className="h-10 bg-white" disabled={busy !== null || blocked} onClick={() => run("png", () => downloadPng(svg, `${filename}.png`), "PNG сохранён, 300 dpi.")}>
              {busy === "png" ? "Готовим…" : "Скачать PNG"}
            </Button>
            <Button type="button" variant="outline" data-testid="download-pdf" className="h-10 bg-white" disabled={busy !== null || blocked} onClick={() => run("pdf", () => downloadPdf(svg, `${filename}.pdf`), "PDF А4 сохранён.")}>
              {busy === "pdf" ? "Готовим…" : "Скачать PDF A4"}
            </Button>
          </div>
          {status && <p role="status" className="text-sm text-[#1e4f5f]">{status}</p>}
          {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}
        </aside>
      </main>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={async (event) => {
        const file = event.target.files?.[0]
        event.target.value = ""
        if (!file) return
        try {
          const parsed = parseSketch(JSON.parse(await file.text()))
          if (!parsed.sketch) { setProblem(parsed.errors.join(" ")); return }
          patch(parsed.sketch)
          setStep(STEPS.length - 1)
          if (parsed.errors.length) setProblem(parsed.errors.join(" "))
          else setStatus("JSON загружен.")
        } catch { setProblem("Файл не похож на JSON.") }
      }} />
    </div>
  )
}

function FormStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-2">
        {([
          ["niche", "Прямая распашная", "Одна плоскость между стенами: дверь и до двух глухих."],
          ["L", "Г-образная распашная", "Дверь у угла и глухой возврат."],
          ["U", "П-образная", "Фронт и две боковые глухие, сзади стена."],
          ["trapezoid", "Трапеция", "Две боковые глухие и фронт, углы 135°."],
          ["slide_line", "Раздвижная в линию", "Одна глухая и одна дверь."],
          ["corner_slide", "Раздвижная Г-образная", "Одна или две створки. Глухая у стены, створка к углу."],
          ["walkin", "Walk-in", "Одна глухая панель со штангой."],
        ] as const).map(([id, title, hint]) => (
          <button key={id} type="button" aria-pressed={sketch.layout === id} onClick={() => onChange(applyLayout(sketch, id))} className={`flex gap-3 rounded-xl border px-4 py-3 text-left ${sketch.layout === id ? "border-[#1e4f5f] bg-[#eef5f4]" : "border-border bg-white"}`}>
            <FormIcon id={id} />
            <span>
              <span className="block font-medium">{title}</span>
              <span className="mt-1 block text-sm text-[#6d665c]">{hint}</span>
            </span>
          </button>
        ))}
      </div>
      {sketch.layout === "L" && (
        <Field label="Возврат">
          <Toggle value={sketch.return_side ?? "left"} options={[["left", "Слева"], ["right", "Справа"]]} onChange={(return_side) => onChange(mirrorReturn(sketch, return_side as Side))} />
        </Field>
      )}
      {sketch.layout === "slide_line" && sketch.slide && (
        <Field label="Дверь">
          <Toggle value={sketch.slide.fixed_side === "right" ? "left" : "right"} options={[["left", "Слева"], ["right", "Справа"]]} onChange={(door) => onChange(setDoorSide(sketch, door as Side))} />
        </Field>
      )}
      <div>
        <p className="mb-2 text-sm font-medium">Примеры из ТЗ</p>
        <div className="flex flex-wrap gap-2">
          {examples.map((example) => (
            <Button key={example.id} type="button" variant="outline" className="h-8 bg-white" onClick={() => onChange(structuredClone(example.sketch))}>{example.title}</Button>
          ))}
        </div>
      </div>
    </div>
  )
}

function glassLabel(sketch: Sketch, index: number): string {
  const panels = sketch.front.panels
  const panel = panels[index]
  if (!panel) return "Стекло, мм"
  if (panel.kind === "door") return "Дверь, мм"
  const fixedCount = panels.filter((item) => item.kind === "fixed").length
  if (fixedCount <= 1) {
    if (sketch.layout === "niche" || sketch.layout === "U" || sketch.layout === "trapezoid") {
      return panels[0]?.kind === "fixed" ? "Глухая слева, мм" : "Глухая справа, мм"
    }
    if (sketch.layout === "L") return "Глухая фронт, мм"
    return "Глухая, мм"
  }
  return index === 0 ? "Глухая слева, мм" : "Глухая справа, мм"
}

function SizeStep({ sketch, onChange, onEditing }: { sketch: Sketch; onChange: (next: Sketch) => void; onEditing: (on: boolean) => void }) {
  const overlap = sketch.slide?.overlap_mm ?? slideCfg.overlap_mm
  const corner = sketch.layout === "corner_slide" ? cornerGlasses(sketch) : null
  const setCornerSide = (side: "front" | "return", patch: { fixed?: number; door?: number }) => {
    const glass = cornerGlasses(sketch)
    const next = { ...sketch.corner }
    if (side === "front") {
      next.frontFixed = patch.fixed ?? glass.frontFixed
      next.frontDoor = patch.door ?? glass.frontDoor ?? undefined
    } else {
      next.sideFixed = patch.fixed ?? glass.sideFixed
      next.sideDoor = patch.door ?? glass.sideDoor ?? undefined
    }
    onChange({ ...sketch, corner: next })
  }
  const setClosedSpan = (width: number) => {
    const next = { ...sketch.corner }
    if (corner?.doorSide === "return") {
      delete next.frontDoor
      next.frontFixed = width
      onChange({ ...sketch, corner: next, front: { ...sketch.front, panels: [{ kind: "fixed", width }] } })
      return
    }
    delete next.sideDoor
    next.sideFixed = width
    onChange({ ...sketch, corner: next, return: { panels: [{ kind: "fixed", width }], wall_far: true } })
  }
  return (
    <div className="grid gap-4">
      <MmField label="Высота стекла, мм" value={sketch.height} onEditing={onEditing} onChange={(height) => onChange({ ...sketch, height })} />
      {corner ? (
        <>
          {corner.frontDoor == null ? (
            <MmField label="Глухая фронт, мм" value={corner.frontFixed} onEditing={onEditing} onChange={setClosedSpan} />
          ) : (
            <>
              <MmField label="Глухая фронт, мм" value={corner.frontFixed} onEditing={onEditing} onChange={(fixed) => setCornerSide("front", { fixed })} />
              <MmField label="Дверь фронт, мм" value={corner.frontDoor} onEditing={onEditing} onChange={(door) => setCornerSide("front", { door })} />
            </>
          )}
          {corner.sideDoor == null ? (
            <MmField label="Глухая бок, мм" value={corner.sideFixed} onEditing={onEditing} onChange={setClosedSpan} />
          ) : (
            <>
              <MmField label="Глухая бок, мм" value={corner.sideFixed} onEditing={onEditing} onChange={(fixed) => setCornerSide("return", { fixed })} />
              <MmField label="Дверь бок, мм" value={corner.sideDoor} onEditing={onEditing} onChange={(door) => setCornerSide("return", { door })} />
            </>
          )}
          <p className="text-sm text-[#3f3a34]">Для справки: фронт {Math.round(corner.frontSpan)} мм, бок {Math.round(corner.sideSpan)} мм.</p>
        </>
      ) : sketch.layout === "slide_line" && sketch.slide ? (
        <>
          <MmField label="Глухая, мм" value={sketch.front.panels[0]?.width ?? 0} onEditing={onEditing} onChange={(width) => onChange(setPanel(sketch, 0, { kind: "fixed", width }))} />
          <MmField label="Дверь, мм" value={(sketch.slide.opening ?? 0) + overlap} onEditing={onEditing} onChange={(width) => onChange({ ...sketch, slide: { ...sketch.slide!, opening: Math.max(1, width - overlap) } })} />
          <p className="text-sm text-[#3f3a34]">Для справки: фронт {slidingOverall(sketch) ?? "—"} мм.</p>
        </>
      ) : (
        <>
          {sketch.front.panels.map((panel, index) => (
            <MmField key={`${panel.kind}-${index}`} label={glassLabel(sketch, index)} value={panel.width} onEditing={onEditing} onChange={(width) => onChange(setPanel(sketch, index, { ...panel, width }))} />
          ))}
          {sketch.layout === "L" && (
            <MmField label="Глухая бок, мм" value={sketch.return?.panels[0]?.width ?? 0} onEditing={onEditing} onChange={(width) => onChange({ ...sketch, return: { panels: [{ kind: "fixed", width }], wall_far: true } })} />
          )}
          {sketch.layout === "U" && (
            <>
              <MmField label="Глухая слева, бок, мм" value={sketch.return?.panels[0]?.width ?? 0} onEditing={onEditing} onChange={(width) => onChange({ ...sketch, return: { panels: [{ kind: "fixed", width }], wall_far: true } })} />
              <MmField label="Глухая справа, бок, мм" value={sketch.right?.panels[0]?.width ?? 0} onEditing={onEditing} onChange={(width) => onChange({ ...sketch, right: { panels: [{ kind: "fixed", width }] } })} />
            </>
          )}
          {sketch.layout === "trapezoid" && (
            <>
              <MmField label="Глухая слева, вдоль стены, мм" value={sketch.trapezoid?.leftAlong ?? 0} onEditing={onEditing} onChange={(leftAlong) => onChange({ ...sketch, trapezoid: { leftAlong, rightAlong: sketch.trapezoid?.rightAlong ?? leftAlong } })} />
              <MmField label="Глухая справа, вдоль стены, мм" value={sketch.trapezoid?.rightAlong ?? 0} onEditing={onEditing} onChange={(rightAlong) => onChange({ ...sketch, trapezoid: { leftAlong: sketch.trapezoid?.leftAlong ?? rightAlong, rightAlong } })} />
              <p className="text-sm text-[#3f3a34]">Для справки: глубина слева {Math.round(sideDepth(sketch.trapezoid?.leftAlong ?? 0))} мм, справа {Math.round(sideDepth(sketch.trapezoid?.rightAlong ?? 0))} мм.</p>
            </>
          )}
          {sketch.layout === "walkin" && (
            <MmField label="Глубина зоны, D штанги, мм" value={sketch.bar?.wall_distance ?? 0} onEditing={onEditing} onChange={(wall_distance) => onChange({ ...sketch, bar: { ...sketch.bar, mode: sketch.bar?.mode ?? "wall_90", wall_distance } })} />
          )}
          {sketch.layout !== "walkin" && <p className="text-sm text-[#3f3a34]">Для справки: фронт {frontTotal(sketch)} мм.</p>}
        </>
      )}
    </div>
  )
}

function PanelsStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void; onEditing: (on: boolean) => void }) {
  if (sketch.layout === "walkin") {
    return (
      <div className="space-y-3">
        <Field label="Стена у кромки">
          <Toggle value={sketch.front.wall_left === false ? "right" : "left"} options={[["left", "Слева"], ["right", "Справа"]]} onChange={(side) => onChange({
            ...sketch,
            front: { ...sketch.front, wall_left: side === "left", wall_right: side === "right", wall_fixing: sketch.front.wall_fixing ?? "profile" },
          })} />
        </Field>
        <Field label="Крепление">
          <Toggle value={sketch.front.wall_fixing ?? "profile"} options={[["profile", "Профиль"], ["clips", "Клипсы"]]} onChange={(wall_fixing) => onChange({ ...sketch, front: { ...sketch.front, wall_fixing: wall_fixing as "profile" | "clips" } })} />
        </Field>
      </div>
    )
  }
  if (sketch.layout === "slide_line" && sketch.slide) {
    return (
      <div className="space-y-3">
        <Field label="Дверь">
          <Toggle value={sketch.slide.fixed_side === "right" ? "left" : "right"} options={[["left", "Слева"], ["right", "Справа"]]} onChange={(door) => onChange(setDoorSide(sketch, door as Side))} />
        </Field>
        <p className="text-sm text-[#3f3a34]">Ширину глухой и двери вводите на следующем шаге.</p>
      </div>
    )
  }
  if (sketch.layout === "corner_slide") {
    const doors = sketch.corner?.doors === 1 ? "1" : "2"
    const side = sketch.corner?.doorSide === "return" ? "return" : "front"
    return (
      <div className="space-y-3">
        <Field label="Двери">
          <Toggle value={doors} options={[["2", "Две двери"], ["1", "Одна дверь"]]} onChange={(next) => onChange(setCornerDoors(sketch, next === "1" ? 1 : 2))} />
        </Field>
        {doors === "1" && (
          <Field label="Дверь">
            <Toggle value={side} options={[["return", "Слева"], ["front", "Справа"]]} onChange={(next) => onChange(setCornerDoors(sketch, 1, next as "front" | "return"))} />
          </Field>
        )}
        <p className="text-sm text-[#3f3a34]">{doors === "1" ? "Слева — бок, справа — фронт. На выбранной стороне глухое и створка, на другой только глухое." : "На каждой стороне своя глухая и своя створка."} Ширину каждого стекла вводите на следующем шаге.</p>
      </div>
    )
  }
  if (sketch.layout === "niche") {
    const scheme = nicheScheme(sketch)
    return (
      <div className="space-y-3">
        <Field label="Схема">
          <Toggle value={scheme} options={[
            ["door", "Только дверь"],
            ["door-fixed", "Дверь слева, глухое справа"],
            ["fixed-door", "Глухое слева, дверь справа"],
            ["fixed-door-fixed", "Глухое, дверь, глухое"],
          ]} onChange={(next) => onChange(applyNicheScheme(sketch, next as typeof scheme))} />
        </Field>
        <p className="text-sm text-[#3f3a34]">Дверь {sketch.front.panels.find((panel) => panel.kind === "door")?.width ?? 0} мм. На дверь ничего не крепится.</p>
      </div>
    )
  }
  if (sketch.layout === "U") {
    const scheme = uScheme(sketch)
    return (
      <div className="space-y-3">
        <Field label="Дверь во фронте">
          <Toggle value={scheme} options={[
            ["center", "По центру, между глухими"],
            ["left", "У левого угла"],
            ["right", "У правого угла"],
            ["full", "На весь фронт"],
          ]} onChange={(next) => onChange(applyUScheme(sketch, next as typeof scheme))} />
        </Field>
        <p className="text-sm text-[#3f3a34]">Боковые всегда глухие. Дверь {sketch.front.panels.find((panel) => panel.kind === "door")?.width ?? 0} мм.</p>
      </div>
    )
  }
  if (sketch.layout === "trapezoid") {
    const scheme = trapScheme(sketch)
    return (
      <div className="space-y-3">
        <Field label="Дверь на фронте">
          <Toggle value={scheme} options={[
            ["full", "На весь фронт"],
            ["door-fixed", "Дверь слева, к боковой 135°"],
            ["fixed-door", "Дверь справа, к боковой 135°"],
          ]} onChange={(next) => onChange(applyTrapScheme(sketch, next as typeof scheme))} />
        </Field>
      </div>
    )
  }
  const scheme = doorScheme(sketch)
  const fixed = sketch.front.panels.find((panel) => panel.kind === "fixed")?.width ?? 0
  const door = sketch.front.panels.find((panel) => panel.kind === "door")?.width ?? frontTotal(sketch)
  return (
    <div className="space-y-3">
      <Field label="Схема">
        <Toggle value={scheme} options={[
          ["corner", "Дверь у угла, глухое к стене"],
          ["wall", "Глухое у угла, дверь к стене"],
          ["full", "Дверь на всём фронте"],
        ]} onChange={(next) => onChange(applyDoorScheme(sketch, next as "corner" | "wall" | "full"))} />
      </Field>
      <p className="text-sm text-[#3f3a34]">Возврат всегда глухой. Ширину двери{scheme === "full" ? "" : `, глухой ${fixed} мм`} и возврата вводите на следующем шаге. Сейчас дверь {door} мм, фронт {frontTotal(sketch)} мм.</p>
    </div>
  )
}

function OpeningStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  if (sketch.layout === "walkin") return <p className="text-sm">У открытой панели нет двери. Этот шаг пропускается.</p>
  if (sketch.layout === "corner_slide") {
    if (sketch.corner?.doors === 1) {
      const where = sketch.corner.doorSide === "return" ? "слева" : "справа"
      return <p className="text-sm text-[#3f3a34]">Одна дверь {where}. Она едет к своей глухой. На другой стороне только глухое.</p>
    }
    return <p className="text-sm text-[#3f3a34]">Две двери стоят у угла и едут в противоположные стороны, каждая к своей глухой.</p>
  }
  if (sketch.layout === "slide_line" && sketch.slide) {
    const door = sketch.slide.fixed_side === "right" ? "слева" : "справа"
    const way = sketch.slide.fixed_side === "right" ? "вправо" : "влево"
    return <p className="text-sm text-[#3f3a34]">Дверь {door} и едет {way}, на глухую. Нахлёст только с этой стороны.</p>
  }
  if (sketch.layout === "niche" || sketch.layout === "U" || sketch.layout === "trapezoid") {
    const swing = sketch.front.panels.find((panel) => panel.kind === "door")?.swing
    if (!swing) return <p className="text-sm">Сначала отметьте дверь.</p>
    const note = sketch.layout === "trapezoid"
      ? "135° — петля на боковую глухую. 180° — на глухое фронта."
      : sketch.layout === "U"
        ? "90° — петля на боковую. 180° — на глухое фронта."
        : "К стене, если петельная кромка у стены. 180° стекло–стекло, если рядом глухое."
    return (
      <div className="space-y-3">
        <Field label="Петли на двери">
          <Toggle value={swing.hinge_edge} options={[["left", "Слева"], ["right", "Справа"]]} onChange={(hinge_edge) => onChange(setHingeSide(sketch, hinge_edge as Side))} />
        </Field>
        <p className="text-sm text-[#3f3a34]">Сейчас {swing.angle}°. {note} Ручка на противоположном краю, внутри стекла.</p>
        <Field label="Открывание">
          <Toggle value={swing.direction} options={[["out", "Наружу"], ["in", "Внутрь"]]} onChange={(direction) => {
            const panels = sketch.front.panels.map((panel) => panel.kind === "door" && panel.swing ? { ...panel, swing: { ...panel.swing, direction: direction as "out" | "in" } } : panel)
            onChange({ ...sketch, front: { ...sketch.front, panels } })
          }} />
        </Field>
      </div>
    )
  }
  const index = sketch.front.panels.findIndex((panel) => panel.kind === "door")
  const door = sketch.front.panels[index]
  if (!door?.swing) return <p className="text-sm">Сначала отметьте дверь.</p>
  const swing = door.swing
  const setSwing = (patch: Partial<typeof swing>) => {
    const panels = sketch.front.panels.map((panel, i) => i === index ? { ...panel, swing: { ...swing, ...patch } } : panel)
    onChange({ ...sketch, front: { ...sketch.front, panels } })
  }
  return (
    <div className="space-y-3">
      <Field label="Петли на двери">
        <Toggle value={swing.hinge_edge} options={[["left", "Слева"], ["right", "Справа"]]} onChange={(hinge_edge) => setSwing({ hinge_edge: hinge_edge as Side })} />
      </Field>
      <p className="text-sm text-[#3f3a34]">Петли встают на эту сторону двери. Ручка — на противоположном краю, внутри стекла.</p>
      <Field label="Открывание">
        <Toggle value={swing.direction} options={[["out", "Наружу"], ["in", "Внутрь"]]} onChange={(direction) => setSwing({ direction: direction as "out" | "in" })} />
      </Field>
    </div>
  )
}

function HardwareStep({ sketch, onChange, onEditing }: { sketch: Sketch; onChange: (next: Sketch) => void; onEditing: (on: boolean) => void }) {
  const door = sketch.front.panels.find((panel) => panel.kind === "door")
  const auto = door ? autoHingeCount(door.width, sketch.height) : 2
  const manual = sketch.hinges_count !== "auto" && sketch.hinges_count != null
  return (
    <div className="space-y-4">
      <Field label="Цвет фурнитуры">
        <Toggle value={sketch.hardware.color} options={hardwareColors.map((item) => [item.id, item.label])} onChange={(color) => onChange({ ...sketch, hardware: { color } })} />
      </Field>
      {(sketch.layout === "L" || sketch.layout === "niche" || sketch.layout === "U" || sketch.layout === "trapezoid") && (
        <Field label={manual ? `Число петель: ${sketch.hinges_count}. Авто сейчас ${auto}` : `Число петель: авто ${auto}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Input className="h-10 w-24" inputMode="numeric" value={manual ? sketch.hinges_count : auto} onFocus={(event) => { onEditing(true); event.currentTarget.select() }} onBlur={() => onEditing(false)} onChange={(event) => {
              const value = parseMillimetres(event.target.value)
              if (value != null && value >= 2) onChange({ ...sketch, hinges_count: value })
            }} />
            <Button type="button" variant="outline" className="h-10 bg-white" onClick={() => onChange({ ...sketch, hinges_count: "auto" })}>Авто ({auto})</Button>
          </div>
          {manual && auto !== sketch.hinges_count && <p className="text-xs text-[#6d665c]">Авто теперь {auto}. Сбросить к авто?</p>}
        </Field>
      )}
      {sketch.layout !== "slide_line" && (
        <Field label="Штанга">
          <Toggle
            value={sketch.bar?.mode ?? "none"}
            options={barOptions(sketch)}
            onChange={(mode) => {
              const braced = mode === "wall_90" || mode === "wall_45"
              const distance = sketch.layout === "niche" && braced
                ? (sketch.bar?.wall_distance && sketch.bar.wall_distance > 0 ? sketch.bar.wall_distance : 900)
                : sketch.bar?.wall_distance
              onChange({ ...sketch, bar: { ...sketch.bar, mode: mode as BarMode, wall_distance: distance } })
            }}
          />
        </Field>
      )}
      {sketch.layout === "niche" && (sketch.bar?.mode === "wall_90" || sketch.bar?.mode === "wall_45") && (
        <MmField label="Глубина до задней стены, мм" value={sketch.bar?.wall_distance ?? 900} onEditing={onEditing} onChange={(wall_distance) => onChange({ ...sketch, bar: { ...sketch.bar, mode: sketch.bar?.mode ?? "wall_90", wall_distance } })} />
      )}
      {sketch.layout === "walkin" && (sketch.bar?.mode === "wall_90" || sketch.bar?.mode === "wall_45" || sketch.bar?.mode === "along_180" || sketch.bar?.mode === "stabilizer") && (
        <MmField label="Вылет до стены, мм" value={sketch.bar?.wall_distance ?? 400} onEditing={onEditing} onChange={(wall_distance) => onChange({ ...sketch, bar: { ...sketch.bar, mode: sketch.bar?.mode ?? "wall_90", wall_distance } })} />
      )}
      {sketch.layout === "slide_line" && sketch.slide && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sketch.slide.bottom_u_profile !== false} onChange={(event) => onChange({ ...sketch, slide: { ...sketch.slide!, bottom_u_profile: event.target.checked } })} />
          Нижний П-профиль
        </label>
      )}
      {sketch.layout === "corner_slide" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sketch.corner?.bottom_u_profile !== false} onChange={(event) => onChange({ ...sketch, corner: { ...sketch.corner, bottom_u_profile: event.target.checked } })} />
          {sketch.corner?.doors === 1 ? "Нижний П-профиль на стороне двери" : "Нижний П-профиль на обеих сторонах"}
        </label>
      )}
    </div>
  )
}

function HandleStep({ sketch, onChange, onEditing }: { sketch: Sketch; onChange: (next: Sketch) => void; onEditing: (on: boolean) => void }) {
  const choices = glassChoices(sketch)
  const items = handlesOf(sketch)
  const commit = (handles: HandleSpec[]) => onChange({ ...sketch, handles, handle: undefined, towelRail: undefined })
  const patchAt = (index: number, patch: Partial<HandleSpec>) => commit(items.map((item, i) => i === index ? { ...item, ...patch } : item))
  return (
    <div className="space-y-4">
      {items.length === 0 && <p className="text-sm text-[#6d665c]">Ручек нет. Добавьте кнопку или планку.</p>}
      {items.map((handle, index) => {
        const onSwingDoor = sketch.layout === "L" && choices.find((choice) => choice.id === handle.target)?.kind === "door"
        const length = handle.length ?? handleLimits.defaultLength
        const edge = swingBarOffset(handle, !(onSwingDoor && handle.type === "horizontal"))
        const height = typeof handle.center_height === "number" ? handle.center_height : (onSwingDoor ? handleLimits.centerHeight : slideHandle.heightMm)
        const autoEdge = onSwingDoor && handle.type === "horizontal" && !handle.edge_manual
        const bar = handle.type === "horizontal" || handle.type === "vertical"
        return (
          <div key={`${handle.target}-${index}`} className="space-y-3 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Ручка {index + 1}</p>
              <Button type="button" variant="outline" className="h-8 bg-white" onClick={() => commit(items.filter((_, i) => i !== index))}>Удалить</Button>
            </div>
            <Field label="Стекло">
              <select className="h-10 w-full rounded-md border border-border bg-white px-2 text-sm" value={handle.target} onChange={(event) => patchAt(index, { target: event.target.value })}>
                {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
              </select>
            </Field>
            <Field label="Тип">
              <Toggle value={handle.type} options={[["knob", "Кнопка"], ["horizontal", "Горизонтальная планка"], ["vertical", "Вертикальная планка"]]} onChange={(type) => patchAt(index, { type: type as HandleType, length })} />
            </Field>
            {bar && (
              <Field label={`Длина, ${handleLimits.min}–${handleLimits.max} мм`}>
                <Slider min={handleLimits.min} max={handleLimits.max} step={10} value={[length]} onValueChange={(value) => patchAt(index, { length: Array.isArray(value) ? value[0] : value })} />
                <MmField label="Длина, мм" value={length} onEditing={onEditing} onChange={(next) => patchAt(index, { length: next })} />
              </Field>
            )}
            <MmField label="От края стекла, мм" value={edge} onEditing={onEditing} onChange={(edge_offset) => patchAt(index, { edge_offset, edge_manual: true })} />
            {autoEdge && <p className="text-sm text-[#6d665c]">Край планки в {handleLimits.edgeOffset} мм от притвора. Отступ пересчитается, если изменить длину.</p>}
            <MmField label="Высота от пола до середины, мм" value={height} onEditing={onEditing} onChange={(center_height) => patchAt(index, { center_height })} />
            {bar && (
              <Field label="Модель, необязательно">
                <Input className="h-10" value={handle.model ?? ""} placeholder="R 620" onChange={(event) => patchAt(index, { model: event.target.value })} />
              </Field>
            )}
          </div>
        )
      })}
      <Button type="button" variant="outline" className="h-10 bg-white" onClick={() => commit([...items, blankHandle(sketch)])}>+ добавить ручку</Button>
      <p className="text-sm text-[#6d665c]">Для планки отсчёт идёт по центру. У раздвижной край — ведущий, напротив нахлёста. У распашной — край притвора, у глухого — край у стены.</p>
    </div>
  )
}

function GlassStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  return (
    <div className="space-y-4">
      <Field label="Толщина">
        <Toggle value={String(sketch.glass.thickness)} options={glassThicknesses.map((item) => [String(item), `${item} мм`])} onChange={(thickness) => onChange({ ...sketch, glass: { ...sketch.glass, thickness: Number(thickness) } })} />
      </Field>
      <Field label="Вид">
        <Toggle value={sketch.glass.type} options={glassTypes.map((item) => [item.id, item.label])} onChange={(type) => onChange({ ...sketch, glass: { ...sketch.glass, type } })} />
      </Field>
    </div>
  )
}

function FormIcon({ id }: { id: Layout }) {
  const stroke = "#1e4f5f"
  const common = { fill: "none", stroke, strokeWidth: 1.4 }
  return (
    <svg viewBox="0 0 36 28" className="mt-0.5 h-8 w-10 shrink-0" aria-hidden="true">
      {id === "niche" && <path {...common} d="M4 4v20M8 6v16h12v-16M32 4v20" />}
      {id === "L" && <path {...common} d="M6 4v20h16M6 6h8v14" />}
      {id === "U" && <path {...common} d="M6 4v16h24V4M10 8v8h16V8" />}
      {id === "trapezoid" && <path {...common} d="M4 22l8-14h12l8 14M14 22V10h8v12" />}
      {id === "slide_line" && <path {...common} d="M4 6h28M6 10v12h10V10M16 10v12h12V10M8 16h6M20 16h6" />}
      {id === "corner_slide" && <path {...common} d="M6 4v18h20M6 8h8v10M18 8h6v10M8 22h8" />}
      {id === "walkin" && <path {...common} d="M8 4v20h14M8 8h10" />}
    </svg>
  )
}

const barChoices: [string, string][] = [
  ["none", "Нет"],
  ["along_180", "Штанга во всю длину"],
  ["wall_90", "Штанга 90°"],
  ["wall_45", "Штанга 45°"],
  ["stabilizer", "Стабилизатор"],
]

function barOptions(sketch: Sketch): [string, string][] {
  if (sketch.layout === "slide_line") return []
  if (sketch.layout === "niche" && !sketch.front.panels.some((panel) => panel.kind === "fixed")) return [["none", "Нет"]]
  return barChoices
}

function applyLayout(prev: Sketch, layout: Layout): Sketch {
  const sample = examples.find((item) => item.sketch.layout === layout)?.sketch
  if (!sample) return prev
  const next = structuredClone(sample)
  next.hardware = prev.hardware
  next.glass = prev.glass
  return next
}

function mirrorReturn(sketch: Sketch, side: Side): Sketch {
  const next = structuredClone(sketch)
  next.return_side = side
  if (side === "right" && next.front.panels[0]?.kind === "door") next.front.panels.reverse()
  if (side === "left" && next.front.panels.at(-1)?.kind === "door" && next.front.panels[0]?.kind !== "door") next.front.panels.reverse()
  const door = next.front.panels.find((panel) => panel.kind === "door")
  if (door?.swing) door.swing.hinge_edge = side === "left" ? "left" : "right"
  return next
}

function setCornerDoors(sketch: Sketch, doors: 1 | 2, doorSide?: "front" | "return"): Sketch {
  const next: Sketch = {
    ...sketch,
    corner: {
      ...sketch.corner,
      doors,
      doorSide: doors === 1 ? (doorSide ?? sketch.corner?.doorSide ?? "front") : sketch.corner?.doorSide,
    },
  }
  if (next.handles) {
    const ids = new Set(glassChoices(next).map((choice) => choice.id))
    next.handles = next.handles.filter((handle) => ids.has(handle.target))
  }
  return next
}

function setDoorSide(sketch: Sketch, door: Side): Sketch {
  const fixed_side: Side = door === "left" ? "right" : "left"
  const width = sketch.front.panels.find((panel) => panel.kind === "fixed")?.width ?? 600
  return {
    ...sketch,
    front: { ...sketch.front, panels: [{ kind: "fixed", width }] },
    slide: { ...sketch.slide!, moving_count: 1, fixed_side, direction: door === "left" ? "right" : "left" },
  }
}

function setPanel(sketch: Sketch, index: number, panel: Panel): Sketch {
  const panels = sketch.front.panels.map((item, i) => (i === index ? panel : item))
  return { ...sketch, front: { ...sketch.front, panels } }
}

function downloadJson(sketch: Sketch) {
  const blob = new Blob([JSON.stringify(sketch, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `${viewName(sketch)}.json`
  link.click()
  URL.revokeObjectURL(url)
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>
}

function Toggle({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([id, label]) => (
        <Button key={id} type="button" variant={value === id ? "default" : "outline"} className={`h-9 ${value === id ? "" : "bg-white"}`} aria-pressed={value === id} onClick={() => onChange(id)}>{label}</Button>
      ))}
    </div>
  )
}

function MmField({ label, value, onChange, onEditing }: { label: string; value: number; onChange: (value: number) => void; onEditing?: (on: boolean) => void }) {
  const [text, setText] = useState(String(value))
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setText(String(value))
  }, [value, focused])
  return (
    <Field label={label}>
      <div className="relative">
        <Input
          className="h-10 pr-12"
          inputMode="numeric"
          value={text}
          onFocus={(event) => {
            setFocused(true)
            onEditing?.(true)
            event.currentTarget.select()
          }}
          onBlur={() => {
            setFocused(false)
            onEditing?.(false)
            const parsed = parseMillimetres(text)
            if (parsed == null) {
              setText(String(value))
              return
            }
            onChange(parsed)
            setText(String(parsed))
          }}
          onChange={(event) => {
            const digits = event.target.value.replace(/[^\d]/g, "")
            const parsed = parseMillimetres(digits)
            if (parsed == null) {
              setText("")
              return
            }
            const shown = String(parsed)
            setText(shown)
            onChange(parsed)
          }}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-[#6d665c]">мм</span>
      </div>
    </Field>
  )
}

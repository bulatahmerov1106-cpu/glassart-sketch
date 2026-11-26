"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { cornerSlide, glassThicknesses, glassTypes, hardwareColors, handleLimits, slide as slideCfg, slideHandle } from "@/config"
import { exampleById, examples } from "@/domain/examples"
import { viewName } from "@/domain/filename"
import { autoHingeCount } from "@/domain/hinges"
import { parseSketch } from "@/domain/parse"
import { cornerSideGlass, slidingGlassWidth, slidingOverall, swingBarOffset } from "@/domain/resolve"
import { STEPS } from "@/domain/steps"
import type { BarMode, HandleType, Layout, Panel, Side, Sketch } from "@/domain/types"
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
        loaded.handle = { type: "vertical", length: 620, model: "R 620", edge_offset: 60, center_height: 1000 }
        loaded.towelRail = {
          on: true,
          place: "fixed",
          orientation: "horizontal",
          length: 470,
          model: "W Paterno 470",
          edge_offset: 300,
          center_height: 1200,
        }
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
              {step === 1 && <SizeStep sketch={sketch} onChange={patch} />}
              {step === 2 && <PanelsStep sketch={sketch} onChange={patch} />}
              {step === 3 && <OpeningStep sketch={sketch} onChange={patch} />}
              {step === 4 && <HardwareStep sketch={sketch} onChange={patch} />}
              {step === 5 && <HandleStep sketch={sketch} onChange={patch} />}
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
              {issues.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {issues.map((issue) => <li key={issue.message}>{issue.code}: {issue.message}</li>)}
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
          ["L", "Г-образная распашная", "Дверь у угла и глухой возврат."],
          ["slide_line", "Раздвижная в линию", "Одна глухая и одна дверь, нахлёст с одной стороны."],
          ["corner_slide", "Угловая раздвижная", "На каждой стороне глухая у стены и дверь у угла. Двери сходятся в углу."],
          ["walkin", "Walk-in", "Одна глухая панель со штангой."],
        ] as const).map(([id, title, hint]) => (
          <button key={id} type="button" aria-pressed={sketch.layout === id} onClick={() => onChange(applyLayout(sketch, id))} className={`rounded-xl border px-4 py-3 text-left ${sketch.layout === id ? "border-[#1e4f5f] bg-[#eef5f4]" : "border-border bg-white"}`}>
            <span className="block font-medium">{title}</span>
            <span className="mt-1 block text-sm text-[#6d665c]">{hint}</span>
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

function SizeStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  return (
    <div className="grid gap-4">
      <MmField label="Высота стекла" value={sketch.height} onChange={(height) => onChange({ ...sketch, height })} />
      {sketch.layout === "L" && (
        <>
          <MmField label="Длина фронта" value={sketch.front.panels.reduce((s, p) => s + p.width, 0)} onChange={(total) => onChange(scaleFront(sketch, total))} />
          <MmField label="Глубина возврата" value={sketch.return?.panels[0]?.width ?? 0} onChange={(width) => onChange({ ...sketch, return: { panels: [{ kind: "fixed", width }], wall_far: true } })} />
        </>
      )}
      {sketch.layout === "walkin" && (
        <>
          <MmField label="Ширина глухой" value={sketch.front.panels[0]?.width ?? 0} onChange={(width) => onChange({ ...sketch, front: { ...sketch.front, panels: [{ kind: "fixed", width }] } })} />
          <MmField label="Глубина зоны, D штанги" value={sketch.bar?.wall_distance ?? 0} onChange={(wall_distance) => onChange({ ...sketch, bar: { ...sketch.bar, mode: sketch.bar?.mode ?? "wall_90", wall_distance } })} />
        </>
      )}
      {sketch.layout === "slide_line" && sketch.slide && (
        <>
          <MmField label="Глухая" value={sketch.front.panels[0]?.width ?? 0} onChange={(width) => onChange(setPanel(sketch, 0, { kind: "fixed", width }))} />
          <MmField label="Проём, световой проход" value={sketch.slide.opening} onChange={(opening) => onChange({ ...sketch, slide: { ...sketch.slide!, opening } })} />
          <p className="text-sm text-[#3f3a34]">Стекло двери = проём + нахлёст = {slidingGlassWidth(sketch) ?? "—"} мм. Габарит {slidingOverall(sketch) ?? "—"} мм. Нахлёст {sketch.slide.overlap_mm ?? slideCfg.overlap_mm} мм с одной стороны, на лист не выносится.</p>
        </>
      )}
      {sketch.layout === "corner_slide" && (
        <>
          <MmField label="Фронт A, по стеклу" value={sketch.front.panels[0]?.width ?? 0} onChange={(width) => onChange({ ...sketch, front: { ...sketch.front, panels: [{ kind: "fixed", width }] } })} />
          <MmField label="Бок B, по стеклу" value={sketch.return?.panels[0]?.width ?? 0} onChange={(width) => onChange({ ...sketch, return: { panels: [{ kind: "fixed", width }], wall_far: true } })} />
          <p className="text-sm text-[#3f3a34]">{cornerHint(sketch)}</p>
        </>
      )}
    </div>
  )
}

function PanelsStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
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
        <p className="text-sm text-[#3f3a34]">Нахлёст из конфига: {sketch.slide.overlap_mm ?? slideCfg.overlap_mm} мм с одной стороны. Ширину стекла двери вводить не нужно.</p>
      </div>
    )
  }
  if (sketch.layout === "corner_slide") {
    return <p className="text-sm text-[#3f3a34]">{cornerHint(sketch)} Нахлёст на лист не выносится. Штанги нет.</p>
  }
  return (
    <div className="space-y-3">
      {sketch.front.panels.map((panel, index) => (
        <div key={index} className="grid gap-2 rounded-lg border border-border p-3">
          <Toggle value={panel.kind} options={[["door", "Распашная"], ["fixed", "Глухая"]]} onChange={(kind) => onChange(setPanel(sketch, index, { ...panel, kind: kind as Panel["kind"], swing: kind === "door" ? panel.swing ?? { hinge_edge: "left", direction: "out", angle: 90 } : undefined }))} />
          <MmField label="Ширина стекла" value={panel.width} onChange={(width) => onChange(setPanel(sketch, index, { ...panel, width }))} />
        </div>
      ))}
    </div>
  )
}

function OpeningStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  if (sketch.layout === "walkin") return <p className="text-sm">У открытой панели нет двери. Этот шаг пропускается.</p>
  if (sketch.layout === "corner_slide") {
    return <p className="text-sm text-[#3f3a34]">Двери стоят у угла и едут в противоположные стороны, каждая к своей глухой.</p>
  }
  if (sketch.layout === "slide_line" && sketch.slide) {
    const door = sketch.slide.fixed_side === "right" ? "слева" : "справа"
    const way = sketch.slide.fixed_side === "right" ? "вправо" : "влево"
    return <p className="text-sm text-[#3f3a34]">Дверь {door} и едет {way}, на глухую. Нахлёст только с этой стороны.</p>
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
      <Field label="Петли">
        <Toggle value={swing.hinge_edge} options={[["left", "Слева"], ["right", "Справа"]]} onChange={(hinge_edge) => setSwing({ hinge_edge: hinge_edge as Side })} />
      </Field>
      <Field label="Открывание">
        <Toggle value={swing.direction} options={[["out", "Наружу"], ["in", "Внутрь"]]} onChange={(direction) => setSwing({ direction: direction as "out" | "in" })} />
      </Field>
    </div>
  )
}

function HardwareStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  const door = sketch.front.panels.find((panel) => panel.kind === "door")
  const auto = door ? autoHingeCount(door.width, sketch.height) : 2
  const manual = sketch.hinges_count !== "auto" && sketch.hinges_count != null
  return (
    <div className="space-y-4">
      <Field label="Цвет фурнитуры">
        <Toggle value={sketch.hardware.color} options={hardwareColors.map((item) => [item.id, item.label])} onChange={(color) => onChange({ ...sketch, hardware: { color } })} />
      </Field>
      {sketch.layout === "L" && (
        <Field label={manual ? `Число петель: ${sketch.hinges_count}. Авто сейчас ${auto}` : `Число петель: авто ${auto}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Input className="h-10 w-24" type="number" min={2} value={manual ? sketch.hinges_count : auto} onChange={(event) => {
              const value = Number(event.target.value)
              if (Number.isFinite(value) && value >= 2) onChange({ ...sketch, hinges_count: value })
            }} />
            <Button type="button" variant="outline" className="h-10 bg-white" onClick={() => onChange({ ...sketch, hinges_count: "auto" })}>Авто ({auto})</Button>
          </div>
          {manual && auto !== sketch.hinges_count && <p className="text-xs text-[#6d665c]">Авто теперь {auto}. Сбросить к авто?</p>}
        </Field>
      )}
      {sketch.layout !== "slide_line" && sketch.layout !== "corner_slide" && (
        <Field label="Штанга">
          <Toggle
            value={sketch.bar?.mode ?? "none"}
            options={sketch.layout === "walkin"
              ? [["wall_90", "90° к стене"], ["wall_45", "45°"]]
              : [["none", "Нет"], ["wall_90", "90°"], ["wall_45", "45°"], ["along_180", "180° вдоль кромки"]]}
            onChange={(mode) => onChange({ ...sketch, bar: { ...sketch.bar, mode: mode as BarMode, wall_distance: sketch.bar?.wall_distance } })}
          />
        </Field>
      )}
      {sketch.layout === "slide_line" && sketch.slide && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sketch.slide.bottom_u_profile !== false} onChange={(event) => onChange({ ...sketch, slide: { ...sketch.slide!, bottom_u_profile: event.target.checked } })} />
          Нижний П-профиль
        </label>
      )}
      {sketch.layout === "corner_slide" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sketch.corner?.bottom_u_profile !== false} onChange={(event) => onChange({ ...sketch, corner: { bottom_u_profile: event.target.checked } })} />
          Нижний П-профиль на обеих сторонах
        </label>
      )}
    </div>
  )
}

function HandleStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  const sliding = sketch.layout === "slide_line" || sketch.layout === "corner_slide"
  const handle = sketch.handle ?? {
    type: sliding ? "knob" as HandleType : "horizontal",
    length: handleLimits.defaultLength,
    edge_offset: sliding ? slideHandle.edgeOffsetMm : handleLimits.edgeOffset,
    center_height: sliding ? slideHandle.heightMm : handleLimits.centerHeight,
  }
  const set = (patch: Partial<NonNullable<Sketch["handle"]>>) => onChange({ ...sketch, handle: { ...handle, ...patch } })
  const length = handle.length ?? handleLimits.defaultLength
  const edge = swingBarOffset({ ...handle, length }, sliding)
  const height = typeof handle.center_height === "number" ? handle.center_height : (sliding ? slideHandle.heightMm : handleLimits.centerHeight)
  const autoEdge = !sliding && handle.type === "horizontal" && !handle.edge_manual
  return (
    <div className="space-y-4">
      <Field label="Тип">
        <Toggle value={handle.type} options={[["knob", "Кнопка"], ["horizontal", "Горизонтальная планка"], ["vertical", "Вертикальная планка"]]} onChange={(type) => set({ type: type as HandleType, length: handle.length ?? handleLimits.defaultLength })} />
      </Field>
      {handle.type !== "knob" && (
        <Field label={`Длина планки, ${handleLimits.min}–${handleLimits.max} мм`}>
          <Slider min={handleLimits.min} max={handleLimits.max} step={10} value={[length]} onValueChange={(value) => set({ length: Array.isArray(value) ? value[0] : value })} />
          <Input className="h-10" type="number" min={handleLimits.min} max={handleLimits.max} value={length} onChange={(event) => set({ length: Number(event.target.value) })} />
        </Field>
      )}
      <MmField label="От края двери, мм" value={edge} onChange={(edge_offset) => set({ edge_offset, edge_manual: true })} />
      {autoEdge && <p className="text-sm text-[#6d665c]">Край планки в {handleLimits.edgeOffset} мм от притвора. Отступ пересчитается, если изменить длину.</p>}
      <MmField label="Высота от пола, мм" value={height} onChange={(center_height) => set({ center_height })} />
      {handle.type !== "knob" && (
        <Field label="Модель, необязательно">
          <Input className="h-10" value={handle.model ?? ""} placeholder="R 620" onChange={(event) => set({ model: event.target.value })} />
        </Field>
      )}
      <p className="text-sm text-[#6d665c]">Для планки отсчёт идёт по центру. У раздвижной край — ведущий, напротив нахлёста. У распашной — край притвора. Модель печатается у ручки.</p>
      {sketch.layout !== "walkin" && <TowelFields sketch={sketch} onChange={onChange} />}
    </div>
  )
}

function TowelFields({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  const rail = sketch.towelRail ?? {
    on: false,
    place: "fixed" as const,
    side: "front" as const,
    orientation: "horizontal" as const,
    length: 470,
    model: "",
    edge_offset: 300,
    center_height: 1200,
  }
  const set = (patch: Partial<NonNullable<Sketch["towelRail"]>>) => onChange({ ...sketch, towelRail: { ...rail, ...patch } })
  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={rail.on} onChange={(event) => set({ on: event.target.checked })} />
        Полотенцесушитель
      </label>
      {rail.on && (
        <>
          <Field label="Где">
            <Toggle value={rail.place} options={[["fixed", "Неподвижное стекло"], ["door", "Дверь"]]} onChange={(place) => set({ place: place as "fixed" | "door" })} />
          </Field>
          {sketch.layout === "corner_slide" && (
            <Field label="Сторона">
              <Toggle value={rail.side ?? "front"} options={[["front", "Фронт"], ["return", "Бок"]]} onChange={(side) => set({ side: side as "front" | "return" })} />
            </Field>
          )}
          <Field label="Положение">
            <Toggle value={rail.orientation} options={[["horizontal", "Горизонтальный"], ["vertical", "Вертикальный"]]} onChange={(orientation) => set({ orientation: orientation as "horizontal" | "vertical" })} />
          </Field>
          <MmField label="Длина" value={rail.length} onChange={(length) => set({ length })} />
          <Field label="Модель, необязательно">
            <Input className="h-10" value={rail.model ?? ""} placeholder="W Paterno 470" onChange={(event) => set({ model: event.target.value })} />
          </Field>
          <MmField label="От края стекла, мм" value={rail.edge_offset} onChange={(edge_offset) => set({ edge_offset })} />
          <MmField label="Высота от пола, мм" value={rail.center_height} onChange={(center_height) => set({ center_height })} />
          <p className="text-sm text-[#6d665c]">Отсчёт до середины. У глухого — от края у стены, у двери — от ведущего края.</p>
        </>
      )}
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

function cornerHint(sketch: Sketch): string {
  const front = cornerSideGlass(sketch.front.panels[0]?.width ?? 0)
  const side = cornerSideGlass(sketch.return?.panels[0]?.width ?? 0)
  return `Глухая = сторона / ${cornerSlide.fixedDivisor}: фронт ${front.fixed} мм, бок ${side.fixed} мм. Дверь = глухая + ${cornerSlide.overlap_mm}: фронт ${front.door} мм, бок ${side.door} мм.`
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

function scaleFront(sketch: Sketch, total: number): Sketch {
  const sum = sketch.front.panels.reduce((s, p) => s + p.width, 0) || 1
  let used = 0
  const panels = sketch.front.panels.map((panel, index) => {
    if (index === sketch.front.panels.length - 1) return { ...panel, width: total - used }
    const width = Math.max(1, Math.round((panel.width / sum) * total))
    used += width
    return { ...panel, width }
  })
  return { ...sketch, front: { ...sketch.front, panels } }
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

function MmField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <Field label={label}>
      <div className="relative">
        <Input className="h-10 pr-12" type="number" value={Number.isFinite(value) ? value : ""} onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(next) }} />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-[#6d665c]">мм</span>
      </div>
    </Field>
  )
}

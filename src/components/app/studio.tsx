"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { finishes, formLabels, glassTints, handleLabels, limits } from "@/config"
import { exampleById, examples } from "@/domain/examples"
import { hingeCount } from "@/domain/hinges"
import { autoPanels, rescalePanels, setPanelWidth } from "@/domain/panels"
import { parseSketch } from "@/domain/parse"
import { STEPS } from "@/domain/text"
import type { Finish, FormId, HandleType, Leaf, Side, Sketch, Swing, Tint } from "@/domain/types"
import { validate } from "@/domain/validate"
import { copyPng, downloadPdf, downloadPng } from "@/draw/export"
import { framesOf } from "@/draw/frames"
import { renderSheet } from "@/draw/svg"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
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
  const errors = useMemo(() => validate(sketch), [sketch])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const id = params.get("example")
    const requested = Number(params.get("step"))
    if (id) {
      const loaded = exampleById(id)
      if (loaded) setSketch(loaded)
    }
    if (requested >= 1 && requested <= STEPS.length) setStep(requested - 1)
  }, [])

  useEffect(() => {
    if (step === STEPS.length - 1 && window.innerWidth < 1024) {
      previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }, [step])

  function patch(next: Sketch) {
    setSketch(next)
    setStatus(null)
    setProblem(null)
  }

  async function run(kind: Busy, action: () => Promise<void>, ok: string) {
    setBusy(kind)
    setProblem(null)
    setStatus(null)
    try {
      await action()
      setStatus(ok)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Не удалось подготовить файл.")
    } finally {
      setBusy(null)
    }
  }

  const filename = fileBase(sketch)

  return (
    <div className="min-h-screen">
      <header className="border-b border-border/80 bg-[#f7f3ec]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-3 px-4 py-5">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[#1e4f5f] uppercase">Гласс Арт</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#1c1915]">Эскиз душевого ограждения</h1>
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
            {STEPS.map((item, index) => {
              const active = index === step
              const done = index < step
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setStep(index)}
                    className={`flex h-9 items-center gap-2 rounded-full border px-3 text-sm whitespace-nowrap ${
                      active
                        ? "border-[#1e4f5f] bg-[#1e4f5f] text-[#f6f3ec]"
                        : done
                          ? "border-[#c9d5d2] bg-[#e7f0ee] text-[#1e4f5f]"
                          : "border-border bg-white text-[#6d665c]"
                    }`}
                  >
                    <span className="font-semibold">{index + 1}</span>
                    {item.title}
                  </button>
                </li>
              )
            })}
          </ol>

          <Card className="shadow-sm">
            <CardHeader>
              <p className="text-xs font-medium tracking-wide text-[#6d665c] uppercase">
                Шаг {step + 1} из {STEPS.length}
              </p>
              <CardTitle className="text-xl">{STEPS[step].title}</CardTitle>
              <p className="text-sm text-[#6d665c]">{STEPS[step].lead}</p>
            </CardHeader>
            <CardContent className="space-y-5">
              {step === 0 && (
                <FormStep
                  form={sketch.form}
                  onForm={(form) => patch(applyForm(sketch, form))}
                  onExample={(id) => {
                    const loaded = exampleById(id)
                    if (loaded) patch(loaded)
                  }}
                />
              )}
              {step === 1 && <SizeStep sketch={sketch} onChange={patch} />}
              {step === 2 && <PanelsStep sketch={sketch} onChange={patch} />}
              {step === 3 && <OpeningStep sketch={sketch} onChange={patch} />}
              {step === 4 && <HardwareStep sketch={sketch} onChange={patch} />}
              {step === 5 && <HandleStep sketch={sketch} onChange={patch} />}
              {step === 6 && <GlassStep sketch={sketch} onChange={patch} />}
              {step === 7 && (
                <PreviewNotes
                  onUpload={() => fileRef.current?.click()}
                  onDownloadJson={() => downloadJson(sketch)}
                />
              )}

              {errors.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {errors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <Button type="button" variant="outline" className="h-10 px-4" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
                  Назад
                </Button>
                {step < STEPS.length - 1 ? (
                  <Button type="button" className="h-10 px-4" disabled={errors.length > 0} onClick={() => setStep((s) => s + 1)}>
                    Далее
                  </Button>
                ) : (
                  <span className="text-sm text-[#6d665c]">Лист справа, на телефоне — ниже</span>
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
            <Button
              type="button"
              data-testid="copy-png"
              className="h-10"
              disabled={busy !== null || errors.length > 0}
              onClick={() => run("copy", () => copyPng(svg), "Картинка скопирована. Вставьте её в смету или договор.")}
            >
              {busy === "copy" ? "Готовим…" : "Скопировать картинку"}
            </Button>
            <Button
              type="button"
              variant="outline"
              data-testid="download-png"
              className="h-10 bg-white"
              disabled={busy !== null || errors.length > 0}
              onClick={() => run("png", () => downloadPng(svg, `${filename}.png`), "PNG сохранён, 300 dpi.")}
            >
              {busy === "png" ? "Готовим…" : "Скачать PNG"}
            </Button>
            <Button
              type="button"
              variant="outline"
              data-testid="download-pdf"
              className="h-10 bg-white"
              disabled={busy !== null || errors.length > 0}
              onClick={() => run("pdf", () => downloadPdf(svg, `${filename}.pdf`), "PDF А4 сохранён.")}
            >
              {busy === "pdf" ? "Готовим…" : "Скачать PDF A4"}
            </Button>
          </div>
          {status && (
            <p role="status" className="text-sm text-[#1e4f5f]">
              {status}
            </p>
          )}
          {problem && (
            <p role="alert" className="text-sm text-red-700">
              {problem}
            </p>
          )}
        </aside>
      </main>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (!file) return
          try {
            const parsed = parseSketch(JSON.parse(await file.text()))
            if (!parsed.sketch) {
              setProblem(parsed.errors.join(" "))
              return
            }
            patch(parsed.sketch)
            setStep(STEPS.length - 1)
            if (parsed.errors.length) setProblem(parsed.errors.join(" "))
            else setStatus("JSON загружен.")
          } catch {
            setProblem("Файл не похож на JSON.")
          }
        }}
      />
    </div>
  )
}

function FormStep({
  form,
  onForm,
  onExample,
}: {
  form: FormId
  onForm: (form: FormId) => void
  onExample: (id: string) => void
}) {
  const forms: FormId[] = ["corner-swing", "inline-sliding", "walk-in"]
  return (
    <div className="space-y-4">
      <div className="grid gap-2">
        {forms.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={form === id}
            onClick={() => onForm(id)}
            className={`rounded-xl border px-4 py-3 text-left ${
              form === id ? "border-[#1e4f5f] bg-[#eef5f4]" : "border-border bg-white"
            }`}
          >
            <span className="block font-medium">{formLabels[id].title}</span>
            <span className="mt-1 block text-sm text-[#6d665c]">{formLabels[id].hint}</span>
          </button>
        ))}
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Примеры</p>
        <div className="flex flex-wrap gap-2">
          {examples.map((example) => (
            <Button key={example.id} type="button" variant="outline" className="h-8 bg-white" onClick={() => onExample(example.id)}>
              {example.title}
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}

function SizeStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  return (
    <div className="grid gap-4">
      <MmField
        label="Ширина проёма"
        value={sketch.widthMm}
        min={limits.widthMm.min}
        max={limits.widthMm.max}
        onChange={(widthMm) =>
          onChange({
            ...sketch,
            widthMm,
            sliding: { ...sketch.sliding, panels: rescalePanels(sketch.sliding.panels, widthMm) },
          })
        }
      />
      {sketch.form === "corner-swing" && (
        <MmField
          label="Глубина проёма"
          value={sketch.depthMm}
          min={limits.depthMm.min}
          max={limits.depthMm.max}
          onChange={(depthMm) => onChange({ ...sketch, depthMm })}
        />
      )}
      <MmField
        label="Высота"
        value={sketch.heightMm}
        min={limits.heightMm.min}
        max={limits.heightMm.max}
        onChange={(heightMm) => onChange({ ...sketch, heightMm })}
      />
    </div>
  )
}

function PanelsStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  if (sketch.form === "walk-in") {
    return <p className="text-sm text-[#3f3a34]">Одна глухая панель на всю ширину {sketch.widthMm} мм. Двери нет.</p>
  }
  if (sketch.form === "corner-swing") {
    return (
      <div className="grid gap-4">
        <RoleRow
          title="Фронтальная сторона"
          role={sketch.corner.front.role}
          onChange={(role) => onChange({ ...sketch, corner: { ...sketch.corner, front: { ...sketch.corner.front, role } } })}
        />
        <RoleRow
          title="Боковая сторона"
          role={sketch.corner.side.role}
          onChange={(role) => onChange({ ...sketch, corner: { ...sketch.corner, side: { ...sketch.corner.side, role } } })}
        />
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Подвижных створок">
          <Toggle
            value={String(sketch.sliding.movingCount)}
            options={[
              ["1", "Одна"],
              ["2", "Две"],
            ]}
            onChange={(value) => onChange(withSliding(sketch, { movingCount: value === "2" ? 2 : 1 }))}
          />
        </Field>
        <Field label="Положение">
          <Toggle
            value={sketch.sliding.position}
            options={[
              ["side", "Сбоку"],
              ["centre", "По центру"],
            ]}
            onChange={(position) => onChange(withSliding(sketch, { position: position as "side" | "centre" }))}
          />
        </Field>
      </div>
      {sketch.sliding.position === "side" && (
        <Field label="С какой стороны створки">
          <Toggle
            value={sketch.sliding.doorSide}
            options={[
              ["left", "Слева"],
              ["right", "Справа"],
            ]}
            onChange={(doorSide) => onChange(withSliding(sketch, { doorSide: doorSide as Side }))}
          />
        </Field>
      )}
      <div className="space-y-2">
        <p className="text-sm font-medium">Ширины полотен</p>
        {sketch.sliding.panels.map((panel, index) => (
          <MmField
            key={`${panel.role}-${index}`}
            label={panel.role === "door" ? `Створка ${index + 1}` : `Глухая ${index + 1}`}
            value={panel.widthMm}
            min={limits.panelWidthMm.min}
            max={limits.panelWidthMm.max}
            onChange={(widthMm) =>
              onChange({
                ...sketch,
                widthMm: setPanelWidth(sketch.sliding.panels, index, widthMm).reduce((sum, item) => sum + item.widthMm, 0),
                sliding: { ...sketch.sliding, panels: setPanelWidth(sketch.sliding.panels, index, widthMm) },
              })
            }
          />
        ))}
        <p className="text-xs text-[#6d665c]">
          Сумма {sketch.sliding.panels.reduce((sum, panel) => sum + panel.widthMm, 0)} мм. Соседнее полотно забирает остаток.
        </p>
      </div>
    </div>
  )
}

function OpeningStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  if (sketch.form === "walk-in") {
    return (
      <Field label="Стена, к которой крепится панель">
        <Toggle
          value={sketch.walkIn.wallSide}
          options={[
            ["left", "Слева"],
            ["right", "Справа"],
          ]}
          onChange={(wallSide) => onChange({ ...sketch, walkIn: { ...sketch.walkIn, wallSide: wallSide as Side } })}
        />
      </Field>
    )
  }
  if (sketch.form === "inline-sliding") {
    if (sketch.sliding.movingCount === 2 && sketch.sliding.position === "centre") {
      return <p className="text-sm text-[#3f3a34]">Две створки стоят в центре и разъезжаются к стенам.</p>
    }
    if (sketch.sliding.position === "side") {
      return <p className="text-sm text-[#3f3a34]">Створка уезжает на глухое полотно. Сторона задаётся на предыдущем шаге.</p>
    }
    return (
      <Field label="Куда уезжает створка">
        <Toggle
          value={sketch.sliding.slideDirection}
          options={[
            ["left", "Влево"],
            ["right", "Вправо"],
          ]}
          onChange={(slideDirection) =>
            onChange({
              ...sketch,
              sliding: { ...sketch.sliding, slideDirection: slideDirection as "left" | "right" },
            })
          }
        />
      </Field>
    )
  }
  const rows: { key: "front" | "side"; title: string; leaf: Leaf }[] = [
    { key: "front", title: "Фронтальная створка", leaf: sketch.corner.front },
    { key: "side", title: "Боковая створка", leaf: sketch.corner.side },
  ]
  const doors = rows.filter((row) => row.leaf.role === "door")
  if (!doors.length) return <p className="text-sm">Сначала отметьте хотя бы одну дверь.</p>
  return (
    <div className="space-y-5">
      {doors.map((row) => (
        <div key={row.key} className="space-y-3 rounded-xl border border-border p-3">
          <p className="font-medium">{row.title}</p>
          <Field label="Петли">
            <RadioGroup
              value={row.leaf.hingeSide}
              onValueChange={(hingeSide) =>
                onChange({
                  ...sketch,
                  corner: {
                    ...sketch.corner,
                    [row.key]: { ...row.leaf, hingeSide: hingeSide as Leaf["hingeSide"] },
                  },
                })
              }
              className="grid grid-cols-2 gap-2"
            >
              <RadioRow value="wall" label="У стены" />
              <RadioRow value="corner" label="У угла" />
            </RadioGroup>
          </Field>
          <Field label="Открывание">
            <RadioGroup
              value={row.leaf.swing}
              onValueChange={(swing) =>
                onChange({
                  ...sketch,
                  corner: { ...sketch.corner, [row.key]: { ...row.leaf, swing: swing as Swing } },
                })
              }
              className="grid grid-cols-2 gap-2"
            >
              <RadioRow value="out" label="Наружу" />
              <RadioRow value="in" label="Внутрь" />
            </RadioGroup>
          </Field>
        </div>
      ))}
    </div>
  )
}

function HardwareStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  return (
    <div className="space-y-5">
      <Field label="Цвет фурнитуры">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(Object.keys(finishes) as Finish[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={sketch.finish === id}
              onClick={() => onChange({ ...sketch, finish: id })}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                sketch.finish === id ? "border-[#1e4f5f] bg-[#eef5f4]" : "border-border bg-white"
              }`}
            >
              <span className="size-4 rounded-full border" style={{ background: finishes[id].fill, borderColor: finishes[id].stroke }} />
              {finishes[id].label}
            </button>
          ))}
        </div>
      </Field>
      {sketch.form === "corner-swing" && (
        <>
          <BarControl
            title="Штанга на фронтальной глухой"
            enabled={sketch.corner.front.role === "fixed"}
            angle={sketch.corner.front.barAngle}
            length={sketch.corner.front.barLengthMm}
            allowNone
            onChange={(barAngle, barLengthMm) =>
              onChange({ ...sketch, corner: { ...sketch.corner, front: { ...sketch.corner.front, barAngle, barLengthMm } } })
            }
          />
          <BarControl
            title="Штанга на боковой глухой"
            enabled={sketch.corner.side.role === "fixed"}
            angle={sketch.corner.side.barAngle}
            length={sketch.corner.side.barLengthMm}
            allowNone
            onChange={(barAngle, barLengthMm) =>
              onChange({ ...sketch, corner: { ...sketch.corner, side: { ...sketch.corner.side, barAngle, barLengthMm } } })
            }
          />
        </>
      )}
      {sketch.form === "inline-sliding" && (
        <BarControl
          title="Штанга на глухих панелях"
          enabled
          angle={sketch.sliding.barAngle}
          length={sketch.sliding.barLengthMm}
          allowNone
          onChange={(barAngle, barLengthMm) => onChange({ ...sketch, sliding: { ...sketch.sliding, barAngle, barLengthMm } })}
        />
      )}
      {sketch.form === "walk-in" && (
        <BarControl
          title="Штанга"
          enabled
          angle={sketch.walkIn.barAngle}
          length={sketch.walkIn.barLengthMm}
          onChange={(barAngle, barLengthMm) =>
            onChange({
              ...sketch,
              walkIn: { ...sketch.walkIn, barAngle: barAngle ?? 90, barLengthMm },
            })
          }
        />
      )}
      {sketch.form === "corner-swing" && (
        <ul className="space-y-1 text-sm text-[#3f3a34]">
          {framesOf(sketch)
            .filter((frame) => frame.role === "door")
            .map((frame, index) => {
              const count = hingeCount(sketch.heightMm, frame.widthMm)
              return (
                <li key={index}>
                  Створка {frame.widthMm} × {sketch.heightMm} мм — {count} {petli(count)}.
                </li>
              )
            })}
        </ul>
      )}
    </div>
  )
}

function HandleStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  const types: HandleType[] = sketch.form === "walk-in" ? ["none", "bar", "knob", "square"] : ["bar", "knob", "square"]
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {types.map((type) => (
          <button
            key={type}
            type="button"
            aria-pressed={sketch.handle.type === type}
            onClick={() => onChange({ ...sketch, handle: { ...sketch.handle, type } })}
            className={`rounded-lg border px-3 py-3 text-sm ${
              sketch.handle.type === type ? "border-[#1e4f5f] bg-[#eef5f4]" : "border-border bg-white"
            }`}
          >
            {handleLabels[type]}
          </button>
        ))}
      </div>
      {sketch.handle.type === "bar" && (
        <Field label={`Длина скобы: ${sketch.handle.lengthMm} мм`}>
          <Slider
            min={limits.handleLengthMm.min}
            max={limits.handleLengthMm.max}
            step={10}
            value={[sketch.handle.lengthMm]}
            onValueChange={(value) => {
              const lengthMm = Array.isArray(value) ? value[0] : value
              onChange({ ...sketch, handle: { ...sketch.handle, lengthMm } })
            }}
          />
          <p className="text-xs text-[#6d665c]">От {limits.handleLengthMm.min} до {limits.handleLengthMm.max} мм.</p>
        </Field>
      )}
    </div>
  )
}

function GlassStep({ sketch, onChange }: { sketch: Sketch; onChange: (next: Sketch) => void }) {
  return (
    <div className="space-y-4">
      <Field label="Толщина">
        <Toggle
          value={String(sketch.glass.thicknessMm)}
          options={[
            ["6", "6 мм"],
            ["8", "8 мм"],
            ["10", "10 мм"],
          ]}
          onChange={(value) =>
            onChange({
              ...sketch,
              glass: { ...sketch.glass, thicknessMm: Number(value) as 6 | 8 | 10 },
            })
          }
        />
      </Field>
      <Field label="Вид стекла">
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(glassTints) as Tint[]).map((tint) => (
            <button
              key={tint}
              type="button"
              aria-pressed={sketch.glass.tint === tint}
              onClick={() => onChange({ ...sketch, glass: { ...sketch.glass, tint } })}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                sketch.glass.tint === tint ? "border-[#1e4f5f] bg-[#eef5f4]" : "border-border bg-white"
              }`}
            >
              <span className="size-4 rounded border border-[#cfc8bc]" style={{ background: glassTints[tint].fill }} />
              {glassTints[tint].label}
            </button>
          ))}
        </div>
      </Field>
    </div>
  )
}

function PreviewNotes({ onUpload, onDownloadJson }: { onUpload: () => void; onDownloadJson: () => void }) {
  return (
    <div className="space-y-3 text-sm text-[#3f3a34]">
      <p>Проверьте размеры, сторону открывания и штангу. Картинку можно вставить в документ как есть.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-9 bg-white" onClick={onDownloadJson}>
          Скачать JSON
        </Button>
        <Button type="button" variant="outline" className="h-9 bg-white" onClick={onUpload}>
          Загрузить JSON
        </Button>
      </div>
    </div>
  )
}

function BarControl({
  title,
  enabled,
  angle,
  length,
  allowNone,
  onChange,
}: {
  title: string
  enabled: boolean
  angle: 90 | 45 | 180 | null
  length: number
  allowNone?: boolean
  onChange: (angle: 90 | 45 | 180 | null, length: number) => void
}) {
  if (!enabled) return <p className="text-sm text-[#6d665c]">{title}: нет глухой панели.</p>
  const options: [string, string][] = [
    ["90", "90°"],
    ["45", "45°"],
    ["180", "180°"],
  ]
  if (allowNone) options.unshift(["none", "Без штанги"])
  return (
    <div className="space-y-3">
      <Field label={title}>
        <Toggle
          value={angle == null ? "none" : String(angle)}
          options={options}
          onChange={(value) => onChange(value === "none" ? null : (Number(value) as 90 | 45 | 180), length)}
        />
      </Field>
      {angle === 90 && (
        <Field label={`Длина штанги до стены: ${length} мм`}>
          <Slider
            min={limits.barLengthMm.min}
            max={limits.barLengthMm.max}
            step={10}
            value={[length]}
            onValueChange={(value) => onChange(angle, Array.isArray(value) ? value[0] : value)}
          />
        </Field>
      )}
      <p className="text-xs text-[#6d665c]">
        90° — от верхнего угла свободной кромки перпендикулярно стеклу в стену. 45° — по диагонали к боковой стене. 180° — вдоль верхней кромки.
      </p>
    </div>
  )
}

function RoleRow({ title, role, onChange }: { title: string; role: "door" | "fixed"; onChange: (role: "door" | "fixed") => void }) {
  return (
    <Field label={title}>
      <Toggle
        value={role}
        options={[
          ["door", "Распашная"],
          ["fixed", "Глухая"],
        ]}
        onChange={(value) => onChange(value as "door" | "fixed")}
      />
    </Field>
  )
}

function RadioRow({ value, label }: { value: string; label: string }) {
  return (
    <label className="flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm">
      <RadioGroupItem value={value} />
      {label}
    </label>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  )
}

function Toggle({
  value,
  options,
  onChange,
}: {
  value: string
  options: [string, string][]
  onChange: (value: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([id, label]) => (
        <Button
          key={id}
          type="button"
          variant={value === id ? "default" : "outline"}
          className={`h-9 ${value === id ? "" : "bg-white"}`}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          {label}
        </Button>
      ))}
    </div>
  )
}

function MmField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <Field label={label}>
      <div className="relative">
        <Input
          className="h-10 pr-12"
          inputMode="numeric"
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(event) => {
            const next = Number(event.target.value)
            if (Number.isFinite(next)) onChange(next)
          }}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-[#6d665c]">мм</span>
      </div>
    </Field>
  )
}

function applyForm(prev: Sketch, form: FormId): Sketch {
  const next: Sketch = {
    ...prev,
    form,
    corner: {
      front: { ...prev.corner.front },
      side: { ...prev.corner.side },
    },
    sliding: { ...prev.sliding, panels: prev.sliding.panels.map((panel) => ({ ...panel })) },
    walkIn: { ...prev.walkIn },
    handle: { ...prev.handle },
    glass: { ...prev.glass },
  }
  if (form === "walk-in") {
    next.widthMm = 620
    next.heightMm = 2085
    next.walkIn = { wallSide: "left", barAngle: 90, barLengthMm: 450 }
    next.handle = { type: "none", lengthMm: prev.handle.lengthMm }
  } else if (form === "inline-sliding") {
    next.widthMm = 1400
    next.heightMm = 2000
    next.sliding = {
      movingCount: 1,
      position: "side",
      doorSide: "left",
      slideDirection: "left",
      panels: [],
      barAngle: null,
      barLengthMm: 450,
    }
    next.sliding.panels = autoPanels(next)
    if (next.handle.type === "none") next.handle = { type: "knob", lengthMm: 400 }
  } else {
    next.widthMm = 970
    next.depthMm = 970
    next.heightMm = 2050
    next.corner = {
      front: { role: "door", hingeSide: "wall", swing: "out", barAngle: null, barLengthMm: 450 },
      side: { role: "fixed", hingeSide: "wall", swing: "out", barAngle: 90, barLengthMm: 970 },
    }
    if (next.handle.type === "none") next.handle = { type: "bar", lengthMm: 400 }
  }
  return next
}

function withSliding(sketch: Sketch, patch: Partial<Sketch["sliding"]>): Sketch {
  const sliding = { ...sketch.sliding, ...patch, panels: [] as Sketch["sliding"]["panels"] }
  const next = { ...sketch, sliding }
  sliding.panels = autoPanels(next)
  return next
}

function fileBase(sketch: Sketch): string {
  const size =
    sketch.form === "corner-swing"
      ? `${sketch.widthMm}x${sketch.depthMm}x${sketch.heightMm}`
      : `${sketch.widthMm}x${sketch.heightMm}`
  return `eskiz-${size}`
}

function downloadJson(sketch: Sketch) {
  const blob = new Blob([JSON.stringify(sketch, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `${fileBase(sketch)}.json`
  link.click()
  URL.revokeObjectURL(url)
}

function petli(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return "петля"
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "петли"
  return "петель"
}

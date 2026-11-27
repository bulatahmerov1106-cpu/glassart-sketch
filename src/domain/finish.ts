import type { Sketch } from "@/domain/types"

export type Metal = { fill: string; stroke: string; shine: string; track: string }

const metals: Record<string, Metal> = {
  PC: { fill: "#C5CDD4", stroke: "#3E4850", shine: "#F7F9FA", track: "#3E6278" },
  SC: { fill: "#B7B1A8", stroke: "#4E4842", shine: "#E8E2D8", track: "#6A6258" },
  BL: { fill: "#2A2A2A", stroke: "#111111", shine: "#8A8A8A", track: "#1A1A1A" },
  GL: { fill: "#C6A15B", stroke: "#5C4316", shine: "#F6E6B8", track: "#8A6424" },
  BR: { fill: "#8D5A32", stroke: "#3A2414", shine: "#E2C09A", track: "#5C3218" },
}

export type GlassTone = { fill: string; door: string; edge: string; top: string; frosted: boolean }

const glasses: Record<string, GlassTone> = {
  clear: { fill: "#E7F1F8", door: "#DCEAF4", edge: "#D4E4EE", top: "#F3F8FB", frosted: false },
  "ultra-clear": { fill: "#F7FCFF", door: "#E7F6FC", edge: "#D5EEF8", top: "#FFFFFF", frosted: false },
  bronze: { fill: "#F0D7C0", door: "#E4C4A4", edge: "#D7B08C", top: "#F6E6D4", frosted: false },
  graphite: { fill: "#C5CED6", door: "#B4C0C9", edge: "#A4B2BC", top: "#D5DDE3", frosted: false },
  frosted: { fill: "#F4F1EA", door: "#E8E3D8", edge: "#DDD6C8", top: "#F8F5F0", frosted: true },
}

export function metalOf(sketch: Sketch): Metal {
  return metals[sketch.hardware.color] ?? metals.PC
}

export function glassOf(sketch: Sketch): GlassTone {
  return glasses[sketch.glass.type] ?? glasses.clear
}

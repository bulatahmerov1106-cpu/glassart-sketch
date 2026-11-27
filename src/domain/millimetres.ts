/** Разбор поля в миллиметрах. Пустая строка не становится нулём, ведущие нули снимаются. */
export function parseMillimetres(raw: string): number | null {
  const digits = raw.trim()
  if (!/^\d+$/.test(digits)) return null
  const normalized = digits.replace(/^0+(?=\d)/, "")
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

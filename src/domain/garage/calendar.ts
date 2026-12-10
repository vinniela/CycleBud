/** Calendar dates are local dates, not UTC instants. */
export function calendarDate(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
export function calendarMonth(value: string, today = new Date()): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (match) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
    if (calendarDate(date) === value) return new Date(date.getFullYear(), date.getMonth(), 1, 12)
  }
  return new Date(today.getFullYear(), today.getMonth(), 1, 12)
}
export function calendarCells(month: Date): (string | null)[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1, 12)
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0, 12).getDate()
  const cells: (string | null)[] = Array((first.getDay() + 6) % 7).fill(null)
  for (let day = 1; day <= count; day++) cells.push(calendarDate(new Date(month.getFullYear(), month.getMonth(), day, 12)))
  while (cells.length % 7) cells.push(null)
  return cells
}

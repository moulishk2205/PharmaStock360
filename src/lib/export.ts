import writeXlsx from 'write-excel-file/universal-single-thread'
export type Cell = string | number
export interface Sheet { name: string; head: string[]; rows: Cell[][] }
const save = (b: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
/** A real .xlsx workbook. Numbers stay numbers, so a CA can total them straight away. */
export async function excel(file: string, sheets: Sheet[]) {
  const blob = await writeXlsx(sheets.map(s => ({
    sheet: s.name.slice(0, 31), stickyRowsCount: 1, columns: s.head.map((h, i) => ({ width: Math.min(44, Math.max(h.length, ...s.rows.slice(0, 80).map(r => String(r[i] ?? '').length)) + 3) })),
    data: [s.head.map(value => ({ value, fontWeight: 'bold' as const, backgroundColor: '#E9EEFB' })), ...s.rows.map(r => r.map(value => (typeof value === 'number' ? { value, type: Number, format: Number.isInteger(value) ? '#,##0' : '#,##0.00' } : { value, type: String })))],
  })) as never).toBlob()
  save(blob as Blob, file + '.xlsx')
}
/** Reads a distributor bill saved as CSV: medicine, batch, expiry, packs, free, rate, MRP. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]]; let cell = '', q = false
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c } else if (c === '"') q = true; else if (c === ',') { rows.at(-1)!.push(cell.trim()); cell = '' } else if (c === '\n') { rows.at(-1)!.push(cell.trim()); cell = ''; rows.push([]) } else if (c !== '\r') cell += c }
  rows.at(-1)!.push(cell.trim())
  return rows.filter(r => r.some(Boolean))
}

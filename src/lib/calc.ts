import { BRANCHES } from './catalog'
import { addDays, dayKey, DAY, daysToExpiry, fromKey, isExpired, monthKey, round2, startOfDay } from './format'
import type { Batch, Bill, BillItem, BranchId, Customer, Data, Draft, DraftLine, Pay, PO, Product, ReceiptLine, Scope, Settings } from './types'

export const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((t, x) => t + f(x), 0)
export const groupBy = <T,>(a: T[], f: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of a) { const k = f(x); const g = m.get(k); if (g) g.push(x); else m.set(k, [x]) } return m }
export const inScope = (s: Scope) => (x: { branch: BranchId }) => s === 'all' || x.branch === s
export const byId = <T extends { id: string }>(a: T[]) => new Map(a.map(x => [x.id, x]))

/* ---------- stock ---------- */
export const reorderLevel = (p: Product, scope: Scope) => {
  const f = scope === 'all' ? sum(BRANCHES, b => b.scale) : BRANCHES.find(b => b.id === scope)!.scale
  return Math.max(p.pack, Math.ceil((p.reorder * f) / p.pack) * p.pack)
}
/** Batches that can be sold, earliest expiry first (FEFO). */
export const sellable = (batches: Batch[], pid: string, branch: BranchId, now = Date.now()) =>
  batches.filter(b => b.pid === pid && b.branch === branch && b.qty > 0 && !isExpired(b.exp, now)).sort((a, b) => a.exp.localeCompare(b.exp) || a.qty - b.qty)

export interface Alloc { batch: Batch; qty: number }
/** Splits a quantity across batches, earliest expiry first. A hand-picked batch is used before the rest. */
export function allocate(batches: Batch[], line: { pid: string; qty: number; bid?: string }, branch: BranchId, now = Date.now()): { allocs: Alloc[]; short: number } {
  let list = sellable(batches, line.pid, branch, now)
  if (line.bid) list = [...list.filter(b => b.id === line.bid), ...list.filter(b => b.id !== line.bid)]
  const allocs: Alloc[] = []
  let left = line.qty
  for (const batch of list) { if (left <= 0) break; const q = Math.min(left, batch.qty); allocs.push({ batch, qty: q }); left -= q }
  return { allocs, short: Math.max(0, left) }
}

/* ---------- billing ---------- */
export const taxable = (i: { amt: number; gst: number }) => i.amt / (1 + i.gst / 100)
export function makeItems(d: { lines: DraftLine[]; disc: number }, products: Map<string, Product>, batches: Batch[], branch: BranchId, now = Date.now()): { items: BillItem[]; short: string[]; gross: number } {
  const items: BillItem[] = []; const short: string[] = []; let gross = 0
  for (const l of d.lines) {
    const p = products.get(l.pid)!
    const a = allocate(batches, l, branch, now)
    if (a.short) short.push(l.pid)
    const eff = 100 - ((100 - l.disc) * (100 - d.disc)) / 100
    for (const { batch: b, qty } of a.allocs) {
      const g = (qty * b.mrp) / p.pack; gross += g
      items.push({ pid: p.id, bid: b.id, no: b.no, exp: b.exp, qty, mrp: b.mrp, pack: p.pack, disc: round2(eff), gst: p.gst, cost: b.cost, amt: round2(g * (1 - eff / 100)) })
    }
  }
  return { items, short, gross: round2(gross) }
}
export function totals(items: BillItem[]) {
  const net = round2(sum(items, i => i.amt)); const tx = round2(sum(items, taxable)); const total = Math.round(net)
  return { net, taxable: tx, gst: round2(net - tx), total, round: round2(total - net) }
}
export const billTaxable = (b: Bill) => sum(b.items, taxable)
export const billCost = (b: Bill) => sum(b.items, i => (i.cost * i.qty) / i.pack)
export const billProfit = (b: Bill) => billTaxable(b) - billCost(b)
export const paid = (b: Bill, mode: Pay['mode']) => sum(b.pays.filter(p => p.mode === mode), p => p.amount)
export const pointsFor = (total: number, s: Settings) => Math.max(0, Math.floor(total / s.earnPer))
export const needsRx = (d: Draft, products: Map<string, Product>) => d.lines.some(l => products.get(l.pid)!.sched)

/* ---------- customers ---------- */
export interface CustStat { due: number; points: number; spend: number; bills: number; last: number | null }
export function custStats(d: Pick<Data, 'customers' | 'bills' | 'payments'>): Map<string, CustStat> {
  const m = new Map<string, CustStat>(d.customers.map(c => [c.id, { due: 0, points: c.openingPoints, spend: 0, bills: 0, last: null }]))
  for (const b of d.bills) { const s = b.custId && m.get(b.custId); if (!s) continue; s.due += paid(b, 'Credit'); s.points += b.earned - b.used; s.spend += b.total; if (!b.refId) { s.bills++; s.last = Math.max(s.last ?? 0, b.ts) } }
  for (const p of d.payments) if (p.kind === 'customer') { const s = m.get(p.partyId); if (s) s.due -= p.amount }
  for (const s of m.values()) { s.due = round2(s.due); s.spend = round2(s.spend) }
  return m
}
export interface Refill { cust: Customer; pids: string[]; due: number; days: number; reminded: number | null }
/** When each regular customer runs out, worked out from what they last bought and how many they take a day. */
export function refills(d: Pick<Data, 'customers' | 'bills' | 'reminders'>, now = Date.now()): Refill[] {
  const bills = groupBy(d.bills.filter(b => b.custId), b => b.custId!)
  const out: Refill[] = []
  for (const cust of d.customers) {
    let due = Infinity; const pids: string[] = []
    for (const r of cust.refills) {
      const last = (bills.get(cust.id) ?? []).filter(b => b.items.some(i => i.pid === r.pid && i.qty > 0)).sort((a, b) => b.ts - a.ts)[0]
      if (!last) continue
      const q = sum(last.items.filter(i => i.pid === r.pid), i => i.qty)
      const end = addDays(startOfDay(last.ts), Math.floor(q / r.perDay))
      pids.push(r.pid); due = Math.min(due, end)
    }
    if (!pids.length) continue
    const rem = d.reminders.filter(r => r.custId === cust.id).sort((a, b) => b.ts - a.ts)[0]
    out.push({ cust, pids, due, days: Math.round((due - startOfDay(now)) / DAY), reminded: rem && rem.ts > due - 12 * DAY ? rem.ts : null })
  }
  return out.sort((a, b) => a.due - b.due)
}

/* ---------- purchases ---------- */
export function receiptTotals(lines: (ReceiptLine | PO['lines'][number])[], products: Map<string, Product>) {
  const tx = round2(sum(lines, l => l.packs * l.ptr)); const gst = round2(sum(lines, l => (l.packs * l.ptr * products.get(l.pid)!.gst) / 100))
  return { taxable: tx, gst, total: Math.round(tx + gst) }
}
export const poValue = (po: PO, products: Map<string, Product>) => po.receipt?.total ?? receiptTotals(po.lines, products).total
/** Margin on MRP after GST, per pack. */
export const margin = (mrp: number, ptr: number, gst: number) => { const s = mrp / (1 + gst / 100); return s ? ((s - ptr) / s) * 100 : 0 }
export function lastReceipt(pos: PO[], pid: string, supplierId?: string, before = Infinity) {
  let best: { ts: number; line: ReceiptLine } | null = null
  for (const p of pos) if (p.receipt && p.receipt.ts < before && (!supplierId || p.supplierId === supplierId)) for (const line of p.receipt.lines) if (line.pid === pid && (!best || p.receipt.ts > best.ts)) best = { ts: p.receipt.ts, line }
  return best
}
export interface SupBal { bought: number; paid: number; returned: number; balance: number; overdue: number }
export function supplierBalances(d: Pick<Data, 'suppliers' | 'pos' | 'payments' | 'returns'>, scope: Scope = 'all', now = Date.now()): Map<string, SupBal> {
  const f = inScope(scope)
  return new Map(d.suppliers.map(s => {
    const rec = d.pos.filter(p => p.receipt && p.supplierId === s.id && f(p)).sort((a, b) => a.receipt!.due - b.receipt!.due)
    const bought = sum(rec, p => p.receipt!.total)
    const pd = sum(d.payments.filter(p => p.kind === 'supplier' && p.partyId === s.id && f(p)), p => p.amount)
    const returned = sum(d.returns.filter(r => r.supplierId === s.id && f(r)), r => r.total)
    const dueNow = sum(rec.filter(p => p.receipt!.due < startOfDay(now)), p => p.receipt!.total)
    return [s.id, { bought, paid: pd, returned, balance: round2(bought - pd - returned), overdue: Math.max(0, round2(dueNow - pd - returned)) }]
  }))
}

/* ---------- money ---------- */
export interface Entry { id: string; ts: number; branch: BranchId; text: string; kind: string; mode: string; in: number; out: number }
/** One cash book, built from bills, payments and expenses. Nothing is typed in twice. */
export function ledger(d: Data, scope: Scope, from: number, to: number): Entry[] {
  const f = (x: { branch: BranchId; ts: number }) => (scope === 'all' || x.branch === scope) && x.ts >= from && x.ts < to
  const out: Entry[] = []
  const cust = byId(d.customers), sup = byId(d.suppliers), stf = byId(d.staff)
  for (const b of d.bills) if (f(b)) for (const p of b.pays) if (p.mode !== 'Credit' && p.mode !== 'Points') out.push({ id: b.id + p.mode, ts: b.ts, branch: b.branch, text: `${b.refId ? 'Return' : 'Bill'} ${b.no}`, kind: b.refId ? 'Refund' : 'Sale', mode: p.mode, in: Math.max(0, p.amount), out: Math.max(0, -p.amount) })
  for (const p of d.payments) if (f(p)) {
    const inn = p.kind === 'customer'
    const who = inn ? cust.get(p.partyId)?.name : p.kind === 'supplier' ? sup.get(p.partyId)?.name : stf.get(p.partyId)?.name ?? 'Staff'
    out.push({ id: p.id, ts: p.ts, branch: p.branch, text: `${inn ? 'Received from' : p.kind === 'supplier' ? 'Paid to' : 'Salary'} ${who}`, kind: inn ? 'Credit collected' : p.kind === 'supplier' ? 'Supplier payment' : 'Salary', mode: p.mode, in: inn ? p.amount : 0, out: inn ? 0 : p.amount })
  }
  for (const e of d.expenses) if (f(e)) out.push({ id: e.id, ts: e.ts, branch: e.branch, text: e.note ? `${e.head}: ${e.note}` : e.head, kind: 'Expense', mode: e.mode, in: 0, out: e.amount })
  return out.sort((a, b) => b.ts - a.ts)
}
/** One calendar month. Salaries count in the month they are earned, up to today for the current month. */
export function profitAndLoss(d: Data, scope: Scope, from: number, to: number, now = Date.now()) {
  const f = (x: { branch: BranchId; ts: number }) => (scope === 'all' || x.branch === scope) && x.ts >= from && x.ts < to
  const bills = d.bills.filter(f)
  const sales = sum(bills, billTaxable), cost = sum(bills, billCost)
  const expenses = sum(d.expenses.filter(f), e => e.amount)
  const next = new Date(from); next.setMonth(next.getMonth() + 1)
  const part = Math.min(1, (startOfDay(now) + DAY - from) / (next.getTime() - from)), branch = new Map(d.staff.map(s => [s.id, s.branch]))
  const salaries = sum(payrollRows(d, monthKey(from), now).filter(r => scope === 'all' || branch.get(r.staffId) === scope), r => r.salary * part - r.cut + r.incentive)
  const written = -sum(d.adjustments.filter(a => f(a) && a.qty < 0), a => { const b = d.batches.find(b => b.id === a.bid); const p = d.products.find(p => p.id === a.pid); return b && p ? (b.cost * a.qty) / p.pack : 0 })
  return { sales, cost, gross: sales - cost, expenses, salaries, written, net: sales - cost - expenses - salaries - written }
}
/** Cash that should be in the drawer: takings minus cash paid out, since the opening float. */
export const FLOAT = 2000
export const cashExpected = (d: Data, branch: BranchId, day: string) => { const t = fromKey(day); return FLOAT + sum(ledger(d, branch, t, addDays(t, 1)).filter(e => e.mode === 'Cash'), e => e.in - e.out) }

/* ---------- payroll ---------- */
export const slabFor = (sales: number, s: Settings) => [...s.slabs].sort((a, b) => b.from - a.from).find(x => sales >= x.from)?.pct ?? 0
export interface PayRow { staffId: string; days: number; absent: number; hours: number; sales: number; pct: number; incentive: number; salary: number; cut: number; pf: number; esi: number; net: number }
export function payrollRows(d: Data, month: string, now = Date.now()): PayRow[] {
  const start = fromKey(month + '-01'), next = new Date(start); next.setMonth(next.getMonth() + 1)
  const end = Math.min(next.getTime(), startOfDay(now))
  return d.staff.filter(s => s.clocks && s.active).map(s => {
    const att = d.attendance.filter(a => a.staffId === s.id && a.day.startsWith(month))
    const present = new Set(att.map(a => a.day)); let absent = 0, before = 0
    for (let t = start; t < end; t = addDays(t, 1)) if (new Date(t).getDay() !== s.weekOff && !present.has(dayKey(t))) { if (s.joined && dayKey(t) < s.joined) before++; else absent++ }
    const hours = sum(att, a => Math.max(0, (a.out ?? Math.max(a.in, now)) - a.in) / 3_600_000)
    const sales = round2(sum(d.bills.filter(b => b.staffId === s.id && monthKey(b.ts) === month), billTaxable))
    const pct = slabFor(sales, d.settings), incentive = Math.round((sales * pct) / 100), cut = Math.round((s.salary / 26) * Math.min(26, absent + before))
    const earned = s.salary - cut + incentive
    const pf = Math.round((Math.min(15000, s.salary - cut) * d.settings.pf) / 100), esi = s.salary <= 21000 ? Math.ceil((earned * d.settings.esi) / 100) : 0
    return { staffId: s.id, days: present.size, absent, hours, sales, pct, incentive, salary: s.salary, cut, pf, esi, net: earned - pf - esi }
  })
}

/* ---------- reports ---------- */
export interface HsnRow { hsn: string; desc: string; gst: number; qty: number; taxable: number; cgst: number; sgst: number; total: number }
export function hsnSummary(bills: Bill[], products: Map<string, Product>): HsnRow[] {
  const m = new Map<string, HsnRow>()
  for (const b of bills) for (const i of b.items) {
    const p = products.get(i.pid)!; const k = p.hsn + '|' + i.gst
    const r = m.get(k) ?? { hsn: p.hsn, desc: p.category, gst: i.gst, qty: 0, taxable: 0, cgst: 0, sgst: 0, total: 0 }
    const t = taxable(i); r.qty += i.qty; r.taxable += t; r.cgst += (i.amt - t) / 2; r.sgst += (i.amt - t) / 2; r.total += i.amt; m.set(k, r)
  }
  return [...m.values()].map(r => ({ ...r, taxable: round2(r.taxable), cgst: round2(r.cgst), sgst: round2(r.sgst), total: round2(r.total) })).sort((a, b) => b.taxable - a.taxable)
}
export interface MoveRow { p: Product; open: number; bought: number; sold: number; moved: number; adj: number; close: number; value: number }
/** Opening stock is worked back from what is on the shelf now, so the columns always add up. */
export function stockMovement(d: Data, scope: Scope, from: number, to: number): MoveRow[] {
  const ok = inScope(scope); const z = () => ({ bought: 0, sold: 0, moved: 0, adj: 0 })
  const per = new Map(d.products.map(p => [p.id, z()])), after = new Map(d.products.map(p => [p.id, 0]))
  const post = (pid: string, ts: number, col: 'bought' | 'sold' | 'moved' | 'adj', q: number) => { if (ts >= to) after.set(pid, after.get(pid)! + q); else if (ts >= from) per.get(pid)![col] += q }
  for (const b of d.bills) if (ok(b)) for (const i of b.items) post(i.pid, b.ts, 'sold', -i.qty)
  const pack = byId(d.products)
  for (const po of d.pos) if (po.receipt && ok(po)) for (const l of po.receipt.lines) post(l.pid, po.receipt.ts, 'bought', (l.packs + l.free) * pack.get(l.pid)!.pack)
  for (const a of d.adjustments) if (ok(a)) post(a.pid, a.ts, 'adj', a.qty)
  for (const r of d.returns) if (ok(r)) for (const l of r.lines) post(l.pid, r.ts, 'bought', -l.qty)
  for (const t of d.transfers) for (const l of t.alloc) {
    const sent = t.log.find(x => x.status === 'In transit')?.ts, got = t.log.find(x => x.status === 'Received')?.ts
    if (sent && (scope === 'all' || t.from === scope)) post(l.pid, sent, 'moved', -l.qty)
    if (got && (scope === 'all' || t.to === scope)) post(l.pid, got, 'moved', l.qty)
  }
  return d.products.map(p => {
    const now = d.batches.filter(b => b.pid === p.id && ok(b)); const x = per.get(p.id)!
    const close = sum(now, b => b.qty) - after.get(p.id)!
    return { p, ...x, close, open: close - x.bought - x.sold - x.moved - x.adj, value: sum(now, b => (b.qty * b.cost) / p.pack) }
  })
}
export const expiryState = (b: Batch, now = Date.now()) => { const d = daysToExpiry(b.exp, now); return d < 0 ? 'expired' : d <= 31 ? 'month' : d <= 92 ? 'soon' : 'ok' } 
export const batchValue = (b: Batch, p: Product) => (b.qty * b.cost) / p.pack

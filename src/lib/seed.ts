import { BRANCHES, DOCTORS, PERMS, PRODUCTS, STAFF, SUPPLIERS, WEIGHTS } from './catalog'
import { allocate, byId, makeItems, pointsFor, receiptTotals, reorderLevel, sellable, sum, totals } from './calc'
import { addDays, addMonths, DAY, dayKey, monthKey, round2, startOfDay } from './format'
import type { Attendance, Batch, BranchId, Customer, Data, DraftLine, Pay, PO, Product } from './types'

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

const NAMES = ['Ravi Kumar', 'Meena S', 'Priya N', 'Abdul Rahman', 'Saraswathi V', 'Joseph Raj', 'Deepa Krishnan', 'Murugan P', 'Geetha R', 'Vignesh S', 'Hema Malini', 'Balaji T', 'Nirmala Devi', 'Sathish Kumar', 'Fathima Z', 'Raghavan Iyer', 'Uma Maheswari', 'Dinesh B', 'Selvi A', 'Manikandan K', 'Thomas George', 'Janaki Raman', 'Pooja Sharma', 'Ramesh Gupta', 'Anbu Selvan', 'Yamini K', 'Harish V', 'Bhuvana S', 'Elango M', 'Revathi P', 'Naveen Raj', 'Chitra L', 'Gopal Swamy', 'Malathi J', 'Vimal D', 'Sundari K']

/**
 * Runs the three shops day by day from the 1st of last month until now.
 * Bills take stock by earliest expiry, low stock raises orders, orders arrive as new batches:
 * the same rules the app applies, so every screen agrees with every other.
 */
export function seed(now = Date.now()): Data {
  const r = rng(360), int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const today = startOfDay(now), thisMonth = monthKey(now), first = new Date(now); first.setDate(1); first.setMonth(first.getMonth() - 1); const start = startOfDay(first)
  const products = PRODUCTS.map(p => ({ ...p })), pm = byId(products), W = sum(products, p => WEIGHTS[p.id])
  const seq: Record<string, number> = { CM: 3180, RP: 1940, MD: 1612, PO: 128, TR: 34, RT: 11, id: 0 }
  const id = (k: string) => k + (++seq.id).toString(36)
  const daily = (p: Product, b: BranchId) => ((WEIGHTS[p.id] / W) * 98 * (p.pack >= 100 ? 100 : p.pack > 1 ? p.pack * 1.75 : 1.4) + (p.perDay ? 3 : 0)) * BRANCHES.find(x => x.id === b)!.scale
  const costOf = (p: Product) => round2((p.mrp / (1 + p.gst / 100)) * (p.maker === 'Govt supply' ? 0.78 : 0.58 + (p.mrp % 11) / 100))
  const batchNo = (p: Product) => p.name.replace(/[^A-Z]/gi, '').slice(0, 2).toUpperCase() + int(24, 26) + String(int(100, 999))

  const batches: Batch[] = [], pos: PO[] = [], data: Data = {
    seedDay: dayKey(now), seq, products, batches, bills: [], customers: [], suppliers: SUPPLIERS.map(s => ({ ...s })), pos, transfers: [], staff: STAFF.map(s => ({ ...s })), attendance: [], expenses: [], payments: [], adjustments: [], returns: [], closes: [], reminders: [], audit: [], payroll: [],
    settings: { slabs: [{ from: 0, pct: 0.5 }, { from: 75000, pct: 1 }, { from: 125000, pct: 1.5 }], earnPer: 100, maxDisc: 10, pf: 12, esi: 0.75, paper: '80mm' }, perms: structuredClone(PERMS),
  }

  for (const b of BRANCHES) for (const p of products) batches.push({ id: id('b'), pid: p.id, branch: b.id, no: batchNo(p), exp: addMonths(thisMonth, int(8, 22)), mrp: p.mrp, cost: costOf(p), qty: Math.max(2, Math.round((daily(p, b.id) * int(16, 30)) / p.pack)) * p.pack, supplierId: p.supplierId })

  // Customers, some on monthly medicines.
  const chronic = products.filter(p => p.perDay && p.pack < 100)
  const plan = new Map<string, { c: Customer; b: BranchId }[]>()
  NAMES.forEach((name, i) => {
    const c: Customer = { id: 'c' + (i + 1), name, phone: '5550' + String(100000 + i * 3217), group: i % 6 === 1 ? 'Premium' : i % 5 === 3 ? 'Senior citizen' : 'Regular', openingPoints: int(0, 140), creditLimit: i % 3 === 0 ? 3000 : 1500, lang: i % 4 === 2 ? 'en' : name.match(/Sharma|Gupta/) ? 'hi' : i % 2 ? 'ta' : 'en', doctor: pick(DOCTORS), refills: [], since: addDays(today, -int(90, 800)), sample: true }
    if (i % 5 !== 2) {
      const n = int(1, 3), s = new Set<string>(); const salts = new Set<string>()
      while (s.size < n) { const p = pick(chronic); if (!salts.has(p.salt)) { salts.add(p.salt); s.add(p.id) } }
      c.refills = [...s].map(pid => ({ pid, perDay: pm.get(pid)!.perDay! }))
      const last = addDays(today, -(i * 7) % 33 - 1), b = BRANCHES[[0, 0, 1, 0, 2][i % 5]].id
      for (const t of [last, addDays(last, -30)]) if (t >= start) plan.set(dayKey(t), [...(plan.get(dayKey(t)) ?? []), { c, b }])
    }
    data.customers.push(c)
  })

  const bag = products.flatMap(p => Array(Math.ceil(WEIGHTS[p.id] / 2)).fill(p) as Product[])
  const onOrder = new Set<string>()

  const makeBill = (ts: number, branch: BranchId, cust: Customer | null, lines: DraftLine[], staffId: string) => {
    const { items } = makeItems({ lines, disc: cust?.group === 'Premium' ? 5 : cust?.group === 'Senior citizen' ? 8 : r() < 0.12 ? 5 : 0 }, pm, batches, branch, ts)
    if (!items.length) return
    for (const i of items) batches.find(b => b.id === i.bid)!.qty -= i.qty
    const t = totals(items), rx = items.some(i => pm.get(i.pid)!.sched), x = r()
    const mode: Pay['mode'] = cust && x < 0.17 ? 'Credit' : x < 0.5 ? 'UPI' : x < 0.86 ? 'Cash' : 'Card'
    const split = t.total > 600 && r() < 0.08
    const code = BRANCHES.find(b => b.id === branch)!.code
    data.bills.push({ id: id('s'), no: `${code}-${++seq[code]}`, ts, branch, custId: cust?.id ?? null, staffId, doctor: rx ? cust?.doctor ?? pick(DOCTORS) : '', patient: rx ? cust?.name ?? pick(NAMES) : '', items, disc: 0, round: t.round, total: t.total, pays: split ? [{ mode: 'Cash', amount: 500 }, { mode: 'UPI', amount: t.total - 500 }] : [{ mode, amount: t.total }], earned: cust ? pointsFor(t.total, data.settings) : 0, used: 0 })
  }

  for (let day = start; day <= today; day = addDays(day, 1)) {
    const isToday = day === today, k = dayKey(day), wd = new Date(day).getDay()
    // Orders placed two or three days ago arrive in the morning.
    for (const po of pos) if (po.status === 'Ordered' && po.expected <= day + 11 * 3_600_000 && (!isToday || (now > day + 11 * 3_600_000 && +po.no.slice(3) % 3 !== 0))) {
      const ts = day + int(600, 690) * 60000; if (ts > now) continue
      const lines = po.lines.map(l => { const p = pm.get(l.pid)!; const ptr = round2(l.ptr * (1 + (int(-2, 3)) / 100)); return { ...l, ptr, mrp: p.mrp, no: batchNo(p), exp: addMonths(monthKey(day), int(11, 26)), bid: id('b') } })
      for (const l of lines) { const p = pm.get(l.pid)!; batches.push({ id: l.bid, pid: l.pid, branch: po.branch, no: l.no, exp: l.exp, mrp: l.mrp, cost: round2((l.ptr * l.packs) / (l.packs + l.free)), qty: (l.packs + l.free) * p.pack, supplierId: po.supplierId }); onOrder.delete(po.branch + l.pid) }
      const s = SUPPLIERS.find(s => s.id === po.supplierId)!
      po.status = 'Received'; po.receipt = { ts, billNo: s.name.replace(/[^A-Z]/g, '').slice(0, 3) + '/' + int(1000, 9999), lines, ...receiptTotals(lines, pm), due: addDays(ts, s.terms) }
    }

    const open = isToday ? Math.min(day + 8 * 3_600_000, Math.max(day, now - 3 * 3_600_000)) : day + 8 * 3_600_000
    const att: Attendance[] = []
    for (const s of STAFF) {
      if (!s.clocks || s.weekOff === wd || (!isToday && r() < 0.03)) continue
      const tin = Math.min(day + s.shift[0] * 3_600_000 + int(-8, 22) * 60000, isToday && s.shift[0] === 8 ? open - 60000 * int(2, 9) : Infinity), tout = day + s.shift[1] * 3_600_000 + int(-10, 35) * 60000
      if (isToday && tin > now) continue
      att.push({ id: id('a'), staffId: s.id, day: k, in: tin, out: isToday && tout > now ? null : tout })
    }
    data.attendance.push(...att)

    for (const b of BRANCHES) {
      const busy = wd === 0 ? 0.75 : wd === 6 ? 1.3 : wd === 1 ? 1.12 : 1
      const full = 31 * b.scale * busy * (0.85 + r() * 0.3), end = isToday ? now - 60000 : day + 22 * 3_600_000
      const n = Math.max(isToday ? 4 : 1, Math.round(full * Math.min(1, (end - open) / (14 * 3_600_000))))
      const times = Array.from({ length: n }, () => { const x = r(); const peak = r() < 0.55 ? (r() < 0.45 ? 0.24 : 0.82) + (x - 0.5) * 0.24 : x; return isToday ? open + x * (end - open) : open + Math.min(0.995, peak) * (end - open) }).sort((a, z) => a - z)
      const sched = (plan.get(k) ?? []).filter(x => x.b === b.id)
      times.forEach((ts, ti) => {
        const here = att.filter(a => a.in <= ts && (a.out ?? now) >= ts).map(a => STAFF.find(s => s.id === a.staffId)!).filter(s => s.branch === b.id && /Pharm|Cash|manager/.test(s.role))
        const sellers = here.filter(s => s.role !== 'Branch manager'), staffId = (sellers.length && r() < 0.88 ? pick(sellers) : pick(here.length ? here : [STAFF.find(s => s.branch === b.id && s.role === 'Branch manager')!])).id
        const regular = sched[ti]
        const lines: DraftLine[] = regular ? regular.c.refills.map(x => ({ pid: x.pid, qty: Math.ceil((30 * x.perDay) / pm.get(x.pid)!.pack) * pm.get(x.pid)!.pack, disc: 0 })) : []
        const seen = new Set(lines.map(l => l.pid))
        for (let i = int(regular ? 1 : 1, regular ? 3 : 5); i > 0; i--) { const p = pick(bag); if (seen.has(p.id)) continue; seen.add(p.id); lines.push({ pid: p.id, qty: p.pack === 1 ? int(1, p.form === 'PWD' ? 5 : p.mrp < 130 ? 2 : 1) : p.pack >= 100 ? 100 : pick([p.pack, 2 * p.pack, 2 * p.pack, 3 * p.pack, 3 * p.pack, Math.ceil(p.pack * 0.4), Math.ceil(p.pack * 0.6)]), disc: 0 }) }
        makeBill(Math.round(ts), b.id, regular?.c ?? (r() < 0.09 ? pick(data.customers) : null), lines.filter(l => sum(sellable(batches, l.pid, b.id, ts), x => x.qty) >= l.qty), staffId)
      })

      // Every third evening the purchase desk orders what has fallen below the reorder level.
      const left = Math.round((today - day) / DAY)
      if (!isToday && (left + BRANCHES.indexOf(b)) % 3 === 0) {
        const want = products.filter(p => !onOrder.has(b.id + p.id) && sum(sellable(batches, p.id, b.id, day), x => x.qty) <= reorderLevel(p, b.id) * (left <= 3 ? 1.8 : 1) && !(left < 9 && +p.id.slice(1) % 8 === 1))
        for (const s of SUPPLIERS) {
          const mine = want.filter(p => p.supplierId === s.id); if (!mine.length) continue
          const ts = day + int(1080, 1190) * 60000
          pos.push({ id: id('o'), no: `PO-${++seq.PO}`, ts, branch: b.id, supplierId: s.id, status: 'Ordered', expected: addDays(startOfDay(ts), int(2, 3)) + 10 * 3_600_000, by: 'u10', lines: mine.map(p => { const packs = Math.max(p.pack > 20 ? 2 : 5, Math.ceil((daily(p, b.id) * 24) / p.pack)); return { pid: p.id, packs, free: packs >= 20 && p.supplierId !== 's2' ? Math.floor(packs / 10) : 0, ptr: costOf(p) } }) })
          for (const p of mine) onOrder.add(b.id + p.id)
        }
      }
    }
  }
  // A few people bring something back the same day.
  for (let n = 47; n < data.bills.length; n += 113) {
    const b = data.bills[n], i = b.items[0], ts = b.ts + int(40, 150) * 60000; if (ts > now || b.refId || b.pays.some(p => p.mode === 'Credit')) continue
    const items = [{ ...i, qty: -i.qty, amt: -i.amt }], t = totals(items); batches.find(x => x.id === i.bid)!.qty += i.qty
    data.bills.push({ ...b, id: id('s'), no: `${BRANCHES.find(x => x.id === b.branch)!.code}-R${++seq.RT}`, ts, items, round: t.round, total: t.total, pays: [{ mode: 'Cash', amount: t.total }], earned: b.custId ? -pointsFor(-t.total, data.settings) : 0, refId: b.id })
  }
  data.bills.sort((a, b) => a.ts - b.ts)

  // Some opening batches of slow movers turn out to be short-dated. Their past bills carry the same expiry.
  const bought = new Set(pos.flatMap(p => p.receipt?.lines.map(l => l.bid) ?? [])), lastSold = new Map<string, number>()
  for (const b of data.bills) for (const i of b.items) lastSold.set(i.bid, b.ts)
  const months = [-1, 1, 2, 0, 3, 4, 1, 5, 2, -1, 3, 0], seen = { main: 0, ram: 0, mad: 0 }
  for (const b of batches.filter(b => b.qty > 0 && !bought.has(b.id) && WEIGHTS[b.pid] < 26)) {
    const n = seen[b.branch], m = months[(n + BRANCHES.findIndex(x => x.id === b.branch) * 5) % months.length]
    if (n >= 12 || (m < 0 && (lastSold.get(b.id) ?? 0) >= fromFirst(thisMonth))) continue
    seen[b.branch]++; b.exp = addMonths(thisMonth, m)
    for (const s of data.bills) for (const i of s.items) if (i.bid === b.id) i.exp = b.exp
  }

  // Supplier payments on their due date, except the few still open.
  for (const po of pos) if (po.receipt && po.receipt.due < now && +po.no.slice(3) % 9 !== 0) data.payments.push({ id: id('m'), ts: Math.min(now, startOfDay(po.receipt.due) + 12 * 3_600_000), branch: po.branch, kind: 'supplier', partyId: po.supplierId, amount: po.receipt.total, mode: 'Bank', note: po.no })
  // Most credit is collected within ten days.
  for (const b of data.bills) { const c = b.pays.find(p => p.mode === 'Credit'); if (c && addDays(b.ts, 10) < now && r() < 0.8) data.payments.push({ id: id('m'), ts: addDays(b.ts, int(3, 10)), branch: b.branch, kind: 'customer', partyId: b.custId!, amount: c.amount, mode: r() < 0.6 ? 'UPI' : 'Cash', note: b.no }) }

  for (let m = start; m <= today; m = startOfDay(new Date(new Date(m).getFullYear(), new Date(m).getMonth() + 1, 1))) {
    const put = (d: number, branch: BranchId, head: string, amount: number, mode: 'Cash' | 'UPI' | 'Bank', note = '') => { const ts = addDays(m, d - 1) + 12.5 * 3_600_000; if (ts < now) data.expenses.push({ id: id('e'), ts, branch, head, amount, mode, note }) }
    put(3, 'main', 'Rent', 22000, 'Bank'); put(3, 'ram', 'Rent', 13000, 'Bank'); put(3, 'mad', 'Rent', 11500, 'Bank')
    put(8, 'main', 'Electricity', 4860, 'UPI'); put(9, 'ram', 'Electricity', 2710, 'UPI'); put(9, 'mad', 'Electricity', 2395, 'UPI')
    put(5, 'main', 'Internet', 1179, 'UPI'); put(6, 'main', 'Printer rolls and covers', 640, 'Cash'); put(12, 'main', 'Cleaning', 450, 'Cash'); put(11, 'ram', 'Delivery', 380, 'Cash'); put(13, 'mad', 'Repairs', 950, 'Cash', 'Fridge door seal')
    put(20, 'main', 'Delivery', 520, 'Cash'); put(24, 'ram', 'Cleaning', 400, 'Cash')
  }

  // Transfers at each stage, moving real batches.
  const tr = (daysAgo: number, from: BranchId, to: BranchId, name: string, packs: number, upto: number, note: string) => {
    const enough = (x: Product) => sum(sellable(batches, x.id, from, now), b => b.qty) > packs * x.pack * 2
    const p = products.find(x => x.name.startsWith(name) && enough(x)) ?? products.find(x => x.pack === 15 && enough(x) && !data.transfers.some(t => t.lines[0].pid === x.id))
    if (!p) return
    const qty = packs * p.pack, ts = Math.min(now - 3_600_000, addDays(today, -daysAgo) + 10 * 3_600_000)
    const stages = (['Requested', 'Approved', 'In transit', 'Received'] as const).slice(0, upto), by = [to === 'ram' ? 'u6' : to === 'mad' ? 'u8' : 'u2', 'u1', 'u10', to === 'ram' ? 'u6' : 'u8']
    const log = stages.map((status, i) => ({ ts: Math.min(now - (4 - i) * 60000, ts + i * 5 * 3_600_000), by: by[i], status }))
    const alloc = upto >= 3 ? allocate(batches, { pid: p.id, qty }, from, now).allocs.map(a => ({ pid: p.id, bid: a.batch.id, no: a.batch.no, exp: a.batch.exp, mrp: a.batch.mrp, cost: a.batch.cost, qty: a.qty, supplierId: a.batch.supplierId })) : []
    for (const a of alloc) { batches.find(b => b.id === a.bid)!.qty -= a.qty; if (upto === 4) batches.push({ id: id('b'), pid: a.pid, branch: to, no: a.no, exp: a.exp, mrp: a.mrp, cost: a.cost, qty: a.qty, supplierId: a.supplierId }) }
    data.transfers.push({ id: id('t'), no: `TR-${++seq.TR}`, ts, from, to, lines: [{ pid: p.id, qty }], status: stages[upto - 1], note, alloc, log })
  }
  tr(9, 'main', 'ram', 'Cetirizine', 5, 4, ''); tr(6, 'ram', 'mad', 'Vitamin C', 3, 4, 'Cleared the shelf at Ramapuram'); tr(4, 'main', 'mad', 'Pantoprazole', 4, 4, '')
  tr(1, 'main', 'mad', 'Calcium', 4, 3, ''); tr(1, 'main', 'ram', 'Paracetamol 500', 5, 2, 'Fever cases up this week'); tr(0, 'main', 'ram', 'Metformin', 4, 1, 'Two regulars due tomorrow'); tr(0, 'ram', 'mad', 'ORS', 10, 1, '')

  // Last month's payroll is left waiting, so the demo can show someone approving it.
  const log = (ts: number, by: string, kind: Data['audit'][number]['kind'], area: string, text: string) => { if (ts <= now) data.audit.push({ id: id('l'), ts, by, kind, area, text }) }
  const since = addDays(today, -7)
  for (const b of data.bills) if (b.ts > since) log(b.ts, b.staffId, 'Create', 'Billing', b.refId ? `Return ${b.no}, ₹${-b.total}` : `Bill ${b.no} for ₹${b.total}`)
  for (const p of pos) { if (p.ts > since) log(p.ts, p.by, 'Create', 'Purchases', `Order ${p.no} to ${SUPPLIERS.find(s => s.id === p.supplierId)!.name}`); if (p.receipt && p.receipt.ts > since) log(p.receipt.ts, p.by, 'Update', 'Purchases', `Received ${p.no}, bill ${p.receipt.billNo}`) }
  for (const a of data.attendance) if (a.in > since) { log(a.in, a.staffId, 'Login', 'Attendance', 'Clocked in'); if (a.out) log(a.out, a.staffId, 'Login', 'Attendance', 'Clocked out') }
  for (const t of data.transfers) for (const l of t.log) log(l.ts, l.by, l.status === 'Approved' ? 'Approve' : l.status === 'Requested' ? 'Create' : 'Update', 'Transfers', `${t.no} ${l.status.toLowerCase()}`)
  data.audit.sort((a, b) => a.ts - b.ts)
  return data
}
const fromFirst = (m: string) => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).getTime()

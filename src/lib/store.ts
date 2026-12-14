import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { allocate, byId, cashExpected, makeItems, payrollRows, pointsFor, receiptTotals, sum, totals } from './calc'
import { BRANCHES, type PageId } from './catalog'
import { addDays, dayKey, round2 } from './format'
import { seed } from './seed'
import type { Audit, Batch, Bill, BranchId, Customer, Data, Draft, Expense, Pay, PO, POLine, Product, ReceiptLine, Role, Scope, Settings, Staff, Supplier, Transfer } from './types'

export const uid = (k = 'x') => k + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export const blankDraft = (): Draft => ({ id: uid('d'), custId: null, doctor: '', patient: '', lines: [], disc: 0, points: false })

export interface UI { userId: string | null; scope: Scope; page: PageId; tab: string; drafts: Draft[]; draftId: string }
interface Actions {
  login(id: string): void; logout(): void; go(page: PageId, tab?: string): void; setScope(s: Scope): void; reset(): void
  draft(fn: (d: Draft) => void): void; newDraft(): void; openDraft(id: string): void; dropDraft(id: string): void
  saveBill(pays: Pay[], approvedBy?: string): Bill
  returnBill(id: string, qty: Record<number, number>, mode: Pay['mode']): Bill
  addProduct(p: Omit<Product, 'id'>, opening?: { no: string; exp: string; qty: number; cost: number }): string
  addBatch(b: Omit<Batch, 'id'>): void
  adjust(bid: string, qty: number, reason: string): void
  returnToSupplier(bids: string[]): string[]
  createPO(supplierId: string, branch: BranchId, lines: POLine[]): string
  receivePO(id: string, billNo: string, lines: Omit<ReceiptLine, 'bid'>[]): void
  cancelPO(id: string): void
  paySupplier(id: string, branch: BranchId, amount: number, mode: 'Cash' | 'UPI' | 'Bank', note: string): void
  addSupplier(s: Omit<Supplier, 'id'>): void
  createTransfer(from: BranchId, to: BranchId, lines: Transfer['lines'], note: string): void
  moveTransfer(id: string, status: Transfer['status']): void
  addCustomer(c: Omit<Customer, 'id' | 'since'>): string
  collect(custId: string, amount: number, mode: 'Cash' | 'UPI' | 'Bank'): void
  remind(custId: string, pids: string[]): void
  addStaff(s: Omit<Staff, 'id'>): void; editStaff(id: string, patch: Partial<Staff>): void
  clock(staffId: string): 'in' | 'out'
  saveSettings(patch: Partial<Settings>): void
  approvePayroll(month: string): void
  addExpense(e: Omit<Expense, 'id' | 'ts'>): void
  closeDay(branch: BranchId, counted: number, note: string): void
  togglePerm(role: Role, perm: string): void
}
export type Store = Data & UI & Actions

// Bill lines are stored as plain rows so two months of bills stay well inside the browser's limit.
const F = ['pid', 'bid', 'no', 'exp', 'qty', 'mrp', 'pack', 'disc', 'gst', 'cost', 'amt'] as const
const KEY = 'pharmastock360.v3'
const d0 = blankDraft()
const freshUI = (): UI => ({ userId: null, scope: 'all', page: 'dashboard', tab: '', drafts: [d0], draftId: d0.id })
function load(): Data & UI {
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s.bills && s.drafts?.length) { s.bills.forEach((b: { items: unknown }) => { b.items = (b.items as unknown[][]).map(a => Object.fromEntries(F.map((k, i) => [k, a[i]]))) }); return s } } } catch { /* a blocked or damaged store falls back to fresh sample data */ }
  return { ...seed(), ...freshUI() }
}

/** The branch new work is posted to when "All branches" is showing. */
export const workBranch = (s: { scope: Scope; userId: string | null; staff: Staff[] }): BranchId => (s.scope !== 'all' ? s.scope : s.staff.find(x => x.id === s.userId)?.branch ?? 'main')
export const can = (s: { userId: string | null; staff: Staff[]; perms: Data['perms'] }, perm: string) => { const u = s.staff.find(x => x.id === s.userId); return !!u && (u.role === 'Owner' || s.perms[u.role].includes(perm)) }

export const useStore = create<Store>()(immer((set, get) => {
  const log = (s: Data & UI, kind: Audit['kind'], area: string, text: string) => { s.audit.push({ id: uid('l'), ts: Date.now(), by: s.userId ?? 'u1', kind, area, text }) }
  const name = (s: Data, pid: string) => s.products.find(p => p.id === pid)?.name ?? ''
  const must = (perm: string) => { if (!can(get(), perm)) throw new Error('Your role cannot do this. Ask the owner to change it in Users and audit.') }
  return {
    ...load(),
    login: id => set(s => {
      const u = s.staff.find(x => x.id === id)!; s.userId = id
      const all = u.role === 'Owner' || s.perms[u.role].includes('branches')
      s.scope = all ? 'all' : u.branch
      const open = u.role === 'Owner' ? 'dashboard' : (s.perms[u.role].find(p => p.startsWith('page:')) ?? 'page:pos').slice(5); s.page = open as PageId; s.tab = ''
      log(s, 'Login', 'Session', `Opened as ${u.role.toLowerCase()}`)
    }),
    logout: () => set(s => { log(s, 'Login', 'Session', 'Switched user'); s.userId = null }),
    go: (page, tab = '') => set(s => { s.page = page; s.tab = tab }),
    setScope: x => set(s => { s.scope = x }),
    reset: () => { const u = get().userId; set(s => { Object.assign(s, seed(), freshUI(), { userId: u }) }) },

    draft: fn => set(s => { fn(s.drafts.find(d => d.id === s.draftId)!) }),
    newDraft: () => set(s => { const empty = s.drafts.find(d => !d.lines.length && !d.custId); if (empty) { s.draftId = empty.id; return } const d = blankDraft(); s.drafts.push(d); s.draftId = d.id }),
    openDraft: id => set(s => { s.draftId = id }),
    dropDraft: id => set(s => { s.drafts = s.drafts.filter(d => d.id !== id); if (!s.drafts.length) s.drafts = [blankDraft()]; if (s.draftId === id) s.draftId = s.drafts[s.drafts.length - 1].id }),

    saveBill: (pays, approvedBy) => {
      const g = get(), branch = workBranch(g), d = g.drafts.find(x => x.id === g.draftId)!, pm = byId(g.products)
      if (!d.lines.length) throw new Error('Add a medicine first.')
      const { items, short } = makeItems(d, pm, g.batches, branch)
      if (short.length) throw new Error(`Not enough stock of ${name(g, short[0])}.`)
      if (d.lines.some(l => pm.get(l.pid)!.sched) && (!d.doctor.trim() || !d.patient.trim())) throw new Error('Schedule H medicines need the patient and doctor name.')
      const t = totals(items)
      if (Math.abs(sum(pays, p => p.amount) - t.total) > 0.01) throw new Error('The payment does not match the bill total.')
      if (pays.some(p => p.mode === 'Credit') && !d.custId) throw new Error('Choose a customer before selling on credit.')
      const code = BRANCHES.find(b => b.id === branch)!.code, used = sum(pays.filter(p => p.mode === 'Points'), p => p.amount)
      const bill: Bill = { id: uid('s'), no: `${code}-${g.seq[code] + 1}`, ts: Date.now(), branch, custId: d.custId, staffId: g.userId!, doctor: d.doctor.trim(), patient: d.patient.trim(), items, disc: d.disc, round: t.round, total: t.total, pays: pays.filter(p => p.amount), used, earned: d.custId ? pointsFor(t.total - used, g.settings) : 0, ...(approvedBy ? { approvedBy } : {}) }
      set(s => {
        s.seq[code]++
        for (const i of items) s.batches.find(b => b.id === i.bid)!.qty -= i.qty
        s.bills.push(bill)
        log(s, 'Create', 'Billing', `Bill ${bill.no} for ₹${bill.total}`)
        if (approvedBy) s.audit.push({ id: uid('l'), ts: Date.now(), by: approvedBy, kind: 'Approve', area: 'Billing', text: `Discount on ${bill.no}` })
        const n = blankDraft(); s.drafts = [...s.drafts.filter(x => x.id !== d.id), n]; s.draftId = n.id
      })
      return bill
    },
    returnBill: (id, qty, mode) => {
      must('refund')
      const g = get(), b = g.bills.find(x => x.id === id)!, code = BRANCHES.find(x => x.id === b.branch)!.code
      const items = b.items.flatMap((i, n) => { const q = Math.min(i.qty, qty[n] || 0); return q > 0 ? [{ ...i, qty: -q, amt: round2((-i.amt * q) / i.qty) }] : [] })
      if (!items.length) throw new Error('Enter how many are coming back.')
      const t = totals(items)
      const ret: Bill = { ...b, id: uid('s'), no: `${code}-R${g.seq.RT + 1}`, ts: Date.now(), staffId: g.userId!, items, round: t.round, total: t.total, pays: [{ mode, amount: t.total }], used: 0, earned: b.custId ? -pointsFor(-t.total, g.settings) : 0, refId: b.id }
      set(s => {
        s.seq.RT++
        for (const i of items) { const x = s.batches.find(b => b.id === i.bid); if (x) x.qty -= i.qty }
        s.bills.push(ret); log(s, 'Create', 'Billing', `Return ${ret.no} against ${b.no}, ₹${-ret.total}`)
      })
      return ret
    },

    addProduct: (p, o) => {
      must('stock'); const id = uid('p')
      set(s => { s.products.push({ ...p, id }); log(s, 'Create', 'Stock', `Added ${p.name}`) })
      if (o) get().addBatch({ pid: id, branch: workBranch(get()), no: o.no, exp: o.exp, qty: o.qty, cost: o.cost, mrp: p.mrp, supplierId: p.supplierId })
      return id
    },
    addBatch: b => { must('stock'); set(s => { const id = uid('b'); s.batches.push({ ...b, id }); s.adjustments.push({ id: uid('j'), ts: Date.now(), branch: b.branch, pid: b.pid, bid: id, no: b.no, qty: b.qty, reason: 'Opening stock', by: s.userId! }); log(s, 'Create', 'Stock', `Batch ${b.no} of ${name(s, b.pid)}, ${b.qty} units`) }) },
    adjust: (bid, q, reason) => { must('stock'); set(s => { const b = s.batches.find(x => x.id === bid)!; if (b.qty + q < 0) throw new Error('That is more than the batch holds.'); b.qty += q; s.adjustments.push({ id: uid('j'), ts: Date.now(), branch: b.branch, pid: b.pid, bid, no: b.no, qty: q, reason, by: s.userId! }); log(s, 'Update', 'Stock', `${name(s, b.pid)} batch ${b.no}: ${q > 0 ? '+' : '−'}${Math.abs(q)} (${reason.toLowerCase()})`) }) },
    returnToSupplier: bids => {
      must('stock'); const nos: string[] = []
      set(s => {
        const groups = new Map<string, Batch[]>()
        for (const b of s.batches) if (bids.includes(b.id) && b.qty > 0) { const k = b.supplierId + '|' + b.branch; groups.set(k, [...(groups.get(k) ?? []), b]) }
        for (const [k, list] of groups) {
          const [supplierId, branch] = k.split('|') as [string, BranchId]
          const lines = list.map(b => { const p = s.products.find(x => x.id === b.pid)!; return { pid: b.pid, bid: b.id, no: b.no, exp: b.exp, qty: b.qty, value: round2((b.qty * b.cost) / p.pack * (1 + p.gst / 100)) } })
          const no = `DN-${100 + s.returns.length + 1}`; nos.push(no)
          s.returns.push({ id: uid('r'), no, ts: Date.now(), branch, supplierId, lines, total: Math.round(sum(lines, l => l.value)) })
          for (const b of list) b.qty = 0
          log(s, 'Create', 'Stock', `Debit note ${no}: ${lines.length} batches returned to ${s.suppliers.find(x => x.id === supplierId)?.name}`)
        }
      })
      return nos
    },

    createPO: (supplierId, branch, lines) => {
      must('po'); const no = `PO-${get().seq.PO + 1}`
      set(s => { s.seq.PO++; s.pos.push({ id: uid('o'), no, ts: Date.now(), branch, supplierId, lines, status: 'Ordered', expected: addDays(Date.now(), 2), by: s.userId! }); log(s, 'Create', 'Purchases', `Order ${no} to ${s.suppliers.find(x => x.id === supplierId)?.name}`) })
      return no
    },
    receivePO: (id, billNo, lines) => {
      must('po')
      set(s => {
        const po = s.pos.find(x => x.id === id)!, pm = byId(s.products), ts = Date.now(); if (po.status !== 'Ordered') throw new Error('This order is already closed.')
        const done = lines.filter(l => l.packs + l.free > 0).map(l => ({ ...l, bid: uid('b') }))
        for (const l of done) { const p = s.products.find(x => x.id === l.pid)!; s.batches.push({ id: l.bid, pid: l.pid, branch: po.branch, no: l.no, exp: l.exp, mrp: l.mrp, cost: round2((l.ptr * l.packs) / (l.packs + l.free)), qty: (l.packs + l.free) * p.pack, supplierId: po.supplierId }); p.mrp = l.mrp }
        po.status = 'Received'; po.receipt = { ts, billNo, lines: done, ...receiptTotals(done, pm), due: addDays(ts, s.suppliers.find(x => x.id === po.supplierId)!.terms) }
        log(s, 'Update', 'Purchases', `Received ${po.no}, bill ${billNo}`)
      })
    },
    cancelPO: id => { must('po'); set(s => { const p = s.pos.find(x => x.id === id)!; p.status = 'Cancelled'; log(s, 'Delete', 'Purchases', `Cancelled ${p.no}`) }) },
    paySupplier: (id, branch, amount, mode, note) => { must('money'); set(s => { s.payments.push({ id: uid('m'), ts: Date.now(), branch, kind: 'supplier', partyId: id, amount, mode, note }); log(s, 'Create', 'Accounts', `Paid ₹${amount} to ${s.suppliers.find(x => x.id === id)?.name}`) }) },
    addSupplier: x => { must('po'); set(s => { s.suppliers.push({ ...x, id: uid('s') }); log(s, 'Create', 'Purchases', `Added supplier ${x.name}`) }) },

    createTransfer: (from, to, lines, note) => set(s => { const no = `TR-${++s.seq.TR}`, ts = Date.now(); s.transfers.push({ id: uid('t'), no, ts, from, to, lines, status: 'Requested', note, alloc: [], log: [{ ts, by: s.userId!, status: 'Requested' }] }); log(s, 'Create', 'Transfers', `${no} requested`) }),
    moveTransfer: (id, status) => {
      if (status === 'Approved' || status === 'Rejected') must('transfer'); else must('stock')
      set(s => {
        const t = s.transfers.find(x => x.id === id)!
        if (status === 'In transit') for (const l of t.lines) {
          const a = allocate(s.batches, l, t.from); if (a.short) throw new Error(`${BRANCHES.find(b => b.id === t.from)!.name} no longer has enough ${name(s, l.pid)}.`)
          for (const { batch: b, qty } of a.allocs) { t.alloc.push({ pid: b.pid, bid: b.id, no: b.no, exp: b.exp, mrp: b.mrp, cost: b.cost, qty, supplierId: b.supplierId }); s.batches.find(x => x.id === b.id)!.qty -= qty }
        }
        if (status === 'Received') for (const a of t.alloc) { const x = s.batches.find(b => b.branch === t.to && b.pid === a.pid && b.no === a.no && b.exp === a.exp); if (x) x.qty += a.qty; else s.batches.push({ id: uid('b'), pid: a.pid, branch: t.to, no: a.no, exp: a.exp, mrp: a.mrp, cost: a.cost, qty: a.qty, supplierId: a.supplierId }) }
        t.status = status; t.log.push({ ts: Date.now(), by: s.userId!, status }); log(s, status === 'Approved' ? 'Approve' : 'Update', 'Transfers', `${t.no} ${status.toLowerCase()}`)
      })
    },

    addCustomer: c => { const id = uid('c'); set(s => { s.customers.push({ ...c, id, since: Date.now() }); log(s, 'Create', 'Customers', `Added ${c.name}`) }); return id },
    collect: (custId, amount, mode) => set(s => { s.payments.push({ id: uid('m'), ts: Date.now(), branch: workBranch(s), kind: 'customer', partyId: custId, amount, mode, note: '' }); log(s, 'Create', 'Accounts', `Collected ₹${amount} from ${s.customers.find(x => x.id === custId)?.name}`) }),
    remind: (custId, pids) => set(s => { s.reminders.push({ id: uid('w'), ts: Date.now(), custId, pids, by: s.userId! }); log(s, 'Create', 'Customers', `Refill reminder for ${s.customers.find(x => x.id === custId)?.name}`) }),

    addStaff: x => { must('users'); set(s => { s.staff.push({ ...x, id: uid('u') }); log(s, 'Create', 'Users', `Added ${x.name} as ${x.role.toLowerCase()}`) }) },
    editStaff: (id, patch) => { must('users'); set(s => { const u = s.staff.find(x => x.id === id)!; Object.assign(u, patch); log(s, 'Update', 'Users', patch.role ? `${u.name} is now ${u.role.toLowerCase()}` : patch.active === undefined ? `Updated ${u.name}` : `${u.name} ${u.active ? 'turned on' : 'turned off'}`) }) },
    clock: staffId => {
      const day = dayKey(Date.now()), now = Date.now(), open = get().attendance.find(a => a.staffId === staffId && a.day === day && a.out === null)
      set(s => { if (open) s.attendance.find(a => a.id === open.id)!.out = now; else s.attendance.push({ id: uid('a'), staffId, day, in: now, out: null }); s.audit.push({ id: uid('l'), ts: now, by: staffId, kind: 'Login', area: 'Attendance', text: open ? 'Clocked out' : 'Clocked in' }) })
      return open ? 'out' : 'in'
    },
    saveSettings: patch => set(s => { Object.assign(s.settings, patch); if (patch.slabs) log(s, 'Update', 'Payroll', 'Changed incentive rules') }),
    approvePayroll: month => {
      must('payroll'); const g = get(); if (g.payroll.some(p => p.month === month)) return
      const rows = payrollRows(g, month)
      set(s => { const ts = Date.now(); s.payroll.push({ month, ts, by: s.userId!, rows: rows.map(r => ({ staffId: r.staffId, net: r.net })) }); for (const r of rows) s.payments.push({ id: uid('m'), ts, branch: s.staff.find(x => x.id === r.staffId)!.branch, kind: 'salary', partyId: r.staffId, amount: r.net, mode: 'Bank', note: month }); log(s, 'Approve', 'Payroll', `Payroll for ${month}`) })
    },
    addExpense: e => { must('money'); set(s => { s.expenses.push({ ...e, id: uid('e'), ts: Date.now() }); log(s, 'Create', 'Accounts', `Expense ${e.head}, ₹${e.amount}`) }) },
    closeDay: (branch, counted, note) => { must('money'); const expected = round2(cashExpected(get(), branch, dayKey(Date.now()))); set(s => { const day = dayKey(Date.now()); s.closes = s.closes.filter(c => !(c.day === day && c.branch === branch)); s.closes.push({ id: uid('k'), day, branch, expected, counted, by: s.userId!, ts: Date.now(), note }); log(s, 'Approve', 'Accounts', `Closed the day at ${BRANCHES.find(b => b.id === branch)!.name}`) }) },
    togglePerm: (role, perm) => { must('users'); set(s => { const l = s.perms[role], i = l.indexOf(perm); if (i < 0) l.push(perm); else l.splice(i, 1); log(s, 'Update', 'Users', `${role}: ${perm.replace('page:', 'screen ')} ${i < 0 ? 'on' : 'off'}`) }) },
  }
}))

// Saved in this browser a moment after each change.
let timer = 0, dirty = false
const flush = () => { if (!dirty) return; dirty = false; const s = useStore.getState(); try { localStorage.setItem(KEY, JSON.stringify({ ...s, bills: s.bills.map(b => ({ ...b, items: b.items.map(i => F.map(k => i[k])) })) })) } catch { /* private window or storage full: the demo still works, it just is not remembered */ } }
if (typeof window !== 'undefined') { useStore.subscribe(() => { dirty = true; clearTimeout(timer); timer = window.setTimeout(flush, 400) }); window.addEventListener('pagehide', flush) }

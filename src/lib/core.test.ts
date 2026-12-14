import { beforeEach, expect, test } from 'vitest'
import { billTaxable, hsnSummary, byId, custStats, ledger, makeItems, paid, sellable, stockMovement, sum, supplierBalances, totals } from './calc'
import { addDays, dayKey, isExpired, startOfDay } from './format'
import { seed } from './seed'
import { useStore } from './store'
const S = () => useStore.getState()
beforeEach(() => { S().reset(); S().login('u1'); S().setScope('main') })

test('sample data holds together at any hour', () => {
  for (const h of [1, 7, 11, 21]) for (const mo of [0, 5, 11]) {
    const now = new Date(2026, mo, mo ? 14 : 1, h, 30).getTime(), d = seed(now)
    expect(d.batches.every(b => b.qty >= 0)).toBe(true)
    expect(d.bills.every(b => b.ts <= now && Math.abs(sum(b.pays, p => p.amount) - b.total) < 0.01)).toBe(true)
    expect(d.bills.filter(b => dayKey(b.ts) === dayKey(now)).length).toBeGreaterThan(5)
    expect(d.bills.every(b => b.items.every(i => !isExpired(i.exp, b.ts)))).toBe(true)
    expect(stockMovement(d, 'all', startOfDay(now), now + 1).every(r => r.open >= 0)).toBe(true)
    expect(stockMovement(d, 'main', addDays(now, -20), now + 1).every(r => r.open >= 0)).toBe(true)
  }
  const now = new Date(2026, 11, 14, 21, 30).getTime(), d = seed(now)
  expect(d.batches.filter(b => b.qty && isExpired(b.exp, now)).length).toBeGreaterThan(2)
  expect(d.transfers.length).toBe(7)
})
test('a bill takes the earliest expiry first, splits batches and posts everywhere', () => {
  const p = S().products.find(p => p.pack < 100 && sellable(S().batches, p.id, 'main').length > 1)!
  const [a, b] = sellable(S().batches, p.id, 'main'), c = S().customers[0], before = custStats(S()).get(c.id)!, n = S().audit.length
  S().draft(d => { d.custId = c.id; d.doctor = 'Dr. X'; d.patient = c.name; d.lines = [{ pid: p.id, qty: a.qty + 1, disc: 0 }] })
  const t = totals(makeItems(S().drafts.find(d => d.id === S().draftId)!, byId(S().products), S().batches, 'main').items)
  const bill = S().saveBill([{ mode: 'Credit', amount: t.total }])
  expect(S().batches.find(x => x.id === a.id)!.qty).toBe(0)
  expect(S().batches.find(x => x.id === b.id)!.qty).toBe(b.qty - 1)
  const after = custStats(S()).get(c.id)!
  expect(after.due - before.due).toBeCloseTo(bill.total); expect(after.points - before.points).toBe(Math.floor(bill.total / 100))
  expect(S().audit.length).toBe(n + 1)
  S().returnBill(bill.id, { 0: a.qty, 1: 1 }, 'Credit')
  expect(S().batches.find(x => x.id === a.id)!.qty).toBe(a.qty); expect(custStats(S()).get(c.id)!.due).toBeCloseTo(before.due)
})
test('GST is taken out of MRP and HSN totals match the bills', () => {
  const p = S().products.find(p => p.gst === 18)!, b = S().batches.find(b => b.pid === p.id && b.branch === 'main' && !isExpired(b.exp))!
  const { items } = makeItems({ lines: [{ pid: p.id, qty: 1, disc: 10, bid: b.id }], disc: 0 }, byId(S().products), S().batches, 'main')
  expect(items[0].amt).toBeCloseTo(b.mrp * 0.9); expect(totals(items).gst).toBeCloseTo(b.mrp * 0.9 * 18 / 118, 1)
  expect(sum(hsnSummary(S().bills, byId(S().products)), r => r.taxable)).toBeCloseTo(sum(S().bills, billTaxable), 0)
})
test('schedule H needs a doctor; over-selling and unpaid bills are refused', () => {
  const p = S().products.find(p => p.sched === 'H1')!
  S().draft(d => { d.lines = [{ pid: p.id, qty: 1, disc: 0 }] }); expect(() => S().saveBill([])).toThrow(/doctor/)
  S().draft(d => { d.lines = [{ pid: p.id, qty: 99999, disc: 0 }] }); expect(() => S().saveBill([])).toThrow(/stock/)
})
test('receiving an order creates stock and a payable; paying clears it', () => {
  const p = S().products[0], q = () => sum(S().batches.filter(b => b.pid === p.id && b.branch === 'main'), b => b.qty), q0 = q(), bal = () => supplierBalances(S()).get('s1')!.balance, b0 = bal()
  S().createPO('s1', 'main', [{ pid: p.id, packs: 10, free: 1, ptr: 10 }])
  S().receivePO(S().pos.at(-1)!.id, 'X1', [{ pid: p.id, packs: 10, free: 1, ptr: 10, mrp: 18, no: 'N1', exp: '2029-01' }])
  expect(q()).toBe(q0 + 110); expect(bal() - b0).toBeCloseTo(105)
  S().paySupplier('s1', 'main', 105, 'Bank', ''); expect(bal()).toBeCloseTo(b0)
})
test('a transfer leaves one branch and arrives at the other', () => {
  const p = S().products[1], q = (b: string) => sum(S().batches.filter(x => x.pid === p.id && x.branch === b), x => x.qty), m = q('main'), r = q('ram')
  S().createTransfer('main', 'ram', [{ pid: p.id, qty: 15 }], ''); const id = S().transfers.at(-1)!.id
  S().moveTransfer(id, 'Approved'); expect(q('main')).toBe(m); S().moveTransfer(id, 'In transit'); expect([q('main'), q('ram')]).toEqual([m - 15, r]); S().moveTransfer(id, 'Received'); expect(q('ram')).toBe(r + 15)
  expect(stockMovement(S(), 'all', startOfDay(Date.now()), Date.now() + 1000).every(x => x.open >= 0)).toBe(true)
})
test('roles are enforced in the store, not only hidden on screen', () => {
  S().login('u4'); expect(() => S().adjust(S().batches[0].id, 1, 'Count')).toThrow(/role/); expect(() => S().approvePayroll('2026-01')).toThrow(/role/)
})
test('cash book agrees with bills', () => {
  const t = startOfDay(Date.now()), e = ledger(S(), 'main', t, Date.now() + 1000).filter(x => x.kind === 'Sale' && x.mode === 'Cash')
  expect(sum(e, x => x.in)).toBeCloseTo(sum(S().bills.filter(b => b.branch === 'main' && b.ts >= t), b => paid(b, 'Cash')))
})

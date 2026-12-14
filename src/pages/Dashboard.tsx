import { useMemo } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { batchValue, billProfit, byId, custStats, inScope, paid, refills, reorderLevel, sellable, sum, supplierBalances } from '../lib/calc'
import { BRANCHES, branchName } from '../lib/catalog'
import { addDays, addMonths, dayKey, dm, monthKey, monthName, num, plural, rs, short, startOfDay, time, weekday } from '../lib/format'
import { can, useStore } from '../lib/store'
import type { PageId } from '../lib/catalog'
import { Bars, Head, Line, Med, Table, Tag } from '../ui'

export function Dashboard() {
  const s = useStore(), scope = s.scope, f = inScope(scope), pm = useMemo(() => byId(s.products), [s.products])
  const now = Date.now(), today = startOfDay(now)
  const bills = useMemo(() => s.bills.filter(f), [s.bills, scope])
  const d = useMemo(() => {
    const t = bills.filter(b => b.ts >= today), wk = addDays(now, -7), last = bills.filter(b => b.ts >= startOfDay(wk) && b.ts <= wk)
    const by = new Map<string, number>(); for (const b of bills) by.set(dayKey(b.ts), (by.get(dayKey(b.ts)) ?? 0) + b.total)
    const days = Array.from({ length: 30 }, (_, i) => { const x = addDays(today, i - 29); return { x: dm(x), y: by.get(dayKey(x)) ?? 0, tip: `${weekday(x)}, ${dm(x)}${i === 29 ? ', so far' : ''}` } })
    const top = new Map<string, number>(); for (const b of bills) if (b.ts > addDays(today, -7)) for (const i of b.items) top.set(i.pid, (top.get(i.pid) ?? 0) + i.amt)
    return { t, sales: sum(t, b => b.total), last: sum(last, b => b.total), days, top: [...top].sort((a, b) => b[1] - a[1]).slice(0, 6) }
  }, [bills, today])
  const diff = d.last ? Math.round(((d.sales - d.last) / d.last) * 100) : 0

  const runway = useMemo(() => {
    const m = monthKey(now), cols = Array.from({ length: 7 }, (_, i) => ({ key: i ? addMonths(m, i - 1) : 'old', v: 0, n: 0 }))
    for (const b of s.batches) if (b.qty && f(b)) { const c = b.exp < m ? cols[0] : cols.find(c => c.key === b.exp); if (c) { c.v += batchValue(b, pm.get(b.pid)!); c.n++ } }
    const unit = [50, 100, 250, 500, 1000, 2500, 5000].find(u => Math.max(...cols.map(c => c.v)) / u <= 24) ?? 10000
    return { cols, unit }
  }, [s.batches, scope])

  const todo = useMemo(() => {
    const out: { n: number; t: string; sub: string; go: [PageId, string] }[] = [], add = (n: number, t: string, sub: string, ...go: [PageId, string]) => { if (n && can(s, 'page:' + go[0])) out.push({ n, t, sub, go }) }
    add(runway.cols[0].n, 'Expired batches to pull off the shelf', `${rs(runway.cols[0].v)} at cost`, 'inventory', 'expiry')
    const low = (scope === 'all' ? BRANCHES.map(b => b.id) : [scope]).flatMap(b => s.products.filter(p => sum(sellable(s.batches, p.id, b), x => x.qty) <= reorderLevel(p, b) && !s.pos.some(o => o.status === 'Ordered' && o.branch === b && o.lines.some(l => l.pid === p.id))))
    add(low.length, 'Medicines to reorder', 'At or below the reorder level', 'inventory', 'reorder')
    const rf = refills(s).filter(r => r.days <= 7 && !r.reminded); add(rf.length, 'Customers out of medicine this week', 'Send a refill reminder', 'customers', 'refills')
    add(s.pos.filter(p => f(p) && p.status === 'Ordered').length, 'Orders waiting to be received', 'Check the delivery and add the batches', 'purchase', 'orders')
    const tr = s.transfers.filter(t => (scope === 'all' || t.from === scope || t.to === scope) && ['Requested', 'In transit'].includes(t.status)); add(tr.length, 'Branch transfers need an answer', 'Approve or receive', 'transfers', '')
    const od = [...supplierBalances(s, scope).values()]; add(od.filter(x => x.overdue > 0).length, 'Suppliers are overdue', `${rs(sum(od, x => x.overdue))} past its due date`, 'accounts', 'payables')
    const due = [...custStats(s).values()].filter(x => x.due > 0); add(due.length, 'Customers owe money', `${rs(sum(due, x => x.due))} on credit`, 'accounts', 'receivables')
    return out
  }, [s.batches, s.pos, s.transfers, s.bills, s.payments, s.reminders, scope, runway])

  return <div>
    <Head title={scope === 'all' ? 'All branches today' : `${branchName(scope)} today`} sub={`${weekday(now)}, ${dm(now)}`}>{can(s, 'page:pos') && <button className="btn pri" onClick={() => s.go('pos')}><Plus size={17} />New bill</button>}</Head>
    <div className="cols">
      <section aria-label="Sales">
        <div className="row wrap" style={{ alignItems: 'flex-end', gap: '16px 38px', marginBottom: 16 }}>
          <div className="today"><span className="mid">Sales so far</span><strong>{rs(d.sales)}</strong></div>
          <div className="facts" style={{ padding: 0 }}>
            <div className="fact"><span>Same time last {weekday(now)}</span><strong className={diff < 0 ? 'bad' : 'ok'}>{diff > 0 ? '+' : diff < 0 ? '−' : ''}{Math.abs(diff)}%</strong></div>
            <div className="fact"><span>Bills</span><strong>{num(d.t.length)}</strong></div>
            {can(s, 'profit') && <div className="fact"><span>Gross profit</span><strong>{rs(sum(d.t, billProfit))}</strong></div>}
          </div>
        </div>
        <h3 style={{ marginBottom: 8 }}>Daily sales, last 30 days</h3>
        <Line data={d.days} fmt={rs} axis={short} h={262} label="Daily sales" />
      </section>
      <section><h2>To do</h2><ul className="todo" style={{ marginTop: 6 }}>{todo.map(t => <li key={t.t}><button onClick={() => s.go(...t.go)}><strong>{t.n}</strong><span><b>{t.t}</b><small>{t.sub}</small></span><ChevronRight size={17} /></button></li>)}</ul></section>
    </div>

    {can(s, 'page:inventory') && <section className="sec"><div className="sec-h"><h2>Stock running out of time</h2><span className="dim sm">Each tablet is {rs(runway.unit)} of stock at cost</span></div>
      <div className="runway">{runway.cols.map((c, i) => <button key={c.key} className={'r' + Math.min(2, i)} onClick={() => s.go('inventory', 'expiry')} title={`${plural(c.n, 'batch', 'batches')}, ${rs(c.v)}`}><div className="pack" aria-hidden>{Array.from({ length: Math.ceil(c.v / runway.unit) }, (_, n) => <i key={n} />)}</div><b>{i === 0 ? 'Expired' : i === 1 ? 'This month' : monthName(c.key)}</b><span>{c.n ? <>{rs(c.v)}, {plural(c.n, 'batch', 'batches')}</> : 'Nothing'}</span></button>)}</div></section>}

    <div className="cols even sec" style={{ gap: 44 }}>
      <section><div className="sec-h"><h2>How customers paid today</h2></div><Bars fmt={rs} rows={(['UPI', 'Cash', 'Card', 'Credit'] as const).map(m => ({ k: m, v: sum(d.t, b => paid(b, m)) }))} />
        {scope === 'all' && <><h2 style={{ margin: '26px 0 12px' }}>Branches today</h2><Bars fmt={rs} rows={BRANCHES.map(b => ({ k: b.name, v: sum(d.t.filter(x => x.branch === b.id), x => x.total) }))} /></>}</section>
      <section><div className="sec-h"><h2>Best sellers this week</h2></div><Table id={x => x[0]} rows={d.top} cols={[{ k: 'm', h: 'Medicine', r: x => <Med p={pm.get(x[0])!} /> }, { k: 's', h: 'Sales', num: true, r: x => rs(x[1]) }, { k: 'q', h: 'In stock', num: true, r: x => { const p = pm.get(x[0])!, q = sum(s.batches.filter(b => b.pid === p.id && f(b) && b.qty), b => b.qty); return q <= reorderLevel(p, scope) ? <Tag t="warn">{num(q)} low</Tag> : num(q) } }]} /></section>
    </div>
    <section className="sec"><div className="sec-h"><h2>Latest bills</h2>{can(s, 'page:pos') && <button className="link" onClick={() => s.go('pos', 'past')}>See all bills</button>}</div>
      <Table id={b => b.id} rows={d.t.slice(-7).reverse()} onRow={can(s, 'page:pos') ? b => s.go('pos', b.id) : undefined} cols={[{ k: 'n', h: 'Bill', r: b => <b>{b.no}</b> }, { k: 't', h: 'Time', r: b => <span className="nowrap">{time(b.ts)}</span> }, { k: 'c', h: 'Customer', r: b => s.customers.find(c => c.id === b.custId)?.name ?? <span className="dim">Walk-in</span> }, { k: 's', h: 'Billed by', hide: true, r: b => s.staff.find(u => u.id === b.staffId)?.name }, { k: 'p', h: 'Paid by', hide: true, r: b => b.pays.map(p => p.mode).join(' + ') }, { k: 'a', h: 'Amount', num: true, r: b => rs(b.total) }]} /></section>
  </div>
}

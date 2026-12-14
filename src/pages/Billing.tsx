import { useEffect, useMemo, useRef, useState } from 'react'
import { MessageCircle, Plus, Printer, ScanLine, Search, Undo2, UserPlus, X } from 'lucide-react'
import { allocate, billProfit, byId, custStats, inScope, makeItems, refills, sellable, sum, totals } from '../lib/calc'
import { branchName } from '../lib/catalog'
import { date, dayKey, daysToExpiry, dm, exp, num, plural, rs, rs2, time } from '../lib/format'
import { can, useStore, workBranch } from '../lib/store'
import { DOCTORS } from '../lib/catalog'
import type { Bill, Pay, PayMode, Product } from '../lib/types'
import { Avatar, Empty, Fact, Field, FormModal, Head, Med, Modal, openWhatsApp, packs, Phone, print, Receipt, run, SearchBox, Seg, Strip, Table, Tabs, Tag } from '../ui'
import { CustomerForm } from './Customers'

export function Billing() {
  const tab = useStore(s => s.tab), go = useStore(s => s.go)
  return tab ? <PastBills open={tab === 'past' ? '' : tab} back={() => go('pos')} /> : <Counter />
}

function Counter() {
  const s = useStore(), branch = workBranch(s), d = s.drafts.find(x => x.id === s.draftId)!, pm = useMemo(() => byId(s.products), [s.products])
  const [q, setQ] = useState(''), [hi, setHi] = useState(0), [openHits, setOpen] = useState(false), [sel, setSel] = useState(''), [mode, setMode] = useState<PayMode>('UPI')
  const [cash, setCash] = useState(''), [split, setSplit] = useState<Record<string, string> | null>(null), [approve, setApprove] = useState(false), [saved, setSaved] = useState<Bill | null>(null), [addCust, setAddCust] = useState(false), [cq, setCq] = useState('')
  const scan = useRef<HTMLInputElement>(null), custIn = useRef<HTMLInputElement>(null)
  const stock = useMemo(() => { const m = new Map<string, number>(); for (const b of s.batches) if (b.branch === branch && b.qty && daysToExpiry(b.exp) >= 0) m.set(b.pid, (m.get(b.pid) ?? 0) + b.qty); return m }, [s.batches, branch])

  const hits = useMemo(() => {
    const t = q.trim().toLowerCase(); if (!t) return []
    const w = t.split(/\s+/)
    return s.products.filter(p => p.barcode === t || w.every(x => `${p.name} ${p.salt} ${p.maker} ${p.form}`.toLowerCase().includes(x))).sort((a, b) => +((stock.get(b.id) ?? 0) > 0) - +((stock.get(a.id) ?? 0) > 0) || +b.name.toLowerCase().startsWith(t) - +a.name.toLowerCase().startsWith(t)).slice(0, 9)
  }, [q, s.products, stock])
  const lines = d.lines.map(l => ({ l, p: pm.get(l.pid)!, a: allocate(s.batches, l, branch) }))
  const { items, gross } = makeItems(d, pm, s.batches, branch), t = totals(items)
  const cust = s.customers.find(c => c.id === d.custId), stat = useMemo(() => custStats(s), [s.bills, s.payments, s.customers]).get(d.custId ?? '')
  const rx = lines.some(x => x.p.sched), maxDisc = Math.max(0, ...items.map(i => i.disc)), pts = d.points && stat ? Math.min(stat.points, t.total) : 0, toPay = t.total - pts
  const cur = lines.find(x => x.l.pid === sel) ?? lines.at(-1)
  const refill = cust && refills(s).find(r => r.cust.id === cust.id)

  const add = (p: Product, qty?: number) => {
    const have = stock.get(p.id) ?? 0; if (!have) { run(() => { throw new Error(`${p.name} is out of stock at ${branchName(branch)}.`) }); return }
    s.draft(d => { const l = d.lines.find(l => l.pid === p.id), n = qty ?? p.pack; if (l) l.qty = Math.min(have, l.qty + n); else d.lines.push({ pid: p.id, qty: Math.min(have, n), disc: 0 }) })
    setSel(p.id); setQ(''); setHi(0); scan.current?.focus()
  }
  const setQty = (pid: string, n: number) => s.draft(d => { const l = d.lines.find(l => l.pid === pid)!; l.qty = Math.max(1, Math.min(stock.get(pid) ?? 1, Math.round(n) || 1)) })
  const swap = (from: string, to: Product) => { s.draft(d => { const l = d.lines.find(l => l.pid === from)!; if (d.lines.some(x => x.pid === to.id)) d.lines = d.lines.filter(x => x.pid !== from); else { l.pid = to.id; delete l.bid; l.qty = Math.min(l.qty, stock.get(to.id)!) } }); setSel(to.id) }

  const save = (approver?: string) => {
    if (maxDisc > s.settings.maxDisc && !can(s, 'overdiscount') && !approver) { setApprove(true); return }
    const pays: Pay[] = split ? (Object.entries(split).map(([m, a]) => ({ mode: m as PayMode, amount: +a || 0 }))).filter(p => p.amount) : toPay ? [{ mode, amount: toPay }] : []
    if (pts) pays.push({ mode: 'Points', amount: pts })
    const credit = sum(pays.filter(p => p.mode === 'Credit'), p => p.amount)
    const b = run(() => { if (credit && cust && stat && stat.due + credit > cust.creditLimit) throw new Error(`${cust.name} would pass the ${rs(cust.creditLimit)} credit limit.`); if (!split && mode === 'Cash' && cash && +cash < toPay) throw new Error('Cash received is less than the total.'); return s.saveBill(pays, approver) })
    if (b) { setSaved(b); setCash(''); setSplit(null); setMode('UPI'); setSel(''); setCq('') }
  }
  // Keys work from anywhere on the counter. A barcode scanner types fast and ends with Enter, so loose keystrokes go to the search box.
  const keys = useRef({ save, blocked: false }); keys.current = { save, blocked: !!(saved || approve || addCust) }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (keys.current.blocked || document.querySelector('dialog[open]')) return
      if (e.key === 'F2') { e.preventDefault(); scan.current?.focus() } else if (e.key === 'F4') { e.preventDefault(); custIn.current?.focus() } else if (e.key === 'F8') { e.preventDefault(); useStore.getState().newDraft(); scan.current?.focus() } else if (e.key === 'F9') { e.preventDefault(); keys.current.save() }
      else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && !/INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName ?? '')) scan.current?.focus()
    }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [])
  // Each held bill starts with a clean payment, so one customer's credit never lands on the next.
  useEffect(() => { setMode('UPI'); setSplit(null); setCash('') }, [s.draftId])
  const ready = saved === null
  useEffect(() => { if (ready && innerWidth > 820) scan.current?.focus() }, [s.draftId, ready])

  const others = cur ? s.products.filter(p => p.salt === cur.p.salt && p.id !== cur.p.id && (stock.get(p.id) ?? 0) > 0) : []
  const custHits = cq.trim() ? s.customers.filter(c => `${c.name} ${c.phone}`.toLowerCase().includes(cq.trim().toLowerCase())).slice(0, 6) : []
  const splitLeft = split ? toPay - sum(Object.values(split), x => +x || 0) : 0

  return <div className="pos">
    <h1 className="vh">Billing at {branchName(branch)}</h1>
    <section className="pos-l">
      <div className="bills">{s.drafts.map((x, i) => <div key={x.id} className={'bt' + (x.id === d.id ? ' on' : '')}><button onClick={() => s.openDraft(x.id)}>{s.customers.find(c => c.id === x.custId)?.name ?? `Bill ${i + 1}`}{x.lines.length > 0 && ` (${x.lines.length})`}</button>{(s.drafts.length > 1 || x.lines.length > 0) && <button className="icon" aria-label="Discard this bill" onClick={() => s.dropDraft(x.id)}><X size={14} /></button>}</div>)}
        <button className="btn s ghost" onClick={() => s.newDraft()}><Plus size={15} />Hold and start another <kbd className="hide-s">F8</kbd></button><span className="grow" /><Tag>{branchName(branch)}</Tag><button className="btn s" onClick={() => s.go('pos', 'past')}>Past bills</button></div>
      <div className="scan" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}><ScanLine size={21} />
        <input ref={scan} className="in" role="combobox" aria-expanded={openHits && hits.length > 0} aria-controls="hits" aria-label="Scan a barcode or type a medicine" placeholder="Scan, or type a medicine" value={q} autoComplete="off" onFocus={() => setOpen(true)} onChange={e => { setQ(e.target.value); setHi(0); setOpen(true) }}
          onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setHi(Math.min(hits.length - 1, hi + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(Math.max(0, hi - 1)) } else if (e.key === 'Escape') setQ(''); else if (e.key === 'Enter' && q.trim()) { e.preventDefault(); if (hits[hi]) add(hits[hi]); else run(() => { throw new Error(`Nothing matches “${q.trim()}”.`) }) } }} /><kbd className="hide-s">F2</kbd>
        {openHits && q.trim() && <div className="hits" id="hits" role="listbox">{hits.map((p, i) => { const have = stock.get(p.id) ?? 0, b = sellable(s.batches, p.id, branch)[0]; return <button key={p.id} className="hit" role="option" aria-selected={i === hi} aria-disabled={!have} onPointerMove={() => setHi(i)} onMouseDown={e => e.preventDefault()} onClick={() => add(p)}><span className="form-tag">{p.form}</span><span><b>{p.name}</b>{p.sched && <> <span className="rx">{p.sched}</span></>}<small>{p.maker}, rack {p.rack}</small></span><span className="sm mid">{b && <>Exp {exp(b.exp)}</>}</span><span className="num"><b>{rs2(p.mrp)}</b><small className={have ? '' : 'bad'}>{have ? `${num(have)} left` : 'Out of stock'}</small></span></button> })}{!hits.length && <Empty title={`Nothing matches “${q.trim()}”`}>Try the salt name, for example “metformin”.</Empty>}</div>}
      </div>

      {lines.length ? <div className="tw" style={{ marginTop: 12 }}><table><thead><tr><th>Medicine</th><th className="hide-s">Batch and expiry</th><th>Quantity</th><th className="num hide-s">MRP</th><th className="num hide-s">Disc %</th><th className="num">Amount</th><th /></tr></thead><tbody>{lines.map(({ l, p, a }) => {
        const mine = items.filter(i => i.pid === p.id); return <tr key={p.id} className={'click rise' + (cur?.p.id === p.id ? ' on' : '')} onClick={() => setSel(p.id)}>
          <td><Med p={p} sub={packs(l.qty, p)} /></td>
          <td className="hide-s">{a.allocs.map(x => <div key={x.batch.id} className="nowrap sm">{a.allocs.length > 1 && <b>{x.qty} from </b>}{x.batch.no} <span className={daysToExpiry(x.batch.exp) < 92 ? 'warn b' : 'dim'}>{exp(x.batch.exp)}</span></div>)}</td>
          <td><span className="qty"><button aria-label="One less" onClick={() => setQty(p.id, l.qty - 1)}>−</button><input type="number" aria-label={`Quantity of ${p.name}`} min={1} max={stock.get(p.id)} value={l.qty} onFocus={e => e.target.select()} onChange={e => setQty(p.id, +e.target.value)} onKeyDown={e => { if (e.key === 'Enter') scan.current?.focus() }} /><button aria-label="One more" onClick={() => setQty(p.id, l.qty + 1)}>+</button></span></td>
          <td className="num hide-s nowrap">{rs2(p.mrp)}<div className="dim sm">{p.pack > 1 ? `for ${p.pack}` : 'each'}</div></td>
          <td className="num hide-s"><input className="in s num" style={{ width: 52 }} type="number" min={0} max={100} aria-label={`Discount on ${p.name}`} disabled={!can(s, 'discount')} value={l.disc || ''} placeholder="0" onChange={e => s.draft(d => { d.lines.find(x => x.pid === p.id)!.disc = Math.max(0, Math.min(100, +e.target.value || 0)) })} /></td>
          <td className="num b">{rs2(sum(mine, i => i.amt))}</td><td><button className="icon" aria-label={`Remove ${p.name}`} onClick={e => { e.stopPropagation(); s.draft(d => { d.lines = d.lines.filter(x => x.pid !== p.id) }) }}><X size={16} /></button></td></tr> })}</tbody></table></div>
        : <div style={{ margin: 'auto 0', padding: '30px 0' }}><Empty title="Scan or type the first medicine">These sell most at this counter:<div className="row wrap" style={{ justifyContent: 'center', marginTop: 12 }}>{['p1', 'p7', 'p28', 'p45', 'p10', 'p22'].map(i => pm.get(i)!).filter(p => stock.get(p.id)).map(p => <button key={p.id} className="btn s" style={{ marginTop: 0 }} onClick={() => add(p)}>{p.name}</button>)}</div></Empty></div>}

      {cur && <div className="desk"><div className="desk-in">
        <div className="row between wrap" style={{ marginBottom: 12 }}><div><h2>{cur.p.pack > 1 && cur.p.pack < 100 ? <>Selling {cur.l.qty} {cur.p.form === 'CAP' ? (cur.l.qty === 1 ? 'capsule' : 'capsules') : cur.l.qty === 1 ? 'tablet' : 'tablets'} of {cur.p.name}</> : cur.p.name}</h2><span className="mid sm">{cur.p.pack > 1 && cur.p.pack < 100 ? 'Tap a tablet to cut the strip there.' : cur.p.salt}</span></div>
          <select className="in s" style={{ width: 'auto' }} aria-label="Batch" value={cur.l.bid ?? ''} onChange={e => s.draft(d => { const l = d.lines.find(l => l.pid === cur.p.id)!; if (e.target.value) l.bid = e.target.value; else delete l.bid })}><option value="">Earliest expiry first</option>{sellable(s.batches, cur.p.id, branch).map(b => <option key={b.id} value={b.id}>{b.no}, exp {exp(b.exp)}, {num(b.qty)} left</option>)}</select></div>
        {cur.p.pack > 1 && cur.p.pack < 100 ? <Strip p={cur.p} qty={cur.l.qty} max={stock.get(cur.p.id) ?? 0} onChange={n => setQty(cur.p.id, n)} /> : null}
        <div className="row wrap" style={{ marginTop: cur.p.pack > 1 && cur.p.pack < 100 ? 13 : 0 }}>{cur.p.pack > 1 ? [1, 2, 3].map(n => <button key={n} className="btn s" disabled={(stock.get(cur.p.id) ?? 0) < n * cur.p.pack} onClick={() => setQty(cur.p.id, n * cur.p.pack)}>{n} {cur.p.pack >= 100 ? 'bottle' : 'strip'}{n > 1 && 's'}</button>) : null}{cur.p.perDay ? <button className="btn s" disabled={(stock.get(cur.p.id) ?? 0) < 30 * cur.p.perDay} onClick={() => setQty(cur.p.id, 30 * cur.p.perDay!)}>30 days ({30 * cur.p.perDay})</button> : null}<span className="dim sm">{num(stock.get(cur.p.id) ?? 0)} in stock, rack {cur.p.rack}</span>
          {others.length > 0 && <><span className="grow" />{others.map(o => { const save = cur.p.mrp / cur.p.pack - o.mrp / o.pack; return <button key={o.id} className="btn s" onClick={() => swap(cur.p.id, o)}>Swap for {o.maker}{Math.abs(save * cur.l.qty) >= 1 && <span className={save > 0 ? 'ok' : 'dim'}>{save > 0 ? `saves ${rs(save * cur.l.qty)}` : `costs ${rs(-save * cur.l.qty)} more`}</span>}</button> })}</>}</div>
      </div></div>}
    </section>

    <aside className="pos-r" aria-label="Payment"><div className="pos-r-in">
      {cust ? <div><div className="cust"><Avatar name={cust.name} light /><div className="grow"><b>{cust.name}</b><div className="sm mid">{num(stat?.points ?? 0)} points{stat && stat.due > 0 ? <>, <span className="bad">owes {rs(stat.due)}</span></> : ''}</div></div><button className="icon" aria-label="Remove customer" onClick={() => s.draft(d => { d.custId = null; d.points = false })}><X size={16} /></button></div>
        {refill && refill.days <= 7 && cust.refills.some(r => !d.lines.some(l => l.pid === r.pid)) && <button className="btn s" style={{ width: '100%', marginTop: 7 }} onClick={() => { for (const r of cust.refills) if (!d.lines.some(l => l.pid === r.pid)) { const p = pm.get(r.pid)!; add(p, Math.ceil((30 * r.perDay) / p.pack) * p.pack) } }}>Add the monthly refill ({refill.days < 0 ? 'overdue' : `due ${dm(refill.due)}`})</button>}</div>
        : <div className="pick"><div className="row"><div className="search" style={{ maxWidth: 'none' }}><Search size={16} /><input ref={custIn} className="in" aria-label="Customer name or phone" placeholder="Customer name or phone (F4)" value={cq} onChange={e => setCq(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && custHits[0]) { s.draft(d => { d.custId = custHits[0].id; d.doctor ||= custHits[0].doctor; d.patient ||= custHits[0].name }); setCq('') } if (e.key === 'Escape') setCq('') }} /></div><button className="btn" aria-label="Add a new customer" onClick={() => setAddCust(true)}><UserPlus size={17} /></button></div>
          {cq.trim() && <div className="hits">{custHits.map(c => <button key={c.id} className="hit" onClick={() => { s.draft(d => { d.custId = c.id; d.doctor ||= c.doctor; d.patient ||= c.name }); setCq('') }}><span><b>{c.name}</b><small>{c.phone}</small></span><Tag>{c.group}</Tag></button>)}{!custHits.length && <Empty title="No customer found"><br /><button className="btn s" onClick={() => setAddCust(true)}>Add a customer</button></Empty>}</div>}</div>}
      {rx && <div className="stack" style={{ gap: 8 }}><div className="sm"><span className="rx">Rx</span> This bill needs a prescription.</div><div className="row"><input className="in" aria-label="Patient name" placeholder="Patient" value={d.patient} onChange={e => s.draft(d => { d.patient = e.target.value })} /><input className="in" aria-label="Doctor name" placeholder="Doctor" list="docs" value={d.doctor} onChange={e => s.draft(d => { d.doctor = e.target.value })} /><datalist id="docs">{DOCTORS.map(x => <option key={x} value={x} />)}</datalist></div></div>}

      <div>
        <div className="sumline"><span>MRP total</span><span>{rs2(gross)}</span></div>
        <div className="sumline" style={{ alignItems: 'center' }}><label htmlFor="bd">Bill discount</label><span className="row" style={{ gap: 5 }}><input id="bd" className="in s num" style={{ width: 58 }} type="number" min={0} max={100} disabled={!can(s, 'discount')} value={d.disc || ''} placeholder="0" onChange={e => s.draft(d => { d.disc = Math.max(0, Math.min(100, +e.target.value || 0)) })} />%</span></div>
        {gross - t.net > 0.004 && <div className="sumline ok"><span>Customer saves</span><span>{rs2(gross - t.net)}</span></div>}
        <div className="sumline"><span>GST included</span><span>{rs2(t.gst)}</span></div>
        {Math.abs(t.round) > 0.004 && <div className="sumline"><span>Round off</span><span>{rs2(t.round)}</span></div>}
        {stat && stat.points > 0 && t.total > 0 && <label className="check sm" style={{ margin: '4px 0' }}><input type="checkbox" checked={d.points} onChange={e => s.draft(d => { d.points = e.target.checked })} />Use {Math.min(stat.points, t.total)} points ({rs(Math.min(stat.points, t.total))} off)</label>}
        <div className="grand" aria-live="polite"><span className="b">To pay</span><strong>{rs(toPay)}</strong></div>
      </div>

      {split ? <div className="stack" style={{ gap: 7 }}>{(['Cash', 'UPI', 'Card', 'Credit'] as const).map(m => <label key={m} className="row"><span style={{ width: 56 }}>{m}</span><input className="in num" type="number" min={0} value={split[m] ?? ''} placeholder="0" onFocus={e => { const el = e.target; if (!split[m] && splitLeft > 0) setSplit({ ...split, [m]: String(splitLeft) }); setTimeout(() => el.select()) }} onChange={e => setSplit({ ...split, [m]: e.target.value })} /></label>)}<div className="row between sm"><span className={splitLeft ? 'warn b' : 'ok b'}>{splitLeft > 0 ? `${rs(splitLeft)} left to take` : splitLeft < 0 ? `${rs(-splitLeft)} too much` : 'Payment matches'}</span><button className="link" onClick={() => setSplit(null)}>One payment</button></div></div>
        : <div><div className="pay" role="group" aria-label="Paid by">{(['UPI', 'Cash', 'Card', 'Credit'] as const).map(m => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>)}</div>
          {mode === 'Cash' && toPay > 0 && <div className="row wrap" style={{ marginTop: 9 }}><input className="in" style={{ width: 112 }} type="number" aria-label="Cash received" placeholder="Received" value={cash} onChange={e => setCash(e.target.value)} />{[...new Set([toPay, Math.ceil(toPay / 100) * 100, Math.ceil(toPay / 500) * 500])].map(n => <button key={n} className="btn s" onClick={() => setCash(String(n))}>{rs(n)}</button>)}{+cash > toPay && <b className="ok" style={{ width: '100%' }}>Give back {rs(+cash - toPay)}</b>}</div>}
          <button className="link sm" style={{ marginTop: 8 }} disabled={!toPay} onClick={() => setSplit({})}>Split across two payments</button></div>}
      <button className="btn pri lg" disabled={!items.length || (!!split && splitLeft !== 0)} onClick={() => save()}>Save bill <kbd>F9</kbd></button>
      {maxDisc > s.settings.maxDisc && !can(s, 'overdiscount') && <p className="sm warn">A discount above {s.settings.maxDisc}% needs a manager to approve it.</p>}
    </div></aside>

    {approve && <Approve disc={maxDisc} onClose={() => setApprove(false)} onOk={id => { setApprove(false); save(id) }} />}
    {addCust && <CustomerForm phone={/^\d+$/.test(cq) ? cq : ''} name={/^\d+$/.test(cq) ? '' : cq} onClose={() => setAddCust(false)} onDone={id => { s.draft(d => { d.custId = id; d.patient ||= s.customers.find(c => c.id === id)?.name ?? '' }); setCq('') }} />}
    {saved && <BillView bill={saved} fresh onClose={() => setSaved(null)} />}
  </div>
}

function Approve({ disc, onClose, onOk }: { disc: number; onClose: () => void; onOk: (id: string) => void }) {
  const s = useStore(), who = s.staff.filter(u => u.active && (u.role === 'Owner' || s.perms[u.role].includes('overdiscount'))), [id, setId] = useState(who[0]?.id ?? ''), [pin, setPin] = useState(''), [err, setErr] = useState(false)
  return <FormModal title={`Approve a ${+disc.toFixed(1)}% discount`} sub={`Staff can give up to ${s.settings.maxDisc}% on their own.`} w={400} onClose={onClose} save="Approve and save bill" onSave={() => { if (pin !== '1234') setErr(true); else onOk(id) }}>
    <div className="stack"><Field label="Approved by"><select className="in" value={id} onChange={e => setId(e.target.value)}>{who.map(u => <option key={u.id} value={u.id}>{u.name}, {u.role.toLowerCase()}</option>)}</select></Field><Field label="Their PIN" hint={err ? undefined : 'The demo PIN is 1234.'}><input className={'in' + (err ? ' err' : '')} autoFocus inputMode="numeric" type="password" maxLength={4} autoComplete="off" value={pin} onChange={e => { setPin(e.target.value); setErr(false) }} />{err && <small className="bad">That PIN is not right. The demo PIN is 1234.</small>}</Field></div></FormModal>
}

export function BillView({ bill, fresh, onClose }: { bill: Bill; fresh?: boolean; onClose: () => void }) {
  const s = useStore(), pm = useMemo(() => byId(s.products), [s.products]), c = s.customers.find(c => c.id === bill.custId), paper = s.settings.paper, [ret, setRet] = useState(false)
  const node = <Receipt bill={bill} products={pm} customer={c} staff={s.staff.find(u => u.id === bill.staffId)} paper={paper} />
  const text = bill.refId ? `Hello ${c?.name ?? ''}, we have refunded ${rs(-bill.total)} against your return ${bill.no}.` : `Hello${c ? ' ' + c.name : ''}, thank you for shopping with us.\nYour bill ${bill.no} is ${rs(bill.total)}.${bill.earned ? `\nYou earned ${plural(bill.earned, 'point')}.` : ''}\nPharmaStock 360, ${branchName(bill.branch)}`
  const refunded = s.bills.some(b => b.refId === bill.id)
  if (ret) return <ReturnForm bill={bill} onClose={() => setRet(false)} onDone={onClose} />
  return <Modal w={720} title={fresh ? `Bill saved, ${rs(bill.total)} by ${bill.pays.map(p => p.mode === 'UPI' ? 'UPI' : p.mode.toLowerCase()).join(' and ') || 'cash'}` : `${bill.refId ? 'Return' : 'Bill'} ${bill.no}`} sub={fresh ? `Bill ${bill.no}. Stock, points and accounts are updated.` : `${date(bill.ts)}, ${time(bill.ts)}${refunded ? '. Some items were returned.' : ''}`} onClose={onClose} foot={<>
    {!fresh && !bill.refId && can(s, 'refund') && <button className="btn" onClick={() => setRet(true)}><Undo2 size={16} />Return items</button>}<span className="grow" />
    <button className="btn" onClick={() => openWhatsApp(text, c)}><MessageCircle size={16} />Open WhatsApp</button><button className={'btn' + (fresh ? '' : ' pri')} onClick={() => print(node, paper)}><Printer size={16} />Print</button>{fresh && <button className="btn pri" autoFocus onClick={onClose}>Next bill</button>}</>}>
    <div className="row between wrap" style={{ marginBottom: 12 }}><Seg label="Paper" value={paper} options={[['80mm', 'Thermal 80 mm'], ['A5', 'A5 invoice']]} onChange={v => s.saveSettings({ paper: v })} />{can(s, 'profit') && <span className="mid sm">Profit on this bill {rs(billProfit(bill))}</span>}</div>
    <div style={{ display: 'grid', gap: 18, alignItems: 'start', gridTemplateColumns: paper === 'A5' ? '1fr' : 'repeat(auto-fit, minmax(270px, 1fr))' }}><div className="roll">{node}</div>{paper !== 'A5' && <Phone branch={branchName(bill.branch)} doc={`Bill_${bill.no}.pdf`} text={text} />}</div></Modal>
}

function ReturnForm({ bill, onClose, onDone }: { bill: Bill; onClose: () => void; onDone: () => void }) {
  const s = useStore(), [q, setQ] = useState<Record<number, number>>({}), [mode, setMode] = useState<PayMode>(bill.pays[0]?.mode === 'Credit' ? 'Credit' : 'Cash')
  const gone = (n: number) => -sum(s.bills.filter(b => b.refId === bill.id).flatMap(b => b.items.filter(i => i.bid === bill.items[n].bid && i.pid === bill.items[n].pid)), i => i.qty)
  const total = Math.round(sum(bill.items.map((i, n) => (i.amt * (q[n] || 0)) / i.qty), x => x))
  return <FormModal title={`Return items from ${bill.no}`} sub="Returned items go back into the same batch." onClose={onClose} w={580} save={total ? `Refund ${rs(total)}` : 'Refund'} disabled={!total} onSave={() => { if (run(() => s.returnBill(bill.id, q, mode), b => `Refunded ${rs(-b.total)}. Stock is back on the shelf.`)) onDone() }}>
    <table><thead><tr><th>Medicine</th><th className="num">Sold</th><th className="num">Coming back</th></tr></thead><tbody>{bill.items.map((i, n) => { const left = i.qty - gone(n); return <tr key={n}><td><b>{s.products.find(p => p.id === i.pid)!.name}</b><div className="dim sm">Batch {i.no}</div></td><td className="num">{i.qty}{left < i.qty && <div className="dim sm">{i.qty - left} returned</div>}</td><td className="num"><input className="in s num" style={{ width: 70 }} type="number" min={0} max={left} disabled={!left} aria-label="Coming back" value={q[n] ?? ''} placeholder="0" onChange={e => setQ({ ...q, [n]: Math.max(0, Math.min(left, +e.target.value || 0)) })} /></td></tr> })}</tbody></table>
    <div className="row" style={{ marginTop: 14 }}><span className="mid">Refund by</span><Seg label="Refund by" value={mode} options={bill.custId ? [['Cash', 'Cash'], ['UPI', 'UPI'], ['Credit', 'Customer account']] : [['Cash', 'Cash'], ['UPI', 'UPI']]} onChange={setMode} /></div></FormModal>
}

function PastBills({ open, back }: { open: string; back: () => void }) {
  const s = useStore(), [q, setQ] = useState(''), [day, setDay] = useState(open ? '' : dayKey(Date.now())), [kind, setKind] = useState('all'), [id, setId] = useState(open)
  const cm = useMemo(() => byId(s.customers), [s.customers]), f = inScope(s.scope), t = q.trim().toLowerCase()
  useEffect(() => { if (open) setId(open) }, [open])
  const rows = useMemo(() => s.bills.filter(b => f(b) && (t ? `${b.no} ${cm.get(b.custId ?? '')?.name ?? 'walk-in'} ${cm.get(b.custId ?? '')?.phone ?? ''}`.toLowerCase().includes(t) : !day || dayKey(b.ts) === day) && (kind === 'all' || !!b.refId)).reverse(), [s.bills, s.scope, t, day, kind])
  const bill = s.bills.find(b => b.id === id)
  return <div><Head title="Bills"><button className="btn pri" onClick={back}><Plus size={17} />New bill</button></Head>
    <div className="facts"><Fact label="Bills shown" value={num(rows.filter(b => !b.refId).length)} /><Fact label="Net sales" value={rs(sum(rows, b => b.total))} /><Fact label="Returned" value={rs(-sum(rows.filter(b => b.refId), b => b.total))} /></div>
    <Tabs value={kind} onChange={setKind} options={[['all', 'All bills'], ['ret', 'Returns only']]} />
    <div className="bar"><SearchBox value={q} onChange={setQ} placeholder="Bill number or customer" /><input className="in" style={{ width: 'auto' }} type="date" aria-label="Day" value={day} max={dayKey(Date.now())} onChange={e => setDay(e.target.value)} />{day && <button className="btn" onClick={() => setDay('')}>All days</button>}</div>
    <Table id={b => b.id} rows={rows} onRow={b => setId(b.id)} empty={<Empty title="No bills match">Choose another day, or search by bill number.</Empty>} cols={[{ k: 'n', h: 'Bill', v: b => b.ts, r: b => <><b>{b.no}</b> {b.refId && <Tag t="warn">Return</Tag>}</> }, { k: 't', h: 'When', r: b => <span className="nowrap">{dayKey(b.ts) === dayKey(Date.now()) ? time(b.ts) : `${dm(b.ts)}, ${time(b.ts)}`}</span> }, { k: 'c', h: 'Customer', v: b => cm.get(b.custId ?? '')?.name ?? '', r: b => cm.get(b.custId ?? '')?.name ?? <span className="dim">Walk-in</span> }, { k: 'i', h: 'Items', num: true, hide: true, v: b => b.items.length, r: b => b.items.length }, { k: 's', h: 'Billed by', hide: true, r: b => s.staff.find(u => u.id === b.staffId)?.name }, { k: 'p', h: 'Paid by', hide: true, r: b => b.pays.map(p => p.mode).join(' + ') }, { k: 'a', h: 'Amount', num: true, v: b => b.total, r: b => <span className={b.total < 0 ? 'bad' : ''}>{rs(b.total)}</span> }]} />
    {bill && <BillView bill={bill} onClose={() => { setId(''); if (open) s.go('pos', 'past') }} />}</div>
}

import { createContext, Fragment, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { ChevronDown, ChevronUp, FileText, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { totals } from './lib/calc'
import { BRANCHES } from './lib/catalog'
import { amt, date, exp, num, time } from './lib/format'
import type { Bill, Customer, Product, Staff } from './lib/types'

/** Runs an action and tells the person what happened, or why it could not be done. */
export function run<T>(fn: () => T, ok?: string | ((r: T) => string)): T | undefined {
  try { const r = fn(); if (ok) toast.success(typeof ok === 'string' ? ok : ok(r)); return r } catch (e) { toast.error((e as Error).message); return undefined }
}

export const Logo = ({ size = 30 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="7.5" fill="#1D3FB3" />{[[11, 11], [21, 11], [11, 21]].map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r="4.3" fill="#fff" />)}<circle cx="21" cy="21" r="4.3" fill="#FFD447" /></svg>
export const Tag = ({ t = '', children }: { t?: '' | 'ok' | 'warn' | 'bad' | 'info'; children: ReactNode }) => <span className={'tag ' + t}>{children}</span>
export const Field = ({ label, hint, full, children }: { label: string; hint?: string; full?: boolean; children: ReactNode }) => <label className={'field' + (full ? ' full' : '')}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
export const Fact = ({ label, value, note, t = '' }: { label: string; value: ReactNode; note?: ReactNode; t?: string }) => <div className="fact"><span>{label}</span><strong className={t}>{value}</strong>{note && <small>{note}</small>}</div>
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><b>{title}</b>{children}</div>
export const Head = ({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) => <div className="head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="row wrap">{children}</div>}</div>
export const SearchBox = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => <div className="search"><Search size={16} /><input className="in" type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} /></div>
export const Seg = <T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) => <div className="seg" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>
export const Tabs = ({ value, options, onChange }: { value: string; options: [string, string, number?][]; onChange: (v: string) => void }) => <div className="tabs" role="tablist">{options.map(([v, t, n]) => <button key={v} role="tab" aria-selected={v === value} onClick={() => onChange(v)}>{t}{n ? <b>{n}</b> : null}</button>)}</div>
export const Med = ({ p, sub }: { p: Product; sub?: ReactNode }) => <div className="med"><span className="form-tag">{p.form}</span><div className="grow"><b>{p.name}</b>{p.sched && <> <span className="rx" title={`Schedule ${p.sched}: prescription needed`}>{p.sched}</span></>}<small>{sub ?? p.maker}</small></div></div>
export const initials = (s: string) => s.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase()
export const Avatar = ({ name, light }: { name: string; light?: boolean }) => <span className={'ava' + (light ? ' l' : '')} aria-hidden>{initials(name)}</span>
/** 45 tablets in strips of 15 reads "3 strips"; 50 reads "3 strips + 5". */
export const packs = (q: number, p: Product) => { if (p.pack === 1) return num(q); const s = Math.floor(q / p.pack), l = q % p.pack; const w = p.pack >= 100 ? 'bottle' : 'strip'; return [s ? `${num(s)} ${w}${s > 1 ? 's' : ''}` : '', l ? `${l} loose` : ''].filter(Boolean).join(' + ') || '0' }

/* ---------- dialog ---------- */
export function Modal({ title, sub, onClose, children, foot, w, drawer, className = '' }: { title?: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; foot?: ReactNode; w?: number; drawer?: boolean; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); if (!drawer) ['.db input:not([hidden]):not(:disabled)', 'input', '.db select:not(:disabled)', '.df .pri'].some(q => { const el = d.querySelector<HTMLElement>(q); el?.focus(); return !!el }); return () => d.close() }, [])
  return createPortal(
    <dialog ref={ref} className={(drawer ? 'drawer ' : '') + className} style={w ? { ['--w' as string]: w + 'px' } : undefined} aria-labelledby={title ? id : undefined} onCancel={e => { e.preventDefault(); onClose() }} onMouseDown={e => { if (e.target === ref.current) onClose() }}>
      {title && <div className="dh"><div className="grow"><h2 id={id}>{title}</h2>{sub && <p>{sub}</p>}</div><button className="icon" aria-label="Close" onClick={onClose}><X size={18} /></button></div>}
      {title ? <div className="db">{children}</div> : children}
      {foot && <div className="df">{foot}</div>}
    </dialog>, document.getElementById('root')!)
}
/** A dialog that is a form: Enter saves, Esc closes. */
export function FormModal({ title, sub, onClose, onSave, save, children, w, disabled }: { title: string; sub?: ReactNode; onClose: () => void; onSave: () => void; save: string; children: ReactNode; w?: number; disabled?: boolean }) {
  const id = useId()
  return <Modal title={title} sub={sub} onClose={onClose} w={w} foot={<><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn pri" form={id} disabled={disabled}>{save}</button></>}><form id={id} onSubmit={e => { e.preventDefault(); onSave() }}>{children}</form></Modal>
}
const Ask = createContext<(o: { title: string; body: ReactNode; yes: string; danger?: boolean; run: () => void }) => void>(() => {})
export const useConfirm = () => useContext(Ask)
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [o, set] = useState<{ title: string; body: ReactNode; yes: string; danger?: boolean; run: () => void } | null>(null)
  return <Ask.Provider value={set}>{children}{o && <Modal title={o.title} onClose={() => set(null)} w={430} foot={<><button className="btn" onClick={() => set(null)}>Keep as is</button><button className={'btn ' + (o.danger ? 'danger' : 'pri')} autoFocus onClick={() => { set(null); o.run() }}>{o.yes}</button></>}><div className="mid">{o.body}</div></Modal>}</Ask.Provider>
}

/* ---------- table ---------- */
export interface Col<T> { k: string; h: string; r: (x: T) => ReactNode; v?: (x: T) => string | number; num?: boolean; hide?: boolean; foot?: ReactNode }
export function Table<T extends object>({ cols, rows, id, onRow, on, size = 15, empty, sort: initial, expand }: { cols: Col<T>[]; rows: T[]; id: (x: T) => string; onRow?: (x: T) => void; on?: string; size?: number; empty?: ReactNode; sort?: [string, 1 | -1]; expand?: (x: T) => ReactNode }) {
  const [sort, setSort] = useState<[string, 1 | -1] | null>(initial ?? null), [page, setPage] = useState(0)
  const sorted = useMemo(() => { const c = sort && cols.find(c => c.k === sort[0]); if (!c?.v) return rows; return [...rows].sort((a, b) => { const x = c.v!(a), y = c.v!(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort![1] }) }, [rows, sort, cols])
  const n = Math.max(1, Math.ceil(rows.length / size)), p = Math.min(page, n - 1)
  if (!rows.length) return <>{empty ?? <Empty title="Nothing here yet" />}</>
  return <>
    <div className="tw"><table>
      <thead><tr>{cols.map(c => <th key={c.k} className={(c.num ? 'num' : '') + (c.hide ? ' hide-s' : '')} aria-sort={c.v ? (sort?.[0] === c.k ? (sort[1] === 1 ? 'ascending' : 'descending') : 'none') : undefined}>{c.v ? <button onClick={() => setSort(s => [c.k, s?.[0] === c.k ? (-s[1] as 1 | -1) : c.num ? -1 : 1])}>{c.h}{sort?.[0] === c.k && (sort[1] === 1 ? <ChevronUp size={13} /> : <ChevronDown size={13} />)}</button> : c.h}</th>)}</tr></thead>
      <tbody>{sorted.slice(p * size, (p + 1) * size).map(x => { const k = id(x); return <Fragment key={k}>
        <tr className={(onRow ? 'click' : '') + (on === k ? ' on' : '')} tabIndex={onRow ? 0 : undefined} onClick={onRow && (e => { if (!(e.target as HTMLElement).closest('button,a,input,select')) onRow(x) })} onKeyDown={onRow && (e => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(x) })}>{cols.map(c => <td key={c.k} className={(c.num ? 'num' : '') + (c.hide ? ' hide-s' : '')}>{c.r(x)}</td>)}</tr>
        {expand && on === k && <tr><td colSpan={cols.length} style={{ background: 'var(--foil-2)', padding: '6px 16px 14px' }}>{expand(x)}</td></tr>}
      </Fragment> })}</tbody>
      {cols.some(c => c.foot !== undefined) && <tfoot><tr>{cols.map(c => <td key={c.k} className={(c.num ? 'num' : '') + (c.hide ? ' hide-s' : '')}>{c.foot}</td>)}</tr></tfoot>}
    </table></div>
    {n > 1 && <div className="pager"><span>{num(p * size + 1)} to {num(Math.min(rows.length, (p + 1) * size))} of {num(rows.length)}</span><div className="row"><button className="btn s" disabled={!p} onClick={() => setPage(p - 1)}>Previous</button><button className="btn s" disabled={p >= n - 1} onClick={() => setPage(p + 1)}>Next</button></div></div>}
  </>
}

/* ---------- blister strip ---------- */
export function Strip({ p, qty, max, onChange }: { p: Product; qty: number; max: number; onChange: (n: number) => void }) {
  const cols = p.pack <= 5 ? p.pack : p.pack === 14 ? 7 : p.pack >= 20 ? p.pack / 2 : 5
  const used = Math.ceil(qty / p.pack), show = Math.min(Math.max(used + (qty % p.pack === 0 ? 1 : 0), 1), Math.ceil(max / p.pack)), from = Math.max(0, show - 4)
  return <div className="strips">
    {from > 0 && <span className="mid">{from} full {from === 1 ? 'strip' : 'strips'} +</span>}
    {Array.from({ length: show - from }, (_, k) => { const s = k + from; return <div key={s} className="strip" style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>{Array.from({ length: p.pack }, (_, i) => { const n = s * p.pack + i + 1; return <button key={i} type="button" className={'tab' + (p.form === 'CAP' ? ' cap' : '') + (n <= qty ? ' on' : '')} disabled={n > max} aria-label={`Sell ${n}`} title={`${n}`} onClick={() => onChange(n === qty ? Math.max(1, n - 1) : n)} /> })}</div> })}
  </div>
}

/* ---------- barcode ---------- */
export function Barcode({ code, h = 34 }: { code: string; h?: number }) {
  if (!/^\d{13}$/.test(code)) return <span>{code}</span>
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][+code[0]]
  const inv = (s: string) => s.replace(/./g, c => (c === '0' ? '1' : '0')), rev = (s: string) => [...s].reverse().join('')
  const bits = '101' + [...code.slice(1, 7)].map((d, i) => (P[i] === 'L' ? L[+d] : rev(inv(L[+d])))).join('') + '01010' + [...code.slice(7)].map(d => inv(L[+d])).join('') + '101'
  return <svg viewBox={`0 0 95 ${h}`} width="100%" height={h} preserveAspectRatio="none" role="img" aria-label={'Barcode ' + code} shapeRendering="crispEdges">{[...bits].map((b, i) => b === '1' && <rect key={i} x={i} width="1" height={h} fill="#000" />)}</svg>
}

/* ---------- printed bill ---------- */
export function Receipt({ bill, products, customer, staff, paper }: { bill: Bill; products: Map<string, Product>; customer?: Customer; staff?: Staff; paper: '80mm' | 'A5' }) {
  const b = BRANCHES.find(x => x.id === bill.branch)!, t = totals(bill.items), a5 = paper === 'A5', s = bill.refId ? -1 : 1
  const gross = bill.items.reduce((x, i) => x + (i.mrp * i.qty) / i.pack, 0), save = (gross - t.net) * s
  const rates = [...new Set(bill.items.map(i => i.gst))].sort((a, z) => a - z)
  return <div className={'paper' + (a5 ? ' a5' : '')}>
    <h4>PharmaStock 360 Pharmacy</h4><div className="c">{b.address}<br />Phone {b.phone}<br />GSTIN {b.gstin} (sample)<br />DL {b.dl} (sample)</div><hr />
    <div className="c"><b>{bill.refId ? 'Credit note' : 'Tax invoice'}</b></div>
    <div className="sumline"><span>No. {bill.no}</span><span>{date(bill.ts)} {time(bill.ts)}</span></div>
    <div>Customer: {customer?.name ?? 'Walk-in'}{customer && `, ${customer.phone}`}</div>{bill.doctor && <div>Patient: {bill.patient}<br />Doctor: {bill.doctor}</div>}<hr />
    <table><thead><tr><th>Item</th>{a5 && <><th>HSN</th><th>Batch</th><th>Exp</th></>}<th className="num">Qty</th>{a5 && <><th className="num">MRP</th><th className="num">GST</th></>}<th className="num">Amount</th></tr></thead>
      <tbody>{bill.items.map((i, n) => { const p = products.get(i.pid)!; return <tr key={n}><td>{p.name}{!a5 && <><br />{i.no} {exp(i.exp)} HSN {p.hsn}</>}</td>{a5 && <><td>{p.hsn}</td><td>{i.no}</td><td>{exp(i.exp)}</td></>}<td className="num">{Math.abs(i.qty)}</td>{a5 && <><td className="num">{amt(i.mrp)}/{i.pack}</td><td className="num">{i.gst}%</td></>}<td className="num">{amt(i.amt * s)}</td></tr> })}</tbody></table><hr />
    {save > 0.005 && <><div className="sumline"><span>MRP total</span><span>{amt(gross * s)}</span></div><div className="sumline"><span>Discount</span><span>{amt(-save)}</span></div></>}
    {Math.abs(t.round) > 0.004 && <div className="sumline"><span>Round off</span><span>{amt(t.round * s)}</span></div>}
    <div className="sumline t"><span>{bill.refId ? 'Refund' : 'Total'}</span><span>₹{amt(bill.total * s)}</span></div>
    {bill.pays.map(p => <div className="sumline" key={p.mode}><span>{p.mode}</span><span>{amt(p.amount * s)}</span></div>)}<hr />
    {rates.map(g => { const x = totals(bill.items.filter(i => i.gst === g)); return <div className="sumline" key={g}><span>GST {g}% on {amt(x.taxable * s)}</span><span>{g ? `CGST ${amt((x.gst / 2) * s)} SGST ${amt((x.gst / 2) * s)}` : 'Nil'}</span></div> })}<hr />
    <div className="c">{!bill.refId && bill.earned > 0 && <>You earned {bill.earned} {bill.earned === 1 ? 'point' : 'points'}.<br /></>}Billed by {staff?.name}. MRP includes GST.<br />Keep this bill for returns within 7 days.</div>
  </div>
}
/** Prints one piece of the page. Nothing pops up, so no browser blocks it. */
let printer: (n: ReactNode) => void = () => {}
export const print = (node: ReactNode, size = 'A4') => { flushSync(() => printer(node)); const st = document.createElement('style'); st.textContent = `@page{size:${size === '80mm' ? '80mm auto' : size};margin:${size === '80mm' ? '3mm' : '11mm'}}`; document.head.append(st); window.print(); st.remove() }
export function PrintHost() { const [n, set] = useState<ReactNode>(null); useEffect(() => { printer = set }, []); return createPortal(n, document.getElementById('print-root')!) }

/* ---------- WhatsApp preview ---------- */
export const Phone = ({ doc, text, branch }: { doc?: string; text: string; branch: string }) => <div className="phone" aria-label="WhatsApp preview"><header><Logo size={32} /><div><b>PharmaStock 360</b><div className="dim sm">{branch}</div></div></header><div className="chat"><div className="bub" key={text}>{doc && <div className="doc"><FileText size={20} color="#b0231b" />{doc}</div>}{text}<small>{time(Date.now())}</small></div></div></div>
/** Sample customers have no real number, so WhatsApp opens its contact picker instead. */
export const openWhatsApp = (text: string, c?: Customer) => window.open(`https://wa.me/${c && !c.sample ? '91' + c.phone.replace(/\D/g, '').slice(-10) : ''}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')

/* ---------- charts ---------- */
export function Line({ data, fmt, axis, h = 170, label }: { data: { x: string; y: number; tip: string }[]; fmt: (n: number) => string; axis: (n: number) => string; h?: number; label: string }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(640), [i, setI] = useState<number | null>(null)
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width))); o.observe(box.current!); return () => o.disconnect() }, [])
  const max = Math.max(1, ...data.map(d => d.y)), step = [1, 2, 2.5, 5, 10].map(m => m * 10 ** Math.floor(Math.log10(max / 3))).find(s => max / s <= 3.6)!, top = Math.ceil(max / step) * step
  const L = 40, B = 22, T = 8, X = (n: number) => L + (n / Math.max(1, data.length - 1)) * (w - L - 10), Y = (v: number) => T + (1 - v / top) * (h - T - B)
  const path = data.map((d, n) => `${n ? 'L' : 'M'}${X(n).toFixed(1)} ${Y(d.y).toFixed(1)}`).join(''), every = Math.ceil(data.length / (w / 78)), cur = i ?? data.length - 1
  const move = (px: number) => setI(Math.max(0, Math.min(data.length - 1, Math.round(((px - L) / (w - L - 10)) * (data.length - 1)))))
  return <div className="chart" ref={box} tabIndex={0} role="img" aria-label={label + ': ' + data.map(d => `${d.tip} ${fmt(d.y)}`).slice(-7).join(', ')} onPointerMove={e => move(e.clientX - box.current!.getBoundingClientRect().left)} onPointerLeave={() => setI(null)} onBlur={() => setI(null)} onKeyDown={e => { if (e.key === 'ArrowLeft') setI(Math.max(0, cur - 1)); if (e.key === 'ArrowRight') setI(Math.min(data.length - 1, cur + 1)) }}>
    <svg height={h} viewBox={`0 0 ${w} ${h}`}>
      {Array.from({ length: Math.round(top / step) + 1 }, (_, n) => n * step).map(v => <g key={v}><line x1={L} x2={w} y1={Y(v)} y2={Y(v)} stroke="#e7ecf0" /><text x={L - 7} y={Y(v) + 4} textAnchor="end" fontSize="12.5" fill="#647087">{axis(v)}</text></g>)}
      {data.map((d, n) => (data.length - 1 - n) % every === 0 && X(n) > L + 8 && <text key={n} x={Math.min(X(n), w - 16)} y={h - 4} textAnchor="middle" fontSize="12.5" fill="#647087">{d.x}</text>)}
      <path d={`${path}L${X(data.length - 1)} ${Y(0)}L${L} ${Y(0)}Z`} fill="#3d60d6" opacity=".1" /><path d={path} fill="none" stroke="#3d60d6" strokeWidth="2" strokeLinejoin="round" />
      {i !== null && <line x1={X(i)} x2={X(i)} y1={T} y2={Y(0)} stroke="#647087" />}
      <circle cx={X(cur)} cy={Y(data[cur].y)} r="4.5" fill="#3d60d6" stroke="#fff" strokeWidth="2" />
    </svg>
    {i !== null && <div className="tip" style={{ left: Math.max(64, Math.min(w - 64, X(i))), top: Y(data[i].y) - 10 }}><b>{fmt(data[i].y)}</b>{data[i].tip}</div>}
  </div>
}
export const Bars = ({ rows, fmt }: { rows: { k: string; v: number; title?: string }[]; fmt: (n: number) => string }) => { const m = Math.max(1, ...rows.map(r => r.v)); return <div className="hb">{rows.map(r => <div key={r.k} title={r.title ?? `${r.k}: ${fmt(r.v)}`}><span className="trunc">{r.k}</span><i style={{ width: `${(Math.max(0, r.v) / m) * 100}%` }} /><b>{fmt(r.v)}</b></div>)}</div> }

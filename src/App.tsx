import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, Boxes, ChartNoAxesColumn, Clock3, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, ReceiptIndianRupee, RotateCcw, Search, ShieldCheck, ShoppingCart, Truck, Users, WalletCards } from 'lucide-react'
import { Toaster } from 'sonner'
import { inScope, refills } from './lib/calc'
import { BRANCHES, PAGES, STAFF, type PageId } from './lib/catalog'
import { date, dayKey, fromKey, isExpired } from './lib/format'
import { can, useStore, workBranch } from './lib/store'
import type { Scope } from './lib/types'
import { Avatar, ConfirmProvider, Empty, Logo, Modal, PrintHost, run, Tag, useConfirm } from './ui'
import { Dashboard } from './pages/Dashboard'
import { Billing } from './pages/Billing'
import { Inventory } from './pages/Inventory'
import { Purchase } from './pages/Purchase'
import { Transfers } from './pages/Transfers'
import { Customers } from './pages/Customers'
import { Attendance, Payroll } from './pages/People'
import { Accounts } from './pages/Accounts'
import { Reports } from './pages/Reports'
import { Admin } from './pages/Admin'

const ICON = { dashboard: LayoutDashboard, pos: ShoppingCart, inventory: Boxes, purchase: Truck, transfers: ArrowLeftRight, customers: Users, staff: Clock3, payroll: ReceiptIndianRupee, accounts: WalletCards, reports: ChartNoAxesColumn, admin: ShieldCheck }
const PAGE: Record<PageId, () => React.ReactNode> = { dashboard: Dashboard, pos: Billing, inventory: Inventory, purchase: Purchase, transfers: Transfers, customers: Customers, staff: Attendance, payroll: Payroll, accounts: Accounts, reports: Reports, admin: Admin }

export function App() {
  const user = useStore(s => s.userId), tray = useRef<HTMLDivElement>(null)
  // Messages must sit above open dialogs, which live in the browser's top layer.
  useEffect(() => { const up = () => { tray.current?.hidePopover?.(); tray.current?.showPopover?.() }; up(); const o = new MutationObserver(up); o.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] }); return () => o.disconnect() }, [])
  return <><ConfirmProvider>{user ? <Shell /> : <Gate />}</ConfirmProvider><PrintHost /><div ref={tray} popover="manual" className="tray"><Toaster position="bottom-center" richColors duration={3200} /></div></>
}

function Gate() {
  const staff = useStore(s => s.staff), login = useStore(s => s.login)
  const [pills, setPills] = useState(7)
  return <main className="gate">
    <section className="gate-l"><div className="row" style={{ fontSize: 19, fontWeight: 660 }}><Logo />PharmaStock 360</div>
      <div className="strip" aria-hidden>{Array.from({ length: 15 }, (_, i) => <button key={i} tabIndex={-1} className={'tab' + (i < pills ? ' on' : '')} onClick={() => setPills(i + 1 === pills ? i : i + 1)} />)}</div>
      <div><h1>Every strip accounted for.</h1><p>Billing, stock, purchases and staff for three pharmacy branches, all working from the same records.</p></div></section>
    <section className="gate-r"><h2 style={{ fontSize: 23 }}>Who is at the counter?</h2><p className="mid" style={{ margin: '5px 0 20px' }}>Each role sees only its own screens. Pick Admin to see everything.</p>
      <div className="who">{staff.filter(s => s.active).map(s => <button key={s.id} onClick={() => login(s.id)}><Avatar name={s.name} light={s.role !== 'Owner'} /><span><b>{s.name}</b><small>{s.role}{s.role !== 'Owner' && `, ${BRANCHES.find(b => b.id === s.branch)!.name}`}</small></span></button>)}</div>
      <p className="dim sm" style={{ marginTop: 22 }}>This is a demo with sample data. Changes are saved only in this browser, and there are no passwords.</p></section>
  </main>
}

function Shell() {
  const s = useStore(), ask = useConfirm()
  const me = s.staff.find(u => u.id === s.userId) ?? STAFF[0]
  const [slim, setSlim] = useState(false), [open, setOpen] = useState(false), [pal, setPal] = useState(false), [menu, setMenu] = useState(false)
  const allowed = PAGES.filter(p => can(s, 'page:' + p[0]))
  const page = allowed.some(p => p[0] === s.page) ? s.page : allowed[0]?.[0]
  const View = page && PAGE[page], narrow = slim || page === 'pos'
  const badge: Partial<Record<PageId, number>> = useMemo(() => {
    const f = inScope(s.scope)
    return { inventory: s.batches.filter(b => f(b) && b.qty > 0 && isExpired(b.exp)).length, transfers: s.transfers.filter(t => t.status === 'Requested' && (s.scope === 'all' || t.from === s.scope || t.to === s.scope)).length, customers: refills(s).filter(r => r.days <= 7 && !r.reminded).length, purchase: s.pos.filter(p => f(p) && p.status === 'Ordered').length }
  }, [s.batches, s.transfers, s.bills, s.reminders, s.pos, s.scope, s.customers])
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal(p => !p) } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  useEffect(() => { scrollTo(0, 0); document.title = `${PAGES.find(p => p[0] === page)?.[1]} | PharmaStock 360` }, [page])
  const stale = s.seedDay !== dayKey(Date.now())
  return <div className={'app' + (narrow ? ' slim' : '')}>
    {open && <button className="scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
    <aside className={'side' + (open ? ' open' : '')}>
      <div className="logo"><Logo /><span className="t">PharmaStock 360</span></div>
      <nav className="nav" aria-label="Main">{allowed.map(([id, name], i) => { const I = ICON[id]; return <div key={id}>{i > 0 && ['customers', 'accounts'].includes(id) && <hr />}<button aria-current={id === page ? 'page' : undefined} title={narrow ? name : undefined} aria-label={name} onClick={() => { s.go(id); setOpen(false) }}><I size={18} strokeWidth={1.9} /><span className="t">{name}</span>{badge[id] ? <b>{badge[id]}</b> : null}</button></div> })}</nav>
      <div className="foot nav">{me.role === 'Owner' && <button title="Reset sample data" onClick={() => ask({ title: 'Reset the sample data?', body: 'Every bill, order and change made in this browser is removed and a fresh two months of sample data is created.', yes: 'Reset sample data', danger: true, run: () => run(() => s.reset(), 'Sample data reset') })}><RotateCcw size={18} /><span className="t">Reset sample data</span></button>}
        {page !== 'pos' && <button className="collapse" aria-label={slim ? 'Widen menu' : 'Narrow menu'} onClick={() => setSlim(!slim)}>{slim ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}<span className="t">Narrow menu</span></button>}</div>
    </aside>
    <div style={{ minWidth: 0 }}>
      <header className="top">
        <button className="icon burger" aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={20} /></button>
        <button className="find" onClick={() => setPal(true)}><Search size={16} />Find<span className="long" style={{ marginLeft: -5 }}>a medicine, customer or bill</span><kbd>{/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl '}K</kbd></button>
        <span className="grow hide-s" />
        {can(s, 'branches') ? <select className="in" style={{ width: 'auto', minWidth: 118, background: undefined }} aria-label="Branch" value={s.scope} onChange={e => s.setScope(e.target.value as Scope)}><option value="all">All branches</option>{BRANCHES.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select> : <Tag>{BRANCHES.find(b => b.id === me.branch)!.name}</Tag>}
        <button className="me" aria-label={`${me.name}, ${me.role}. Switch user`} onClick={() => setMenu(true)}><Avatar name={me.name} /><span className="t"><b>{me.name}</b><br /><span className="dim sm">{me.role}</span></span></button>
      </header>
      <main className="sheet" key={page}>
        {stale && <div className="note"><span className="grow">This sample data was made on {date(fromKey(s.seedDay))}, so today may look empty.</span>{me.role === 'Owner' && <button className="btn s" onClick={() => run(() => s.reset(), 'Sample data is up to date')}>Bring it up to today</button>}</div>}
        {View ? <View /> : <Empty title="No screens are turned on for this role">Ask the owner to change it in Users and audit.</Empty>}
      </main>
    </div>
    {pal && <Palette close={() => setPal(false)} allowed={allowed.map(p => p[0])} />}
    {menu && <Modal title="Switch user" sub="See how the app changes for each role." onClose={() => setMenu(false)} w={620} foot={<button className="btn" onClick={() => s.logout()}><LogOut size={16} />Back to start</button>}><div className="who">{s.staff.filter(u => u.active).map(u => <button key={u.id} onClick={() => { s.login(u.id); setMenu(false) }}><Avatar name={u.name} light={u.id !== me.id} /><span><b>{u.name}</b><small>{u.role}</small></span></button>)}</div></Modal>}
  </div>
}

function Palette({ close, allowed }: { close: () => void; allowed: PageId[] }) {
  const s = useStore(), [q, setQ] = useState(''), [i, setI] = useState(0), ref = useRef<HTMLUListElement>(null)
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase(), has = (...x: string[]) => t.split(/\s+/).every(w => x.join(' ').toLowerCase().includes(w)), out: { k: string; a: string; b: string; go: () => void }[] = []
    for (const [id, name] of PAGES) if (allowed.includes(id) && has(name)) out.push({ k: id, a: name, b: 'Screen', go: () => s.go(id) })
    if (!t) return out
    const b = workBranch(s)
    if (allowed.includes('pos')) for (const p of s.products.filter(p => has(p.name, p.salt, p.maker, p.barcode)).slice(0, 6)) out.push({ k: p.id, a: `${p.name}, ${p.maker}`, b: 'Add to bill', go: () => { s.draft(d => { const l = d.lines.find(l => l.pid === p.id); if (l) l.qty++; else if (s.batches.some(x => x.pid === p.id && x.branch === b && x.qty > 0 && !isExpired(x.exp))) d.lines.push({ pid: p.id, qty: p.pack >= 100 ? p.pack : 1, disc: 0 }) }); s.go('pos') } })
    if (allowed.includes('customers')) for (const c of s.customers.filter(c => has(c.name, c.phone)).slice(0, 5)) out.push({ k: c.id, a: c.name, b: c.phone, go: () => s.go('customers', c.id) })
    if (allowed.includes('pos')) for (const x of s.bills.filter(x => t.length > 2 && has(x.no)).slice(-5)) out.push({ k: x.id, a: `Bill ${x.no}`, b: date(x.ts), go: () => s.go('pos', x.id) })
    return out
  }, [q, s])
  useEffect(() => { ref.current?.children[i]?.scrollIntoView({ block: 'nearest' }) }, [i])
  const pick = (n: number) => { hits[n]?.go(); close() }
  return <Modal onClose={close} className="pal"><input className="in" autoFocus role="combobox" aria-expanded aria-label="Find" placeholder="Medicine, customer, bill number or screen" value={q} onChange={e => { setQ(e.target.value); setI(0) }} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(hits.length - 1, i + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)) } if (e.key === 'Enter') pick(i) }} />
    <ul ref={ref} role="listbox">{hits.map((h, n) => <li key={h.k} role="option" aria-selected={n === i} onPointerMove={() => setI(n)} onClick={() => pick(n)}>{h.a}<span>{h.b}</span></li>)}{!hits.length && <Empty title={`Nothing matches “${q}”`}>Try a salt name, a phone number or a bill number.</Empty>}</ul></Modal>
}

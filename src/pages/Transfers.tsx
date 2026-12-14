import { useState } from 'react'
import { ArrowRight, Plus } from 'lucide-react'
import { byId, reorderLevel, sellable, sum } from '../lib/calc'
import { BRANCHES, branchName } from '../lib/catalog'
import { date, dm, exp, monthKey, num, plural, time } from '../lib/format'
import { can, useStore, workBranch } from '../lib/store'
import type { BranchId, Transfer, TransferStatus } from '../lib/types'
import { Empty, Fact, Field, FormModal, Head, Med, Modal, packs, run, Table, Tabs, Tag } from '../ui'

const FLOW: TransferStatus[] = ['Requested', 'Approved', 'In transit', 'Received']
const NEXT: Partial<Record<TransferStatus, [TransferStatus, string, string]>> = { Requested: ['Approved', 'Approve', 'Approved. The branch can send it now.'], Approved: ['In transit', 'Send stock', 'Sent. The stock has left this branch.'], 'In transit': ['Received', 'Confirm arrival', 'Received. The stock is on the shelf.'] }
export function Transfers() {
  const s = useStore(), pm = byId(s.products), [tab, setTab] = useState('open'), [make, setMake] = useState(false), [see, setSee] = useState('')
  const mine = s.transfers.filter(t => s.scope === 'all' || t.from === s.scope || t.to === s.scope).sort((a, b) => b.ts - a.ts), open = mine.filter(t => ['Requested', 'Approved', 'In transit'].includes(t.status)), n = (x: TransferStatus) => mine.filter(t => t.status === x).length, cur = s.transfers.find(t => t.id === see)
  const allowed = (t: Transfer) => { const st = t.status, b = can(s, 'branches') ? null : s.staff.find(u => u.id === s.userId)!.branch; if (st === 'Requested') return can(s, 'transfer') && (!b || b === t.from); if (st === 'Approved') return can(s, 'stock') && (!b || b === t.from); if (st === 'In transit') return can(s, 'stock') && (!b || b === t.to); return false }
  const act = (t: Transfer) => { const x = NEXT[t.status]; return x && allowed(t) ? <button className="btn s pri" onClick={() => run(() => s.moveTransfer(t.id, x[0]), x[2])}>{x[1]}</button> : null }
  return <div><Head title="Branch transfers" sub="Stock leaves one branch when it is sent, and reaches the other when they confirm it."><button className="btn pri" onClick={() => setMake(true)}><Plus size={17} />Request stock</button></Head>
    <div className="facts"><Fact label="Need approval" value={n('Requested')} /><Fact label="Ready to send" value={n('Approved')} /><Fact label="On the way" value={n('In transit')} /><Fact label="Received this month" value={mine.filter(t => t.status === 'Received' && monthKey(t.ts) === monthKey(Date.now())).length} /></div>
    <Tabs value={tab} onChange={setTab} options={[['open', 'Open', open.length], ['done', 'Finished']]} />
    <Table id={t => t.id} rows={tab === 'open' ? open : mine.filter(t => !open.includes(t))} onRow={t => setSee(t.id)} empty={<Empty title="No transfers here">Ask another branch for stock when yours runs low.</Empty>} cols={[{ k: 'n', h: 'Transfer', r: t => <><b>{t.no}</b><div className="dim sm">{dm(t.ts)}</div></> }, { k: 'r', h: 'Route', r: t => <span className="row" style={{ gap: 6 }}>{branchName(t.from)}<ArrowRight size={14} aria-label="to" />{branchName(t.to)}</span> }, { k: 'm', h: 'Medicines', hide: true, r: t => <>{t.lines.map(l => <div key={l.pid}>{pm.get(l.pid)!.name} <span className="dim">{packs(l.qty, pm.get(l.pid)!)}</span></div>)}</> }, { k: 's', h: 'Progress', r: t => t.status === 'Rejected' ? <Tag t="bad">Rejected</Tag> : <span className="steps">{FLOW.map((x, i) => <i key={x} className={i <= FLOW.indexOf(t.status) ? 'on' : ''} />)}<span>{t.status}</span></span> }, { k: 'x', h: '', num: true, r: act }]} />
    {make && <RequestForm onClose={() => setMake(false)} />}
    {cur && <Modal drawer title={`${cur.no}: ${cur.status.toLowerCase()}`} sub={`${branchName(cur.from)} to ${branchName(cur.to)}`} onClose={() => setSee('')} foot={cur.status === 'Requested' && allowed(cur) ? <><button className="btn danger" onClick={() => run(() => s.moveTransfer(cur.id, 'Rejected'), 'Request rejected')}>Reject</button>{act(cur)}</> : act(cur) ?? undefined}>
      {cur.note && <div className="note">{cur.note}</div>}
      <table><thead><tr><th>Medicine</th><th className="num">Asked</th><th className="num">{branchName(cur.from)} has</th></tr></thead><tbody>{cur.lines.map(l => <tr key={l.pid}><td><Med p={pm.get(l.pid)!} /></td><td className="num">{num(l.qty)}</td><td className="num">{num(sum(sellable(s.batches, l.pid, cur.from), b => b.qty))}</td></tr>)}</tbody></table>
      {cur.alloc.length > 0 && <><h3 style={{ margin: '20px 0 4px' }}>Batches sent</h3><table><tbody>{cur.alloc.map((a, i) => <tr key={i}><td><b>{a.no}</b></td><td>Exp {exp(a.exp)}</td><td className="num">{num(a.qty)} units</td></tr>)}</tbody></table></>}
      <h3 style={{ margin: '20px 0 4px' }}>History</h3><table><tbody>{cur.log.map((l, i) => <tr key={i}><td><b>{l.status}</b></td><td>{s.staff.find(u => u.id === l.by)?.name}</td><td className="num mid">{date(l.ts)}, {time(l.ts)}</td></tr>)}</tbody></table></Modal>}
  </div>
}
function RequestForm({ onClose }: { onClose: () => void }) {
  const s = useStore(), [to, setTo] = useState<BranchId>(workBranch(s)), [from, setFrom] = useState<BranchId>(BRANCHES.find(b => b.id !== workBranch(s))!.id), [pid, setPid] = useState(''), [n, setN] = useState('2'), [note, setNote] = useState('')
  const p = s.products.find(p => p.id === pid), have = (b: BranchId, id = pid) => sum(sellable(s.batches, id, b), x => x.qty), units = p ? (+n || 0) * p.pack : 0, short = p && units > have(from)
  const low = s.products.filter(x => have(to, x.id) <= reorderLevel(x, to) && have(from, x.id) > reorderLevel(x, from))
  return <FormModal title="Request stock from another branch" onClose={onClose} save="Send request" disabled={!p || units <= 0 || !!short || from === to} onSave={() => { run(() => { s.createTransfer(from, to, [{ pid, qty: units }], note.trim()); return true }, `Request sent to ${branchName(from)}`); onClose() }}><div className="form">
    <Field label="Needed at"><select className="in" value={to} disabled={!can(s, 'branches')} onChange={e => setTo(e.target.value as BranchId)}>{BRANCHES.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field><Field label="Send from"><select className={'in' + (from === to ? ' err' : '')} value={from} onChange={e => setFrom(e.target.value as BranchId)}>{BRANCHES.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>{from === to && <small className="bad">Choose two different branches.</small>}</Field>
    <Field label="Medicine" full><select className="in" autoFocus value={pid} onChange={e => setPid(e.target.value)}><option value="">Choose a medicine</option>{low.length > 0 && <optgroup label={`Low at ${branchName(to)}, spare at ${branchName(from)}`}>{low.map(x => <option key={x.id} value={x.id}>{x.name}, {x.maker}</option>)}</optgroup>}<optgroup label="All medicines">{s.products.filter(x => !low.includes(x)).map(x => <option key={x.id} value={x.id}>{x.name}, {x.maker}</option>)}</optgroup></select></Field>
    <Field label={p && p.pack > 1 ? `Packs of ${p.pack}` : 'Units'}><input className={'in' + (short ? ' err' : '')} type="number" min={1} value={n} onChange={e => setN(e.target.value)} />{short && <small className="bad">Only {packs(have(from), p)} there.</small>}</Field><Field label="Note"><input className="in" placeholder="Optional" value={note} onChange={e => setNote(e.target.value)} /></Field>
    {p && <p className="mid full">{BRANCHES.map(b => `${b.name} has ${num(have(b.id))}`).join('. ')}. {units > 0 && `You are asking for ${plural(units, 'unit')}.`}</p>}</div></FormModal>
}

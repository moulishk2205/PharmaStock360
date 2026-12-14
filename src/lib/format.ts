const inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const inr2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const sign = (n: number) => (n < 0 ? '−' : '')
/** Whole rupees: headline figures and reports. */
export const rs = (n: number) => sign(Math.round(n)) + '₹' + inr0.format(Math.abs(Math.round(n)))
/** Rupees and paise: anything printed on a bill. */
export const rs2 = (n: number) => sign(n) + '₹' + inr2.format(Math.abs(n))
export const num = (n: number) => sign(n) + inr0.format(Math.abs(n))
export const amt = (n: number) => sign(n) + inr2.format(Math.abs(n))
/** Short Indian form for chart axes: 12K, 3.4L. */
export const short = (n: number) => n >= 1e7 ? +(n / 1e7).toFixed(1) + 'Cr' : n >= 1e5 ? +(n / 1e5).toFixed(1) + 'L' : n >= 1e4 ? +(n / 1e3).toFixed(1) + 'K' : inr0.format(n)
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export const DAY = 86_400_000
const p2 = (n: number) => String(n).padStart(2, '0')
export const dayKey = (t: number | Date) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` }
export const monthKey = (t: number | Date) => dayKey(t).slice(0, 7)
export const startOfDay = (t: number | Date) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
export const addDays = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime() }
export const fromKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d || 1).getTime() }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const date = (t: number) => { const d = new Date(t); return `${p2(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}` }
export const dm = (t: number) => { const d = new Date(t); return `${d.getDate()} ${MON[d.getMonth()]}` }
export const time = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase()
export const monthName = (k: string) => `${MON[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`
export const weekday = (t: number) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(t).getDay()]
/** Expiry as printed on the strip: 08/2027 */
export const exp = (k: string) => `${k.slice(5, 7)}/${k.slice(0, 4)}`
export const addMonths = (k: string, n: number) => { const d = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1 + n, 1); return monthKey(d) }
/** A batch is usable to the last day of its expiry month. */
export const daysToExpiry = (k: string, now = Date.now()) => Math.round((new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getTime() - startOfDay(now)) / DAY)
export const isExpired = (k: string, now = Date.now()) => daysToExpiry(k, now) < 0
export const ago = (t: number, now = Date.now()) => { const m = Math.round((now - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 && dayKey(t) === dayKey(now) ? time(t) : date(t) }
export const plural = (n: number, one: string, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`

export type BranchId = 'main' | 'ram' | 'mad'
export type Scope = BranchId | 'all'
export type Form = 'TAB' | 'CAP' | 'SYP' | 'INJ' | 'CRM' | 'DRP' | 'PWD' | 'DEV' | 'OTH'
/** Drug schedule: H and H1 need a prescription; H1 also goes into the H1 register. */
export type Sched = '' | 'H' | 'H1'
export type PayMode = 'Cash' | 'UPI' | 'Card' | 'Credit' | 'Points'
export type Role = 'Owner' | 'Branch manager' | 'Pharmacist' | 'Cashier' | 'Purchase' | 'Accountant'

export interface Branch { id: BranchId; name: string; code: string; address: string; phone: string; gstin: string; dl: string; scale: number }
/** `mrp` is per pack and includes GST. Stock is always counted in single units (tablets, bottles). */
export interface Product { id: string; name: string; maker: string; salt: string; form: Form; pack: number; hsn: string; gst: number; sched: Sched; mrp: number; barcode: string; rack: string; reorder: number; category: string; supplierId: string; perDay?: number }
export interface Batch { id: string; pid: string; branch: BranchId; no: string; exp: string; mrp: number; cost: number; qty: number; supplierId: string }
export interface BillItem { pid: string; bid: string; no: string; exp: string; qty: number; mrp: number; pack: number; disc: number; gst: number; cost: number; amt: number }
export interface Pay { mode: PayMode; amount: number }
/** Returns are bills with negative quantities, so every total is a plain sum. */
export interface Bill { id: string; no: string; ts: number; branch: BranchId; custId: string | null; staffId: string; doctor: string; patient: string; items: BillItem[]; disc: number; round: number; total: number; pays: Pay[]; earned: number; used: number; refId?: string; approvedBy?: string }
export interface Customer { id: string; name: string; phone: string; group: 'Regular' | 'Premium' | 'Senior citizen'; openingPoints: number; creditLimit: number; lang: 'en' | 'ta' | 'hi'; doctor: string; refills: { pid: string; perDay: number }[]; since: number; sample?: boolean }
export interface Supplier { id: string; name: string; source: 'IH Hub' | 'Government' | 'Distributor'; gstin: string; phone: string; terms: number }
export interface POLine { pid: string; packs: number; free: number; ptr: number }
export interface ReceiptLine extends POLine { mrp: number; no: string; exp: string; bid: string }
export interface PO { id: string; no: string; ts: number; branch: BranchId; supplierId: string; lines: POLine[]; status: 'Ordered' | 'Received' | 'Cancelled'; expected: number; by: string; receipt?: { ts: number; billNo: string; lines: ReceiptLine[]; taxable: number; gst: number; total: number; due: number } }
export type TransferStatus = 'Requested' | 'Approved' | 'In transit' | 'Received' | 'Rejected'
export interface TransferAlloc { pid: string; bid: string; no: string; exp: string; mrp: number; cost: number; qty: number; supplierId: string }
export interface Transfer { id: string; no: string; ts: number; from: BranchId; to: BranchId; lines: { pid: string; qty: number }[]; status: TransferStatus; note: string; alloc: TransferAlloc[]; log: { ts: number; by: string; status: TransferStatus }[] }
export interface Staff { id: string; name: string; role: Role; branch: BranchId; salary: number; phone: string; weekOff: number; shift: [number, number]; active: boolean; clocks: boolean; joined?: string }
export interface Attendance { id: string; staffId: string; day: string; in: number; out: number | null }
export interface Expense { id: string; ts: number; branch: BranchId; head: string; amount: number; mode: 'Cash' | 'UPI' | 'Bank'; note: string }
export interface Payment { id: string; ts: number; branch: BranchId; kind: 'supplier' | 'customer' | 'salary'; partyId: string; amount: number; mode: 'Cash' | 'UPI' | 'Bank'; note: string }
export interface Adjustment { id: string; ts: number; branch: BranchId; pid: string; bid: string; no: string; qty: number; reason: string; by: string }
export interface SupplierReturn { id: string; no: string; ts: number; branch: BranchId; supplierId: string; lines: { pid: string; bid: string; no: string; exp: string; qty: number; value: number }[]; total: number }
export interface DayClose { id: string; day: string; branch: BranchId; expected: number; counted: number; by: string; ts: number; note: string }
export interface Reminder { id: string; ts: number; custId: string; pids: string[]; by: string }
export interface Audit { id: string; ts: number; by: string; kind: 'Create' | 'Update' | 'Approve' | 'Delete' | 'Login'; area: string; text: string }
export interface DraftLine { pid: string; qty: number; disc: number; bid?: string }
export interface Draft { id: string; custId: string | null; doctor: string; patient: string; lines: DraftLine[]; disc: number; points: boolean }
export interface Slab { from: number; pct: number }
export interface Settings { slabs: Slab[]; earnPer: number; maxDisc: number; pf: number; esi: number; paper: '80mm' | 'A5' }
export interface PayrollRun { month: string; ts: number; by: string; rows: { staffId: string; net: number }[] }
export type Perms = Record<Role, string[]>

export interface Data {
  seedDay: string; seq: Record<string, number>
  products: Product[]; batches: Batch[]; bills: Bill[]; customers: Customer[]; suppliers: Supplier[]; pos: PO[]; transfers: Transfer[]
  staff: Staff[]; attendance: Attendance[]; expenses: Expense[]; payments: Payment[]; adjustments: Adjustment[]; returns: SupplierReturn[]
  closes: DayClose[]; reminders: Reminder[]; audit: Audit[]; payroll: PayrollRun[]; settings: Settings; perms: Perms
}

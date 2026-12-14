import type { Branch, Form, Perms, Product, Sched, Staff, Supplier } from './types'

export const BRANCHES: Branch[] = [
  { id: 'main', name: 'Chennai Main', code: 'CM', address: '14, Arcot Road, Vadapalani, Chennai 600026', phone: '044 5550 1400', gstin: '33AAAAA0000A1Z5', dl: 'TN/CH/20B/00000, 21B/00000', scale: 1 },
  { id: 'ram', name: 'Ramapuram', code: 'RP', address: '8, Mount Poonamallee Road, Ramapuram, Chennai 600089', phone: '044 5550 1408', gstin: '33AAAAA0000A1Z5', dl: 'TN/CH/20B/00001, 21B/00001', scale: 0.6 },
  { id: 'mad', name: 'Maduravoyal', code: 'MD', address: '22, Poonamallee High Road, Maduravoyal, Chennai 600095', phone: '044 5550 1422', gstin: '33AAAAA0000A1Z5', dl: 'TN/CH/20B/00002, 21B/00002', scale: 0.5 },
]
export const branchName = (id: string) => BRANCHES.find(b => b.id === id)?.name ?? 'All branches'

export const SUPPLIERS: Supplier[] = [
  { id: 's1', name: 'IH Hub', source: 'IH Hub', gstin: '33AAAAA1111A1Z1', phone: '044 5550 2001', terms: 21 },
  { id: 's2', name: 'Direct Government Depot', source: 'Government', gstin: '33AAAAA2222A1Z2', phone: '044 5550 2002', terms: 30 },
  { id: 's3', name: 'Marina Pharma Distributors', source: 'Distributor', gstin: '33AAAAA3333A1Z3', phone: '044 5550 2003', terms: 15 },
  { id: 's4', name: 'Adyar Surgicals', source: 'Distributor', gstin: '33AAAAA4444A1Z4', phone: '044 5550 2004', terms: 10 },
]

// name | salt | form | pack | hsn | gst | sched | mrp | popularity | category | maker | supplier | tablets a day (regular medicines)
const ROWS = `
Paracetamol 500 mg|Paracetamol 500|TAB|10|30049063|5||18|90|Fever and pain|Kaveri Labs|s1
Paracetamol 650 mg|Paracetamol 650|TAB|15|30049063|5||33|95|Fever and pain|Kaveri Labs|s1
Paracetamol 650 mg|Paracetamol 650|TAB|15|30049063|5||14|34|Fever and pain|Govt supply|s2
Ibuprofen 400 mg|Ibuprofen 400|TAB|15|30049063|5||24|30|Fever and pain|Marina Remedies|s3
Aceclofenac 100 + Paracetamol 325|Aceclofenac + Paracetamol|TAB|10|30049063|5|H|62|40|Fever and pain|Nilgiri Life|s3
Diclofenac Gel 30 g|Diclofenac topical|CRM|1|30049069|5||94|20|Fever and pain|Nilgiri Life|s3
Cetirizine 10 mg|Cetirizine 10|TAB|10|30049031|5||19|60|Allergy and cold|Kaveri Labs|s1
Levocetirizine 5 mg|Levocetirizine 5|TAB|10|30049031|5||46|34|Allergy and cold|Marina Remedies|s3
Montelukast 10 + Levocetirizine 5|Montelukast + Levocetirizine|TAB|10|30049099|5|H|148|30|Allergy and cold|Nilgiri Life|s3
Cough Syrup 100 ml|Dextromethorphan + CPM|SYP|1|30049099|5||68|48|Allergy and cold|Kaveri Labs|s1
Ambroxol Syrup 100 ml|Ambroxol|SYP|1|30049099|5||98|22|Allergy and cold|Marina Remedies|s3
Nasal Spray 10 ml|Xylometazoline|DRP|1|30049099|5||86|16|Allergy and cold|Nilgiri Life|s3
Steam Inhalant Capsules|Camphor + Menthol|CAP|10|30049011|5||52|18|Allergy and cold|Kaveri Labs|s1
Amoxicillin 500 mg|Amoxicillin 500|CAP|10|30041030|5|H|74|26|Antibiotic|Marina Remedies|s3
Amoxicillin 500 mg|Amoxicillin 500|CAP|10|30041030|5|H|41|10|Antibiotic|Govt supply|s2
Amoxicillin 500 + Clavulanate 125|Amoxicillin + Clavulanate 625|TAB|10|30041030|5|H|201|24|Antibiotic|Nilgiri Life|s3
Azithromycin 500 mg|Azithromycin 500|TAB|5|30042064|5|H|119|28|Antibiotic|Marina Remedies|s3
Cefixime 200 mg|Cefixime 200|TAB|10|30042019|5|H1|108|16|Antibiotic|Nilgiri Life|s3
Cefpodoxime 200 mg|Cefpodoxime 200|TAB|10|30042019|5|H1|186|8|Antibiotic|Marina Remedies|s3
Levofloxacin 500 mg|Levofloxacin 500|TAB|10|30042034|5|H1|96|7|Antibiotic|Nilgiri Life|s3
Alprazolam 0.25 mg|Alprazolam 0.25|TAB|10|30049082|5|H1|28|5|Nervous system|Marina Remedies|s3
Pantoprazole 40 mg|Pantoprazole 40|TAB|15|30049039|5|H|142|50|Stomach|Kaveri Labs|s1|1
Pantoprazole 40 mg|Pantoprazole 40|TAB|10|30049039|5|H|22|18|Stomach|Govt supply|s2|1
Rabeprazole 20 + Domperidone 30|Rabeprazole + Domperidone|CAP|10|30049039|5|H|118|20|Stomach|Nilgiri Life|s3
Antacid Gel 170 ml|Magaldrate + Simethicone|SYP|1|30049099|5||112|24|Stomach|Kaveri Labs|s1
Ondansetron 4 mg|Ondansetron 4|TAB|10|30049099|5|H|54|14|Stomach|Marina Remedies|s3
Loperamide 2 mg|Loperamide 2|CAP|10|30049099|5||26|10|Stomach|Marina Remedies|s3
ORS Sachet 21 g|Oral rehydration salts|PWD|1|30049099|5||22|70|Stomach|Kaveri Labs|s1
Digestive Enzyme Syrup 200 ml|Diastase + Pepsin|SYP|1|30049099|5||138|10|Stomach|Nilgiri Life|s3
Metformin 500 mg SR|Metformin 500|TAB|15|30049099|5|H|38|46|Diabetes|Kaveri Labs|s1|2
Metformin 500 mg SR|Metformin 500|TAB|10|30049099|5|H|11|18|Diabetes|Govt supply|s2|2
Glimepiride 1 + Metformin 500|Glimepiride + Metformin|TAB|15|30049099|5|H|112|32|Diabetes|Nilgiri Life|s3|2
Teneligliptin 20 mg|Teneligliptin 20|TAB|15|30049099|5|H|168|18|Diabetes|Marina Remedies|s3|1
Insulin Glargine Cartridge 3 ml|Insulin glargine|INJ|1|30043110|5|H|648|6|Diabetes|Nilgiri Life|s3
Glucose Test Strips (25)|Blood glucose strips|DEV|1|38221900|5||495|8|Diabetes|Adyar Devices|s4
Telmisartan 40 mg|Telmisartan 40|TAB|15|30049079|5|H|108|44|Heart and BP|Kaveri Labs|s1|1
Telmisartan 40 mg|Telmisartan 40|TAB|10|30049079|5|H|18|16|Heart and BP|Govt supply|s2|1
Amlodipine 5 mg|Amlodipine 5|TAB|15|30049079|5|H|42|40|Heart and BP|Kaveri Labs|s1|1
Atorvastatin 10 mg|Atorvastatin 10|TAB|15|30049079|5|H|96|36|Heart and BP|Nilgiri Life|s3|1
Metoprolol 25 mg XL|Metoprolol 25|TAB|10|30049079|5|H|64|18|Heart and BP|Marina Remedies|s3|1
Aspirin 75 mg|Aspirin 75|TAB|14|30049079|5||6|26|Heart and BP|Govt supply|s2|1
Clopidogrel 75 mg|Clopidogrel 75|TAB|15|30049079|5|H|104|12|Heart and BP|Nilgiri Life|s3|1
Thyroxine 50 mcg|Levothyroxine 50|TAB|100|30043912|5|H|168|14|Thyroid|Marina Remedies|s3|1
Vitamin C 500 mg Chewable|Ascorbic acid 500|TAB|15|30045039|5||45|40|Vitamins|Kaveri Labs|s1
Calcium 500 + Vitamin D3|Calcium + D3|TAB|15|30045039|5||118|36|Vitamins|Kaveri Labs|s1|1
Vitamin D3 60,000 IU|Cholecalciferol 60000|CAP|4|30045039|5|H|132|20|Vitamins|Nilgiri Life|s3
B-Complex with Zinc|Multivitamin B + Zinc|CAP|20|30045039|5||48|44|Vitamins|Marina Remedies|s3
Iron + Folic Acid|Ferrous ascorbate + Folic|TAB|10|30045039|5||74|16|Vitamins|Govt supply|s2|1
Clotrimazole Cream 20 g|Clotrimazole 1%|CRM|1|30049099|5||82|14|Skin|Marina Remedies|s3
Mupirocin Ointment 5 g|Mupirocin 2%|CRM|1|30042099|5|H|124|9|Skin|Nilgiri Life|s3
Povidone Iodine Ointment 15 g|Povidone iodine 5%|CRM|1|30049099|5||58|16|First aid|Kaveri Labs|s1
Carboxymethylcellulose Eye Drops|CMC 0.5%|DRP|1|30049099|5||146|12|Eye and ear|Nilgiri Life|s3
Ciprofloxacin Eye Drops 5 ml|Ciprofloxacin 0.3%|DRP|1|30042099|5|H|24|8|Eye and ear|Marina Remedies|s3
Crepe Bandage 10 cm|Surgical dressing|DEV|1|30059040|5||148|12|First aid|Adyar Devices|s4
Cotton Roll 100 g|Absorbent cotton|DEV|1|30059040|5||62|16|First aid|Adyar Devices|s4
Adhesive Bandage (20)|Adhesive dressing|DEV|1|30051090|5||40|18|First aid|Adyar Devices|s4
Digital Thermometer|Clinical thermometer|DEV|1|90251990|5||199|6|Devices|Adyar Devices|s4
Hand Sanitizer 100 ml|Ethanol 70%|OTH|1|38089400|18||50|18|Personal care|Adyar Devices|s4
Sunscreen SPF 50 50 g|Sunscreen|CRM|1|33049990|18||345|7|Personal care|Nilgiri Life|s3
Condoms (10)|Contraceptive|OTH|1|40141010|0||95|10|Personal care|Govt supply|s2
`.trim().split('\n')

export function ean13(n: number) {
  const s = '890' + String(100000000 + n * 7919).slice(0, 9)
  const sum = [...s].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0)
  return s + ((10 - (sum % 10)) % 10)
}
export const WEIGHTS: Record<string, number> = {}
export const PRODUCTS: Product[] = ROWS.map((r, i) => {
  const [name, salt, form, pack, hsn, gst, sched, mrp, w, category, maker, supplierId, perDay] = r.split('|')
  const id = 'p' + (i + 1)
  WEIGHTS[id] = +w
  const units = +w * (+pack >= 100 ? 22 : +pack > 1 ? +pack * 0.34 : 0.3)
  return { id, name, salt, form: form as Form, pack: +pack, hsn, gst: +gst, sched: sched as Sched, mrp: +mrp, category, maker, supplierId, barcode: ean13(i + 1), rack: 'ABCDEF'[i % 6] + (1 + (i * 5) % 9), reorder: Math.max(+pack * 2, Math.ceil(units / +pack) * +pack, +pack === 1 ? 4 : 0), ...(perDay ? { perDay: +perDay } : {}) }
})

const st = (id: string, name: string, role: Staff['role'], branch: Staff['branch'], salary: number, weekOff: number, shift: [number, number], clocks = true): Staff => ({ id, name, role, branch, salary, weekOff, shift, active: true, clocks, phone: '55500 0' + (1100 + +id.slice(1)) })
export const STAFF: Staff[] = [
  st('u1', 'Admin', 'Owner', 'main', 0, 0, [9, 18], false),
  st('u2', 'Lakshmi', 'Branch manager', 'main', 22000, 0, [8, 18]),
  st('u3', 'Priya', 'Pharmacist', 'main', 16000, 2, [8, 17]),
  st('u4', 'Arun', 'Cashier', 'main', 14000, 3, [13, 22]),
  st('u5', 'Karthik', 'Cashier', 'main', 13500, 4, [13, 22]),
  st('u6', 'Divya', 'Branch manager', 'ram', 20000, 1, [8, 18]),
  st('u7', 'Suresh', 'Pharmacist', 'ram', 15000, 3, [12, 22]),
  st('u8', 'Imran', 'Branch manager', 'mad', 20000, 2, [8, 18]),
  st('u9', 'Kavitha', 'Pharmacist', 'mad', 15000, 5, [12, 22]),
  st('u10', 'Ganesh', 'Purchase', 'main', 17000, 0, [9, 18]),
  st('u11', 'Nandini', 'Accountant', 'main', 20000, 0, [9, 18]),
]

export const PAGES = [
  ['dashboard', 'Dashboard'], ['pos', 'Billing'], ['inventory', 'Stock and expiry'], ['purchase', 'Purchases'], ['transfers', 'Branch transfers'],
  ['customers', 'Customers'], ['staff', 'Attendance'], ['payroll', 'Payroll'], ['accounts', 'Accounts'], ['reports', 'Reports and GST'], ['admin', 'Users and audit'],
] as const
export type PageId = (typeof PAGES)[number][0]
export const ACTIONS: [string, string][] = [
  ['profit', 'See cost and profit'], ['discount', 'Give discounts'], ['overdiscount', 'Approve large discounts'], ['refund', 'Take returns'],
  ['stock', 'Add and adjust stock'], ['po', 'Order and receive purchases'], ['transfer', 'Approve transfers'], ['money', 'Record payments and expenses'],
  ['payroll', 'Change and approve payroll'], ['branches', 'See every branch'], ['export', 'Export reports'], ['users', 'Manage users and roles'],
]
const pages = (...x: PageId[]) => x.map(p => 'page:' + p)
export const PERMS: Perms = {
  Owner: [...PAGES.map(p => 'page:' + p[0]), ...ACTIONS.map(a => a[0])],
  'Branch manager': [...pages('dashboard', 'pos', 'inventory', 'purchase', 'transfers', 'customers', 'staff', 'accounts', 'reports'), 'profit', 'discount', 'overdiscount', 'refund', 'stock', 'po', 'transfer', 'money', 'export'],
  Pharmacist: [...pages('dashboard', 'pos', 'inventory', 'transfers', 'customers', 'staff'), 'discount', 'refund', 'stock'],
  Cashier: [...pages('pos', 'customers', 'staff'), 'discount'],
  Purchase: [...pages('inventory', 'purchase', 'transfers'), 'stock', 'po', 'branches', 'profit'],
  Accountant: [...pages('dashboard', 'payroll', 'accounts', 'reports'), 'profit', 'money', 'payroll', 'branches', 'export'],
}
export const DOCTORS = ['Dr. R. Subramanian', 'Dr. Fathima Beevi', 'Dr. K. Natarajan', 'Dr. Anitha George', 'Dr. S. Venkatesh']

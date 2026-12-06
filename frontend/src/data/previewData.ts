import type { CategoryBarItem, PaymentMixItem, RevenuePoint } from '@/components/ui';

/**
 * UI Preview demonstration dataset for Phase 0 Design System showcase.
 * All monetary values are stored in integer paise (100 paise = ₹1).
 */

export interface PreviewProduct {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: 'Beverages' | 'Groceries' | 'Electronics' | 'Apparel' | 'Services';
  hsn: string;
  gstRate: 0 | 5 | 12 | 18 | 28;
  pricePaise: number;
  stock: number;
  unit: string;
}

export interface PreviewInvoice {
  id: string;
  invoiceNo: string;
  date: string;
  customerName: string;
  customerGstin?: string;
  branch: string;
  paymentMode: 'UPI' | 'Card' | 'Cash' | 'Bank Transfer';
  taxablePaise: number;
  gstPaise: number;
  totalPaise: number;
  status: 'Paid' | 'Pending' | 'Overdue' | 'Draft';
}

export interface PreviewCustomer {
  id: string;
  name: string;
  phone: string;
  email: string;
  type: 'B2B' | 'B2C';
  gstin?: string;
  city: string;
  totalSpentPaise: number;
  outstandingPaise: number;
  ordersCount: number;
}

export const previewRevenueSeries: RevenuePoint[] = [
  { label: 'Mon', revenuePaise: 4250000, expensesPaise: 1850000 },
  { label: 'Tue', revenuePaise: 5180000, expensesPaise: 2120000 },
  { label: 'Wed', revenuePaise: 4890000, expensesPaise: 1940000 },
  { label: 'Thu', revenuePaise: 6420000, expensesPaise: 2480000 },
  { label: 'Fri', revenuePaise: 7850000, expensesPaise: 2910000 },
  { label: 'Sat', revenuePaise: 9120000, expensesPaise: 3250000 },
  { label: 'Sun', revenuePaise: 8340000, expensesPaise: 2740000 },
];

export const previewPaymentMix: PaymentMixItem[] = [
  { name: 'UPI & QR', amountPaise: 24600000, color: '#7C3AED' },
  { name: 'Cards', amountPaise: 11200000, color: '#16A34A' },
  { name: 'Cash', amountPaise: 6850000, color: '#F59E0B' },
  { name: 'Bank Transfer', amountPaise: 3400000, color: '#2563EB' },
];

export const previewCategorySales: CategoryBarItem[] = [
  { category: 'Electronics', salesPaise: 16400000 },
  { category: 'Groceries', salesPaise: 12800000 },
  { category: 'Apparel', salesPaise: 8950000 },
  { category: 'Beverages', salesPaise: 4620000 },
  { category: 'Services', salesPaise: 3280000 },
];

export const previewProducts: PreviewProduct[] = [
  {
    id: 'prd-1',
    sku: 'EL-1042',
    barcode: '8901234500112',
    name: 'Wireless Barcode Scanner Pro',
    category: 'Electronics',
    hsn: '847160',
    gstRate: 18,
    pricePaise: 349900,
    stock: 24,
    unit: 'pcs',
  },
  {
    id: 'prd-2',
    sku: 'GR-2081',
    barcode: '8901234500228',
    name: 'Organic Darjeeling Tea 500g',
    category: 'Groceries',
    hsn: '090240',
    gstRate: 5,
    pricePaise: 64000,
    stock: 68,
    unit: 'pack',
  },
  {
    id: 'prd-3',
    sku: 'BV-3015',
    barcode: '8901234500334',
    name: 'Artisan Cold Brew Bottle 250ml',
    category: 'Beverages',
    hsn: '220299',
    gstRate: 12,
    pricePaise: 16500,
    stock: 112,
    unit: 'btl',
  },
  {
    id: 'prd-4',
    sku: 'AP-4090',
    barcode: '8901234500440',
    name: 'Classic Linen Mandarin Shirt',
    category: 'Apparel',
    hsn: '620520',
    gstRate: 12,
    pricePaise: 189900,
    stock: 9,
    unit: 'pcs',
  },
  {
    id: 'prd-5',
    sku: 'EL-1088',
    barcode: '8901234500556',
    name: 'Thermal Receipt Paper Roll (58mm)',
    category: 'Electronics',
    hsn: '481190',
    gstRate: 18,
    pricePaise: 8500,
    stock: 240,
    unit: 'roll',
  },
  {
    id: 'prd-6',
    sku: 'GR-2114',
    barcode: '8901234500662',
    name: 'Cold-Pressed Groundnut Oil 1L',
    category: 'Groceries',
    hsn: '150890',
    gstRate: 5,
    pricePaise: 32000,
    stock: 42,
    unit: 'btl',
  },
  {
    id: 'prd-7',
    sku: 'SV-5001',
    barcode: '8901234500778',
    name: 'Express Gift Wrap & Branding',
    category: 'Services',
    hsn: '998599',
    gstRate: 18,
    pricePaise: 12000,
    stock: 999,
    unit: 'svc',
  },
  {
    id: 'prd-8',
    sku: 'AP-4112',
    barcode: '8901234500884',
    name: 'Canvas Utility Tote Bag',
    category: 'Apparel',
    hsn: '420222',
    gstRate: 18,
    pricePaise: 79900,
    stock: 5,
    unit: 'pcs',
  },
];

export const previewInvoices: PreviewInvoice[] = [
  {
    id: 'inv-101',
    invoiceNo: 'BP-2627-0184',
    date: '05 Dec 2026, 19:42',
    customerName: 'Aarav Retail Enterprises',
    customerGstin: '27AABCU9603R1ZM',
    branch: 'Mumbai — Bandra HQ',
    paymentMode: 'UPI',
    taxablePaise: 1450000,
    gstPaise: 261000,
    totalPaise: 1711000,
    status: 'Paid',
  },
  {
    id: 'inv-102',
    invoiceNo: 'BP-2627-0183',
    date: '05 Dec 2026, 18:15',
    customerName: 'Meera Nair',
    branch: 'Mumbai — Bandra HQ',
    paymentMode: 'Card',
    taxablePaise: 349900,
    gstPaise: 62982,
    totalPaise: 412882,
    status: 'Paid',
  },
  {
    id: 'inv-103',
    invoiceNo: 'BP-2627-0182',
    date: '05 Dec 2026, 16:08',
    customerName: 'Kaveri Foods & Hospitality',
    customerGstin: '29AADCK4412E1Z5',
    branch: 'Bengaluru — Indiranagar',
    paymentMode: 'Bank Transfer',
    taxablePaise: 4820000,
    gstPaise: 241000,
    totalPaise: 5061000,
    status: 'Pending',
  },
  {
    id: 'inv-104',
    invoiceNo: 'BP-2627-0181',
    date: '02 Dec 2026, 14:20',
    customerName: 'Vihaan Electronics Hub',
    customerGstin: '07AAACV8821B1Z9',
    branch: 'Mumbai — Bandra HQ',
    paymentMode: 'Bank Transfer',
    taxablePaise: 2150000,
    gstPaise: 387000,
    totalPaise: 2537000,
    status: 'Overdue',
  },
  {
    id: 'inv-105',
    invoiceNo: 'BP-2627-0180',
    date: '05 Dec 2026, 11:50',
    customerName: 'Walk-in Customer',
    branch: 'Mumbai — Bandra HQ',
    paymentMode: 'Cash',
    taxablePaise: 96000,
    gstPaise: 4800,
    totalPaise: 100800,
    status: 'Paid',
  },
  {
    id: 'inv-106',
    invoiceNo: 'BP-2627-0179',
    date: '05 Dec 2026, 10:10',
    customerName: 'Studio Srishti Design LLP',
    customerGstin: '27AADFS2910H1Z2',
    branch: 'Pune — Koregaon Park',
    paymentMode: 'UPI',
    taxablePaise: 640000,
    gstPaise: 115200,
    totalPaise: 755200,
    status: 'Draft',
  },
];

export const previewCustomers: PreviewCustomer[] = [
  {
    id: 'cus-1',
    name: 'Aarav Retail Enterprises',
    phone: '+91 98201 44210',
    email: 'accounts@aaravretail.in',
    type: 'B2B',
    gstin: '27AABCU9603R1ZM',
    city: 'Mumbai',
    totalSpentPaise: 48250000,
    outstandingPaise: 0,
    ordersCount: 38,
  },
  {
    id: 'cus-2',
    name: 'Kaveri Foods & Hospitality',
    phone: '+91 98450 77812',
    email: 'billing@kaverifoods.co.in',
    type: 'B2B',
    gstin: '29AADCK4412E1Z5',
    city: 'Bengaluru',
    totalSpentPaise: 31940000,
    outstandingPaise: 5061000,
    ordersCount: 24,
  },
  {
    id: 'cus-3',
    name: 'Meera Nair',
    phone: '+91 99104 33109',
    email: 'meera.nair@gmail.com',
    type: 'B2C',
    city: 'Mumbai',
    totalSpentPaise: 2480000,
    outstandingPaise: 0,
    ordersCount: 11,
  },
  {
    id: 'cus-4',
    name: 'Vihaan Electronics Hub',
    phone: '+91 98112 65090',
    email: 'finance@vihaanhub.in',
    type: 'B2B',
    gstin: '07AAACV8821B1Z9',
    city: 'New Delhi',
    totalSpentPaise: 18420000,
    outstandingPaise: 2537000,
    ordersCount: 15,
  },
  {
    id: 'cus-5',
    name: 'Rohan Kulkarni',
    phone: '+91 97652 10844',
    email: 'rohan.k@outlook.com',
    type: 'B2C',
    city: 'Pune',
    totalSpentPaise: 1125000,
    outstandingPaise: 0,
    ordersCount: 6,
  },
];

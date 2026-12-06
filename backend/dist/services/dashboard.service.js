import mongoose from 'mongoose';
import { Branch } from '../models/Branch.js';
import { Customer } from '../models/Customer.js';
import { Invoice } from '../models/Invoice.js';
import { Payment } from '../models/Payment.js';
import { Product } from '../models/Product.js';
import { BadRequestError } from '../utils/errors.js';
export function resolveDateRange(preset = 'last_7_days', customStart, customEnd) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    switch (preset) {
        case 'today':
            return { start: startOfToday, end: endOfToday, preset };
        case 'yesterday': {
            const yStart = new Date(startOfToday);
            yStart.setDate(yStart.getDate() - 1);
            const yEnd = new Date(endOfToday);
            yEnd.setDate(yEnd.getDate() - 1);
            return { start: yStart, end: yEnd, preset };
        }
        case 'last_7_days': {
            const start = new Date(startOfToday);
            start.setDate(start.getDate() - 6);
            return { start, end: endOfToday, preset };
        }
        case 'last_30_days': {
            const start = new Date(startOfToday);
            start.setDate(start.getDate() - 29);
            return { start, end: endOfToday, preset };
        }
        case 'this_month': {
            const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
            return { start, end: endOfToday, preset };
        }
        case 'previous_month': {
            const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
            const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
            return { start, end, preset };
        }
        case 'custom': {
            if (!customStart || !customEnd) {
                throw new BadRequestError('Custom date range requires startDate and endDate');
            }
            const start = new Date(customStart);
            const end = new Date(customEnd);
            if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
                throw new BadRequestError('Invalid custom date range');
            }
            start.setHours(0, 0, 0, 0);
            end.setHours(23, 59, 59, 999);
            return { start, end, preset };
        }
        default:
            return { start: new Date(startOfToday.getTime() - 6 * 86400000), end: endOfToday, preset: 'last_7_days' };
    }
}
export async function listBusinessBranches(businessId) {
    const branches = await Branch.find({ businessId, isActive: true })
        .sort({ isHeadquarters: -1, name: 1 })
        .lean();
    return branches.map((b) => ({
        id: b._id.toString(),
        name: b.name,
        code: b.code,
        city: b.city ?? null,
        isHeadquarters: b.isHeadquarters,
    }));
}
export async function getDashboardSummary(params) {
    const businessObjId = new mongoose.Types.ObjectId(params.businessId);
    const { start, end, preset } = resolveDateRange(params.preset ?? 'last_7_days', params.startDate, params.endDate);
    const branchFilter = {};
    if (params.branchId && params.branchId !== 'all') {
        if (!mongoose.isValidObjectId(params.branchId)) {
            throw new BadRequestError('Invalid branchId');
        }
        branchFilter.branchId = new mongoose.Types.ObjectId(params.branchId);
    }
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const rangeMatch = {
        businessId: businessObjId,
        ...branchFilter,
        status: { $ne: 'Draft' },
        issuedAt: { $gte: start, $lte: end },
    };
    const [rangeAgg, todayAgg, monthAgg, outstandingAgg, totalCustomers, totalProducts, lowStockDocs, revenueSeriesRaw, paymentModeMixRaw, categorySalesRaw, topProductsRaw, recentInvoicesDocs, recentPaymentsDocs, upcomingRemindersDocs, paymentStatusRaw,] = await Promise.all([
        Invoice.aggregate([
            { $match: rangeMatch },
            {
                $group: {
                    _id: null,
                    totalSalesPaise: { $sum: '$totalPaise' },
                    totalGstPaise: { $sum: '$gstPaise' },
                    totalInvoices: { $sum: 1 },
                },
            },
        ]),
        Invoice.aggregate([
            {
                $match: {
                    businessId: businessObjId,
                    ...branchFilter,
                    status: { $ne: 'Draft' },
                    issuedAt: { $gte: todayStart, $lte: todayEnd },
                },
            },
            { $group: { _id: null, totalPaise: { $sum: '$totalPaise' } } },
        ]),
        Invoice.aggregate([
            {
                $match: {
                    businessId: businessObjId,
                    ...branchFilter,
                    status: { $ne: 'Draft' },
                    issuedAt: { $gte: monthStart, $lte: todayEnd },
                },
            },
            { $group: { _id: null, totalPaise: { $sum: '$totalPaise' } } },
        ]),
        Invoice.aggregate([
            {
                $match: {
                    businessId: businessObjId,
                    ...branchFilter,
                    status: { $in: ['Pending', 'Overdue'] },
                },
            },
            {
                $group: {
                    _id: null,
                    outstandingPaise: { $sum: { $subtract: ['$totalPaise', '$paidPaise'] } },
                    count: { $sum: 1 },
                },
            },
        ]),
        Customer.countDocuments({ businessId: businessObjId }),
        Product.countDocuments({ businessId: businessObjId, isActive: true, ...branchFilter }),
        Product.find({
            businessId: businessObjId,
            isActive: true,
            ...branchFilter,
            $expr: { $lte: ['$stock', '$lowStockThreshold'] },
        })
            .sort({ stock: 1 })
            .limit(6)
            .lean(),
        Invoice.aggregate([
            { $match: rangeMatch },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$issuedAt' } },
                    revenuePaise: { $sum: '$totalPaise' },
                    gstPaise: { $sum: '$gstPaise' },
                },
            },
            { $sort: { _id: 1 } },
        ]),
        Payment.aggregate([
            {
                $match: {
                    businessId: businessObjId,
                    ...branchFilter,
                    paidAt: { $gte: start, $lte: end },
                },
            },
            { $group: { _id: '$mode', amountPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
        ]),
        Invoice.aggregate([
            { $match: rangeMatch },
            { $unwind: '$items' },
            {
                $group: {
                    _id: '$items.category',
                    salesPaise: { $sum: '$items.lineTotalPaise' },
                },
            },
            { $sort: { salesPaise: -1 } },
            { $limit: 6 },
        ]),
        Invoice.aggregate([
            { $match: rangeMatch },
            { $unwind: '$items' },
            {
                $group: {
                    _id: '$items.name',
                    category: { $first: '$items.category' },
                    unitsSold: { $sum: '$items.qty' },
                    revenuePaise: { $sum: '$items.lineTotalPaise' },
                },
            },
            { $sort: { revenuePaise: -1 } },
            { $limit: 5 },
        ]),
        Invoice.find({ businessId: businessObjId, ...branchFilter })
            .sort({ issuedAt: -1 })
            .limit(5)
            .lean(),
        Payment.find({ businessId: businessObjId, ...branchFilter })
            .sort({ paidAt: -1 })
            .limit(5)
            .lean(),
        Invoice.find({
            businessId: businessObjId,
            ...branchFilter,
            status: { $in: ['Pending', 'Overdue'] },
        })
            .sort({ dueAt: 1 })
            .limit(5)
            .lean(),
        Payment.aggregate([
            {
                $match: {
                    businessId: businessObjId,
                    ...branchFilter,
                    paidAt: { $gte: start, $lte: end },
                },
            },
            { $group: { _id: '$status', amountPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
        ]),
    ]);
    const modeColors = {
        UPI: '#7C3AED',
        Card: '#16A34A',
        Cash: '#F59E0B',
        'Bank Transfer': '#2563EB',
    };
    const settledStat = paymentStatusRaw.find((p) => p._id === 'Settled');
    const pendingStat = paymentStatusRaw.find((p) => p._id === 'Pending');
    return {
        filter: {
            preset,
            startDate: start.toISOString(),
            endDate: end.toISOString(),
            branchId: params.branchId ?? 'all',
        },
        kpis: {
            totalSalesPaise: rangeAgg[0]?.totalSalesPaise ?? 0,
            totalGstPaise: rangeAgg[0]?.totalGstPaise ?? 0,
            todayRevenuePaise: todayAgg[0]?.totalPaise ?? 0,
            monthlyRevenuePaise: monthAgg[0]?.totalPaise ?? 0,
            totalInvoices: rangeAgg[0]?.totalInvoices ?? 0,
            outstandingPaymentsPaise: outstandingAgg[0]?.outstandingPaise ?? 0,
            outstandingInvoicesCount: outstandingAgg[0]?.count ?? 0,
            totalCustomers,
            totalProducts,
            lowStockCount: lowStockDocs.length,
        },
        revenueSeries: revenueSeriesRaw.map((row) => ({
            label: row._id,
            revenuePaise: row.revenuePaise,
            expensesPaise: row.gstPaise,
        })),
        salesAnalytics: {
            paymentMix: paymentModeMixRaw.map((m) => ({
                name: m._id,
                amountPaise: m.amountPaise,
                count: m.count,
                color: modeColors[m._id] ?? '#7C3AED',
            })),
            categorySales: categorySalesRaw.map((c) => ({
                category: c._id,
                salesPaise: c.salesPaise,
            })),
        },
        paymentActivity: {
            settledPaise: settledStat?.amountPaise ?? 0,
            settledCount: settledStat?.count ?? 0,
            pendingPaise: pendingStat?.amountPaise ?? 0,
            pendingCount: pendingStat?.count ?? 0,
        },
        lowStockAlerts: lowStockDocs.map((p) => ({
            id: p._id.toString(),
            name: p.name,
            sku: p.sku,
            stock: p.stock,
            threshold: p.lowStockThreshold,
            unit: p.unit,
        })),
        topSellingProducts: topProductsRaw.map((p) => ({
            name: p._id,
            category: p.category,
            unitsSold: p.unitsSold,
            revenuePaise: p.revenuePaise,
        })),
        recentInvoices: recentInvoicesDocs.map((inv) => ({
            id: inv._id.toString(),
            invoiceNo: inv.invoiceNo,
            customerName: inv.customerName,
            issuedAt: inv.issuedAt.toISOString(),
            paymentMode: inv.paymentMode,
            gstPaise: inv.gstPaise,
            totalPaise: inv.totalPaise,
            status: inv.status,
        })),
        recentTransactions: recentPaymentsDocs.map((pay) => ({
            id: pay._id.toString(),
            invoiceNo: pay.invoiceNo,
            customerName: pay.customerName,
            amountPaise: pay.amountPaise,
            mode: pay.mode,
            status: pay.status,
            paidAt: pay.paidAt.toISOString(),
        })),
        upcomingPaymentReminders: upcomingRemindersDocs.map((inv) => ({
            id: inv._id.toString(),
            invoiceNo: inv.invoiceNo,
            customerName: inv.customerName,
            dueAt: inv.dueAt.toISOString(),
            duePaise: inv.totalPaise - inv.paidPaise,
            status: inv.status,
        })),
    };
}
/**
 * Development-only seeder that inserts real MongoDB records for a tenant
 * so the dashboard can be inspected with live aggregated data.
 */
export async function seedDevBusinessData(businessId) {
    let hq = await Branch.findOne({ businessId, isHeadquarters: true });
    if (!hq) {
        hq = await Branch.create({
            businessId,
            name: 'Main Branch',
            code: 'HQ',
            city: 'Mumbai',
            isHeadquarters: true,
        });
    }
    let secondary = await Branch.findOne({ businessId, code: 'BLR' });
    if (!secondary) {
        secondary = await Branch.create({
            businessId,
            name: 'Indiranagar Outlet',
            code: 'BLR',
            city: 'Bengaluru',
            isHeadquarters: false,
        });
    }
    const existingProducts = await Product.countDocuments({ businessId });
    if (existingProducts > 0) {
        return { seeded: false, message: 'Business already contains data' };
    }
    const products = await Product.insertMany([
        {
            businessId,
            branchId: hq._id,
            name: 'Wireless Barcode Scanner Pro',
            sku: 'EL-1042',
            category: 'Electronics',
            hsn: '847160',
            gstRate: 18,
            pricePaise: 349900,
            costPaise: 240000,
            stock: 24,
            lowStockThreshold: 10,
            unit: 'pcs',
        },
        {
            businessId,
            branchId: hq._id,
            name: 'Organic Darjeeling Tea 500g',
            sku: 'GR-2081',
            category: 'Groceries',
            hsn: '090240',
            gstRate: 5,
            pricePaise: 64000,
            costPaise: 41000,
            stock: 7,
            lowStockThreshold: 12,
            unit: 'pack',
        },
        {
            businessId,
            branchId: secondary._id,
            name: 'Classic Linen Mandarin Shirt',
            sku: 'AP-4090',
            category: 'Apparel',
            hsn: '620520',
            gstRate: 12,
            pricePaise: 189900,
            costPaise: 115000,
            stock: 4,
            lowStockThreshold: 10,
            unit: 'pcs',
        },
        {
            businessId,
            branchId: hq._id,
            name: 'Artisan Cold Brew 250ml',
            sku: 'BV-3015',
            category: 'Beverages',
            hsn: '220299',
            gstRate: 12,
            pricePaise: 16500,
            costPaise: 8500,
            stock: 86,
            lowStockThreshold: 20,
            unit: 'btl',
        },
    ]);
    const customers = await Customer.insertMany([
        {
            businessId,
            name: 'Aarav Retail Enterprises',
            phone: '+91 98201 44210',
            email: 'accounts@aaravretail.in',
            type: 'B2B',
            gstin: '27AABCU9603R1ZM',
            city: 'Mumbai',
            totalSpentPaise: 1711000,
            outstandingPaise: 0,
            ordersCount: 1,
        },
        {
            businessId,
            name: 'Kaveri Foods & Hospitality',
            phone: '+91 98450 77812',
            email: 'billing@kaverifoods.co.in',
            type: 'B2B',
            gstin: '29AADCK4412E1Z5',
            city: 'Bengaluru',
            totalSpentPaise: 2537000,
            outstandingPaise: 2537000,
            ordersCount: 1,
        },
        {
            businessId,
            name: 'Meera Nair',
            phone: '+91 99104 33109',
            email: 'meera.nair@gmail.com',
            type: 'B2C',
            city: 'Mumbai',
            totalSpentPaise: 412882,
            outstandingPaise: 0,
            ordersCount: 1,
        },
    ]);
    const now = new Date();
    const daysAgo = (d) => new Date(now.getTime() - d * 86400000);
    const daysFromNow = (d) => new Date(now.getTime() + d * 86400000);
    const invoices = await Invoice.insertMany([
        {
            businessId,
            branchId: hq._id,
            customerId: customers[0]._id,
            customerName: customers[0].name,
            customerGstin: customers[0].gstin,
            invoiceNo: `BP-${Date.now().toString().slice(-4)}-101`,
            issuedAt: daysAgo(0),
            dueAt: daysFromNow(7),
            paymentMode: 'UPI',
            taxablePaise: 1450000,
            gstPaise: 261000,
            totalPaise: 1711000,
            paidPaise: 1711000,
            status: 'Paid',
            items: [
                {
                    productId: products[0]._id,
                    name: products[0].name,
                    category: products[0].category,
                    qty: 4,
                    unitPricePaise: 349900,
                    gstRate: 18,
                    lineTotalPaise: 1399600,
                },
            ],
        },
        {
            businessId,
            branchId: secondary._id,
            customerId: customers[1]._id,
            customerName: customers[1].name,
            customerGstin: customers[1].gstin,
            invoiceNo: `BP-${Date.now().toString().slice(-4)}-102`,
            issuedAt: daysAgo(1),
            dueAt: daysFromNow(3),
            paymentMode: 'Bank Transfer',
            taxablePaise: 2150000,
            gstPaise: 387000,
            totalPaise: 2537000,
            paidPaise: 0,
            status: 'Pending',
            items: [
                {
                    productId: products[2]._id,
                    name: products[2].name,
                    category: products[2].category,
                    qty: 10,
                    unitPricePaise: 189900,
                    gstRate: 12,
                    lineTotalPaise: 1899000,
                },
            ],
        },
        {
            businessId,
            branchId: hq._id,
            customerId: customers[2]._id,
            customerName: customers[2].name,
            invoiceNo: `BP-${Date.now().toString().slice(-4)}-103`,
            issuedAt: daysAgo(3),
            dueAt: daysAgo(1),
            paymentMode: 'Card',
            taxablePaise: 349900,
            gstPaise: 62982,
            totalPaise: 412882,
            paidPaise: 412882,
            status: 'Paid',
            items: [
                {
                    productId: products[1]._id,
                    name: products[1].name,
                    category: products[1].category,
                    qty: 5,
                    unitPricePaise: 64000,
                    gstRate: 5,
                    lineTotalPaise: 320000,
                },
            ],
        },
        {
            businessId,
            branchId: hq._id,
            customerName: 'Vihaan Electronics Hub',
            invoiceNo: `BP-${Date.now().toString().slice(-4)}-104`,
            issuedAt: daysAgo(5),
            dueAt: daysAgo(2),
            paymentMode: 'Cash',
            taxablePaise: 660000,
            gstPaise: 79200,
            totalPaise: 739200,
            paidPaise: 200000,
            status: 'Overdue',
            items: [
                {
                    productId: products[3]._id,
                    name: products[3].name,
                    category: products[3].category,
                    qty: 40,
                    unitPricePaise: 16500,
                    gstRate: 12,
                    lineTotalPaise: 660000,
                },
            ],
        },
    ]);
    await Payment.insertMany([
        {
            businessId,
            branchId: hq._id,
            invoiceId: invoices[0]._id,
            invoiceNo: invoices[0].invoiceNo,
            customerName: invoices[0].customerName,
            amountPaise: 1711000,
            mode: 'UPI',
            status: 'Settled',
            paidAt: daysAgo(0),
        },
        {
            businessId,
            branchId: hq._id,
            invoiceId: invoices[2]._id,
            invoiceNo: invoices[2].invoiceNo,
            customerName: invoices[2].customerName,
            amountPaise: 412882,
            mode: 'Card',
            status: 'Settled',
            paidAt: daysAgo(3),
        },
        {
            businessId,
            branchId: hq._id,
            invoiceId: invoices[3]._id,
            invoiceNo: invoices[3].invoiceNo,
            customerName: invoices[3].customerName,
            amountPaise: 200000,
            mode: 'Cash',
            status: 'Settled',
            paidAt: daysAgo(4),
        },
    ]);
    return { seeded: true, message: 'Sample tenant data created' };
}

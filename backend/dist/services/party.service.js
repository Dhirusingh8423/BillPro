import mongoose from 'mongoose';
import { Customer } from '../models/Customer.js';
import { Invoice } from '../models/Invoice.js';
import { PartyLedgerEntry } from '../models/PartyLedgerEntry.js';
import { Payment } from '../models/Payment.js';
import { Supplier } from '../models/Supplier.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
function normalizePhone(phone) {
    return phone.replace(/\s+/g, '').trim();
}
async function checkCustomerDuplicate(businessId, phone, gstin, excludeId) {
    const or = [{ phone: normalizePhone(phone) }];
    if (gstin?.trim()) {
        or.push({ gstin: gstin.trim().toUpperCase() });
    }
    const query = {
        businessId,
        isActive: true,
        $or: or,
    };
    if (excludeId) {
        query._id = { $ne: new mongoose.Types.ObjectId(excludeId) };
    }
    const dup = await Customer.findOne(query).lean();
    return dup;
}
async function checkSupplierDuplicate(businessId, phone, gstin, excludeId) {
    const or = [{ phone: normalizePhone(phone) }];
    if (gstin?.trim()) {
        or.push({ gstin: gstin.trim().toUpperCase() });
    }
    const query = {
        businessId,
        isActive: true,
        $or: or,
    };
    if (excludeId) {
        query._id = { $ne: new mongoose.Types.ObjectId(excludeId) };
    }
    const dup = await Supplier.findOne(query).lean();
    return dup;
}
// ─── CUSTOMERS ────────────────────────────────────────────────────────────────
export async function listCustomers(businessId, filters) {
    const query = { businessId, isActive: true };
    if (filters.type && filters.type !== 'All')
        query.type = filters.type;
    if (filters.category && filters.category !== 'All')
        query.category = filters.category;
    if (filters.hasOutstanding)
        query.outstandingPaise = { $gt: 0 };
    if (filters.search?.trim()) {
        const rx = { $regex: filters.search.trim(), $options: 'i' };
        query.$or = [{ name: rx }, { phone: rx }, { email: rx }, { gstin: rx }, { city: rx }];
    }
    const docs = await Customer.find(query).sort({ createdAt: -1 }).lean();
    return docs.map((c) => ({
        id: c._id.toString(),
        name: c.name,
        phone: c.phone,
        email: c.email ?? '',
        type: c.type,
        category: c.category ?? 'Regular',
        gstin: c.gstin ?? '',
        billingAddress: c.billingAddress ?? {},
        shippingAddress: c.shippingAddress ?? {},
        city: c.city ?? c.billingAddress?.city ?? '',
        creditLimitPaise: c.creditLimitPaise ?? 0,
        openingBalancePaise: c.openingBalancePaise ?? 0,
        totalSpentPaise: c.totalSpentPaise ?? 0,
        outstandingPaise: c.outstandingPaise ?? 0,
        ordersCount: c.ordersCount ?? 0,
        notes: c.notes ?? '',
    }));
}
export async function createCustomer(businessId, userId, input) {
    const phone = normalizePhone(String(input.phone));
    const gstin = input.gstin ? String(input.gstin).toUpperCase() : undefined;
    const dup = await checkCustomerDuplicate(businessId, phone, gstin);
    if (dup) {
        throw new ConflictError(`Duplicate customer found (${dup.name} — ${dup.phone})`);
    }
    const openingBalancePaise = Number(input.openingBalancePaise ?? 0);
    const billingAddress = input.billingAddress ?? {};
    const city = String(input.city || billingAddress.city || '');
    const customer = await Customer.create({
        businessId,
        name: input.name,
        phone,
        email: input.email || undefined,
        type: input.type ?? 'B2C',
        category: input.category ?? 'Regular',
        gstin: gstin || undefined,
        billingAddress,
        shippingAddress: input.shippingAddress ?? billingAddress,
        city,
        creditLimitPaise: Number(input.creditLimitPaise ?? 0),
        openingBalancePaise,
        outstandingPaise: openingBalancePaise,
        notes: input.notes || undefined,
    });
    if (openingBalancePaise !== 0) {
        await PartyLedgerEntry.create({
            businessId,
            partyType: 'customer',
            partyId: customer._id,
            entryType: 'opening_balance',
            debitPaise: openingBalancePaise > 0 ? openingBalancePaise : 0,
            creditPaise: openingBalancePaise < 0 ? Math.abs(openingBalancePaise) : 0,
            balanceAfterPaise: openingBalancePaise,
            note: 'Opening receivable balance',
            entryDate: new Date(),
        });
    }
    await recordAuditLog({
        userId,
        businessId,
        action: 'customer.created',
        resourceType: 'Customer',
        resourceId: customer._id.toString(),
        metadata: { name: customer.name, type: customer.type },
    });
    return { id: customer._id.toString(), name: customer.name };
}
export async function updateCustomer(businessId, customerId, patch) {
    const customer = await Customer.findOne({ _id: customerId, businessId, isActive: true });
    if (!customer)
        throw new NotFoundError('Customer not found');
    const nextPhone = patch.phone ? normalizePhone(String(patch.phone)) : customer.phone;
    const nextGstin = patch.gstin !== undefined ? String(patch.gstin || '') : customer.gstin;
    if (patch.phone || patch.gstin !== undefined) {
        const dup = await checkCustomerDuplicate(businessId, nextPhone, nextGstin, customerId);
        if (dup) {
            throw new ConflictError(`Duplicate customer found (${dup.name} — ${dup.phone})`);
        }
    }
    if (typeof patch.name === 'string')
        customer.name = patch.name;
    customer.phone = nextPhone;
    if (patch.email !== undefined)
        customer.email = String(patch.email || '');
    if (typeof patch.type === 'string')
        customer.type = patch.type;
    if (typeof patch.category === 'string') {
        customer.category = patch.category;
    }
    if (patch.gstin !== undefined)
        customer.gstin = nextGstin || undefined;
    if (patch.billingAddress && typeof patch.billingAddress === 'object') {
        customer.billingAddress = {
            ...customer.billingAddress,
            ...patch.billingAddress,
        };
    }
    if (patch.shippingAddress && typeof patch.shippingAddress === 'object') {
        customer.shippingAddress = {
            ...customer.shippingAddress,
            ...patch.shippingAddress,
        };
    }
    if (typeof patch.city === 'string')
        customer.city = patch.city;
    if (typeof patch.creditLimitPaise === 'number') {
        customer.creditLimitPaise = patch.creditLimitPaise;
    }
    if (patch.notes !== undefined)
        customer.notes = String(patch.notes || '');
    await customer.save();
    return { id: customer._id.toString(), name: customer.name };
}
export async function importCustomersBulk(businessId, userId, rows) {
    let importedCount = 0;
    const skippedDuplicates = [];
    for (const row of rows) {
        const phone = normalizePhone(String(row.phone));
        const gstin = row.gstin ? String(row.gstin).toUpperCase() : undefined;
        const dup = await checkCustomerDuplicate(businessId, phone, gstin);
        if (dup) {
            skippedDuplicates.push({
                name: String(row.name),
                phone,
                reason: `Matches existing customer ${dup.name}`,
            });
            continue;
        }
        await createCustomer(businessId, userId, row);
        importedCount += 1;
    }
    return { importedCount, skippedDuplicates };
}
export async function getCustomerStatement(businessId, customerId) {
    const customer = await Customer.findOne({ _id: customerId, businessId, isActive: true }).lean();
    if (!customer)
        throw new NotFoundError('Customer not found');
    const [invoices, ledgerEntries] = await Promise.all([
        Invoice.find({ businessId, customerId: customer._id }).sort({ issuedAt: -1 }).limit(30).lean(),
        PartyLedgerEntry.find({ businessId, partyType: 'customer', partyId: customer._id })
            .sort({ entryDate: -1 })
            .limit(50)
            .lean(),
    ]);
    const invoiceIds = invoices.map((i) => i._id);
    const payments = invoiceIds.length
        ? await Payment.find({ businessId, invoiceId: { $in: invoiceIds } })
            .sort({ paidAt: -1 })
            .lean()
        : [];
    return {
        customer: {
            id: customer._id.toString(),
            name: customer.name,
            phone: customer.phone,
            email: customer.email ?? '',
            type: customer.type,
            category: customer.category,
            gstin: customer.gstin ?? '',
            creditLimitPaise: customer.creditLimitPaise,
            outstandingPaise: customer.outstandingPaise,
            totalSpentPaise: customer.totalSpentPaise,
        },
        invoices: invoices.map((i) => ({
            id: i._id.toString(),
            invoiceNo: i.invoiceNo,
            issuedAt: i.issuedAt.toISOString(),
            totalPaise: i.totalPaise,
            paidPaise: i.paidPaise,
            status: i.status,
        })),
        payments: payments.map((p) => ({
            id: p._id.toString(),
            invoiceNo: p.invoiceNo,
            amountPaise: p.amountPaise,
            mode: p.mode,
            paidAt: p.paidAt.toISOString(),
        })),
        ledger: ledgerEntries.map((l) => ({
            id: l._id.toString(),
            entryType: l.entryType,
            referenceNo: l.referenceNo ?? '',
            debitPaise: l.debitPaise,
            creditPaise: l.creditPaise,
            balanceAfterPaise: l.balanceAfterPaise,
            note: l.note ?? '',
            entryDate: l.entryDate.toISOString(),
        })),
    };
}
// ─── SUPPLIERS ────────────────────────────────────────────────────────────────
export async function listSuppliers(businessId, filters) {
    const query = { businessId, isActive: true };
    if (filters.hasPayable)
        query.outstandingPayablePaise = { $gt: 0 };
    if (filters.search?.trim()) {
        const rx = { $regex: filters.search.trim(), $options: 'i' };
        query.$or = [
            { name: rx },
            { contactPerson: rx },
            { phone: rx },
            { email: rx },
            { gstin: rx },
            { city: rx },
        ];
    }
    const docs = await Supplier.find(query).sort({ createdAt: -1 }).lean();
    return docs.map((s) => ({
        id: s._id.toString(),
        name: s.name,
        contactPerson: s.contactPerson ?? '',
        phone: s.phone,
        email: s.email ?? '',
        gstin: s.gstin ?? '',
        address: s.address ?? {},
        city: s.city ?? s.address?.city ?? '',
        paymentTermsDays: s.paymentTermsDays ?? 30,
        openingBalancePaise: s.openingBalancePaise ?? 0,
        totalPurchasedPaise: s.totalPurchasedPaise ?? 0,
        outstandingPayablePaise: s.outstandingPayablePaise ?? 0,
        ordersCount: s.ordersCount ?? 0,
        notes: s.notes ?? '',
    }));
}
export async function createSupplier(businessId, userId, input) {
    const phone = normalizePhone(String(input.phone));
    const gstin = input.gstin ? String(input.gstin).toUpperCase() : undefined;
    const dup = await checkSupplierDuplicate(businessId, phone, gstin);
    if (dup) {
        throw new ConflictError(`Duplicate supplier found (${dup.name} — ${dup.phone})`);
    }
    const openingBalancePaise = Number(input.openingBalancePaise ?? 0);
    const address = input.address ?? {};
    const city = String(input.city || address.city || '');
    const supplier = await Supplier.create({
        businessId,
        name: input.name,
        contactPerson: input.contactPerson || undefined,
        phone,
        email: input.email || undefined,
        gstin: gstin || undefined,
        address,
        city,
        paymentTermsDays: Number(input.paymentTermsDays ?? 30),
        openingBalancePaise,
        outstandingPayablePaise: openingBalancePaise,
        notes: input.notes || undefined,
    });
    if (openingBalancePaise !== 0) {
        await PartyLedgerEntry.create({
            businessId,
            partyType: 'supplier',
            partyId: supplier._id,
            entryType: 'opening_balance',
            debitPaise: openingBalancePaise < 0 ? Math.abs(openingBalancePaise) : 0,
            creditPaise: openingBalancePaise > 0 ? openingBalancePaise : 0,
            balanceAfterPaise: openingBalancePaise,
            note: 'Opening payable balance',
            entryDate: new Date(),
        });
    }
    await recordAuditLog({
        userId,
        businessId,
        action: 'supplier.created',
        resourceType: 'Supplier',
        resourceId: supplier._id.toString(),
        metadata: { name: supplier.name },
    });
    return { id: supplier._id.toString(), name: supplier.name };
}
export async function updateSupplier(businessId, supplierId, patch) {
    const supplier = await Supplier.findOne({ _id: supplierId, businessId, isActive: true });
    if (!supplier)
        throw new NotFoundError('Supplier not found');
    const nextPhone = patch.phone ? normalizePhone(String(patch.phone)) : supplier.phone;
    const nextGstin = patch.gstin !== undefined ? String(patch.gstin || '') : supplier.gstin;
    if (patch.phone || patch.gstin !== undefined) {
        const dup = await checkSupplierDuplicate(businessId, nextPhone, nextGstin, supplierId);
        if (dup) {
            throw new ConflictError(`Duplicate supplier found (${dup.name} — ${dup.phone})`);
        }
    }
    if (typeof patch.name === 'string')
        supplier.name = patch.name;
    if (patch.contactPerson !== undefined)
        supplier.contactPerson = String(patch.contactPerson || '');
    supplier.phone = nextPhone;
    if (patch.email !== undefined)
        supplier.email = String(patch.email || '');
    if (patch.gstin !== undefined)
        supplier.gstin = nextGstin || undefined;
    if (patch.address && typeof patch.address === 'object') {
        supplier.address = { ...supplier.address, ...patch.address };
    }
    if (typeof patch.city === 'string')
        supplier.city = patch.city;
    if (typeof patch.paymentTermsDays === 'number') {
        supplier.paymentTermsDays = patch.paymentTermsDays;
    }
    if (patch.notes !== undefined)
        supplier.notes = String(patch.notes || '');
    await supplier.save();
    return { id: supplier._id.toString(), name: supplier.name };
}
export async function importSuppliersBulk(businessId, userId, rows) {
    let importedCount = 0;
    const skippedDuplicates = [];
    for (const row of rows) {
        const phone = normalizePhone(String(row.phone));
        const gstin = row.gstin ? String(row.gstin).toUpperCase() : undefined;
        const dup = await checkSupplierDuplicate(businessId, phone, gstin);
        if (dup) {
            skippedDuplicates.push({
                name: String(row.name),
                phone,
                reason: `Matches existing supplier ${dup.name}`,
            });
            continue;
        }
        await createSupplier(businessId, userId, row);
        importedCount += 1;
    }
    return { importedCount, skippedDuplicates };
}
export async function getSupplierStatement(businessId, supplierId) {
    const supplier = await Supplier.findOne({ _id: supplierId, businessId, isActive: true }).lean();
    if (!supplier)
        throw new NotFoundError('Supplier not found');
    const ledgerEntries = await PartyLedgerEntry.find({
        businessId,
        partyType: 'supplier',
        partyId: supplier._id,
    })
        .sort({ entryDate: -1 })
        .limit(50)
        .lean();
    return {
        supplier: {
            id: supplier._id.toString(),
            name: supplier.name,
            contactPerson: supplier.contactPerson ?? '',
            phone: supplier.phone,
            email: supplier.email ?? '',
            gstin: supplier.gstin ?? '',
            paymentTermsDays: supplier.paymentTermsDays,
            outstandingPayablePaise: supplier.outstandingPayablePaise,
            totalPurchasedPaise: supplier.totalPurchasedPaise,
        },
        purchases: [],
        payments: [],
        ledger: ledgerEntries.map((l) => ({
            id: l._id.toString(),
            entryType: l.entryType,
            referenceNo: l.referenceNo ?? '',
            debitPaise: l.debitPaise,
            creditPaise: l.creditPaise,
            balanceAfterPaise: l.balanceAfterPaise,
            note: l.note ?? '',
            entryDate: l.entryDate.toISOString(),
        })),
    };
}

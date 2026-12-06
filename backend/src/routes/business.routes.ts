import { Router } from 'express';
import {
  createBusinessController,
  getBusinessContextController,
  listBusinessesController,
  switchBusinessController,
} from '../controllers/business.controller.js';
import {
  getDashboardController,
  seedDevDataController,
} from '../controllers/dashboard.controller.js';
import {
  accountStatementController,
  createAccountController,
  financialReportsController,
  listAccountsController,
  listJournalEntriesController,
  lockPeriodController,
  postJournalController,
  quickFinanceTxController,
  reverseJournalController,
  toggleReconciliationController,
} from '../controllers/accounting.controller.js';
import {
  comprehensiveAnalyticsController,
  drillDownAnalyticsController,
} from '../controllers/analytics.controller.js';
import {
  checkoutKotController,
  createKotController,
  createServiceRecordController,
  createTableController,
  listKotsController,
  listServiceRecordsController,
  listTablesController,
  listWholesalePricingController,
  updateKotStatusController,
  updateServiceRecordController,
  updateTableController,
  upsertWholesalePricingController,
} from '../controllers/industry.controller.js';
import {
  createBranchController,
  createEmployeeController,
  createRoleController,
  getBusinessProfileController,
  getEmployeeActivityController,
  listBranchesDetailedController,
  listEmployeesController,
  listPermissionsController,
  listRolesController,
  updateBranchController,
  updateBusinessProfileController,
  updateEmployeeController,
  updateRoleController,
  uploadBusinessLogoController,
} from '../controllers/organization.controller.js';
import {
  barcodeLookupController,
  createCategoryController,
  createProductController,
  createWarehouseController,
  deleteCategoryController,
  getInventorySummaryController,
  listBatchExpiryController,
  listCategoriesController,
  listProductsController,
  listStockMovementsController,
  listWarehousesController,
  recordStockMovementController,
  updateCategoryController,
  updateProductController,
} from '../controllers/inventory.controller.js';
import {
  createCustomerController,
  createSupplierController,
  getCustomerStatementController,
  getSupplierStatementController,
  importCustomersController,
  importSuppliersController,
  listCustomersController,
  listSuppliersController,
  updateCustomerController,
  updateSupplierController,
} from '../controllers/party.controller.js';
import {
  cancelInvoiceController,
  createGstInvoiceController,
  recordInvoicePaymentController,
  returnInvoiceController,
} from '../controllers/invoice.controller.js';
import {
  createHeldCartController,
  deleteHeldCartController,
  finalizeInvoiceController,
  listHeldCartsController,
  listInvoicesController,
  posCheckoutController,
  syncOfflineDraftsController,
} from '../controllers/pos.controller.js';
import {
  listIntegrationsController,
  shareInvoiceController,
  upsertIntegrationController,
} from '../controllers/integrations.controller.js';
import {
  createSubscriptionCheckoutController,
  getSubscriptionController,
} from '../controllers/subscription.controller.js';
import {
  createPurchaseController,
  listPurchasesController,
  purchaseAnalyticsController,
  receivePurchaseController,
  recordSupplierPaymentController,
  returnPurchaseController,
} from '../controllers/purchase.controller.js';
import {
  requireAuth,
  requireBranchAccess,
  requirePermission,
  requireTenantMembership,
} from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import {
  createAccountSchema,
  lockPeriodSchema,
  postJournalSchema,
  quickFinanceTransactionSchema,
  reverseJournalSchema,
} from '../validators/accounting.validators.js';
import { createBusinessSchema } from '../validators/auth.validators.js';
import {
  createCategorySchema,
  createProductSchema,
  createWarehouseSchema,
  stockMovementSchema,
  updateCategorySchema,
  updateProductSchema,
} from '../validators/inventory.validators.js';
import {
  createCustomerSchema,
  createSupplierSchema,
  importCustomersSchema,
  importSuppliersSchema,
  updateCustomerSchema,
  updateSupplierSchema,
} from '../validators/party.validators.js';
import {
  cancelInvoiceSchema,
  createGstInvoiceSchema,
  recordInvoicePaymentSchema,
  returnInvoiceSchema,
} from '../validators/invoice.validators.js';
import { holdCartSchema, posCheckoutSchema } from '../validators/pos.validators.js';
import {
  createPurchaseSchema,
  purchaseReturnSchema,
  receivePurchaseSchema,
  recordSupplierPaymentSchema,
} from '../validators/purchase.validators.js';
import {
  createBranchSchema,
  createEmployeeSchema,
  createRoleSchema,
  updateBranchSchema,
  updateBusinessProfileSchema,
  updateEmployeeSchema,
  updateRoleSchema,
  uploadLogoSchema,
} from '../validators/organization.validators.js';

export function createBusinessRouter(): Router {
  const router = Router();

  router.use(requireAuth);

  router.get('/', listBusinessesController);
  router.post('/', validateBody(createBusinessSchema), createBusinessController);
  router.post('/:businessId/switch', switchBusinessController);

  router.get(
    '/:businessId/context',
    requireTenantMembership,
    requirePermission('business.read'),
    getBusinessContextController,
  );

  // Business profile & settings
  router.get(
    '/:businessId/profile',
    requireTenantMembership,
    requirePermission('business.read'),
    getBusinessProfileController,
  );
  router.patch(
    '/:businessId/profile',
    requireTenantMembership,
    requirePermission('business.update'),
    validateBody(updateBusinessProfileSchema),
    updateBusinessProfileController,
  );
  router.post(
    '/:businessId/logo',
    requireTenantMembership,
    requirePermission('business.update'),
    validateBody(uploadLogoSchema),
    uploadBusinessLogoController,
  );

  // Branches (respects branch-level restrictions)
  router.get(
    '/:businessId/branches',
    requireTenantMembership,
    requirePermission('business.read'),
    listBranchesDetailedController,
  );
  router.post(
    '/:businessId/branches',
    requireTenantMembership,
    requirePermission('branches.manage'),
    validateBody(createBranchSchema),
    createBranchController,
  );
  router.patch(
    '/:businessId/branches/:branchId',
    requireTenantMembership,
    requirePermission('branches.manage'),
    requireBranchAccess('params'),
    validateBody(updateBranchSchema),
    updateBranchController,
  );

  // Roles & Permissions
  router.get(
    '/:businessId/permissions',
    requireTenantMembership,
    requirePermission('employees.read'),
    listPermissionsController,
  );
  router.get(
    '/:businessId/roles',
    requireTenantMembership,
    requirePermission('employees.read'),
    listRolesController,
  );
  router.post(
    '/:businessId/roles',
    requireTenantMembership,
    requirePermission('roles.manage'),
    validateBody(createRoleSchema),
    createRoleController,
  );
  router.patch(
    '/:businessId/roles/:roleId',
    requireTenantMembership,
    requirePermission('roles.manage'),
    validateBody(updateRoleSchema),
    updateRoleController,
  );

  // Employees & Activity
  router.get(
    '/:businessId/employees',
    requireTenantMembership,
    requirePermission('employees.read'),
    listEmployeesController,
  );
  router.post(
    '/:businessId/employees',
    requireTenantMembership,
    requirePermission('employees.manage'),
    validateBody(createEmployeeSchema),
    createEmployeeController,
  );
  router.patch(
    '/:businessId/employees/:membershipId',
    requireTenantMembership,
    requirePermission('employees.manage'),
    validateBody(updateEmployeeSchema),
    updateEmployeeController,
  );
  router.get(
    '/:businessId/employees/:membershipId/activity',
    requireTenantMembership,
    requirePermission('employees.read'),
    getEmployeeActivityController,
  );

  // Categories
  router.get(
    '/:businessId/categories',
    requireTenantMembership,
    requirePermission('inventory.read'),
    listCategoriesController,
  );
  router.post(
    '/:businessId/categories',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(createCategorySchema),
    createCategoryController,
  );
  router.patch(
    '/:businessId/categories/:categoryId',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(updateCategorySchema),
    updateCategoryController,
  );
  router.delete(
    '/:businessId/categories/:categoryId',
    requireTenantMembership,
    requirePermission('inventory.update'),
    deleteCategoryController,
  );

  // Warehouses
  router.get(
    '/:businessId/warehouses',
    requireTenantMembership,
    requirePermission('inventory.read'),
    listWarehousesController,
  );
  router.post(
    '/:businessId/warehouses',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(createWarehouseSchema),
    createWarehouseController,
  );

  // Products & Barcode Lookup
  router.get(
    '/:businessId/products',
    requireTenantMembership,
    requirePermission('inventory.read'),
    listProductsController,
  );
  router.get(
    '/:businessId/products/barcode/:code',
    requireTenantMembership,
    requirePermission('inventory.read'),
    barcodeLookupController,
  );
  router.post(
    '/:businessId/products',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(createProductSchema),
    createProductController,
  );
  router.patch(
    '/:businessId/products/:productId',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(updateProductSchema),
    updateProductController,
  );

  // Inventory Summary, Stock Movements & Batch/Expiry Reports
  router.get(
    '/:businessId/inventory/summary',
    requireTenantMembership,
    requirePermission('inventory.read'),
    getInventorySummaryController,
  );
  router.get(
    '/:businessId/inventory/movements',
    requireTenantMembership,
    requirePermission('inventory.read'),
    listStockMovementsController,
  );
  router.post(
    '/:businessId/inventory/movements',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(stockMovementSchema),
    recordStockMovementController,
  );
  router.get(
    '/:businessId/inventory/batches',
    requireTenantMembership,
    requirePermission('inventory.read'),
    listBatchExpiryController,
  );

  // Customers (CRM)
  router.get(
    '/:businessId/customers',
    requireTenantMembership,
    requirePermission('sales.read'),
    listCustomersController,
  );
  router.post(
    '/:businessId/customers',
    requireTenantMembership,
    requirePermission('sales.create'),
    validateBody(createCustomerSchema),
    createCustomerController,
  );
  router.post(
    '/:businessId/customers/import',
    requireTenantMembership,
    requirePermission('sales.create'),
    validateBody(importCustomersSchema),
    importCustomersController,
  );
  router.patch(
    '/:businessId/customers/:customerId',
    requireTenantMembership,
    requirePermission('sales.create'),
    validateBody(updateCustomerSchema),
    updateCustomerController,
  );
  router.get(
    '/:businessId/customers/:customerId/statement',
    requireTenantMembership,
    requirePermission('sales.read'),
    getCustomerStatementController,
  );

  // Suppliers
  router.get(
    '/:businessId/suppliers',
    requireTenantMembership,
    requirePermission('inventory.read'),
    listSuppliersController,
  );
  router.post(
    '/:businessId/suppliers',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(createSupplierSchema),
    createSupplierController,
  );
  router.post(
    '/:businessId/suppliers/import',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(importSuppliersSchema),
    importSuppliersController,
  );
  router.patch(
    '/:businessId/suppliers/:supplierId',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(updateSupplierSchema),
    updateSupplierController,
  );
  router.get(
    '/:businessId/suppliers/:supplierId/statement',
    requireTenantMembership,
    requirePermission('inventory.read'),
    getSupplierStatementController,
  );

  // POS Checkout, Held Carts & Invoices
  router.post(
    '/:businessId/pos/checkout',
    requireTenantMembership,
    requirePermission('sales.create'),
    validateBody(posCheckoutSchema),
    posCheckoutController,
  );
  router.post(
    '/:businessId/pos/sync-offline',
    requireTenantMembership,
    requirePermission('sales.create'),
    syncOfflineDraftsController,
  );
  router.get(
    '/:businessId/pos/held-carts',
    requireTenantMembership,
    requirePermission('sales.read'),
    listHeldCartsController,
  );
  router.post(
    '/:businessId/pos/held-carts',
    requireTenantMembership,
    requirePermission('sales.create'),
    validateBody(holdCartSchema),
    createHeldCartController,
  );
  router.delete(
    '/:businessId/pos/held-carts/:cartId',
    requireTenantMembership,
    requirePermission('sales.create'),
    deleteHeldCartController,
  );
  router.get(
    '/:businessId/invoices',
    requireTenantMembership,
    requirePermission('sales.read'),
    listInvoicesController,
  );
  router.post(
    '/:businessId/invoices',
    requireTenantMembership,
    requirePermission('sales.create'),
    validateBody(createGstInvoiceSchema),
    createGstInvoiceController,
  );
  router.post(
    '/:businessId/invoices/:invoiceId/finalize',
    requireTenantMembership,
    requirePermission('sales.create'),
    finalizeInvoiceController,
  );
  router.post(
    '/:businessId/invoices/:invoiceId/cancel',
    requireTenantMembership,
    requirePermission('sales.cancel'),
    validateBody(cancelInvoiceSchema),
    cancelInvoiceController,
  );
  router.post(
    '/:businessId/invoices/:invoiceId/return',
    requireTenantMembership,
    requirePermission('sales.create'),
    validateBody(returnInvoiceSchema),
    returnInvoiceController,
  );
  router.post(
    '/:businessId/invoices/:invoiceId/payments',
    requireTenantMembership,
    requirePermission('sales.create'),
    validateBody(recordInvoicePaymentSchema),
    recordInvoicePaymentController,
  );

  // Purchases, GRN, Returns & Supplier Payables
  router.get(
    '/:businessId/purchases',
    requireTenantMembership,
    requirePermission('inventory.read'),
    listPurchasesController,
  );
  router.get(
    '/:businessId/purchases/analytics',
    requireTenantMembership,
    requirePermission('inventory.read'),
    purchaseAnalyticsController,
  );
  router.post(
    '/:businessId/purchases',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(createPurchaseSchema),
    createPurchaseController,
  );
  router.post(
    '/:businessId/purchases/:purchaseId/receive',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(receivePurchaseSchema),
    receivePurchaseController,
  );
  router.post(
    '/:businessId/purchases/:purchaseId/return',
    requireTenantMembership,
    requirePermission('inventory.update'),
    validateBody(purchaseReturnSchema),
    returnPurchaseController,
  );
  router.post(
    '/:businessId/purchases/:purchaseId/payments',
    requireTenantMembership,
    requirePermission('finance.manage'),
    validateBody(recordSupplierPaymentSchema),
    recordSupplierPaymentController,
  );

  // Finance & Double-Entry Accounting
  router.get(
    '/:businessId/finance/accounts',
    requireTenantMembership,
    requirePermission('finance.read'),
    listAccountsController,
  );
  router.post(
    '/:businessId/finance/accounts',
    requireTenantMembership,
    requirePermission('finance.manage'),
    validateBody(createAccountSchema),
    createAccountController,
  );
  router.get(
    '/:businessId/finance/accounts/:accountId/statement',
    requireTenantMembership,
    requirePermission('finance.read'),
    accountStatementController,
  );
  router.get(
    '/:businessId/finance/journals',
    requireTenantMembership,
    requirePermission('finance.read'),
    listJournalEntriesController,
  );
  router.post(
    '/:businessId/finance/journals',
    requireTenantMembership,
    requirePermission('finance.manage'),
    validateBody(postJournalSchema),
    postJournalController,
  );
  router.post(
    '/:businessId/finance/transactions',
    requireTenantMembership,
    requirePermission('finance.manage'),
    validateBody(quickFinanceTransactionSchema),
    quickFinanceTxController,
  );
  router.post(
    '/:businessId/finance/journals/:entryId/reverse',
    requireTenantMembership,
    requirePermission('finance.manage'),
    validateBody(reverseJournalSchema),
    reverseJournalController,
  );
  router.post(
    '/:businessId/finance/journals/:entryId/reconcile',
    requireTenantMembership,
    requirePermission('finance.manage'),
    toggleReconciliationController,
  );
  router.post(
    '/:businessId/finance/period-lock',
    requireTenantMembership,
    requirePermission('finance.manage'),
    validateBody(lockPeriodSchema),
    lockPeriodController,
  );
  router.get(
    '/:businessId/finance/reports',
    requireTenantMembership,
    requirePermission('finance.read'),
    financialReportsController,
  );

  // Business Analytics & Reporting
  router.get(
    '/:businessId/analytics',
    requireTenantMembership,
    requirePermission('reports.export'),
    requireBranchAccess('query'),
    comprehensiveAnalyticsController,
  );
  router.get(
    '/:businessId/analytics/drilldown',
    requireTenantMembership,
    requirePermission('reports.export'),
    drillDownAnalyticsController,
  );

  // Industry-Specific Business Modules (Gated by Business Type / Module Config)
  router.get(
    '/:businessId/restaurant/tables',
    requireTenantMembership,
    requirePermission('sales.read'),
    listTablesController,
  );
  router.post(
    '/:businessId/restaurant/tables',
    requireTenantMembership,
    requirePermission('sales.create'),
    createTableController,
  );
  router.patch(
    '/:businessId/restaurant/tables/:tableId',
    requireTenantMembership,
    requirePermission('sales.create'),
    updateTableController,
  );
  router.get(
    '/:businessId/restaurant/kots',
    requireTenantMembership,
    requirePermission('sales.read'),
    listKotsController,
  );
  router.post(
    '/:businessId/restaurant/kots',
    requireTenantMembership,
    requirePermission('sales.create'),
    createKotController,
  );
  router.patch(
    '/:businessId/restaurant/kots/:kotId/status',
    requireTenantMembership,
    requirePermission('sales.create'),
    updateKotStatusController,
  );
  router.post(
    '/:businessId/restaurant/kots/:kotId/checkout',
    requireTenantMembership,
    requirePermission('sales.create'),
    checkoutKotController,
  );

  // Electronics Warranty & Services Quotations / Work Orders
  router.get(
    '/:businessId/industry/service-records',
    requireTenantMembership,
    requirePermission('sales.read'),
    listServiceRecordsController,
  );
  router.post(
    '/:businessId/industry/service-records',
    requireTenantMembership,
    requirePermission('sales.create'),
    createServiceRecordController,
  );
  router.patch(
    '/:businessId/industry/service-records/:recordId',
    requireTenantMembership,
    requirePermission('sales.create'),
    updateServiceRecordController,
  );

  // Wholesale Customer-Specific Pricing
  router.get(
    '/:businessId/industry/wholesale-pricing',
    requireTenantMembership,
    requirePermission('sales.read'),
    listWholesalePricingController,
  );
  router.post(
    '/:businessId/industry/wholesale-pricing',
    requireTenantMembership,
    requirePermission('sales.create'),
    upsertWholesalePricingController,
  );

  // Integrations
  router.get(
    '/:businessId/integrations',
    requireTenantMembership,
    requirePermission('business.read'),
    listIntegrationsController,
  );
  router.put(
    '/:businessId/integrations/:provider',
    requireTenantMembership,
    requirePermission('business.update'),
    upsertIntegrationController,
  );
  router.post(
    '/:businessId/integrations/share-invoice',
    requireTenantMembership,
    requirePermission('sales.read'),
    shareInvoiceController,
  );

  // SaaS Subscriptions
  router.get(
    '/:businessId/subscription',
    requireTenantMembership,
    requirePermission('business.read'),
    getSubscriptionController,
  );
  router.post(
    '/:businessId/subscription/checkout',
    requireTenantMembership,
    requirePermission('business.update'),
    createSubscriptionCheckoutController,
  );

  // Dashboard & Dev Seed
  router.post(
    '/:businessId/dev-seed',
    requireTenantMembership,
    requirePermission('business.update'),
    seedDevDataController,
  );
  router.get(
    '/:businessId/dashboard',
    requireTenantMembership,
    requirePermission('business.read'),
    requireBranchAccess('query'),
    getDashboardController,
  );

  return router;
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Building,
  CreditCard,
  FileText,
  IndianRupee,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  ShoppingCart,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  FilterPills,
  IconButton,
  Input,
  Modal,
  SearchInput,
  Select,
  Skeleton,
  Switch,
  toast,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatINR } from '@/lib/format';
import { idbCacheProducts, idbGetCachedProducts } from '@/lib/offlineDb';
import { useAuthStore } from '@/stores/authStore';
import { useOfflineStore } from '@/stores/offlineStore';

interface PosProduct {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  hsn: string;
  gstRate: number;
  taxInclusive: boolean;
  sellingPricePaise: number;
  stock: number;
  unit: string;
  images: string[];
}

interface PosCustomer {
  id: string;
  name: string;
  phone: string;
  type: 'B2B' | 'B2C';
  gstin: string;
}

interface CartLine {
  product: PosProduct;
  qty: number;
  unitPricePaise: number;
}

interface PaymentSplit {
  mode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
  amountRupees: string;
}

interface HeldCartItem {
  id: string;
  label: string;
  customerId: string | null;
  discountPercent: number;
  items: Array<{
    productId: string;
    name: string;
    sku: string;
    qty: number;
    unitPricePaise: number;
    gstRate: number;
  }>;
  createdAt: string;
}

export function PosPage() {
  const { activeBusinessId, activeBranchId, memberships } = useAuthStore();
  const { isOnline, saveDraft } = useOfflineStore();
  const activeMembership = memberships.find((m) => m.businessId === activeBusinessId);
  const canEditPrice =
    activeMembership?.permissions.includes('*') ||
    activeMembership?.permissions.includes('sales.price_edit');

  const searchRef = useRef<HTMLInputElement>(null);
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [customers, setCustomers] = useState<PosCustomer[]>([]);
  const [heldCarts, setHeldCarts] = useState<HeldCartItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('walkin');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [applyRoundOff, setApplyRoundOff] = useState(true);

  // Payment & Checkout state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [allowCreditSale, setAllowCreditSale] = useState(false);
  const [payments, setPayments] = useState<PaymentSplit[]>([{ mode: 'UPI', amountRupees: '' }]);
  const [submitting, setSubmitting] = useState(false);

  // Hold / Resume Cart drawer
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);

  // Quick Add Customer modal
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({ name: '', phone: '', gstin: '' });

  const loadPosData = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    try {
      const [prodRes, custRes, heldRes] = await Promise.all([
        api.get(`/businesses/${activeBusinessId}/products`),
        api.get(`/businesses/${activeBusinessId}/customers`),
        api.get(`/businesses/${activeBusinessId}/pos/held-carts`),
      ]);
      const prods = prodRes.data.data.products as PosProduct[];
      setProducts(prods);
      void idbCacheProducts(activeBusinessId, prods);
      setCustomers(custRes.data.data.customers as PosCustomer[]);
      setHeldCarts(heldRes.data.data.carts as HeldCartItem[]);
    } catch (err) {
      const cached = await idbGetCachedProducts<PosProduct>(activeBusinessId);
      if (cached.length > 0) {
        setProducts(cached);
        toast('Offline mode: loaded cached catalog', { variant: 'info' });
      } else {
        toast(getApiErrorMessage(err, 'Failed to load POS catalog'), { variant: 'error' });
      }
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadPosData();
  }, [loadPosData]);

  // Keyboard shortcuts: F2 focuses barcode/search, F9 opens checkout
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F9' && cart.length > 0) {
        e.preventDefault();
        openCheckoutModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const categories = useMemo(() => {
    const counts = products.reduce<Record<string, number>>((acc, p) => {
      acc[p.category] = (acc[p.category] ?? 0) + 1;
      return acc;
    }, {});
    return [
      { label: 'All', value: 'All', count: products.length },
      ...Object.entries(counts).map(([name, count]) => ({ label: name, value: name, count })),
    ];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, search, category]);

  const addToCart = (product: PosProduct) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, qty: l.qty + 1 } : l,
        );
      }
      return [...prev, { product, qty: 1, unitPricePaise: product.sellingPricePaise }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.product.id === productId ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0),
    );
  };

  const updateUnitPrice = (productId: string, rupeesStr: string) => {
    const paise = Math.max(0, Math.round(Number(rupeesStr || 0) * 100));
    setCart((prev) =>
      prev.map((l) => (l.product.id === productId ? { ...l, unitPricePaise: paise } : l)),
    );
  };

  const handleBarcodeEnter = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !search.trim() || !activeBusinessId) return;
    const q = search.trim().toLowerCase();
    const localMatch = products.find((p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q);
    if (localMatch) {
      addToCart(localMatch);
      setSearch('');
      toast(`Added ${localMatch.name}`, { variant: 'success' });
      return;
    }
    try {
      const res = await api.get(
        `/businesses/${activeBusinessId}/products/barcode/${encodeURIComponent(search.trim())}`,
      );
      const found = res.data.data.product as PosProduct;
      addToCart(found);
      setSearch('');
      toast(`Scanned ${found.name}`, { variant: 'success' });
    } catch {
      // Keep filter active if not exact barcode
    }
  };

  // Integer-paise cart calculations matching backend GST engine
  const totals = useMemo(() => {
    let subtotalPaise = 0;
    let discountPaise = 0;
    let taxablePaise = 0;
    let gstPaise = 0;

    for (const line of cart) {
      const gross = line.unitPricePaise * line.qty;
      const disc = Math.round((gross * discountPercent) / 100);
      const net = Math.max(0, gross - disc);
      const rate = line.product.gstRate;

      let lineTaxable = net;
      let lineGst = 0;
      if (line.product.taxInclusive && rate > 0) {
        lineTaxable = Math.round((net * 100) / (100 + rate));
        lineGst = net - lineTaxable;
      } else if (rate > 0) {
        lineGst = Math.round((net * rate) / 100);
      }

      subtotalPaise += gross;
      discountPaise += disc;
      taxablePaise += lineTaxable;
      gstPaise += lineGst;
    }

    const rawTotal = taxablePaise + gstPaise;
    const roundOffPaise = applyRoundOff ? Math.round(rawTotal / 100) * 100 - rawTotal : 0;
    const grandTotalPaise = rawTotal + roundOffPaise;
    const itemCount = cart.reduce((s, l) => s + l.qty, 0);

    return {
      subtotalPaise,
      discountPaise,
      taxablePaise,
      gstPaise,
      roundOffPaise,
      grandTotalPaise,
      itemCount,
    };
  }, [cart, discountPercent, applyRoundOff]);

  const totalTenderedPaise = useMemo(
    () => payments.reduce((s, p) => s + Math.round(Number(p.amountRupees || 0) * 100), 0),
    [payments],
  );
  const changePaise = Math.max(0, totalTenderedPaise - totals.grandTotalPaise);
  const balanceDuePaise = Math.max(0, totals.grandTotalPaise - totalTenderedPaise);

  const openCheckoutModal = () => {
    setPayments([{ mode: 'UPI', amountRupees: (totals.grandTotalPaise / 100).toFixed(2) }]);
    setAllowCreditSale(false);
    setCheckoutOpen(true);
  };

  const handleCheckout = async (finalize: boolean) => {
    if (!activeBusinessId || cart.length === 0) return;
    setSubmitting(true);

    if (!isOnline) {
      await saveDraft({
        businessId: activeBusinessId,
        branchId: activeBranchId !== 'all' ? activeBranchId : undefined,
        customerId: selectedCustomerId !== 'walkin' ? selectedCustomerId : null,
        discountPercent,
        applyRoundOff,
        payments: payments
          .map((p) => ({
            mode: p.mode,
            amountPaise: Math.round(Number(p.amountRupees || 0) * 100),
          }))
          .filter((p) => p.amountPaise > 0),
        items: cart.map((l) => ({
          productId: l.product.id,
          name: l.product.name,
          qty: l.qty,
          unitPricePaise: l.unitPricePaise,
          discountPercent: 0,
        })),
        totalPaise: totals.grandTotalPaise,
      });
      toast('Saved as Offline Draft (Not Finalized)', {
        description: 'Will sync and validate stock when back online.',
        variant: 'info',
      });
      setCheckoutOpen(false);
      setMobileCartOpen(false);
      setCart([]);
      setSubmitting(false);
      return;
    }

    const idempotencyKey = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    try {
      const payload = {
        idempotencyKey,
        branchId: activeBranchId !== 'all' ? activeBranchId : undefined,
        customerId: selectedCustomerId !== 'walkin' ? selectedCustomerId : null,
        discountPercent,
        applyRoundOff,
        finalize,
        allowCreditSale,
        payments: finalize
          ? payments
              .map((p) => ({
                mode: p.mode,
                amountPaise: Math.round(Number(p.amountRupees || 0) * 100),
              }))
              .filter((p) => p.amountPaise > 0)
          : [],
        items: cart.map((l) => ({
          productId: l.product.id,
          qty: l.qty,
          unitPricePaise: l.unitPricePaise,
          discountPercent: 0,
        })),
      };

      const res = await api.post(`/businesses/${activeBusinessId}/pos/checkout`, payload);
      const { invoice, changePaise: serverChange } = res.data.data as {
        invoice: { invoiceNo: string; totalPaise: number; status: string };
        changePaise: number;
      };

      toast(
        finalize
          ? `Invoice ${invoice.invoiceNo} finalized (${formatINR(invoice.totalPaise)})`
          : `Draft ${invoice.invoiceNo} saved`,
        {
          description:
            serverChange > 0 ? `Return change: ${formatINR(serverChange)}` : undefined,
          variant: 'success',
        },
      );

      setCheckoutOpen(false);
      setMobileCartOpen(false);
      setCart([]);
      setDiscountPercent(0);
      await loadPosData();
    } catch (err) {
      toast(getApiErrorMessage(err, 'Checkout failed'), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleHoldCart = async () => {
    if (!activeBusinessId || cart.length === 0) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/pos/held-carts`, {
        branchId: activeBranchId !== 'all' ? activeBranchId : undefined,
        label: `Cart ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`,
        customerId: selectedCustomerId !== 'walkin' ? selectedCustomerId : null,
        discountPercent,
        items: cart.map((l) => ({
          productId: l.product.id,
          name: l.product.name,
          sku: l.product.sku,
          qty: l.qty,
          unitPricePaise: l.unitPricePaise,
          gstRate: l.product.gstRate,
        })),
      });
      setCart([]);
      toast('Cart put on hold', { variant: 'info' });
      await loadPosData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleResumeCart = async (held: HeldCartItem) => {
    if (!activeBusinessId) return;
    const restored: CartLine[] = [];
    for (const item of held.items) {
      const prod = products.find((p) => p.id === item.productId);
      if (prod) {
        restored.push({ product: prod, qty: item.qty, unitPricePaise: item.unitPricePaise });
      }
    }
    setCart(restored);
    setSelectedCustomerId(held.customerId ?? 'walkin');
    setDiscountPercent(held.discountPercent);
    setHeldDrawerOpen(false);
    await api.delete(`/businesses/${activeBusinessId}/pos/held-carts/${held.id}`);
    toast(`Resumed ${held.label}`, { variant: 'success' });
    await loadPosData();
  };

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      const res = await api.post(`/businesses/${activeBusinessId}/customers`, {
        name: quickCust.name,
        phone: quickCust.phone,
        type: quickCust.gstin ? 'B2B' : 'B2C',
        gstin: quickCust.gstin || undefined,
      });
      const newId = res.data.data.customer.id as string;
      await loadPosData();
      setSelectedCustomerId(newId);
      setQuickCustOpen(false);
      setQuickCust({ name: '', phone: '', gstin: '' });
      toast('Customer added & selected', { variant: 'success' });
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const cartPanel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-bp-border pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-bp-primary-light text-bp-primary">
            <ShoppingCart className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-bp-text">Active Bill</h2>
            <p className="text-[11px] text-bp-text-secondary tabular-nums">
              {totals.itemCount} items · F9 Checkout
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {cart.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<PauseCircle className="h-3.5 w-3.5" />}
              onClick={() => void handleHoldCart()}
            >
              Hold
            </Button>
          )}
          {heldCarts.length > 0 && (
            <Button
              variant="soft"
              size="sm"
              leftIcon={<PlayCircle className="h-3.5 w-3.5" />}
              onClick={() => setHeldDrawerOpen(true)}
            >
              {heldCarts.length}
            </Button>
          )}
        </div>
      </div>

      {/* Customer selector + inline Quick Add */}
      <div className="py-2.5 border-b border-bp-border flex items-center gap-2">
        <div className="flex-1">
          <Select
            aria-label="Customer"
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            options={[
              { label: 'Walk-in Customer (B2C)', value: 'walkin' },
              ...customers.map((c) => ({
                label: `${c.name}${c.gstin ? ' (B2B)' : ''}`,
                value: c.id,
              })),
            ]}
          />
        </div>
        <IconButton
          size="md"
          variant="soft"
          aria-label="Quick add customer"
          onClick={() => setQuickCustOpen(true)}
        >
          <UserPlus className="h-4 w-4" />
        </IconButton>
      </div>

      {/* Cart Lines */}
      <div className="flex-1 overflow-y-auto py-2.5 space-y-2 min-h-[180px]">
        {cart.length === 0 ? (
          <EmptyState
            icon={<ShoppingCart className="h-5 w-5" />}
            title="Cart is empty"
            description="Tap products or scan a barcode (F2) to bill."
            className="py-8"
          />
        ) : (
          cart.map(({ product, qty, unitPricePaise }) => (
            <div
              key={product.id}
              className="rounded-[14px] border border-bp-border bg-bp-surface-subtle/50 p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-bp-text">{product.name}</p>
                <div className="flex items-center gap-1 shrink-0">
                  <IconButton
                    size="sm"
                    variant="default"
                    aria-label={`Decrease ${product.name}`}
                    onClick={() => updateQty(product.id, -1)}
                  >
                    {qty === 1 ? (
                      <Trash2 className="h-3.5 w-3.5 text-bp-danger" />
                    ) : (
                      <Minus className="h-3.5 w-3.5" />
                    )}
                  </IconButton>
                  <span className="w-6 text-center text-xs font-bold tabular-nums">{qty}</span>
                  <IconButton
                    size="sm"
                    variant="soft"
                    aria-label={`Increase ${product.name}`}
                    onClick={() => updateQty(product.id, 1)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-bp-text-secondary">
                {canEditPrice ? (
                  <label className="inline-flex items-center gap-1">
                    <span>₹</span>
                    <input
                      type="number"
                      step="0.01"
                      aria-label={`Unit price for ${product.name}`}
                      value={(unitPricePaise / 100).toFixed(2)}
                      onChange={(e) => updateUnitPrice(product.id, e.target.value)}
                      className="w-20 rounded-md border border-bp-border bg-bp-surface px-1.5 py-0.5 text-[11px] font-semibold text-bp-text tabular-nums"
                    />
                  </label>
                ) : (
                  <span className="tabular-nums">{formatINR(unitPricePaise)}</span>
                )}
                <span className="tabular-nums">
                  GST {product.gstRate}% · Line {formatINR(unitPricePaise * qty)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Discount, Round-off, Tax Summary & Actions */}
      <div className="border-t border-bp-border pt-3 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-bp-text-secondary">Discount %</span>
          <div className="flex items-center gap-1">
            {[0, 5, 10, 15].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setDiscountPercent(pct)}
                className={cn(
                  'rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer',
                  discountPercent === pct
                    ? 'bg-bp-primary text-white'
                    : 'bg-bp-surface-subtle text-bp-text-secondary',
                )}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <Switch
            checked={applyRoundOff}
            onChange={setApplyRoundOff}
            label="Auto round-off (₹1)"
          />
          <span className="font-mono text-bp-text-secondary tabular-nums">
            {totals.roundOffPaise >= 0 ? '+' : ''}
            {formatINR(totals.roundOffPaise)}
          </span>
        </div>

        <div className="space-y-1 text-xs tabular-nums">
          <div className="flex justify-between text-bp-text-secondary">
            <span>Taxable</span>
            <span>{formatINR(totals.taxablePaise)}</span>
          </div>
          <div className="flex justify-between text-bp-text-secondary">
            <span>GST (CGST + SGST)</span>
            <span>{formatINR(totals.gstPaise)}</span>
          </div>
          <div className="flex justify-between border-t border-bp-border pt-1.5 font-display text-base font-extrabold text-bp-text">
            <span>Grand Total</span>
            <span className="text-bp-primary">{formatINR(totals.grandTotalPaise)}</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <Button
            variant="outline"
            disabled={cart.length === 0 || submitting}
            leftIcon={<FileText className="h-3.5 w-3.5" />}
            onClick={() => void handleCheckout(false)}
          >
            Draft
          </Button>
          <Button
            className="col-span-2"
            size="lg"
            disabled={cart.length === 0}
            leftIcon={<IndianRupee className="h-4 w-4" />}
            onClick={openCheckoutModal}
          >
            Pay {formatINR(totals.grandTotalPaise)}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-12 gap-4 lg:h-[calc(100vh-6.5rem)]">
      {/* Left: Fast Product Selection */}
      <div className="lg:col-span-8 flex flex-col gap-3 min-h-0">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1">
            <SearchInput
              ref={searchRef}
              placeholder="Scan barcode or search product / SKU (F2)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              onKeyDown={handleBarcodeEnter}
            />
          </div>
          {heldCarts.length > 0 && (
            <Button
              variant="secondary"
              leftIcon={<PlayCircle className="h-4 w-4 text-bp-primary" />}
              onClick={() => setHeldDrawerOpen(true)}
            >
              Held ({heldCarts.length})
            </Button>
          )}
        </div>

        <FilterPills options={categories} value={category} onChange={setCategory} />

        <div className="flex-1 overflow-y-auto pr-1">
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-36 rounded-[18px]" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              title="No matching products"
              description="Add products in the Products catalog or clear your search."
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 pb-4">
              {filteredProducts.map((product) => {
                const inCart = cart.find((c) => c.product.id === product.id)?.qty ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addToCart(product)}
                    className={cn(
                      'group flex flex-col justify-between rounded-[18px] border bg-bp-surface p-3 text-left transition-all cursor-pointer',
                      'hover:border-bp-primary hover:shadow-[var(--bp-shadow-md)] active:scale-[0.98]',
                      inCart > 0 ? 'border-bp-primary ring-1 ring-bp-primary/30' : 'border-bp-border',
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-[10px] font-semibold text-bp-text-secondary">
                          {product.sku}
                        </span>
                        {inCart > 0 ? (
                          <Badge variant="primary">{inCart}x</Badge>
                        ) : (
                          <Badge variant={product.stock <= 10 ? 'warning' : 'default'}>
                            {product.stock} {product.unit}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs sm:text-sm font-semibold text-bp-text">
                        {product.name}
                      </p>
                    </div>

                    <div className="mt-3 flex items-end justify-between border-t border-bp-border pt-2">
                      <div>
                        <p className="font-display text-sm sm:text-base font-extrabold text-bp-text tabular-nums">
                          {formatINR(product.sellingPricePaise, { hideDecimalsIfWhole: true })}
                        </p>
                        <p className="text-[10px] text-bp-text-secondary">GST {product.gstRate}%</p>
                      </div>
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-bp-primary-light text-bp-primary group-hover:bg-bp-primary group-hover:text-white transition-colors">
                        <Plus className="h-4 w-4" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Sticky Desktop Cart */}
      <Card className="hidden lg:flex lg:col-span-4 flex-col h-full overflow-hidden">
        {cartPanel}
      </Card>

      {/* Mobile Floating Cart Bar */}
      <div className="fixed bottom-16 inset-x-3 z-20 lg:hidden">
        <Button
          fullWidth
          size="lg"
          onClick={() => setMobileCartOpen(true)}
          className="justify-between shadow-[var(--bp-shadow-hero)]"
        >
          <span className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4" />
            <span>{totals.itemCount} items</span>
          </span>
          <span className="font-display font-extrabold tabular-nums">
            {formatINR(totals.grandTotalPaise)}
          </span>
        </Button>
      </div>

      <Modal open={mobileCartOpen} onClose={() => setMobileCartOpen(false)} title="POS Bill">
        {cartPanel}
      </Modal>

      {/* Multi-Mode & Split Payment Checkout Modal */}
      <Modal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title="Checkout & Payment"
        description={`Grand Total: ${formatINR(totals.grandTotalPaise)}`}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCheckoutOpen(false)}>
              Back
            </Button>
            <Button
              loading={submitting}
              leftIcon={<UserCheck className="h-4 w-4" />}
              onClick={() => void handleCheckout(true)}
            >
              Confirm &amp; Finalize
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Quick Single-Mode Fill */}
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { mode: 'UPI', icon: QrCode },
                { mode: 'Cash', icon: Banknote },
                { mode: 'Card', icon: CreditCard },
                { mode: 'Bank Transfer', icon: Building },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() =>
                    setPayments([
                      { mode: item.mode, amountRupees: (totals.grandTotalPaise / 100).toFixed(2) },
                    ])
                  }
                  className="flex flex-col items-center gap-1 rounded-xl border border-bp-border bg-bp-surface-subtle/50 p-2.5 text-[11px] font-semibold text-bp-text hover:border-bp-primary cursor-pointer"
                >
                  <Icon className="h-4 w-4 text-bp-primary" />
                  <span>{item.mode}</span>
                </button>
              );
            })}
          </div>

          {/* Split Payments List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-bp-text">Payment Splits</p>
              <Button
                variant="soft"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setPayments([...payments, { mode: 'Cash', amountRupees: '0' }])}
              >
                Add Split
              </Button>
            </div>
            {payments.map((pay, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <div className="w-40">
                  <Select
                    aria-label="Payment mode"
                    value={pay.mode}
                    onChange={(e) =>
                      setPayments(
                        payments.map((p, i) =>
                          i === idx
                            ? { ...p, mode: e.target.value as PaymentSplit['mode'] }
                            : p,
                        ),
                      )
                    }
                    options={[
                      { label: 'UPI', value: 'UPI' },
                      { label: 'Cash', value: 'Cash' },
                      { label: 'Card', value: 'Card' },
                      { label: 'Bank Transfer', value: 'Bank Transfer' },
                    ]}
                  />
                </div>
                <div className="flex-1">
                  <Input
                    type="number"
                    step="0.01"
                    aria-label="Amount in INR"
                    value={pay.amountRupees}
                    onChange={(e) =>
                      setPayments(
                        payments.map((p, i) =>
                          i === idx ? { ...p, amountRupees: e.target.value } : p,
                        ),
                      )
                    }
                  />
                </div>
                {payments.length > 1 && (
                  <IconButton
                    size="md"
                    variant="danger"
                    aria-label="Remove split"
                    onClick={() => setPayments(payments.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                )}
              </div>
            ))}
          </div>

          <Switch
            checked={allowCreditSale}
            onChange={setAllowCreditSale}
            label="Allow Credit / Partial Payment"
            description="Adds unpaid balance to selected customer's receivable ledger"
          />

          <div className="rounded-[16px] border border-bp-border bg-bp-surface-subtle/60 p-3.5 space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-bp-text-secondary">Bill Total</span>
              <span className="font-bold">{formatINR(totals.grandTotalPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-bp-text-secondary">Tendered</span>
              <span className="font-bold">{formatINR(totalTenderedPaise)}</span>
            </div>
            {changePaise > 0 && (
              <div className="flex justify-between text-bp-success font-bold">
                <span>Change to Return</span>
                <span>{formatINR(changePaise)}</span>
              </div>
            )}
            {balanceDuePaise > 0 && (
              <div className="flex justify-between text-bp-warning font-bold">
                <span>Balance Due (Credit)</span>
                <span>{formatINR(balanceDuePaise)}</span>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Held Carts Drawer */}
      <Drawer
        open={heldDrawerOpen}
        onClose={() => setHeldDrawerOpen(false)}
        title="Held Carts"
        description="Resume any paused customer bill."
      >
        {heldCarts.length === 0 ? (
          <EmptyState title="No held carts" description="Use Hold in the cart panel to pause a bill." />
        ) : (
          <div className="space-y-3">
            {heldCarts.map((hc) => (
              <Card key={hc.id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-bp-text">{hc.label}</p>
                  <p className="text-xs text-bp-text-secondary">
                    {hc.items.length} item(s) · {new Date(hc.createdAt).toLocaleTimeString('en-IN')}
                  </p>
                </div>
                <Button size="sm" onClick={() => void handleResumeCart(hc)}>
                  Resume
                </Button>
              </Card>
            ))}
          </div>
        )}
      </Drawer>

      {/* Quick Add Customer Modal */}
      <Modal
        open={quickCustOpen}
        onClose={() => setQuickCustOpen(false)}
        title="Quick Add Customer"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setQuickCustOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="quick-cust-form">
              Save &amp; Select
            </Button>
          </>
        }
      >
        <form id="quick-cust-form" onSubmit={handleQuickAddCustomer} className="space-y-3.5">
          <Input
            label="Customer Name"
            required
            value={quickCust.name}
            onChange={(e) => setQuickCust({ ...quickCust, name: e.target.value })}
          />
          <Input
            label="Phone"
            required
            value={quickCust.phone}
            onChange={(e) => setQuickCust({ ...quickCust, phone: e.target.value })}
          />
          <Input
            label="GSTIN (Optional)"
            value={quickCust.gstin}
            onChange={(e) => setQuickCust({ ...quickCust, gstin: e.target.value.toUpperCase() })}
          />
        </form>
      </Modal>
    </div>
  );
}

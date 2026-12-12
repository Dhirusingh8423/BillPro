import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  Edit3,
  FolderKanban,
  PackagePlus,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  ErrorState,
  FilterPills,
  IconButton,
  Input,
  Modal,
  SearchInput,
  Select,
  Switch,
  Textarea,
  toast,
  type ColumnDef,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface ProductItem {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand: string;
  description: string;
  unit: string;
  purchasePricePaise: number;
  sellingPricePaise: number;
  mrpPaise: number;
  hsn: string;
  gstCategory: 'taxable' | 'exempt' | 'nil_rated' | 'non_gst';
  gstRate: number;
  taxInclusive: boolean;
  trackSerialNumbers: boolean;
  trackBatches: boolean;
  allowNegativeStock: boolean;
  stock: number;
  lowStockThreshold: number;
}

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  productCount: number;
}

export function ProductsPage() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(id);
  }, [search]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Add/Edit Product modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: 'General',
    brand: '',
    description: '',
    unit: 'pcs',
    purchaseRupees: '0',
    sellingRupees: '0',
    mrpRupees: '0',
    hsn: '847160',
    gstCategory: 'taxable' as ProductItem['gstCategory'],
    gstRate: '18',
    taxInclusive: false,
    trackSerialNumbers: false,
    trackBatches: false,
    allowNegativeStock: false,
    openingStock: '0',
    lowStockThreshold: '10',
  });

  // Categories modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const loadData = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const [prodRes, catRes] = await Promise.all([
        api.get(`/businesses/${activeBusinessId}/products`, {
          params: {
            ...(categoryFilter !== 'All' ? { category: categoryFilter } : {}),
            ...(lowStockOnly ? { lowStockOnly: 'true' } : {}),
            ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
          },
        }),
        api.get(`/businesses/${activeBusinessId}/categories`),
      ]);
      setProducts(prodRes.data.data.products as ProductItem[]);
      setCategories(catRes.data.data.categories as CategoryItem[]);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load products'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, categoryFilter, lowStockOnly, debouncedSearch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categoryPills = useMemo(
    () => [
      { label: 'All', value: 'All', count: categories.reduce((s, c) => s + c.productCount, 0) },
      ...categories.map((c) => ({ label: c.name, value: c.name, count: c.productCount })),
    ],
    [categories],
  );

  const handleBarcodeLookup = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !activeBusinessId || !search.trim()) return;
    try {
      const res = await api.get(
        `/businesses/${activeBusinessId}/products/barcode/${encodeURIComponent(search.trim())}`,
      );
      const found = res.data.data.product as ProductItem;
      toast(`Scanned: ${found.name} (${found.stock} ${found.unit})`, { variant: 'success' });
      openEditProduct(found);
    } catch {
      // Fall back to regular search filter
    }
  };

  const openCreateProduct = () => {
    setEditingProduct(null);
    setForm({
      name: '',
      sku: '',
      barcode: '',
      category: categories[0]?.name ?? 'General',
      brand: '',
      description: '',
      unit: 'pcs',
      purchaseRupees: '0',
      sellingRupees: '0',
      mrpRupees: '0',
      hsn: '847160',
      gstCategory: 'taxable',
      gstRate: '18',
      taxInclusive: false,
      trackSerialNumbers: false,
      trackBatches: false,
      allowNegativeStock: false,
      openingStock: '0',
      lowStockThreshold: '10',
    });
    setProductModalOpen(true);
  };

  const openEditProduct = (p: ProductItem) => {
    setEditingProduct(p);
    setForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      brand: p.brand,
      description: p.description,
      unit: p.unit,
      purchaseRupees: (p.purchasePricePaise / 100).toFixed(2),
      sellingRupees: (p.sellingPricePaise / 100).toFixed(2),
      mrpRupees: (p.mrpPaise / 100).toFixed(2),
      hsn: p.hsn,
      gstCategory: p.gstCategory,
      gstRate: String(p.gstRate),
      taxInclusive: p.taxInclusive,
      trackSerialNumbers: p.trackSerialNumbers,
      trackBatches: p.trackBatches,
      allowNegativeStock: p.allowNegativeStock,
      openingStock: String(p.stock),
      lowStockThreshold: String(p.lowStockThreshold),
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;

    const payload = {
      name: form.name,
      sku: form.sku.toUpperCase(),
      barcode: form.barcode || undefined,
      category: form.category,
      brand: form.brand || undefined,
      description: form.description || undefined,
      unit: form.unit,
      purchasePricePaise: Math.round(Number(form.purchaseRupees || 0) * 100),
      sellingPricePaise: Math.round(Number(form.sellingRupees || 0) * 100),
      mrpPaise: Math.round(Number(form.mrpRupees || 0) * 100),
      hsn: form.hsn,
      gstCategory: form.gstCategory,
      gstRate: Number(form.gstRate),
      taxInclusive: form.taxInclusive,
      trackSerialNumbers: form.trackSerialNumbers,
      trackBatches: form.trackBatches,
      allowNegativeStock: form.allowNegativeStock,
      lowStockThreshold: Number(form.lowStockThreshold || 0),
      ...(editingProduct ? {} : { openingStock: Number(form.openingStock || 0) }),
    };

    try {
      if (editingProduct) {
        await api.patch(`/businesses/${activeBusinessId}/products/${editingProduct.id}`, payload);
        toast('Product updated', { variant: 'success' });
      } else {
        await api.post(`/businesses/${activeBusinessId}/products`, payload);
        toast('Product created', { variant: 'success' });
      }
      setProductModalOpen(false);
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !newCatName.trim()) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/categories`, { name: newCatName.trim() });
      setNewCatName('');
      toast('Category created', { variant: 'success' });
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    if (!activeBusinessId) return;
    try {
      await api.delete(`/businesses/${activeBusinessId}/categories/${catId}`);
      toast('Category deleted', { variant: 'success' });
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const columns: ColumnDef<ProductItem>[] = [
    {
      key: 'name',
      header: 'Product / SKU / Barcode',
      render: (p) => (
        <div>
          <p className="font-semibold text-bp-text">{p.name}</p>
          <p className="font-mono text-[11px] text-bp-text-secondary">
            {p.sku}
            {p.barcode ? ` · ${p.barcode}` : ''}
            {p.brand ? ` · ${p.brand}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (p) => <Badge variant="primary">{p.category}</Badge>,
    },
    {
      key: 'hsn',
      header: 'HSN / GST',
      render: (p) => (
        <span className="font-mono text-xs text-bp-text-secondary">
          {p.hsn} · {p.gstRate}% {p.taxInclusive ? '(Incl.)' : ''}
        </span>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      render: (p) => (
        <Badge variant={p.stock <= p.lowStockThreshold ? 'warning' : 'success'} dot>
          {p.stock} {p.unit}
        </Badge>
      ),
    },
    {
      key: 'price',
      header: 'Selling / Cost',
      align: 'right',
      render: (p) => (
        <div>
          <p className="font-display font-bold text-bp-text">{formatINR(p.sellingPricePaise)}</p>
          <p className="text-[11px] text-bp-text-secondary">
            Cost {formatINR(p.purchasePricePaise)}
          </p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (p) => (
        <IconButton
          size="sm"
          variant="ghost"
          aria-label={`Edit ${p.name}`}
          onClick={(e) => {
            e.stopPropagation();
            openEditProduct(p);
          }}
        >
          <Edit3 className="h-4 w-4" />
        </IconButton>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Products &amp; Catalog
          </h1>
          <p className="text-sm text-bp-text-secondary">
            SKUs, barcodes, HSN/GST slabs, batch/serial tracking, and category management.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            leftIcon={<FolderKanban className="h-4 w-4" />}
            onClick={() => setCatModalOpen(true)}
          >
            Categories
          </Button>
          <Button leftIcon={<PackagePlus className="h-4 w-4" />} onClick={openCreateProduct}>
            Add Product
          </Button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <FilterPills options={categoryPills} value={categoryFilter} onChange={setCategoryFilter} />
        <div className="flex flex-wrap items-center gap-3">
          <Switch checked={lowStockOnly} onChange={setLowStockOnly} label="Low stock only" />
          <div className="w-full sm:w-72">
            <SearchInput
              placeholder="Search or scan barcode (Enter)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              onKeyDown={handleBarcodeLookup}
            />
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={() => void loadData()} />
      ) : (
        <DataTable
          data={products}
          columns={columns}
          loading={loading}
          keyExtractor={(p) => p.id}
          onRowClick={openEditProduct}
          emptyTitle="No products in catalog"
          emptyDescription="Add your first product with SKU, HSN, and opening stock."
          mobileRender={(p) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-bp-text">{p.name}</p>
                <p className="font-mono text-[11px] text-bp-text-secondary">
                  {p.sku} · HSN {p.hsn} ({p.gstRate}%)
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <Badge variant="primary">{p.category}</Badge>
                  <Badge variant={p.stock <= p.lowStockThreshold ? 'warning' : 'success'}>
                    {p.stock} {p.unit}
                  </Badge>
                </div>
              </div>
              <p className="font-display text-sm font-bold text-bp-text tabular-nums shrink-0">
                {formatINR(p.sellingPricePaise)}
              </p>
            </div>
          )}
        />
      )}

      {/* Add / Edit Product Modal */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Edit ${editingProduct.name}` : 'Add Product'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setProductModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="product-form">
              {editingProduct ? 'Save Changes' : 'Create Product'}
            </Button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Product Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              label="SKU"
              required
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Input
              label="Barcode"
              leftIcon={<Barcode className="h-4 w-4" />}
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
            />
            <Input
              label="Category"
              required
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            />
            <Input
              label="Brand"
              value={form.brand}
              onChange={(e) => setForm({ ...form, brand: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <Input
              label="Purchase Price (₹)"
              type="number"
              step="0.01"
              value={form.purchaseRupees}
              onChange={(e) => setForm({ ...form, purchaseRupees: e.target.value })}
            />
            <Input
              label="Selling Price (₹)"
              type="number"
              step="0.01"
              required
              value={form.sellingRupees}
              onChange={(e) => setForm({ ...form, sellingRupees: e.target.value })}
            />
            <Input
              label="MRP (₹)"
              type="number"
              step="0.01"
              value={form.mrpRupees}
              onChange={(e) => setForm({ ...form, mrpRupees: e.target.value })}
            />
            <Input
              label="Unit"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Input
              label="HSN / SAC"
              required
              value={form.hsn}
              onChange={(e) => setForm({ ...form, hsn: e.target.value })}
            />
            <Select
              label="GST Category"
              value={form.gstCategory}
              onChange={(e) =>
                setForm({ ...form, gstCategory: e.target.value as ProductItem['gstCategory'] })
              }
              options={[
                { label: 'Taxable', value: 'taxable' },
                { label: 'Exempt', value: 'exempt' },
                { label: 'Nil Rated', value: 'nil_rated' },
                { label: 'Non-GST', value: 'non_gst' },
              ]}
            />
            <Select
              label="GST Slab"
              value={form.gstRate}
              onChange={(e) => setForm({ ...form, gstRate: e.target.value })}
              options={[
                { label: '0%', value: '0' },
                { label: '5%', value: '5' },
                { label: '12%', value: '12' },
                { label: '18%', value: '18' },
                { label: '28%', value: '28' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {!editingProduct && (
              <Input
                label="Opening Stock"
                type="number"
                value={form.openingStock}
                onChange={(e) => setForm({ ...form, openingStock: e.target.value })}
              />
            )}
            <Input
              label="Low Stock Alert Threshold"
              type="number"
              value={form.lowStockThreshold}
              onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
            />
          </div>

          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <Switch
              checked={form.taxInclusive}
              onChange={(v) => setForm({ ...form, taxInclusive: v })}
              label="Tax-inclusive selling price"
            />
            <Switch
              checked={form.trackBatches}
              onChange={(v) => setForm({ ...form, trackBatches: v })}
              label="Track Batch & Expiry"
            />
            <Switch
              checked={form.trackSerialNumbers}
              onChange={(v) => setForm({ ...form, trackSerialNumbers: v })}
              label="Track Serial Numbers"
            />
            <Switch
              checked={form.allowNegativeStock}
              onChange={(v) => setForm({ ...form, allowNegativeStock: v })}
              label="Allow overselling (negative stock)"
            />
          </div>
        </form>
      </Modal>

      {/* Categories Management Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Product Categories"
        description="Categories in use by active products cannot be deleted."
      >
        <div className="space-y-4">
          <form onSubmit={handleCreateCategory} className="flex gap-2">
            <div className="flex-1">
              <Input
                placeholder="New category name..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
              />
            </div>
            <Button type="submit" leftIcon={<Plus className="h-4 w-4" />}>
              Add
            </Button>
          </form>

          <div className="divide-y divide-bp-border max-h-64 overflow-y-auto">
            {categories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-semibold text-bp-text">{cat.name}</p>
                  <p className="text-xs text-bp-text-secondary">{cat.productCount} products</p>
                </div>
                <IconButton
                  size="sm"
                  variant="danger"
                  aria-label={`Delete ${cat.name}`}
                  onClick={() => void handleDeleteCategory(cat.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}

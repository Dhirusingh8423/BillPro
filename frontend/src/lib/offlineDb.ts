const DB_NAME = 'billpro_offline_v1';
const DB_VERSION = 1;
const DRAFTS_STORE = 'offline_drafts';
const CATALOG_STORE = 'catalog_cache';

export interface OfflineDraftRecord {
  localDraftId: string;
  idempotencyKey: string;
  businessId: string;
  branchId?: string;
  customerId: string | null;
  discountPercent: number;
  applyRoundOff: boolean;
  payments: Array<{ mode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer'; amountPaise: number }>;
  items: Array<{
    productId: string;
    name: string;
    qty: number;
    unitPricePaise: number;
    discountPercent: number;
  }>;
  totalPaise: number;
  syncState: 'draft_offline' | 'syncing' | 'conflict';
  errorMessage?: string;
  createdAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
        db.createObjectStore(DRAFTS_STORE, { keyPath: 'localDraftId' });
      }
      if (!db.objectStoreNames.contains(CATALOG_STORE)) {
        db.createObjectStore(CATALOG_STORE, { keyPath: 'businessId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbPutDraft(draft: OfflineDraftRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DRAFTS_STORE, 'readwrite');
    tx.objectStore(DRAFTS_STORE).put(draft);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbListDrafts(businessId: string): Promise<OfflineDraftRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DRAFTS_STORE, 'readonly');
    const req = tx.objectStore(DRAFTS_STORE).getAll();
    req.onsuccess = () => {
      const all = (req.result as OfflineDraftRecord[]) ?? [];
      resolve(all.filter((d) => d.businessId === businessId));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function idbDeleteDraft(localDraftId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DRAFTS_STORE, 'readwrite');
    tx.objectStore(DRAFTS_STORE).delete(localDraftId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbCacheProducts(businessId: string, products: unknown[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CATALOG_STORE, 'readwrite');
    tx.objectStore(CATALOG_STORE).put({
      businessId,
      products,
      cachedAt: new Date().toISOString(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetCachedProducts<T>(businessId: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CATALOG_STORE, 'readonly');
    const req = tx.objectStore(CATALOG_STORE).get(businessId);
    req.onsuccess = () => {
      const rec = req.result as { products?: T[] } | undefined;
      resolve(rec?.products ?? []);
    };
    req.onerror = () => reject(req.error);
  });
}

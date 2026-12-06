import { create } from 'zustand';
import { api } from '@/lib/api';
import {
  idbDeleteDraft,
  idbListDrafts,
  idbPutDraft,
  type OfflineDraftRecord,
} from '@/lib/offlineDb';

interface OfflineState {
  isOnline: boolean;
  drafts: OfflineDraftRecord[];
  isSyncing: boolean;
  setOnline: (online: boolean) => void;
  loadDrafts: (businessId: string) => Promise<void>;
  saveDraft: (
    draft: Omit<OfflineDraftRecord, 'localDraftId' | 'idempotencyKey' | 'syncState' | 'createdAt'>,
  ) => Promise<OfflineDraftRecord>;
  removeDraft: (localDraftId: string, businessId: string) => Promise<void>;
  syncDrafts: (
    businessId: string,
  ) => Promise<{ syncedCount: number; conflictCount: number }>;
}

export const useOfflineStore = create<OfflineState>((set, get) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  drafts: [],
  isSyncing: false,

  setOnline: (online) => set({ isOnline: online }),

  loadDrafts: async (businessId) => {
    try {
      const drafts = await idbListDrafts(businessId);
      set({ drafts });
    } catch {
      set({ drafts: [] });
    }
  },

  saveDraft: async (draftInput) => {
    const localDraftId = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const record: OfflineDraftRecord = {
      ...draftInput,
      localDraftId,
      idempotencyKey: `offline-${localDraftId}`,
      syncState: 'draft_offline',
      createdAt: new Date().toISOString(),
    };
    await idbPutDraft(record);
    set((s) => ({ drafts: [record, ...s.drafts] }));
    return record;
  },

  removeDraft: async (localDraftId, businessId) => {
    await idbDeleteDraft(localDraftId);
    await get().loadDrafts(businessId);
  },

  syncDrafts: async (businessId) => {
    const pending = get().drafts.filter((d) => d.businessId === businessId);
    if (pending.length === 0 || get().isSyncing) {
      return { syncedCount: 0, conflictCount: 0 };
    }

    set({ isSyncing: true });
    let syncedCount = 0;
    let conflictCount = 0;

    try {
      const res = await api.post(`/businesses/${businessId}/pos/sync-offline`, {
        drafts: pending.map((d) => ({
          localDraftId: d.localDraftId,
          idempotencyKey: d.idempotencyKey,
          branchId: d.branchId,
          customerId: d.customerId,
          discountPercent: d.discountPercent,
          applyRoundOff: d.applyRoundOff,
          payments: d.payments,
          items: d.items.map((i) => ({
            productId: i.productId,
            qty: i.qty,
            unitPricePaise: i.unitPricePaise,
            discountPercent: i.discountPercent,
          })),
        })),
      });

      const results = res.data.data.results as Array<{
        localDraftId: string;
        status: 'synced' | 'conflict';
        error?: string;
      }>;

      for (const r of results) {
        if (r.status === 'synced') {
          await idbDeleteDraft(r.localDraftId);
          syncedCount += 1;
        } else {
          const existing = pending.find((d) => d.localDraftId === r.localDraftId);
          if (existing) {
            await idbPutDraft({
              ...existing,
              syncState: 'conflict',
              errorMessage: r.error ?? 'Synchronization conflict',
            });
          }
          conflictCount += 1;
        }
      }

      await get().loadDrafts(businessId);
    } finally {
      set({ isSyncing: false });
    }

    return { syncedCount, conflictCount };
  },
}));

import { create } from 'zustand';
import {
  api,
  registerSessionExpiredHandler,
  setApiAccessToken,
  setApiBusinessId,
} from '@/lib/api';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isSuperAdmin: boolean;
}

export interface BusinessMembership {
  membershipId: string;
  businessId: string;
  businessName: string;
  businessType: string;
  gstin: string | null;
  subscriptionPlan: string;
  roleName: string;
  roleSlug: string;
  permissions: string[];
  isDefault: boolean;
}

export interface BusinessBranch {
  id: string;
  name: string;
  code: string;
  city: string | null;
  isHeadquarters: boolean;
}

interface AuthState {
  user: AuthUser | null;
  memberships: BusinessMembership[];
  activeBusinessId: string | null;
  branches: BusinessBranch[];
  activeBranchId: string;
  isBootstrapping: boolean;
  isAuthenticated: boolean;
  bootstrapSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  loginWithOtp: (email: string, code: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    businessName: string;
    businessType: string;
    gstin?: string;
    otpVerificationToken?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  switchBusiness: (businessId: string) => Promise<void>;
  setActiveBranchId: (branchId: string) => void;
  fetchBranches: (businessId: string) => Promise<void>;
  createBusiness: (payload: {
    name: string;
    businessType: string;
    gstin?: string;
    city?: string;
  }) => Promise<void>;
  clearAuth: () => void;
}

function pickDefaultBusinessId(memberships: BusinessMembership[]): string | null {
  const def = memberships.find((m) => m.isDefault) ?? memberships[0];
  return def ? def.businessId : null;
}

let bootstrapPromise: Promise<void> | null = null;
let lastBranchesBusinessId: string | null = null;
const SESSION_HINT_KEY = 'bp_session_hint';

function setSessionHint(active: boolean) {
  try {
    if (active) localStorage.setItem(SESSION_HINT_KEY, '1');
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return true;
  }
}

export const useAuthStore = create<AuthState>((set, get) => {
  const clearAuth = () => {
    setSessionHint(false);
    lastBranchesBusinessId = null;
    setApiAccessToken(null);
    setApiBusinessId(null);
    set({
      user: null,
      memberships: [],
      activeBusinessId: null,
      branches: [],
      activeBranchId: 'all',
      isAuthenticated: false,
      isBootstrapping: false,
    });
  };

  registerSessionExpiredHandler(clearAuth);

  return {
    user: null,
    memberships: [],
    activeBusinessId: null,
    branches: [],
    activeBranchId: 'all',
    isBootstrapping: true,
    isAuthenticated: false,
    clearAuth,

    setActiveBranchId: (branchId) => set({ activeBranchId: branchId }),

    fetchBranches: async (businessId) => {
      if (lastBranchesBusinessId === businessId && get().branches.length > 0) {
        return;
      }
      try {
        const res = await api.get(`/businesses/${businessId}/branches`);
        const branches = (res.data?.data?.branches ?? []) as BusinessBranch[];
        lastBranchesBusinessId = businessId;
        set({ branches, activeBranchId: 'all' });
      } catch {
        set({ branches: [], activeBranchId: 'all' });
      }
    },

    bootstrapSession: async () => {
      if (!hasSessionHint()) {
        clearAuth();
        return;
      }
      if (bootstrapPromise) return bootstrapPromise;
      bootstrapPromise = (async () => {
        try {
          const res = await api.post('/auth/refresh', undefined, { timeout: 12000 });
          const { accessToken, user, memberships } = res.data.data as {
            accessToken: string;
            user: AuthUser;
            memberships: BusinessMembership[];
          };
          const activeId = pickDefaultBusinessId(memberships);
          setSessionHint(true);
          setApiAccessToken(accessToken);
          setApiBusinessId(activeId);
          set({
            user,
            memberships,
            activeBusinessId: activeId,
            isAuthenticated: true,
            isBootstrapping: false,
          });
          if (activeId) {
            await get().fetchBranches(activeId);
          }
        } catch {
          clearAuth();
        } finally {
          bootstrapPromise = null;
        }
      })();
      return bootstrapPromise;
    },

    login: async (email, password) => {
      const res = await api.post('/auth/login', { email, password });
      const { accessToken, user, memberships } = res.data.data as {
        accessToken: string;
        user: AuthUser;
        memberships: BusinessMembership[];
      };
      const activeId = pickDefaultBusinessId(memberships);
      setSessionHint(true);
      setApiAccessToken(accessToken);
      setApiBusinessId(activeId);
      set({
        user,
        memberships,
        activeBusinessId: activeId,
        isAuthenticated: true,
        isBootstrapping: false,
      });
      if (activeId) {
        await get().fetchBranches(activeId);
      }
    },

    loginWithOtp: async (email, code) => {
      const res = await api.post('/auth/otp/login', { email, code });
      const { accessToken, user, memberships } = res.data.data as {
        accessToken: string;
        user: AuthUser;
        memberships: BusinessMembership[];
      };
      const activeId = pickDefaultBusinessId(memberships);
      setSessionHint(true);
      setApiAccessToken(accessToken);
      setApiBusinessId(activeId);
      set({
        user,
        memberships,
        activeBusinessId: activeId,
        isAuthenticated: true,
        isBootstrapping: false,
      });
      if (activeId) {
        await get().fetchBranches(activeId);
      }
    },

    register: async (payload) => {
      const res = await api.post('/auth/register', payload);
      const { accessToken, user, memberships } = res.data.data as {
        accessToken: string;
        user: AuthUser;
        memberships: BusinessMembership[];
      };
      const activeId = pickDefaultBusinessId(memberships);
      setSessionHint(true);
      setApiAccessToken(accessToken);
      setApiBusinessId(activeId);
      set({
        user,
        memberships,
        activeBusinessId: activeId,
        isAuthenticated: true,
        isBootstrapping: false,
      });
      if (activeId) {
        await get().fetchBranches(activeId);
      }
    },

    logout: async () => {
      try {
        await api.post('/auth/logout');
      } finally {
        clearAuth();
      }
    },

    switchBusiness: async (businessId) => {
      await api.post(`/businesses/${businessId}/switch`);
      setApiBusinessId(businessId);
      set({
        activeBusinessId: businessId,
        memberships: get().memberships.map((m) => ({
          ...m,
          isDefault: m.businessId === businessId,
        })),
      });
      await get().fetchBranches(businessId);
    },

    createBusiness: async (payload) => {
      const res = await api.post('/businesses', payload);
      const { created, businesses } = res.data.data as {
        created: { business: { id: string } };
        businesses: BusinessMembership[];
      };
      const newId = created.business.id;
      await get().switchBusiness(newId);
      set({ memberships: businesses });
    },
  };
});

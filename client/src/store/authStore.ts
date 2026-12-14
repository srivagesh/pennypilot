import { create } from 'zustand';
import { authApi } from '../api/endpoints';
import { User } from '../types';
import { safeGetItem, safeRemoveItem, safeSetItem } from '../utils/storage';

interface AuthState {
  user: User | null;
  token: string | null;
  isHydrated: boolean;
  isLoading: boolean;
  setSession: (user: User, token: string) => void;
  setUser: (user: User) => void;
  hydrate: () => Promise<void>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: safeGetItem('pennypilot_token'),
  isHydrated: false,
  isLoading: false,

  setSession: (user, token) => {
    safeSetItem('pennypilot_token', token);
    set({ user, token, isHydrated: true });
  },

  setUser: (user) => set({ user }),

  hydrate: async () => {
    const token = safeGetItem('pennypilot_token');
    if (!token) {
      set({ user: null, token: null, isHydrated: true });
      return;
    }

    set({ isLoading: true });
    try {
      const user = await authApi.getMe();
      set({ user, token, isHydrated: true, isLoading: false });
    } catch {
      safeRemoveItem('pennypilot_token');
      set({ user: null, token: null, isHydrated: true, isLoading: false });
    }
  },

  logout: () => {
    safeRemoveItem('pennypilot_token');
    set({ user: null, token: null, isHydrated: true });
  }
}));

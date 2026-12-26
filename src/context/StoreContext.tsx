import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest, setInMemoryToken } from '../lib/api.ts';
import type { CartItem, Category, Product, SafeUser, StoreSettings } from '../../shared/types.ts';

interface IntegrationsStatus {
  stripe: { configured: boolean; mode: 'test' | 'live' | 'unconfigured'; webhookConfigured: boolean };
  email: { configured: boolean; provider: string; from: string };
}

interface PortalSetupStatus {
  adminClaimed: boolean;
  warehouseClaimed: boolean;
}

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface StoreContextValue {
  route: string;
  navigate: (to: string) => void;
  loading: boolean;
  settings: StoreSettings | null;
  categories: Category[];
  products: Product[];
  refreshCatalog: () => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  integrations: IntegrationsStatus;
  portalSetup: PortalSetupStatus;
  user: SafeUser | null;
  setSessionUser: (user: SafeUser | null, token?: string | null) => void;
  logout: () => Promise<void>;
  currency: 'USD' | 'CAD';
  setCurrency: (c: 'USD' | 'CAD') => void;
  formatPrice: (usd: number) => string;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  addToCart: (productId: string, variantId: string, quantity?: number) => boolean;
  updateCartQuantity: (productId: string, variantId: string, quantity: number) => void;
  replaceCartVariant: (productId: string, oldVariantId: string, newVariantId: string) => void;
  removeFromCart: (productId: string, variantId: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotalUsd: number;
  wishlist: string[];
  toggleWishlist: (productId: string) => Promise<void>;
  recentlyViewed: string[];
  recordRecentlyViewed: (productId: string) => void;
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = 'living_desi_cart_v1';
const WISHLIST_STORAGE_KEY = 'living_desi_wishlist_v1';
const RECENT_STORAGE_KEY = 'living_desi_recent_v1';
const CURRENCY_STORAGE_KEY = 'living_desi_currency_v1';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<string>(() => window.location.pathname + window.location.search);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationsStatus>({
    stripe: { configured: false, mode: 'unconfigured', webhookConfigured: false },
    email: { configured: false, provider: 'Resend', from: 'orders@livingdesi.com' },
  });
  const [portalSetup, setPortalSetup] = useState<PortalSetupStatus>({
    adminClaimed: false,
    warehouseClaimed: false,
  });
  const [user, setUser] = useState<SafeUser | null>(null);
  const [currency, setCurrencyState] = useState<'USD' | 'CAD'>(() => {
    const saved = readJsonStorage<string>(CURRENCY_STORAGE_KEY, 'USD');
    return saved === 'CAD' ? 'CAD' : 'USD';
  });

  const [cart, setCart] = useState<CartItem[]>(() => readJsonStorage<CartItem[]>(CART_STORAGE_KEY, []));
  const [wishlist, setWishlist] = useState<string[]>(() => readJsonStorage<string[]>(WISHLIST_STORAGE_KEY, []));
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(() => readJsonStorage<string[]>(RECENT_STORAGE_KEY, []));
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((to: string) => {
    if (to !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', to);
    }
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Persist non-sensitive shopping preferences in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore
    }
  }, [wishlist]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentlyViewed));
    } catch {
      // ignore
    }
  }, [recentlyViewed]);

  const setCurrency = useCallback((c: 'USD' | 'CAD') => {
    setCurrencyState(c);
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(c));
    } catch {
      // ignore
    }
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<{
        settings: StoreSettings;
        categories: Category[];
        integrations: IntegrationsStatus;
        portalSetup: PortalSetupStatus;
        user: SafeUser | null;
        wishlist: string[];
      }>('/api/store/bootstrap');
      setSettings(data.settings);
      setCategories(data.categories);
      setIntegrations(data.integrations);
      setPortalSetup(data.portalSetup);
      setUser(data.user);
      if (data.user && data.wishlist.length > 0) {
        setWishlist(data.wishlist);
      }
    } catch (err) {
      console.error('Bootstrap load error:', err);
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const data = await apiRequest<{ products: Product[] }>('/api/products');
      setProducts(data.products);
    } catch (err) {
      console.error('Catalog load error:', err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([refreshBootstrap(), refreshCatalog()]).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshBootstrap, refreshCatalog]);

  const setSessionUser = useCallback((u: SafeUser | null, token?: string | null) => {
    setUser(u);
    if (token !== undefined) {
      setInMemoryToken(token);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setInMemoryToken(null);
    setUser(null);
    notify('You have been signed out.', 'info');
  }, [notify]);

  const formatPrice = useCallback(
    (usd: number) => {
      const rate = currency === 'CAD' ? settings?.cadExchangeRate || 1.38 : 1;
      const converted = usd * rate;
      return `${currency === 'CAD' ? 'CA$' : '$'}${converted.toFixed(2)}`;
    },
    [currency, settings?.cadExchangeRate],
  );

  const addToCart = useCallback(
    (productId: string, variantId: string, quantity = 1): boolean => {
      const product = products.find((p) => p.id === productId);
      const variant = product?.variants.find((v) => v.id === variantId);
      if (!product || !variant) {
        notify('Selected item could not be found.', 'error');
        return false;
      }
      if (variant.availability !== 'in_stock' || variant.stockQty <= 0) {
        notify('This variant is currently unavailable or awaiting stock verification.', 'error');
        return false;
      }
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.productId === productId && i.variantId === variantId);
        if (idx >= 0) {
          const nextQty = Math.min(variant.stockQty, prev[idx].quantity + quantity);
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: nextQty };
          return next;
        }
        return [...prev, { productId, variantId, quantity: Math.min(variant.stockQty, quantity) }];
      });
      notify(`Added ${product.name} (${variant.size}) to your bag.`);
      setCartOpen(true);
      return true;
    },
    [products, notify],
  );

  const updateCartQuantity = useCallback(
    (productId: string, variantId: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
        return;
      }
      const product = products.find((p) => p.id === productId);
      const variant = product?.variants.find((v) => v.id === variantId);
      const maxQty = variant ? Math.max(1, variant.stockQty) : 20;
      setCart((prev) =>
        prev.map((i) =>
          i.productId === productId && i.variantId === variantId ? { ...i, quantity: Math.min(maxQty, quantity) } : i,
        ),
      );
    },
    [products],
  );

  const replaceCartVariant = useCallback(
    (productId: string, oldVariantId: string, newVariantId: string) => {
      if (oldVariantId === newVariantId) return;
      const product = products.find((p) => p.id === productId);
      const nextVariant = product?.variants.find((v) => v.id === newVariantId);
      if (!nextVariant || nextVariant.availability !== 'in_stock' || nextVariant.stockQty <= 0) {
        notify('That size or color is currently out of stock.', 'error');
        return;
      }
      setCart((prev) => {
        const oldItem = prev.find((i) => i.productId === productId && i.variantId === oldVariantId);
        if (!oldItem) return prev;
        const filtered = prev.filter((i) => !(i.productId === productId && i.variantId === oldVariantId));
        const existingTarget = filtered.find((i) => i.productId === productId && i.variantId === newVariantId);
        if (existingTarget) {
          return filtered.map((i) =>
            i.productId === productId && i.variantId === newVariantId
              ? { ...i, quantity: Math.min(nextVariant.stockQty, i.quantity + oldItem.quantity) }
              : i,
          );
        }
        return [...filtered, { productId, variantId: newVariantId, quantity: Math.min(nextVariant.stockQty, oldItem.quantity) }];
      });
    },
    [products, notify],
  );

  const removeFromCart = useCallback((productId: string, variantId: string) => {
    setCart((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const exists = wishlist.includes(productId);
      if (user) {
        try {
          const data = await apiRequest<{ wishlist: string[] }>('/api/account/wishlist/toggle', {
            method: 'POST',
            body: JSON.stringify({ productId }),
          });
          setWishlist(data.wishlist);
          notify(exists ? 'Removed from wishlist.' : 'Saved to wishlist.');
          return;
        } catch {
          // fallback to local update
        }
      }
      setWishlist((prev) => (exists ? prev.filter((id) => id !== productId) : [productId, ...prev]));
      notify(exists ? 'Removed from wishlist.' : 'Saved to wishlist.');
    },
    [wishlist, user, notify],
  );

  const recordRecentlyViewed = useCallback((productId: string) => {
    setRecentlyViewed((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, 6));
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.quantity, 0), [cart]);

  const cartSubtotalUsd = useMemo(() => {
    let total = 0;
    for (const item of cart) {
      const p = products.find((prod) => prod.id === item.productId);
      const v = p?.variants.find((vr) => vr.id === item.variantId);
      if (v) total += (v.salePriceUsd ?? v.priceUsd) * item.quantity;
    }
    return Math.round(total * 100) / 100;
  }, [cart, products]);

  const value: StoreContextValue = {
    route,
    navigate,
    loading,
    settings,
    categories,
    products,
    refreshCatalog,
    refreshBootstrap,
    integrations,
    portalSetup,
    user,
    setSessionUser,
    logout,
    currency,
    setCurrency,
    formatPrice,
    cart,
    cartOpen,
    setCartOpen,
    searchOpen,
    setSearchOpen,
    addToCart,
    updateCartQuantity,
    replaceCartVariant,
    removeFromCart,
    clearCart,
    cartCount,
    cartSubtotalUsd,
    wishlist,
    toggleWishlist,
    recentlyViewed,
    recordRecentlyViewed,
    notify,
    toasts,
    dismissToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

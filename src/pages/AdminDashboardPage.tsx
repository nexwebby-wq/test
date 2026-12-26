import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  Download,
  FileDown,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Package,
  Plus,
  Settings,
  Shield,
  ShoppingBag,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest, getInMemoryToken } from '../lib/api.ts';
import type {
  AuditLog,
  InventoryAvailability,
  InventoryCheckLog,
  NotificationRecord,
  Order,
  OrderStage,
  Product,
  SafeUser,
  StoreSettings,
  Supplier,
  SupplierProduct,
  SupportTicket,
} from '../../shared/types.ts';

interface AdminOverviewData {
  metrics: {
    totalRevenue: number;
    totalOrders: number;
    pending: number;
    processing: number;
    shipped: number;
    delivered: number;
    cancelledRefunded: number;
    totalCustomers: number;
    totalShippingCost: number;
    estimatedGrossProfit: number;
    openTickets: number;
  };
  salesChart: Array<{ date: string; revenue: number; orders: number; profit: number }>;
  bestSellers: Array<{ productName: string; units: number; revenue: number; profit: number }>;
  inventoryAlerts: Array<{
    productId: string;
    productName: string;
    variantId: string;
    sku: string;
    size: string;
    color: string;
    availability: InventoryAvailability;
    stockQty: number;
    lastCheckedAt: string;
  }>;
  products: Product[];
  suppliers: Supplier[];
  supplierProducts: SupplierProduct[];
  inventoryCheckLogs: InventoryCheckLog[];
  orders: Order[];
  customers: Array<SafeUser & { supportNotes: string; orderCount: number; totalSpent: number }>;
  staffUsers: SafeUser[];
  supportTickets: SupportTicket[];
  notifications: NotificationRecord[];
  auditLogs: AuditLog[];
  settings: StoreSettings;
  integrations: {
    stripe: { configured: boolean; mode: string; webhookConfigured: boolean };
    email: { configured: boolean; provider: string; from: string };
  };
}

type AdminTab =
  | 'overview'
  | 'products'
  | 'importer'
  | 'suppliers'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'reports'
  | 'settings';

export function AdminDashboardPage() {
  const { user, setSessionUser, logout, portalSetup, refreshBootstrap, refreshCatalog, navigate, notify } = useStore();
  const [authFullName, setAuthFullName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Order filters & detail
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStageFilter, setOrderStageFilter] = useState<string>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderNote, setOrderNote] = useState('');
  const [confirmAction, setConfirmAction] = useState<{ title: string; message: string; onConfirm: () => Promise<void> } | null>(null);

  // Add Product Form
  const [newProd, setNewProd] = useState({
    name: '',
    subtitle: '',
    description: '',
    category: 'women',
    fabric: '100% Handloom Silk',
    image: '/src/assets/images/women_anarkali_editorial_1798211578221.jpg',
    sku: '',
    size: 'M',
    color: 'Deep Burgundy',
    colorHex: '#722F37',
    priceUsd: 210,
    salePriceUsd: '',
    weightKg: 0.7,
    stockQty: 10,
  });

  // Authorized Importer State
  const [importUrl, setImportUrl] = useState('');
  const [importInspection, setImportInspection] = useState<{
    url: string;
    mode: string;
    detectedPlatform: string;
    suggestedProductId: string;
    message: string;
  } | null>(null);

  // Supplier form
  const [newSupplier, setNewSupplier] = useState({
    name: '',
    website: '',
    contactEmail: '',
    city: 'Ahmedabad, Gujarat',
    integrationType: 'approved_feed' as 'authorized_api' | 'approved_feed' | 'manual',
    notes: '',
  });

  // Inventory manual verification state
  const [invDraft, setInvDraft] = useState<{
    productId: string;
    variantId: string;
    sku: string;
    availability: InventoryAvailability;
    stockQty: number;
    notes: string;
  } | null>(null);

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings | null>(null);
  const [newStaff, setNewStaff] = useState({ fullName: '', email: '', password: '', role: 'warehouse' as 'admin' | 'warehouse' });

  const loadAdminData = useCallback(async () => {
    setLoadingData(true);
    try {
      const res = await apiRequest<AdminOverviewData>('/api/admin/overview');
      setData(res);
      setSettingsDraft(res.settings);
      if (selectedOrder) {
        const refreshed = res.orders.find((o) => o.id === selectedOrder.id) || null;
        setSelectedOrder(refreshed);
      }
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to load admin data.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [notify, selectedOrder]);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAdminData();
    }
  }, [user?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePortalAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      if (!portalSetup.adminClaimed) {
        const res = await apiRequest<{ user: SafeUser; token: string }>('/api/auth/bootstrap-portal', {
          method: 'POST',
          body: JSON.stringify({ role: 'admin', fullName: authFullName, email: authEmail, password: authPassword }),
        });
        setSessionUser(res.user, res.token);
        await refreshBootstrap();
        notify('Administrator account claimed and secured.');
      } else {
        const res = await apiRequest<{ user: SafeUser; token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: authEmail, password: authPassword, expectedRole: 'admin' }),
        });
        setSessionUser(res.user, res.token);
        notify('Signed in to Living Desi Admin Console.');
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E6DFD6] p-8">
          <div className="flex items-center justify-between pb-5 border-b border-[#EFEAE2]">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-[#722F37]">Restricted Operations</p>
              <h1 className="font-editorial text-3xl font-medium mt-1">Admin Console</h1>
            </div>
            <Shield className="h-6 w-6 text-[#1C1917]" />
          </div>

          {!portalSetup.adminClaimed ? (
            <p className="mt-4 text-xs leading-relaxed text-[#57534E] bg-[#FAF8F5] p-3 border border-[#E6DFD6]">
              <strong>First-Run Setup:</strong> No administrator account has been claimed yet. Create the primary
              administrator account below. Passwords are encrypted with scrypt on the server and this claim form locks
              permanently once submitted.
            </p>
          ) : (
            <p className="mt-4 text-xs text-[#57534E]">
              Sign in with your authorized Living Desi administrator credentials.
            </p>
          )}

          {user && user.role !== 'admin' && (
            <div className="mt-4 p-3 bg-[#FFFBEB] border border-[#F59E0B]/40 text-xs text-[#78350F]">
              Currently signed in as <strong>{user.email}</strong> ({user.role}). Sign in with an administrator account below to switch roles.
            </div>
          )}

          {authError && <div className="mt-4 p-3 bg-[#FDF2F2] border border-[#FECACA] text-xs text-[#991B1B]">{authError}</div>}

          <form onSubmit={handlePortalAuth} className="mt-6 space-y-4">
            {!portalSetup.adminClaimed && (
              <input
                required
                value={authFullName}
                onChange={(e) => setAuthFullName(e.target.value)}
                placeholder="Administrator Full Name"
                className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]"
              />
            )}
            <input
              type="email"
              required
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              placeholder="Admin Email"
              className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]"
            />
            <input
              type="password"
              required
              minLength={8}
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              placeholder="Password (min 8 characters)"
              className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]"
            />
            <button
              type="submit"
              disabled={authLoading}
              className="w-full h-11 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37] disabled:opacity-50"
            >
              {authLoading ? 'Authenticating...' : portalSetup.adminClaimed ? 'Sign In to Admin' : 'Claim Primary Admin Account'}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-[#EFEAE2] flex justify-between text-xs text-[#57534E]">
            <button type="button" onClick={() => navigate('/')} className="hover:text-[#1C1917] underline">Return to Storefront</button>
            <button type="button" onClick={() => navigate('/warehouse')} className="hover:text-[#1C1917] underline">Ahmedabad Warehouse</button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders & Shipping', icon: ShoppingBag },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'importer', label: 'Product Importer', icon: Link2 },
    { id: 'inventory', label: 'Inventory Control', icon: Boxes },
    { id: 'suppliers', label: 'Suppliers', icon: Truck },
    { id: 'customers', label: 'Customers & Support', icon: Users },
    { id: 'reports', label: 'Reports & Audit', icon: BarChart3 },
    { id: 'settings', label: 'Store Settings', icon: Settings },
  ];

  const filteredOrders = (data?.orders || []).filter((o) => {
    const matchStage = orderStageFilter === 'all' || o.stage === orderStageFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerEmail.toLowerCase().includes(q);
    return matchStage && matchQ;
  });

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          name: newProd.name,
          subtitle: newProd.subtitle || `${newProd.color} · ${newProd.fabric}`,
          description: newProd.description,
          categorySlugs: [newProd.category],
          fabric: newProd.fabric,
          images: [newProd.image],
          isNewArrival: true,
          enabled: true,
          variants: [
            {
              sku: newProd.sku || `LD-${Date.now().toString().slice(-5)}`,
              size: newProd.size,
              color: newProd.color,
              colorHex: newProd.colorHex,
              priceUsd: Number(newProd.priceUsd),
              salePriceUsd: newProd.salePriceUsd ? Number(newProd.salePriceUsd) : null,
              weightKg: Number(newProd.weightKg),
              lengthCm: 35,
              widthCm: 27,
              heightCm: 6,
              availability: newProd.stockQty > 0 ? 'in_stock' : 'out_of_stock',
              stockQty: Number(newProd.stockQty),
              lowStockThreshold: 3,
            },
          ],
        }),
      });
      notify('Product published to catalog.');
      setNewProd({ ...newProd, name: '', subtitle: '', description: '', sku: '' });
      await Promise.all([loadAdminData(), refreshCatalog()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to create product.', 'error');
    }
  };

  const handleDownloadOrdersCsv = async () => {
    try {
      const headers = new Headers({ 'X-Requested-With': 'LivingDesi' });
      const tok = getInMemoryToken();
      if (tok) headers.set('Authorization', `Bearer ${tok}`);
      const res = await fetch('/api/admin/orders/export.csv', { headers, credentials: 'include' });
      if (!res.ok) throw new Error('Unable to export CSV.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'living-desi-orders.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('Orders CSV exported.');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#1C1917] text-[#E7E2DA] flex-col shrink-0">
        <div className="p-6 border-b border-white/10">
          <button type="button" onClick={() => navigate('/')} className="font-editorial text-2xl text-white">
            Living Desi
          </button>
          <p className="text-[11px] uppercase tracking-wider text-[#A8A095] mt-1">Admin Operations</p>
        </div>
        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium transition-colors ${
                  tab === item.id ? 'bg-[#722F37] text-white' : 'text-[#C7BFB4] hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-white/10 space-y-2 text-xs">
          <button type="button" onClick={() => navigate('/warehouse')} className="w-full text-left px-3 py-2 text-[#C7BFB4] hover:text-white">
            Ahmedabad Warehouse
          </button>
          <button type="button" onClick={() => navigate('/')} className="w-full text-left px-3 py-2 text-[#C7BFB4] hover:text-white">
            View Storefront
          </button>
          <button type="button" onClick={logout} className="w-full flex items-center gap-2 px-3 py-2 text-[#E7E2DA] hover:text-white">
            <LogOut className="h-3.5 w-3.5" /> Sign Out ({user.email})
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-[#E6DFD6] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileNavOpen(true)} className="lg:hidden p-2 -ml-2" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="font-editorial text-2xl font-medium capitalize">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadOrdersCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D6CFC5] hover:border-[#1C1917] whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" /> Export Orders CSV
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-8 flex-1 overflow-x-hidden">
          {loadingData && !data ? (
            <p className="text-sm text-[#57534E]">Loading Living Desi administration metrics...</p>
          ) : !data ? (
            <p className="text-sm text-[#991B1B]">Unable to load dashboard data.</p>
          ) : (
            <>
              {/* OVERVIEW */}
              {tab === 'overview' && (
                <div className="space-y-8">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'Total Paid Revenue', value: `$${data.metrics.totalRevenue.toFixed(2)}`, sub: `Est. Profit $${data.metrics.estimatedGrossProfit.toFixed(2)}` },
                      { label: 'Total Orders', value: String(data.metrics.totalOrders), sub: `${data.metrics.pending} pending · ${data.metrics.processing} in hub` },
                      { label: 'Shipped & Delivered', value: `${data.metrics.shipped + data.metrics.delivered}`, sub: `${data.metrics.shipped} in transit · ${data.metrics.delivered} delivered` },
                      { label: 'Inventory & Support', value: `${data.inventoryAlerts.length} Alerts`, sub: `${data.metrics.openTickets} open tickets · ${data.metrics.totalCustomers} customers` },
                    ].map((kpi) => (
                      <div key={kpi.label} className="bg-white border border-[#E6DFD6] p-5">
                        <p className="text-xs text-[#57534E]">{kpi.label}</p>
                        <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">{kpi.value}</p>
                        <p className="mt-1 text-xs text-[#78716C] tabular-nums">{kpi.sub}</p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 bg-white border border-[#E6DFD6] p-6">
                      <h2 className="font-editorial text-2xl mb-4">Revenue &amp; Gross Profit (USD)</h2>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.salesChart}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE2" />
                            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="revenue" name="Revenue ($)" fill="#1C1917" />
                            <Bar dataKey="profit" name="Est. Profit ($)" fill="#722F37" />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="lg:col-span-5 bg-white border border-[#E6DFD6] p-6">
                      <h2 className="font-editorial text-2xl mb-4">Inventory &amp; Unverified Alerts</h2>
                      {data.inventoryAlerts.length === 0 ? (
                        <p className="text-sm text-[#57534E]">All SKUs verified and above low-stock thresholds.</p>
                      ) : (
                        <div className="divide-y divide-[#EFEAE2] max-h-64 overflow-y-auto">
                          {data.inventoryAlerts.map((a) => (
                            <div key={a.variantId} className="py-3 flex items-center justify-between gap-3 text-xs">
                              <div>
                                <p className="font-medium text-[#1C1917]">{a.productName} ({a.size})</p>
                                <p className="font-mono text-[#78716C]">{a.sku} · Qty {a.stockQty}</p>
                              </div>
                              <span className="font-semibold uppercase text-[#991B1B] shrink-0">
                                {a.availability.replace('_', ' ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="bg-white border border-[#E6DFD6] p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="font-editorial text-2xl">Recent International Orders</h2>
                      <button type="button" onClick={() => setTab('orders')} className="text-xs text-[#722F37] underline">View all orders</button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left tabular-nums">
                        <thead>
                          <tr className="border-b border-[#1C1917] text-[#57534E]">
                            <th className="py-2 pr-4">Order #</th>
                            <th className="py-2 pr-4">Customer</th>
                            <th className="py-2 pr-4">Destination</th>
                            <th className="py-2 pr-4">Stage</th>
                            <th className="py-2 pr-4">Payment</th>
                            <th className="py-2 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFEAE2]">
                          {data.orders.slice(0, 6).map((o) => (
                            <tr key={o.id} className="hover:bg-[#FAF8F5]">
                              <td className="py-3 pr-4 font-mono font-semibold">{o.orderNumber}</td>
                              <td className="py-3 pr-4">{o.customerName}</td>
                              <td className="py-3 pr-4">{o.shippingAddress.city}, {o.shippingAddress.country}</td>
                              <td className="py-3 pr-4 capitalize">{o.stage.replace(/_/g, ' ')}</td>
                              <td className="py-3 pr-4 uppercase">{o.paymentStatus}</td>
                              <td className="py-3 text-right font-semibold">${o.totalUsd.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ORDERS & SHIPPING */}
              {tab === 'orders' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap gap-3">
                    <input
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search order #, customer, email..."
                      className="h-10 px-3 text-sm bg-white border border-[#D6CFC5] flex-1 min-w-[220px]"
                    />
                    <select
                      value={orderStageFilter}
                      onChange={(e) => setOrderStageFilter(e.target.value)}
                      className="h-10 px-3 text-xs bg-white border border-[#D6CFC5]"
                    >
                      <option value="all">All Stages</option>
                      <option value="payment_confirmed">Payment Confirmed</option>
                      <option value="supplier_purchased">Supplier Purchased</option>
                      <option value="arrived_warehouse">Arrived Ahmedabad Hub</option>
                      <option value="qc_completed">QC Passed</option>
                      <option value="packed_ready">Packed &amp; Ready</option>
                      <option value="dispatched_international">Dispatched</option>
                      <option value="customs_processing">Customs Processing</option>
                      <option value="out_for_delivery">Out for Delivery</option>
                      <option value="delivered">Delivered</option>
                      <option value="refunded">Refunded</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    <div className="xl:col-span-7 bg-white border border-[#E6DFD6] overflow-x-auto">
                      <table className="w-full text-xs text-left tabular-nums">
                        <thead>
                          <tr className="border-b border-[#1C1917] text-[#57534E]">
                            <th className="p-3">Order</th>
                            <th className="p-3">Customer</th>
                            <th className="p-3">Stage</th>
                            <th className="p-3">Courier</th>
                            <th className="p-3 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFEAE2]">
                          {filteredOrders.map((o) => (
                            <tr
                              key={o.id}
                              onClick={() => setSelectedOrder(o)}
                              className={`cursor-pointer hover:bg-[#FAF8F5] ${selectedOrder?.id === o.id ? 'bg-[#F5EFE8]' : ''}`}
                            >
                              <td className="p-3 font-mono font-semibold">{o.orderNumber}</td>
                              <td className="p-3">
                                <p className="font-medium text-[#1C1917]">{o.customerName}</p>
                                <p className="text-[#78716C]">{o.shippingAddress.city}, {o.shippingAddress.country}</p>
                              </td>
                              <td className="p-3 capitalize">{o.stage.replace(/_/g, ' ')}</td>
                              <td className="p-3">{o.shipment ? `${o.shipment.courier} (${o.shipment.trackingNumber})` : 'Pending dispatch'}</td>
                              <td className="p-3 text-right font-semibold">${o.totalUsd.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="xl:col-span-5 bg-white border border-[#E6DFD6] p-6">
                      {!selectedOrder ? (
                        <p className="text-sm text-[#57534E]">Select an order to inspect items, supplier refs, shipment weights, or update fulfillment status.</p>
                      ) : (
                        <div className="space-y-5 text-xs">
                          <div className="flex items-start justify-between border-b border-[#EFEAE2] pb-3">
                            <div>
                              <p className="font-mono text-base font-semibold">{selectedOrder.orderNumber}</p>
                              <p className="text-[#57534E]">{selectedOrder.customerName} · {selectedOrder.customerEmail}</p>
                              <p className="text-[#78716C]">{selectedOrder.shippingAddress.line1}, {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.stateProvince} {selectedOrder.shippingAddress.postalCode}, {selectedOrder.shippingAddress.country}</p>
                            </div>
                            <span className="font-semibold uppercase text-[#722F37]">{selectedOrder.paymentStatus}</span>
                          </div>

                          <div className="space-y-2">
                            <p className="font-semibold uppercase tracking-wider text-[#57534E]">Items &amp; Supplier Refs</p>
                            {selectedOrder.items.map((item) => (
                              <div key={item.id} className="p-2.5 bg-[#FAF8F5] border border-[#EFEAE2] flex justify-between gap-2">
                                <div>
                                  <p className="font-medium text-[#1C1917]">{item.productName} ({item.size}) × {item.quantity}</p>
                                  <p className="font-mono text-[#78716C]">SKU: {item.sku} · PO: {item.supplierOrderRef || 'Pending'}</p>
                                </div>
                                <span className="tabular-nums font-semibold">${item.unitPriceUsd} (Cost ${item.supplierCostUsd})</span>
                              </div>
                            ))}
                          </div>

                          {selectedOrder.shipment && (
                            <div className="p-3 bg-[#FAF8F5] border border-[#E6DFD6] space-y-1 tabular-nums">
                              <p className="font-semibold text-[#1C1917]">Shipment: {selectedOrder.shipment.courier}</p>
                              <p className="font-mono">AWB: {selectedOrder.shipment.trackingNumber}</p>
                              <p>Actual {selectedOrder.shipment.actualWeightKg}kg · Volumetric {selectedOrder.shipment.volumetricWeightKg}kg · Chargeable {selectedOrder.shipment.chargeableWeightKg}kg</p>
                              <p>Carrier Cost: ${selectedOrder.shipment.shippingCostUsd.toFixed(2)} USD</p>
                            </div>
                          )}

                          <div className="space-y-2 pt-3 border-t border-[#EFEAE2]">
                            <label className="block font-semibold uppercase tracking-wider text-[#57534E]">Update Fulfillment Stage</label>
                            <select
                              value={selectedOrder.stage}
                              onChange={async (e) => {
                                await apiRequest(`/api/admin/orders/${selectedOrder.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ stage: e.target.value as OrderStage }),
                                });
                                notify('Order stage updated and customer notified.');
                                loadAdminData();
                              }}
                              className="w-full h-10 px-3 bg-white border border-[#D6CFC5]"
                            >
                              <option value="order_placed">1. Order Placed</option>
                              <option value="payment_confirmed">2. Payment Confirmed</option>
                              <option value="supplier_purchased">3. Supplier Purchased</option>
                              <option value="arrived_warehouse">4. Arrived Ahmedabad Warehouse</option>
                              <option value="qc_completed">5. Quality Inspection Completed</option>
                              <option value="packed_ready">6. Packed and Ready</option>
                              <option value="dispatched_international">7. Dispatched International</option>
                              <option value="customs_processing">8. Customs Processing</option>
                              <option value="out_for_delivery">9. Out for Delivery</option>
                              <option value="delivered">10. Delivered</option>
                              <option value="cancelled">Cancelled</option>
                            </select>

                            <div className="flex gap-2 pt-2">
                              <input
                                value={orderNote}
                                onChange={(e) => setOrderNote(e.target.value)}
                                placeholder="Add internal operations note..."
                                className="flex-1 h-9 px-3 border border-[#D6CFC5]"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!orderNote.trim()) return;
                                  await apiRequest(`/api/admin/orders/${selectedOrder.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ internalNote: orderNote }),
                                  });
                                  setOrderNote('');
                                  notify('Internal note saved.');
                                  loadAdminData();
                                }}
                                className="px-3 h-9 bg-[#1C1917] text-white font-medium"
                              >
                                Save Note
                              </button>
                            </div>
                          </div>

                          {selectedOrder.paymentStatus === 'paid' && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  title: `Refund Order ${selectedOrder.orderNumber}?`,
                                  message: `This will mark order ${selectedOrder.orderNumber} ($${selectedOrder.totalUsd.toFixed(2)} USD) as refunded and trigger a Stripe refund where applicable.`,
                                  onConfirm: async () => {
                                    await apiRequest(`/api/admin/orders/${selectedOrder.id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ refundOrder: true }),
                                    });
                                    notify(`Order ${selectedOrder.orderNumber} refunded.`);
                                    loadAdminData();
                                  },
                                })
                              }
                              className="w-full py-2.5 text-xs font-semibold uppercase border border-[#991B1B] text-[#991B1B] hover:bg-[#991B1B] hover:text-white transition-colors"
                            >
                              Issue Order Refund
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* PRODUCTS */}
              {tab === 'products' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                  <form onSubmit={handleCreateProduct} className="xl:col-span-5 bg-white border border-[#E6DFD6] p-6 space-y-3 h-fit">
                    <h2 className="font-editorial text-2xl flex items-center gap-2"><Plus className="h-4 w-4" /> Add New Product</h2>
                    <input required value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} placeholder="Product Name *" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                    <input value={newProd.subtitle} onChange={(e) => setNewProd({ ...newProd, subtitle: e.target.value })} placeholder="Editorial Subtitle" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                    <textarea required minLength={10} rows={3} value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} placeholder="Product Description *" className="w-full p-3 text-sm border border-[#D6CFC5]" />
                    <div className="grid grid-cols-2 gap-3">
                      <select value={newProd.category} onChange={(e) => setNewProd({ ...newProd, category: e.target.value })} className="h-10 px-3 text-sm border border-[#D6CFC5] bg-white">
                        <option value="women">Women&apos;s Clothing</option>
                        <option value="men">Men&apos;s Clothing</option>
                        <option value="ethnic-wear">Ethnic Wear</option>
                        <option value="kurtas-kurtis">Kurtas &amp; Kurtis</option>
                        <option value="dresses-sets">Dresses &amp; Sets</option>
                        <option value="shirts-tops">Shirts &amp; Tops</option>
                        <option value="accessories">Accessories</option>
                      </select>
                      <input value={newProd.fabric} onChange={(e) => setNewProd({ ...newProd, fabric: e.target.value })} placeholder="Fabric" className="h-10 px-3 text-sm border border-[#D6CFC5]" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input required value={newProd.sku} onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })} placeholder="SKU *" className="h-10 px-2.5 text-xs border border-[#D6CFC5] font-mono uppercase" />
                      <input required value={newProd.size} onChange={(e) => setNewProd({ ...newProd, size: e.target.value })} placeholder="Size (M)" className="h-10 px-2.5 text-xs border border-[#D6CFC5]" />
                      <input required value={newProd.color} onChange={(e) => setNewProd({ ...newProd, color: e.target.value })} placeholder="Color" className="h-10 px-2.5 text-xs border border-[#D6CFC5]" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input type="number" required value={newProd.priceUsd} onChange={(e) => setNewProd({ ...newProd, priceUsd: Number(e.target.value) })} placeholder="Price USD" className="h-10 px-2.5 text-xs border border-[#D6CFC5]" />
                      <input type="number" value={newProd.salePriceUsd} onChange={(e) => setNewProd({ ...newProd, salePriceUsd: e.target.value })} placeholder="Sale USD" className="h-10 px-2.5 text-xs border border-[#D6CFC5]" />
                      <input type="number" value={newProd.stockQty} onChange={(e) => setNewProd({ ...newProd, stockQty: Number(e.target.value) })} placeholder="Stock Qty" className="h-10 px-2.5 text-xs border border-[#D6CFC5]" />
                    </div>
                    <button type="submit" className="w-full h-11 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37]">
                      Publish Product
                    </button>
                  </form>

                  <div className="xl:col-span-7 bg-white border border-[#E6DFD6] divide-y divide-[#EFEAE2]">
                    {data.products.map((p) => (
                      <div key={p.id} className="p-4 flex items-center gap-4">
                        <img src={p.images[0]} alt={p.name} referrerPolicy="no-referrer" className="h-16 w-12 object-cover object-top bg-[#F2EDE6] shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-[#1C1917] truncate">{p.name}</p>
                          <p className="text-xs text-[#57534E]">
                            {p.variants.length} variant(s) · {p.categorySlugs.join(', ')} · {p.enabled ? 'Active' : 'Disabled'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/products/${p.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ enabled: !p.enabled }),
                              });
                              notify(`${p.name} ${p.enabled ? 'disabled' : 'enabled'}.`);
                              await Promise.all([loadAdminData(), refreshCatalog()]);
                            }}
                            className="px-3 py-1.5 text-xs border border-[#D6CFC5]"
                          >
                            {p.enabled ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: `Archive ${p.name}?`,
                                message: 'This permanently removes the product from the Living Desi catalog.',
                                onConfirm: async () => {
                                  await apiRequest(`/api/admin/products/${p.id}`, { method: 'DELETE' });
                                  notify('Product removed.', 'info');
                                  await Promise.all([loadAdminData(), refreshCatalog()]);
                                },
                              })
                            }
                            aria-label="Delete product"
                            className="p-2 text-[#78716C] hover:text-[#991B1B]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AUTHORIZED PRODUCT IMPORTER */}
              {tab === 'importer' && (
                <div className="max-w-3xl space-y-6">
                  <div className="bg-white border border-[#E6DFD6] p-6 space-y-4">
                    <h2 className="font-editorial text-2xl">Authorized Supplier Product Importer</h2>
                    <p className="text-xs text-[#57534E] leading-relaxed">
                      Enter an authorized supplier feed URL (JSON feed, Amazon India PA-API 5.0 product URL, or approved
                      Flipkart Affiliate URL). Living Desi enforces strict anti-scraping compliance—unapproved HTML
                      scraping is never performed.
                    </p>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          const res = await apiRequest<NonNullable<typeof importInspection>>('/api/admin/importer/inspect', {
                            method: 'POST',
                            body: JSON.stringify({ url: importUrl }),
                          });
                          setImportInspection(res);
                          setNewProd((prev) => ({ ...prev, sku: `LD-IMP-${res.suggestedProductId.slice(0, 8)}` }));
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Invalid URL.', 'error');
                        }
                      }}
                      className="flex gap-3"
                    >
                      <input
                        type="url"
                        required
                        value={importUrl}
                        onChange={(e) => setImportUrl(e.target.value)}
                        placeholder="https://kashiloom.example.in/catalog/silk-kurta.json or https://www.amazon.in/dp/B0EXAMPLE1"
                        className="flex-1 h-11 px-3.5 text-sm border border-[#D6CFC5]"
                      />
                      <button type="submit" className="px-5 h-11 text-xs font-semibold uppercase bg-[#1C1917] text-white">
                        Validate URL
                      </button>
                    </form>

                    {importInspection && (
                      <div className="p-4 bg-[#FAF8F5] border border-[#E6DFD6] text-xs space-y-2">
                        <p className="font-semibold text-[#1C1917]">
                          Detected Source: {importInspection.detectedPlatform} · Ref ID: <span className="font-mono">{importInspection.suggestedProductId}</span>
                        </p>
                        <p className="text-[#57534E] leading-relaxed">{importInspection.message}</p>
                        <button
                          type="button"
                          onClick={() => setTab('products')}
                          className="mt-2 px-4 py-2 bg-[#722F37] text-white font-semibold uppercase"
                        >
                          Continue in Manual Review &amp; Publish Form
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* INVENTORY MANAGEMENT */}
              {tab === 'inventory' && (
                <div className="space-y-6">
                  {invDraft && (
                    <div className="bg-white border border-[#1C1917] p-5 flex flex-wrap items-end gap-3">
                      <div>
                        <p className="text-xs font-mono font-semibold">{invDraft.sku}</p>
                        <select
                          value={invDraft.availability}
                          onChange={(e) => setInvDraft({ ...invDraft, availability: e.target.value as InventoryAvailability })}
                          className="mt-1 h-9 px-3 text-xs border border-[#D6CFC5] bg-white"
                        >
                          <option value="in_stock">In Stock (Enable Checkout)</option>
                          <option value="out_of_stock">Out of Stock (Disable Checkout)</option>
                          <option value="unknown">Unknown / Unverified (Disable Checkout)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#57534E]">Verified Qty</label>
                        <input
                          type="number"
                          min={0}
                          value={invDraft.stockQty}
                          onChange={(e) => setInvDraft({ ...invDraft, stockQty: Number(e.target.value) })}
                          className="h-9 w-24 px-2.5 text-xs border border-[#D6CFC5]"
                        />
                      </div>
                      <input
                        value={invDraft.notes}
                        onChange={(e) => setInvDraft({ ...invDraft, notes: e.target.value })}
                        placeholder="Verification note..."
                        className="h-9 flex-1 min-w-[200px] px-3 text-xs border border-[#D6CFC5]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest('/api/admin/inventory/verify', {
                            method: 'POST',
                            body: JSON.stringify(invDraft),
                          });
                          notify(`Inventory verified for ${invDraft.sku}.`);
                          setInvDraft(null);
                          await Promise.all([loadAdminData(), refreshCatalog()]);
                        }}
                        className="h-9 px-4 text-xs font-semibold uppercase bg-[#722F37] text-white"
                      >
                        Save Verification
                      </button>
                      <button type="button" onClick={() => setInvDraft(null)} className="h-9 px-3 text-xs border border-[#D6CFC5]">Cancel</button>
                    </div>
                  )}

                  <div className="bg-white border border-[#E6DFD6] overflow-x-auto">
                    <table className="w-full text-xs text-left tabular-nums">
                      <thead>
                        <tr className="border-b border-[#1C1917] text-[#57534E]">
                          <th className="p-3">SKU</th>
                          <th className="p-3">Product &amp; Variant</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Stock</th>
                          <th className="p-3">Last Verified</th>
                          <th className="p-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEAE2]">
                        {data.products.flatMap((p) =>
                          p.variants.map((v) => (
                            <tr key={v.id} className="hover:bg-[#FAF8F5]">
                              <td className="p-3 font-mono font-semibold">{v.sku}</td>
                              <td className="p-3">{p.name} ({v.size} · {v.color})</td>
                              <td className="p-3 font-semibold uppercase">
                                <span
                                  className={
                                    v.availability === 'in_stock'
                                      ? 'text-[#166534]'
                                      : v.availability === 'unknown'
                                        ? 'text-[#9A3412]'
                                        : 'text-[#991B1B]'
                                  }
                                >
                                  {v.availability.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="p-3">{v.stockQty}</td>
                              <td className="p-3 text-[#78716C]">{new Date(v.lastCheckedAt).toLocaleString()}</td>
                              <td className="p-3 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInvDraft({
                                      productId: p.id,
                                      variantId: v.id,
                                      sku: v.sku,
                                      availability: v.availability,
                                      stockQty: v.stockQty,
                                      notes: '',
                                    })
                                  }
                                  className="px-3 py-1 border border-[#1C1917] hover:bg-[#1C1917] hover:text-white"
                                >
                                  Verify
                                </button>
                              </td>
                            </tr>
                          )),
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white border border-[#E6DFD6] p-6">
                    <h3 className="font-editorial text-2xl mb-3">Stock-Check History Log</h3>
                    <div className="divide-y divide-[#EFEAE2] text-xs">
                      {data.inventoryCheckLogs.slice(0, 10).map((log) => (
                        <div key={log.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                          <span>
                            <strong className="font-mono">{log.sku}</strong> ({log.previousStatus} → {log.newStatus}) · {log.notes}
                          </span>
                          <span className="text-[#78716C] font-mono">{log.checkedBy} · {new Date(log.checkedAt).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* SUPPLIERS */}
              {tab === 'suppliers' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiRequest('/api/admin/suppliers', { method: 'POST', body: JSON.stringify(newSupplier) });
                        notify('Supplier added.');
                        setNewSupplier({ name: '', website: '', contactEmail: '', city: 'Ahmedabad, Gujarat', integrationType: 'approved_feed', notes: '' });
                        loadAdminData();
                      } catch (err: unknown) {
                        notify(err instanceof Error ? err.message : 'Unable to add supplier.', 'error');
                      }
                    }}
                    className="lg:col-span-4 bg-white border border-[#E6DFD6] p-6 space-y-3 h-fit"
                  >
                    <h2 className="font-editorial text-2xl">Add Artisan Supplier</h2>
                    <input required value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} placeholder="Supplier Name" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                    <input type="url" required value={newSupplier.website} onChange={(e) => setNewSupplier({ ...newSupplier, website: e.target.value })} placeholder="https://supplier.in" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                    <input type="email" required value={newSupplier.contactEmail} onChange={(e) => setNewSupplier({ ...newSupplier, contactEmail: e.target.value })} placeholder="orders@supplier.in" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                    <input required value={newSupplier.city} onChange={(e) => setNewSupplier({ ...newSupplier, city: e.target.value })} placeholder="City, State" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                    <select value={newSupplier.integrationType} onChange={(e) => setNewSupplier({ ...newSupplier, integrationType: e.target.value as typeof newSupplier.integrationType })} className="w-full h-10 px-3 text-sm border border-[#D6CFC5] bg-white">
                      <option value="authorized_api">Authorized API</option>
                      <option value="approved_feed">Approved Data Feed</option>
                      <option value="manual">Manual Verification</option>
                    </select>
                    <textarea rows={3} value={newSupplier.notes} onChange={(e) => setNewSupplier({ ...newSupplier, notes: e.target.value })} placeholder="Procurement notes..." className="w-full p-3 text-sm border border-[#D6CFC5]" />
                    <button type="submit" className="w-full h-10 text-xs font-semibold uppercase bg-[#1C1917] text-white">Save Supplier</button>
                  </form>

                  <div className="lg:col-span-8 space-y-4">
                    {data.suppliers.map((s) => (
                      <div key={s.id} className="bg-white border border-[#E6DFD6] p-5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-editorial text-2xl">{s.name}</h3>
                          <span className="text-xs uppercase font-mono text-[#722F37]">{s.integrationType.replace('_', ' ')}</span>
                        </div>
                        <p className="text-xs text-[#57534E] mt-1">{s.city} · {s.contactEmail} · {s.website}</p>
                        <p className="text-xs text-[#292524] mt-2">{s.notes}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* CUSTOMERS & SUPPORT TICKETS */}
              {tab === 'customers' && (
                <div className="space-y-8">
                  <div className="bg-white border border-[#E6DFD6] p-6">
                    <h2 className="font-editorial text-2xl mb-4">Customer Support Tickets ({data.supportTickets.length})</h2>
                    <div className="divide-y divide-[#EFEAE2]">
                      {data.supportTickets.map((t) => (
                        <div key={t.id} className="py-4 space-y-2 text-xs">
                          <div className="flex flex-wrap justify-between gap-2">
                            <p className="font-semibold text-sm text-[#1C1917]">
                              <span className="font-mono text-[#722F37] mr-2">{t.ticketNumber}</span>
                              {t.subject}
                            </p>
                            <select
                              value={t.status}
                              onChange={async (e) => {
                                await apiRequest(`/api/admin/support/${t.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: e.target.value }),
                                });
                                notify(`Ticket ${t.ticketNumber} updated.`);
                                loadAdminData();
                              }}
                              className="h-8 px-2 border border-[#D6CFC5] bg-white"
                            >
                              <option value="open">Open</option>
                              <option value="in_progress">In Progress</option>
                              <option value="resolved">Resolved</option>
                            </select>
                          </div>
                          <p className="text-[#57534E]">{t.name} ({t.email}) {t.orderNumber ? `· Order ${t.orderNumber}` : ''}</p>
                          <p className="text-[#292524] leading-relaxed">{t.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-[#E6DFD6] p-6">
                    <h2 className="font-editorial text-2xl mb-4">Registered Customers ({data.customers.length})</h2>
                    {data.customers.length === 0 ? (
                      <p className="text-sm text-[#57534E]">No registered customers yet. Customers who sign up on the storefront will appear here.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left tabular-nums">
                          <thead>
                            <tr className="border-b border-[#1C1917] text-[#57534E]">
                              <th className="py-2 pr-4">Name</th>
                              <th className="py-2 pr-4">Email</th>
                              <th className="py-2 pr-4">Orders</th>
                              <th className="py-2 pr-4">Total Spent</th>
                              <th className="py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EFEAE2]">
                            {data.customers.map((c) => (
                              <tr key={c.id}>
                                <td className="py-3 pr-4 font-medium">{c.fullName}</td>
                                <td className="py-3 pr-4">{c.email}</td>
                                <td className="py-3 pr-4">{c.orderCount}</td>
                                <td className="py-3 pr-4 font-semibold">${c.totalSpent.toFixed(2)}</td>
                                <td className="py-3">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await apiRequest(`/api/admin/customers/${c.id}`, {
                                        method: 'PATCH',
                                        body: JSON.stringify({ status: c.status === 'active' ? 'suspended' : 'active' }),
                                      });
                                      notify('Customer status updated.');
                                      loadAdminData();
                                    }}
                                    className="px-2.5 py-1 border border-[#D6CFC5]"
                                  >
                                    {c.status === 'active' ? 'Active (Suspend)' : 'Suspended (Activate)'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* REPORTS & AUDIT LOGS */}
              {tab === 'reports' && (
                <div className="space-y-6">
                  <div className="bg-white border border-[#E6DFD6] p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="font-editorial text-2xl">Product Profitability Report</h2>
                      <button type="button" onClick={handleDownloadOrdersCsv} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#722F37] underline">
                        <Download className="h-3.5 w-3.5" /> Download CSV
                      </button>
                    </div>
                    <table className="w-full text-xs text-left tabular-nums">
                      <thead>
                        <tr className="border-b border-[#1C1917] text-[#57534E]">
                          <th className="py-2">Product</th>
                          <th className="py-2">Units Sold</th>
                          <th className="py-2 text-right">Revenue</th>
                          <th className="py-2 text-right">Est. Margin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEAE2]">
                        {data.bestSellers.map((b) => (
                          <tr key={b.productName}>
                            <td className="py-2.5 font-medium">{b.productName}</td>
                            <td className="py-2.5">{b.units}</td>
                            <td className="py-2.5 text-right">${b.revenue.toFixed(2)}</td>
                            <td className="py-2.5 text-right text-[#166534] font-semibold">${b.profit.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-[#E6DFD6] p-6">
                      <h3 className="font-editorial text-2xl mb-3">Email Notification Log</h3>
                      <p className="text-xs text-[#57534E] mb-3">
                        Provider: {data.integrations.email.provider} ({data.integrations.email.configured ? 'Configured' : 'Setup Required — RESEND_API_KEY'})
                      </p>
                      <div className="divide-y divide-[#EFEAE2] max-h-72 overflow-y-auto text-xs">
                        {data.notifications.length === 0 ? (
                          <p className="text-[#57534E] py-4">No notifications logged yet.</p>
                        ) : (
                          data.notifications.map((n) => (
                            <div key={n.id} className="py-2.5">
                              <p className="font-medium text-[#1C1917]">{n.subject}</p>
                              <p className="text-[#78716C]">{n.recipientEmail} · Status: <strong>{n.providerStatus}</strong></p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="bg-white border border-[#E6DFD6] p-6">
                      <h3 className="font-editorial text-2xl mb-3">Security Audit Trail</h3>
                      <div className="divide-y divide-[#EFEAE2] max-h-72 overflow-y-auto text-xs">
                        {data.auditLogs.map((a) => (
                          <div key={a.id} className="py-2.5">
                            <p className="font-mono text-[#1C1917] font-medium">{a.action}</p>
                            <p className="text-[#57534E]">{a.details}</p>
                            <p className="text-[#78716C] font-mono">{a.actorEmail} ({a.actorRole}) · {new Date(a.createdAt).toLocaleString()}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SETTINGS & TEAM */}
              {tab === 'settings' && settingsDraft && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await apiRequest('/api/admin/settings', {
                        method: 'PATCH',
                        body: JSON.stringify(settingsDraft),
                      });
                      notify('Storefront & international shipping settings updated.');
                      await Promise.all([loadAdminData(), refreshBootstrap()]);
                    }}
                    className="lg:col-span-7 bg-white border border-[#E6DFD6] p-6 space-y-4"
                  >
                    <h2 className="font-editorial text-2xl">International Commerce &amp; Shipping Settings</h2>
                    <div>
                      <label className="block text-xs text-[#57534E] mb-1">Announcement Bar Copy</label>
                      <input value={settingsDraft.announcementText} onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementText: e.target.value })} className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs text-[#57534E] mb-1">Customs Policy</label>
                        <select value={settingsDraft.shippingPolicy} onChange={(e) => setSettingsDraft({ ...settingsDraft, shippingPolicy: e.target.value as 'DDP' | 'DAP' })} className="w-full h-10 px-3 text-sm border border-[#D6CFC5] bg-white">
                          <option value="DDP">DDP (Duties Prepaid)</option>
                          <option value="DAP">DAP (Collected by Courier)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#57534E] mb-1">Free Shipping (USD)</label>
                        <input type="number" value={settingsDraft.freeShippingThresholdUsd} onChange={(e) => setSettingsDraft({ ...settingsDraft, freeShippingThresholdUsd: Number(e.target.value) })} className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                      </div>
                      <div>
                        <label className="block text-xs text-[#57534E] mb-1">Support Email</label>
                        <input value={settingsDraft.supportEmail} onChange={(e) => setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })} className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-[#57534E] mb-1">USA Duty/Tax Estimate Rate (0.08 = 8%)</label>
                        <input type="number" step="0.01" value={settingsDraft.usTaxDutyRate} onChange={(e) => setSettingsDraft({ ...settingsDraft, usTaxDutyRate: Number(e.target.value) })} className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                      </div>
                      <div>
                        <label className="block text-xs text-[#57534E] mb-1">Canada Duty/Tax Estimate Rate (0.12 = 12%)</label>
                        <input type="number" step="0.01" value={settingsDraft.caTaxDutyRate} onChange={(e) => setSettingsDraft({ ...settingsDraft, caTaxDutyRate: Number(e.target.value) })} className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                      </div>
                    </div>

                    <div className="p-4 bg-[#FAF8F5] border border-[#E6DFD6] text-xs space-y-1">
                      <p className="font-semibold text-[#1C1917]">Connected Integrations</p>
                      <p>Stripe Payments: <strong>{data.integrations.stripe.configured ? `${data.integrations.stripe.mode.toUpperCase()} active` : 'Setup required (STRIPE_SECRET_KEY)'}</strong></p>
                      <p>Transactional Email (Resend): <strong>{data.integrations.email.configured ? 'Configured' : 'Setup required (RESEND_API_KEY)'}</strong></p>
                    </div>

                    <button type="submit" className="px-6 h-11 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37]">
                      Save Store Settings
                    </button>
                  </form>

                  <div className="lg:col-span-5 space-y-6">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await apiRequest('/api/admin/staff', { method: 'POST', body: JSON.stringify(newStaff) });
                          notify(`Created ${newStaff.role} account for ${newStaff.email}.`);
                          setNewStaff({ fullName: '', email: '', password: '', role: 'warehouse' });
                          loadAdminData();
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Unable to create staff account.', 'error');
                        }
                      }}
                      className="bg-white border border-[#E6DFD6] p-6 space-y-3"
                    >
                      <h3 className="font-editorial text-2xl">Add Admin or Ahmedabad Warehouse Staff</h3>
                      <input required value={newStaff.fullName} onChange={(e) => setNewStaff({ ...newStaff, fullName: e.target.value })} placeholder="Staff Full Name" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                      <input type="email" required value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} placeholder="Work Email" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                      <input type="password" required minLength={8} value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} placeholder="Password (min 8 chars)" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
                      <select value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as 'admin' | 'warehouse' })} className="w-full h-10 px-3 text-sm border border-[#D6CFC5] bg-white">
                        <option value="warehouse">Ahmedabad Warehouse Staff (Fulfillment Only)</option>
                        <option value="admin">Administrator (Full Permissions)</option>
                      </select>
                      <button type="submit" className="w-full h-10 text-xs font-semibold uppercase bg-[#722F37] text-white">Create Staff Account</button>
                    </form>

                    <div className="bg-white border border-[#E6DFD6] p-6">
                      <h3 className="font-editorial text-2xl mb-3">Authorized Team ({data.staffUsers.length})</h3>
                      <div className="divide-y divide-[#EFEAE2] text-xs">
                        {data.staffUsers.map((s) => (
                          <div key={s.id} className="py-2.5 flex justify-between">
                            <div>
                              <p className="font-medium text-[#1C1917]">{s.fullName}</p>
                              <p className="text-[#78716C]">{s.email}</p>
                            </div>
                            <span className="uppercase font-mono text-[#722F37]">{s.role}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 w-64 bg-[#1C1917] text-white h-full p-5 flex flex-col">
            <div className="flex justify-between items-center pb-4 border-b border-white/10">
              <span className="font-editorial text-2xl">Admin Console</span>
              <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 space-y-1 flex-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 text-xs ${tab === item.id ? 'bg-[#722F37]' : 'text-[#C7BFB4]'}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Destructive Actions */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E6DFD6] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#991B1B]">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 className="font-editorial text-2xl text-[#1C1917]">{confirmAction.title}</h3>
            </div>
            <p className="text-sm text-[#57534E]">{confirmAction.message}</p>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setConfirmAction(null)} className="px-4 py-2 text-xs border border-[#D6CFC5]">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmAction.onConfirm;
                  setConfirmAction(null);
                  await fn();
                }}
                className="px-4 py-2 text-xs font-semibold uppercase bg-[#991B1B] text-white"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

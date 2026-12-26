import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Heart,
  LogOut,
  MapPin,
  Package,
  Plus,
  RotateCcw,
  Trash2,
  Truck,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { Address, Order, OrderStage, OrderTimelineEvent, Product, ReturnRequest, SafeUser, SupportedCountry } from '../../shared/types.ts';

const TEN_STAGES: Array<{ stage: OrderStage; label: string }> = [
  { stage: 'order_placed', label: '1. Order Placed' },
  { stage: 'payment_confirmed', label: '2. Payment Confirmed' },
  { stage: 'supplier_purchased', label: '3. Order Purchased from Supplier' },
  { stage: 'arrived_warehouse', label: '4. Arrived at Ahmedabad Warehouse' },
  { stage: 'qc_completed', label: '5. Quality Inspection Completed' },
  { stage: 'packed_ready', label: '6. Packed and Ready' },
  { stage: 'dispatched_international', label: '7. International Shipment Dispatched' },
  { stage: 'customs_processing', label: '8. Customs Processing' },
  { stage: 'out_for_delivery', label: '9. Out for Delivery' },
  { stage: 'delivered', label: '10. Delivered' },
];

export function OrderTimelineView({
  currentStage,
  timeline,
}: {
  currentStage: OrderStage;
  timeline: OrderTimelineEvent[];
}) {
  const currentIdx = TEN_STAGES.findIndex((s) => s.stage === currentStage);
  return (
    <ol className="space-y-4">
      {TEN_STAGES.map((step, idx) => {
        const event = timeline.find((e) => e.stage === step.stage);
        const completed = Boolean(event) || (currentIdx >= 0 && idx <= currentIdx);
        const isCurrent = step.stage === currentStage;
        return (
          <li key={step.stage} className="flex items-start gap-4">
            <div className="mt-0.5 shrink-0">
              {completed ? (
                <CheckCircle2 className={`h-5 w-5 ${isCurrent ? 'text-[#722F37]' : 'text-[#166534]'}`} />
              ) : (
                <Circle className="h-5 w-5 text-[#D6CFC5]" />
              )}
            </div>
            <div className="flex-1 pb-4 border-b border-[#EFEAE2]">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className={`text-sm font-medium ${completed ? 'text-[#1C1917]' : 'text-[#A8A095]'}`}>{step.label}</p>
                {event && (
                  <span className="text-xs font-mono text-[#78716C] tabular-nums">
                    {new Date(event.timestamp).toLocaleString()}
                  </span>
                )}
              </div>
              {event ? (
                <p className="mt-1 text-xs text-[#57534E]">
                  {event.description}
                  {event.location ? ` · ${event.location}` : ''}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-[#A8A095]">Awaiting verified update</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

interface TrackingPayload {
  orderNumber: string;
  stage: OrderStage;
  paymentStatus: string;
  customerName: string;
  destination: string;
  shippingPolicy: string;
  createdAt: string;
  items: Array<{ productName: string; productImage: string; size: string; color: string; quantity: number }>;
  timeline: OrderTimelineEvent[];
  shipment: {
    courier: string;
    trackingNumber: string;
    trackingUrl: string;
    dispatchedAt: string;
    estimatedDelivery: string;
    deliveryStatus: string;
  } | null;
}

export function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tracking, setTracking] = useState<TrackingPayload | null>(null);

  const performLookup = async (ord: string, em: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ tracking: TrackingPayload }>(
        `/api/orders/track?orderNumber=${encodeURIComponent(ord)}&email=${encodeURIComponent(em)}`,
      );
      setTracking(res.tracking);
    } catch (err: unknown) {
      setTracking(null);
      setError(err instanceof Error ? err.message : 'Unable to locate order.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(orderNumber.trim(), email.trim());
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-14">
      <div className="text-center max-w-2xl mx-auto">
        <p className="text-xs tracking-[0.16em] uppercase text-[#722F37]">Ahmedabad to USA &amp; Canada</p>
        <h1 className="mt-2 font-editorial text-4xl sm:text-5xl font-medium">Track Your Order</h1>
        <p className="mt-3 text-sm text-[#57534E]">
          Follow every verified step from artisan procurement and Ahmedabad 8-point quality inspection to international courier delivery.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-10 bg-white border border-[#E6DFD6] p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <input
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          required
          placeholder="Order Number (e.g. LD-2027-1001)"
          className="h-11 px-3.5 text-sm border border-[#D6CFC5] uppercase"
        />
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder="Email Address"
          className="h-11 px-3.5 text-sm border border-[#D6CFC5]"
        />
        <button
          type="submit"
          disabled={loading}
          className="h-11 px-6 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37] disabled:opacity-50"
        >
          {loading ? 'Looking up...' : 'Track Order'}
        </button>
      </form>

      {/* Sample seeded orders helper for immediate verification */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs text-[#57534E]">
        <span>Inspect sample tracked orders:</span>
        <button
          type="button"
          onClick={() => {
            setOrderNumber('LD-2027-1001');
            setEmail('priya.patel@example.com');
            performLookup('LD-2027-1001', 'priya.patel@example.com');
          }}
          className="underline text-[#722F37]"
        >
          LD-2027-1001 (In Transit · DHL)
        </button>
        <span>·</span>
        <button
          type="button"
          onClick={() => {
            setOrderNumber('LD-2027-1004');
            setEmail('neha.kapoor@example.com');
            performLookup('LD-2027-1004', 'neha.kapoor@example.com');
          }}
          className="underline text-[#722F37]"
        >
          LD-2027-1004 (Delivered · FedEx)
        </button>
      </div>

      {error && (
        <div className="mt-6 p-4 bg-[#FDF2F2] border border-[#FECACA] text-sm text-[#991B1B] text-center">{error}</div>
      )}

      {tracking && (
        <div className="mt-10 bg-white border border-[#E6DFD6] p-6 sm:p-8 space-y-8">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#EFEAE2]">
            <div>
              <p className="text-xs font-mono text-[#78716C]">{tracking.orderNumber}</p>
              <h2 className="mt-1 font-editorial text-3xl font-medium">Destination: {tracking.destination}</h2>
              <p className="text-xs text-[#57534E] mt-1">
                Placed {new Date(tracking.createdAt).toLocaleDateString()} · Shipping Policy: {tracking.shippingPolicy}
              </p>
            </div>
            {tracking.shipment && (
              <div className="bg-[#FAF8F5] border border-[#E6DFD6] p-4 text-xs space-y-1">
                <p className="font-semibold text-[#1C1917] flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-[#722F37]" /> {tracking.shipment.courier}
                </p>
                <p className="font-mono text-[#292524]">AWB: {tracking.shipment.trackingNumber}</p>
                <p className="text-[#57534E]">Est. Delivery: {tracking.shipment.estimatedDelivery}</p>
                {tracking.shipment.trackingUrl && tracking.shipment.trackingUrl.startsWith('https://') && (
                  <a
                    href={tracking.shipment.trackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#722F37] font-medium hover:underline pt-1"
                  >
                    Open Courier Tracking <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8">
              <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-4">
                10-Step Verified Fulfillment Timeline
              </h3>
              <OrderTimelineView currentStage={tracking.stage} timeline={tracking.timeline} />
            </div>

            <div className="lg:col-span-4 space-y-4">
              <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#57534E]">Items in Shipment</h3>
              {tracking.items.map((item, idx) => (
                <div key={idx} className="flex gap-3 pb-3 border-b border-[#EFEAE2]">
                  <img src={item.productImage} alt={item.productName} referrerPolicy="no-referrer" className="h-16 w-12 object-cover object-top bg-[#F2EDE6]" />
                  <div className="text-xs">
                    <p className="font-medium text-[#1C1917]">{item.productName}</p>
                    <p className="text-[#57534E] mt-0.5">
                      Size {item.size} · {item.color} · Qty {item.quantity}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AccountPage() {
  const { user, setSessionUser, logout, route, navigate, formatPrice, products, wishlist, notify } = useStore();
  const params = new URLSearchParams(route.includes('?') ? route.split('?')[1] : '');
  const initialTab = params.get('tab') || 'orders';

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [tab, setTab] = useState<string>(initialTab);
  const [overview, setOverview] = useState<{
    user: SafeUser;
    addresses: Address[];
    orders: Order[];
    returns: ReturnRequest[];
    wishlistProducts: Product[];
  } | null>(null);

  const [verifyCode, setVerifyCode] = useState('');
  const [previewVerifyHint, setPreviewVerifyHint] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Profile form
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');

  // New Address form
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    fullName: '',
    phone: '',
    line1: '',
    city: '',
    stateProvince: '',
    postalCode: '',
    country: 'US' as SupportedCountry,
  });

  // Return request form
  const [returnOrderId, setReturnOrderId] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [returnAction, setReturnAction] = useState<'refund' | 'exchange' | 'store_credit'>('refund');

  const loadOverview = async () => {
    try {
      const data = await apiRequest<{
        user: SafeUser;
        addresses: Address[];
        orders: Order[];
        returns: ReturnRequest[];
        wishlistProducts: Product[];
      }>('/api/account/overview');
      setOverview(data);
      setEditName(data.user.fullName);
      setEditPhone(data.user.phone || '');
    } catch {
      // ignore if signed out
    }
  };

  useEffect(() => {
    if (user) {
      loadOverview();
    } else {
      setOverview(null);
    }
  }, [user]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      if (authMode === 'login') {
        const res = await apiRequest<{ user: SafeUser; token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setSessionUser(res.user, res.token);
        notify(`Welcome back, ${res.user.fullName}.`);
      } else if (authMode === 'register') {
        const res = await apiRequest<{ user: SafeUser; token: string; previewVerificationCode?: string }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({ fullName, email, phone, password }),
          },
        );
        setSessionUser(res.user, res.token);
        if (res.previewVerificationCode) {
          setPreviewVerifyHint(res.previewVerificationCode);
        }
        notify('Account created! Please verify your email address.');
      } else if (authMode === 'forgot') {
        const res = await apiRequest<{ message: string; previewResetCode?: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setAuthInfo(
          res.previewResetCode
            ? `${res.message} Preview code: ${res.previewResetCode}`
            : res.message,
        );
        if (res.previewResetCode) setResetCode(res.previewResetCode);
        setAuthMode('reset');
      } else {
        await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ email, code: resetCode, newPassword: password }),
        });
        notify('Password updated. You can now sign in.');
        setAuthMode('login');
        setPassword('');
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    const guestWishlistProducts = products.filter((p) => wishlist.includes(p.id));
    return (
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 bg-white border border-[#E6DFD6] p-8">
            <h1 className="font-editorial text-3xl font-medium">
              {authMode === 'login'
                ? 'Customer Sign In'
                : authMode === 'register'
                  ? 'Create Your Account'
                  : authMode === 'forgot'
                    ? 'Reset Password'
                    : 'Set New Password'}
            </h1>
            <p className="mt-1.5 text-xs text-[#57534E]">
              Manage saved USA &amp; Canada addresses, track Ahmedabad dispatches, and access your wishlist.
            </p>

            {authError && <div className="mt-4 p-3 bg-[#FDF2F2] border border-[#FECACA] text-xs text-[#991B1B]">{authError}</div>}
            {authInfo && <div className="mt-4 p-3 bg-[#FAF8F5] border border-[#D6CFC5] text-xs text-[#1C1917]">{authInfo}</div>}

            <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
              {authMode === 'register' && (
                <>
                  <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]" />
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (+1 ...)" className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]" />
                </>
              )}
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]" />
              {authMode === 'reset' && (
                <input required value={resetCode} onChange={(e) => setResetCode(e.target.value)} placeholder="Reset Code" className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5] uppercase" />
              )}
              {authMode !== 'forgot' && (
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authMode === 'reset' ? 'New Password (min 8 chars)' : 'Password (min 8 chars)'}
                  className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]"
                />
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37] disabled:opacity-50"
              >
                {submitting
                  ? 'Please wait...'
                  : authMode === 'login'
                    ? 'Sign In'
                    : authMode === 'register'
                      ? 'Create Account'
                      : authMode === 'forgot'
                        ? 'Send Reset Code'
                        : 'Update Password'}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-[#EFEAE2] flex flex-wrap justify-between gap-2 text-xs text-[#57534E]">
              {authMode === 'login' ? (
                <>
                  <button type="button" onClick={() => setAuthMode('register')} className="hover:text-[#1C1917] underline">Create an account</button>
                  <button type="button" onClick={() => setAuthMode('forgot')} className="hover:text-[#1C1917] underline">Forgot password?</button>
                </>
              ) : (
                <button type="button" onClick={() => setAuthMode('login')} className="hover:text-[#1C1917] underline">Back to sign in</button>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <h2 className="font-editorial text-2xl font-medium mb-4">Your Saved Wishlist ({guestWishlistProducts.length})</h2>
            {guestWishlistProducts.length === 0 ? (
              <p className="text-sm text-[#57534E]">Sign in or save pieces with the heart icon to curate your personal wardrobe.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {guestWishlistProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#E6DFD6]">
        <div>
          <p className="text-xs text-[#57534E] uppercase tracking-wider">Client Account</p>
          <h1 className="font-editorial text-4xl font-medium mt-1">{user.fullName}</h1>
          <p className="text-xs text-[#57534E] mt-1">
            {user.email} · {user.emailVerified ? 'Email Verified' : 'Email Pending Verification'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {user.role === 'admin' && (
            <button type="button" onClick={() => navigate('/admin')} className="px-4 py-2 text-xs font-semibold uppercase bg-[#722F37] text-white">
              Open Admin Console
            </button>
          )}
          {user.role === 'warehouse' && (
            <button type="button" onClick={() => navigate('/warehouse')} className="px-4 py-2 text-xs font-semibold uppercase bg-[#722F37] text-white">
              Open Warehouse Portal
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#D6CFC5] hover:border-[#1C1917]"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Email Verification Bar */}
      {!user.emailVerified && (
        <div className="mt-6 p-4 bg-[#FFFBEB] border border-[#F59E0B]/40 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <p className="font-semibold text-[#78350F]">Verify your email address</p>
            <p className="text-[#92400E] mt-0.5">
              Enter your 8-character verification code to secure order notifications.
              {previewVerifyHint && <span className="ml-1 font-mono font-semibold">Preview code: {previewVerifyHint}</span>}
            </p>
          </div>
          <div className="flex gap-2">
            <input
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="Code"
              className="h-9 px-3 bg-white border border-[#D6CFC5] uppercase w-32"
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await apiRequest<{ user: SafeUser }>('/api/auth/verify-email', {
                    method: 'POST',
                    body: JSON.stringify({ code: verifyCode }),
                  });
                  setSessionUser(res.user);
                  notify('Email address verified.');
                } catch (err: unknown) {
                  notify(err instanceof Error ? err.message : 'Invalid code.', 'error');
                }
              }}
              className="px-4 h-9 bg-[#1C1917] text-white font-semibold uppercase"
            >
              Verify
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-[#E6DFD6] pb-3">
        {[
          { id: 'orders', label: 'Orders & Tracking', icon: Package },
          { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
          { id: 'wishlist', label: 'Wishlist', icon: Heart },
          { id: 'returns', label: 'Returns & Refunds', icon: RotateCcw },
          { id: 'profile', label: 'Account Settings', icon: CheckCircle2 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium transition-colors ${
                tab === t.id ? 'bg-[#1C1917] text-white' : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-8">
        {tab === 'orders' && (
          <div className="space-y-6">
            {!overview || overview.orders.length === 0 ? (
              <div className="bg-white border border-[#E6DFD6] p-10 text-center">
                <p className="font-editorial text-2xl">No orders placed under this account yet</p>
                <p className="mt-2 text-sm text-[#57534E]">You can also track guest orders anytime using your order number.</p>
                <div className="mt-5 flex justify-center gap-3">
                  <button type="button" onClick={() => navigate('/shop/new-arrivals')} className="px-5 py-2.5 text-xs font-semibold uppercase bg-[#1C1917] text-white">Shop Collection</button>
                  <button type="button" onClick={() => navigate('/track-order')} className="px-5 py-2.5 text-xs font-semibold uppercase border border-[#1C1917]">Track by Order #</button>
                </div>
              </div>
            ) : (
              overview.orders.map((ord) => (
                <div key={ord.id} className="bg-white border border-[#E6DFD6] p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#EFEAE2]">
                    <div>
                      <p className="font-mono text-sm font-semibold">{ord.orderNumber}</p>
                      <p className="text-xs text-[#57534E]">
                        {new Date(ord.createdAt).toLocaleDateString()} · Stage: {ord.stage.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-base font-semibold tabular-nums">{formatPrice(ord.totalUsd)}</span>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(selectedOrder?.id === ord.id ? null : ord)}
                        className="px-4 py-2 text-xs font-medium border border-[#1C1917]"
                      >
                        {selectedOrder?.id === ord.id ? 'Hide Timeline' : 'View Tracking'}
                      </button>
                    </div>
                  </div>
                  {selectedOrder?.id === ord.id && (
                    <div className="mt-6">
                      <OrderTimelineView currentStage={ord.stage} timeline={ord.timeline} />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'addresses' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 space-y-4">
              <h2 className="font-editorial text-2xl">Saved Shipping Addresses</h2>
              {(overview?.addresses || []).length === 0 ? (
                <p className="text-sm text-[#57534E]">No saved addresses yet.</p>
              ) : (
                overview!.addresses.map((a) => (
                  <div key={a.id} className="bg-white border border-[#E6DFD6] p-5 flex items-start justify-between">
                    <div className="text-sm">
                      <p className="font-semibold">{a.label} · {a.fullName}</p>
                      <p className="text-[#57534E]">{a.line1}</p>
                      <p className="text-[#57534E]">{a.city}, {a.stateProvince} {a.postalCode}, {a.country}</p>
                      <p className="text-xs text-[#78716C] mt-1">{a.phone}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/account/addresses/${a.id}`, { method: 'DELETE' });
                        notify('Address deleted.', 'info');
                        loadOverview();
                      }}
                      aria-label="Delete address"
                      className="text-[#78716C] hover:text-[#722F37]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest('/api/account/addresses', { method: 'POST', body: JSON.stringify(addrForm) });
                  notify('Address saved.');
                  setAddrForm({ label: 'Home', fullName: user.fullName, phone: user.phone, line1: '', city: '', stateProvince: '', postalCode: '', country: 'US' });
                  loadOverview();
                } catch (err: unknown) {
                  notify(err instanceof Error ? err.message : 'Unable to save address.', 'error');
                }
              }}
              className="lg:col-span-6 bg-white border border-[#E6DFD6] p-6 space-y-3"
            >
              <h3 className="font-editorial text-2xl flex items-center gap-2"><Plus className="h-4 w-4" /> Add New Address</h3>
              <div className="grid grid-cols-2 gap-3">
                <input required value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} placeholder="Label (Home / Office)" className="h-10 px-3 text-sm border border-[#D6CFC5]" />
                <select value={addrForm.country} onChange={(e) => setAddrForm({ ...addrForm, country: e.target.value as SupportedCountry })} className="h-10 px-3 text-sm border border-[#D6CFC5] bg-white">
                  <option value="US">United States</option>
                  <option value="CA">Canada</option>
                </select>
              </div>
              <input required value={addrForm.fullName} onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })} placeholder="Recipient Full Name" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
              <input required value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} placeholder="Phone Number" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
              <input required value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} placeholder="Street Address" className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
              <div className="grid grid-cols-3 gap-3">
                <input required value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} placeholder="City" className="h-10 px-3 text-sm border border-[#D6CFC5]" />
                <input required value={addrForm.stateProvince} onChange={(e) => setAddrForm({ ...addrForm, stateProvince: e.target.value })} placeholder="State/Prov" className="h-10 px-3 text-sm border border-[#D6CFC5]" />
                <input required value={addrForm.postalCode} onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })} placeholder="ZIP / Postal" className="h-10 px-3 text-sm border border-[#D6CFC5] uppercase" />
              </div>
              <button type="submit" className="w-full h-11 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37]">
                Save Address
              </button>
            </form>
          </div>
        )}

        {tab === 'wishlist' && (
          <div>
            {(overview?.wishlistProducts || []).length === 0 ? (
              <p className="text-sm text-[#57534E]">Your saved wishlist is empty.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {overview!.wishlistProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'returns' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest('/api/account/returns', {
                    method: 'POST',
                    body: JSON.stringify({ orderId: returnOrderId, reason: returnReason, requestedAction: returnAction }),
                  });
                  notify('Return request submitted.');
                  setReturnReason('');
                  loadOverview();
                } catch (err: unknown) {
                  notify(err instanceof Error ? err.message : 'Unable to submit return request.', 'error');
                }
              }}
              className="bg-white border border-[#E6DFD6] p-6 space-y-4"
            >
              <h2 className="font-editorial text-2xl">Request Return or Exchange</h2>
              <select value={returnOrderId} onChange={(e) => setReturnOrderId(e.target.value)} required className="w-full h-10 px-3 text-sm border border-[#D6CFC5] bg-white">
                <option value="">Select an order...</option>
                {(overview?.orders || []).map((o) => (
                  <option key={o.id} value={o.id}>{o.orderNumber} ({formatPrice(o.totalUsd)})</option>
                ))}
              </select>
              <select value={returnAction} onChange={(e) => setReturnAction(e.target.value as typeof returnAction)} className="w-full h-10 px-3 text-sm border border-[#D6CFC5] bg-white">
                <option value="refund">Original Payment Refund</option>
                <option value="exchange">Size Exchange</option>
                <option value="store_credit">Living Desi Store Credit</option>
              </select>
              <textarea required minLength={10} rows={4} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="Describe the reason for your return or exchange..." className="w-full p-3 text-sm border border-[#D6CFC5]" />
              <button type="submit" className="w-full h-11 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white">Submit Request</button>
            </form>

            <div className="space-y-3">
              <h2 className="font-editorial text-2xl">Return History</h2>
              {(overview?.returns || []).length === 0 ? (
                <p className="text-sm text-[#57534E]">No return requests submitted.</p>
              ) : (
                overview!.returns.map((r) => (
                  <div key={r.id} className="bg-white border border-[#E6DFD6] p-4 text-sm">
                    <div className="flex justify-between">
                      <span className="font-mono font-semibold">{r.orderNumber}</span>
                      <span className="text-xs uppercase text-[#722F37] font-semibold">{r.status}</span>
                    </div>
                    <p className="text-xs text-[#57534E] mt-1">{r.reason}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'profile' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await apiRequest<{ user: SafeUser }>('/api/account/profile', {
                  method: 'PATCH',
                  body: JSON.stringify({ fullName: editName, phone: editPhone }),
                });
                setSessionUser(res.user);
                notify('Profile updated.');
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Unable to update profile.', 'error');
              }
            }}
            className="max-w-lg bg-white border border-[#E6DFD6] p-6 space-y-4"
          >
            <h2 className="font-editorial text-2xl">Account Details</h2>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Full Name</label>
              <input value={editName} onChange={(e) => setEditName(e.target.value)} required className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Phone Number</label>
              <input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className="w-full h-10 px-3 text-sm border border-[#D6CFC5]" />
            </div>
            <button type="submit" className="px-6 h-11 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white">
              Save Changes
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

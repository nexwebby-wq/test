import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { ApiError, apiRequest } from '../lib/api.ts';
import type { CourierRateConfig, ShippingQuote, SupportedCountry } from '../../shared/types.ts';

interface QuoteResponse {
  subtotalUsd: number;
  discountUsd: number;
  appliedCoupon: string | null;
  couponMessage: string | null;
  shippingQuote: ShippingQuote;
  totalUsd: number;
  availableCouriers: CourierRateConfig[];
  stripe: { configured: boolean; mode: 'test' | 'live' | 'unconfigured'; webhookConfigured: boolean };
}

export function CartPage() {
  const {
    cart,
    products,
    navigate,
    formatPrice,
    updateCartQuantity,
    replaceCartVariant,
    removeFromCart,
    cartSubtotalUsd,
    notify,
  } = useStore();

  const [country, setCountry] = useState<SupportedCountry>('US');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  useEffect(() => {
    if (cart.length === 0) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    apiRequest<QuoteResponse>('/api/checkout/quote', {
      method: 'POST',
      body: JSON.stringify({ items: cart, country, couponCode: appliedCoupon || undefined }),
    })
      .then((res) => {
        if (!cancelled) {
          setQuote(res);
          setQuoteError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setQuoteError(err instanceof Error ? err.message : 'Unable to calculate quote.');
      });
    return () => {
      cancelled = true;
    };
  }, [cart, country, appliedCoupon]);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedCoupon(couponInput.trim().toUpperCase());
  };

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-24 text-center">
        <h1 className="font-editorial text-4xl font-medium">Your Shopping Bag is Empty</h1>
        <p className="mt-3 text-sm text-[#57534E]">Discover handwoven silks, tailored kurtas, and festive silhouettes.</p>
        <button
          type="button"
          onClick={() => navigate('/shop/all')}
          className="mt-7 px-7 py-3 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37]"
        >
          Continue Shopping
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex items-center justify-between pb-6 border-b border-[#E6DFD6]">
        <h1 className="font-editorial text-4xl font-medium">Shopping Bag</h1>
        <button
          type="button"
          onClick={() => navigate('/shop/all')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917]"
        >
          <ArrowLeft className="h-4 w-4" /> Continue Shopping
        </button>
      </div>

      {quoteError && (
        <div className="mt-6 p-4 bg-[#FDF2F2] border border-[#FECACA] text-sm text-[#991B1B] flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{quoteError}</span>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Line Items */}
        <div className="lg:col-span-8 divide-y divide-[#E6DFD6]">
          {cart.map((item) => {
            const product = products.find((p) => p.id === item.productId);
            const variant = product?.variants.find((v) => v.id === item.variantId);
            if (!product || !variant) return null;
            const unitPrice = variant.salePriceUsd ?? variant.priceUsd;
            return (
              <div key={`${item.productId}_${item.variantId}`} className="py-6 flex flex-col sm:flex-row gap-5">
                <img
                  src={product.images[0]}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="h-36 w-28 object-cover object-top bg-[#F2EDE6] shrink-0"
                />
                <div className="flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <button
                          type="button"
                          onClick={() => navigate(`/product/${product.slug}`)}
                          className="text-left font-editorial text-2xl font-medium text-[#1C1917] hover:text-[#722F37]"
                        >
                          {product.name}
                        </button>
                        <p className="text-xs text-[#57534E] mt-0.5 font-mono">{variant.sku}</p>
                      </div>
                      <span className="text-base font-semibold tabular-nums">{formatPrice(unitPrice * item.quantity)}</span>
                    </div>

                    {/* Inline Size / Variant Switcher */}
                    <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
                      <label className="flex items-center gap-2">
                        <span className="text-[#57534E]">Variant:</span>
                        <select
                          value={variant.id}
                          onChange={(e) => replaceCartVariant(product.id, variant.id, e.target.value)}
                          className="h-9 px-2.5 bg-white border border-[#D6CFC5]"
                        >
                          {product.variants.map((v) => (
                            <option
                              key={v.id}
                              value={v.id}
                              disabled={v.availability !== 'in_stock' || v.stockQty <= 0}
                            >
                              {v.size} · {v.color} {v.availability !== 'in_stock' ? '(Unavailable)' : ''}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="flex items-center border border-[#D6CFC5] bg-white">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.productId, item.variantId, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="h-9 w-9 flex items-center justify-center hover:bg-[#FAF8F5]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-9 text-center font-medium tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.productId, item.variantId, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="h-9 w-9 flex items-center justify-center hover:bg-[#FAF8F5]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          removeFromCart(item.productId, item.variantId);
                          notify('Item removed from bag.', 'info');
                        }}
                        className="inline-flex items-center gap-1 text-[#78716C] hover:text-[#722F37]"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary Panel */}
        <aside className="lg:col-span-4 bg-white border border-[#E6DFD6] p-6 h-fit space-y-5">
          <h2 className="font-editorial text-2xl font-medium pb-3 border-b border-[#EFEAE2]">Order Summary</h2>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-2">
              Destination Country (Shipping Estimate)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['US', 'CA'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCountry(c)}
                  className={`py-2 text-xs font-medium border transition-colors ${
                    country === c ? 'bg-[#1C1917] text-white border-[#1C1917]' : 'bg-white border-[#D6CFC5] text-[#292524]'
                  }`}
                >
                  {c === 'US' ? 'United States' : 'Canada'}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleApplyCoupon} className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">Promo Code</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="WELCOME10 or FESTIVE25"
                className="flex-1 h-10 px-3 text-xs border border-[#D6CFC5] uppercase focus:border-[#1C1917] focus:outline-none"
              />
              <button type="submit" className="px-4 h-10 text-xs font-semibold uppercase bg-[#1C1917] text-white">
                Apply
              </button>
            </div>
            {quote?.couponMessage && <p className="text-xs text-[#722F37]">{quote.couponMessage}</p>}
          </form>

          <div className="space-y-2.5 pt-3 border-t border-[#EFEAE2] text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#57534E]">Subtotal</span>
              <span>{formatPrice(quote?.subtotalUsd ?? cartSubtotalUsd)}</span>
            </div>
            {quote && quote.discountUsd > 0 && (
              <div className="flex justify-between text-[#722F37]">
                <span>Discount ({quote.appliedCoupon})</span>
                <span>-{formatPrice(quote.discountUsd)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#57534E]">
                International Shipping ({quote?.shippingQuote.selectedCourier || 'Express'})
              </span>
              <span>
                {quote
                  ? quote.shippingQuote.freeShippingApplied
                    ? 'Complimentary'
                    : formatPrice(quote.shippingQuote.shippingUsd)
                  : 'Calculated at checkout'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#57534E]">Duties &amp; Taxes ({quote?.shippingQuote.shippingPolicy || 'DDP'})</span>
              <span>
                {quote
                  ? quote.shippingQuote.shippingPolicy === 'DDP'
                    ? formatPrice(quote.shippingQuote.dutiesTaxesUsd)
                    : 'Collected by courier (DAP)'
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#1C1917] text-base font-semibold">
              <span>Estimated Total</span>
              <span>{formatPrice(quote?.totalUsd ?? cartSubtotalUsd)}</span>
            </div>
          </div>

          {quote && (
            <p className="text-[11px] leading-relaxed text-[#57534E] bg-[#FAF8F5] p-3 border border-[#EFEAE2]">
              {quote.shippingQuote.dutyExplanation} Parcel chargeable weight: {quote.shippingQuote.chargeableWeightKg} kg
              (actual {quote.shippingQuote.actualWeightKg} kg / volumetric {quote.shippingQuote.volumetricWeightKg} kg).
            </p>
          )}

          <button
            type="button"
            disabled={Boolean(quoteError)}
            onClick={() => navigate(`/checkout${appliedCoupon ? `?coupon=${encodeURIComponent(appliedCoupon)}` : ''}`)}
            className="w-full py-3.5 text-xs font-semibold uppercase tracking-[0.14em] bg-[#722F37] text-white hover:bg-[#5A232A] disabled:opacity-50 transition-colors"
          >
            Proceed to Checkout
          </button>
        </aside>
      </div>
    </div>
  );
}

export function CheckoutPage() {
  const { cart, products, user, route, navigate, formatPrice, integrations, notify, clearCart } = useStore();
  const params = new URLSearchParams(route.includes('?') ? route.split('?')[1] : '');
  const isSuccess = route.startsWith('/checkout/success');
  const successOrderNumber = params.get('order');

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [country, setCountry] = useState<SupportedCountry>('US');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateProvince, setStateProvince] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [sameBilling, setSameBilling] = useState(true);
  const [billingLine1, setBillingLine1] = useState('');
  const [billingCity, setBillingCity] = useState('');
  const [billingState, setBillingState] = useState('');
  const [billingPostal, setBillingPostal] = useState('');
  const [billingCountry, setBillingCountry] = useState<SupportedCountry>('US');
  const [couponCode, setCouponCode] = useState(params.get('coupon') || '');
  const [preferredCourier, setPreferredCourier] = useState<string>('');
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stripeSetupNotice, setStripeSetupNotice] = useState<string | null>(null);

  // Unique idempotency key per checkout session prevents duplicate orders / double payment submissions
  const idempotencyKey = useMemo(() => `ld_chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`, []);

  useEffect(() => {
    if (isSuccess) {
      clearCart();
    }
  }, [isSuccess, clearCart]);

  useEffect(() => {
    if (cart.length === 0 || isSuccess) return;
    apiRequest<QuoteResponse>('/api/checkout/quote', {
      method: 'POST',
      body: JSON.stringify({
        items: cart,
        country,
        couponCode: couponCode.trim() || undefined,
        preferredCourier: preferredCourier || undefined,
      }),
    })
      .then((res) => {
        setQuote(res);
        if (!preferredCourier && res.availableCouriers[0]) {
          setPreferredCourier(res.availableCouriers[0].courier);
        }
      })
      .catch((err: unknown) => setErrorMsg(err instanceof Error ? err.message : 'Unable to quote shipping.'));
  }, [cart, country, couponCode, preferredCourier, isSuccess]);

  if (isSuccess) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <CheckCircle2 className="h-12 w-12 text-[#166534] mx-auto" />
        <h1 className="mt-4 font-editorial text-4xl font-medium">Thank You for Your Order</h1>
        <p className="mt-3 text-sm text-[#57534E]">
          Your Stripe payment has been received. Order <strong className="font-mono text-[#1C1917]">{successOrderNumber}</strong> is now queued for supplier procurement and 8-point quality inspection at our Ahmedabad hub.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <button
            type="button"
            onClick={() => navigate('/track-order')}
            className="px-6 py-3 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37]"
          >
            Track Order Live
          </button>
          <button
            type="button"
            onClick={() => navigate('/shop/all')}
            className="px-6 py-3 text-xs font-semibold uppercase tracking-wider border border-[#1C1917]"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-editorial text-4xl">Your Bag is Empty</h1>
        <p className="mt-3 text-sm text-[#57534E]">Add verified items to your shopping bag before checking out.</p>
        <button
          type="button"
          onClick={() => navigate('/shop/all')}
          className="mt-6 px-6 py-3 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white"
        >
          Explore Catalog
        </button>
      </div>
    );
  }

  const validateStep1 = (): boolean => {
    setErrorMsg(null);
    if (!customerName.trim() || !customerEmail.includes('@') || customerPhone.trim().length < 7) {
      setErrorMsg('Please enter your full name, valid email address, and phone number.');
      return false;
    }
    if (!line1.trim() || !city.trim() || !stateProvince.trim() || !postalCode.trim()) {
      setErrorMsg('Please complete all required shipping address fields.');
      return false;
    }
    const zipValid =
      country === 'US'
        ? /^\d{5}(-\d{4})?$/.test(postalCode.trim())
        : /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d$/i.test(postalCode.trim());
    if (!zipValid) {
      setErrorMsg(
        country === 'US'
          ? 'Please enter a valid 5-digit US ZIP code (e.g. 94115).'
          : 'Please enter a valid Canadian postal code (e.g. M5H 1K4).',
      );
      return false;
    }
    return true;
  };

  const handleStripeCheckout = async () => {
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setStripeSetupNotice(null);
    try {
      const shippingAddress = { line1, line2, city, stateProvince, postalCode, country };
      const billingAddress = sameBilling
        ? shippingAddress
        : {
            line1: billingLine1 || line1,
            line2: '',
            city: billingCity || city,
            stateProvince: billingState || stateProvince,
            postalCode: billingPostal || postalCode,
            country: billingCountry,
          };

      const res = await apiRequest<{ checkoutUrl?: string; orderNumber?: string; duplicatePrevented?: boolean }>(
        '/api/checkout/create-session',
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey,
            customerName,
            customerEmail,
            customerPhone,
            shippingAddress,
            billingAddress,
            couponCode: couponCode.trim() || undefined,
            preferredCourier: preferredCourier || undefined,
            items: cart,
          }),
        },
      );

      if (res.checkoutUrl) {
        notify('Redirecting to Stripe secure checkout...', 'info');
        window.location.href = res.checkoutUrl;
      } else if (res.duplicatePrevented) {
        notify('Duplicate submission prevented — your order session is already created.', 'info');
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === 'STRIPE_SETUP_REQUIRED') {
        setStripeSetupNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to initiate payment.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-12">
      <div className="pb-6 border-b border-[#E6DFD6] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-4xl font-medium">International Checkout</h1>
          <p className="text-xs text-[#57534E] mt-1">Secured with Stripe · Dispatched from Ahmedabad to USA &amp; Canada</p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          {[
            { num: 1, label: '1. Shipping' },
            { num: 2, label: '2. Courier & Duties' },
            { num: 3, label: '3. Stripe Payment' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num === 1 || validateStep1()) setStep(s.num as 1 | 2 | 3);
              }}
              className={`pb-1 border-b-2 transition-colors ${
                step === s.num ? 'border-[#722F37] text-[#1C1917] font-semibold' : 'border-transparent text-[#78716C]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="mt-6 p-4 bg-[#FDF2F2] border border-[#FECACA] text-sm text-[#991B1B] flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Multi-Step Form */}
        <div className="lg:col-span-7 bg-white border border-[#E6DFD6] p-6 sm:p-8">
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="font-editorial text-2xl font-medium">Contact &amp; Shipping Address</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">Full Name *</label>
                  <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full h-11 px-3 text-sm border border-[#D6CFC5]" placeholder="Priya Patel" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">Email Address *</label>
                  <input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="w-full h-11 px-3 text-sm border border-[#D6CFC5]" placeholder="you@example.com" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">Phone Number (For Courier Delivery) *</label>
                  <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="w-full h-11 px-3 text-sm border border-[#D6CFC5]" placeholder="+1 (415) 555-0192" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">Destination Country *</label>
                  <select value={country} onChange={(e) => setCountry(e.target.value as SupportedCountry)} className="w-full h-11 px-3 text-sm border border-[#D6CFC5] bg-white">
                    <option value="US">United States</option>
                    <option value="CA">Canada</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Street Address *</label>
                <input value={line1} onChange={(e) => setLine1(e.target.value)} className="w-full h-11 px-3 text-sm border border-[#D6CFC5]" placeholder="1840 Sutter Street" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Apartment, Suite, Unit (Optional)</label>
                <input value={line2} onChange={(e) => setLine2(e.target.value)} className="w-full h-11 px-3 text-sm border border-[#D6CFC5]" placeholder="Apt 4B" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">City *</label>
                  <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full h-11 px-3 text-sm border border-[#D6CFC5]" placeholder={country === 'US' ? 'San Francisco' : 'Toronto'} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">{country === 'US' ? 'State *' : 'Province *'}</label>
                  <input value={stateProvince} onChange={(e) => setStateProvince(e.target.value)} className="w-full h-11 px-3 text-sm border border-[#D6CFC5]" placeholder={country === 'US' ? 'CA' : 'ON'} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">{country === 'US' ? 'ZIP Code *' : 'Postal Code *'}</label>
                  <input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className="w-full h-11 px-3 text-sm border border-[#D6CFC5] uppercase" placeholder={country === 'US' ? '94115' : 'M5H 1K4'} />
                </div>
              </div>

              <div className="pt-4 border-t border-[#EFEAE2]">
                <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input type="checkbox" checked={sameBilling} onChange={(e) => setSameBilling(e.target.checked)} className="h-4 w-4 accent-[#722F37]" />
                  <span>Billing address is the same as shipping address</span>
                </label>
                {!sameBilling && (
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-[#FAF8F5] border border-[#E6DFD6]">
                    <input value={billingLine1} onChange={(e) => setBillingLine1(e.target.value)} placeholder="Billing Street" className="sm:col-span-2 h-10 px-3 text-sm bg-white border border-[#D6CFC5]" />
                    <input value={billingCity} onChange={(e) => setBillingCity(e.target.value)} placeholder="City" className="h-10 px-3 text-sm bg-white border border-[#D6CFC5]" />
                    <input value={billingState} onChange={(e) => setBillingState(e.target.value)} placeholder="State / Province" className="h-10 px-3 text-sm bg-white border border-[#D6CFC5]" />
                    <input value={billingPostal} onChange={(e) => setBillingPostal(e.target.value)} placeholder="ZIP / Postal" className="h-10 px-3 text-sm bg-white border border-[#D6CFC5]" />
                    <select value={billingCountry} onChange={(e) => setBillingCountry(e.target.value as SupportedCountry)} className="h-10 px-3 text-sm bg-white border border-[#D6CFC5]">
                      <option value="US">United States</option>
                      <option value="CA">Canada</option>
                    </select>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
                className="w-full py-3.5 text-xs font-semibold uppercase tracking-[0.14em] bg-[#1C1917] text-white hover:bg-[#722F37] transition-colors"
              >
                Continue to Courier &amp; Duties
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <h2 className="font-editorial text-2xl font-medium">International Courier &amp; Customs Policy</h2>
              <p className="text-xs text-[#57534E]">
                Dispatched from Living Desi Quality Hub, Ahmedabad, India to <strong>{city}, {stateProvince}, {country}</strong>.
              </p>

              <div className="space-y-3">
                {(quote?.availableCouriers || []).map((c) => (
                  <label
                    key={c.id}
                    className={`flex items-center justify-between gap-4 p-4 border cursor-pointer transition-colors ${
                      preferredCourier === c.courier ? 'border-[#1C1917] bg-[#FAF8F5]' : 'border-[#E6DFD6]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="courier"
                        checked={preferredCourier === c.courier}
                        onChange={() => setPreferredCourier(c.courier)}
                        className="accent-[#722F37]"
                      />
                      <div>
                        <p className="text-sm font-medium text-[#1C1917]">{c.courier}</p>
                        <p className="text-xs text-[#57534E]">{c.estimatedDaysLabel} after Ahmedabad inspection</p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">
                      {quote?.shippingQuote.freeShippingApplied ? 'Free' : `From ${formatPrice(c.baseRateUsd)}`}
                    </span>
                  </label>
                ))}
              </div>

              {quote && (
                <div className="p-4 bg-[#FAF8F5] border border-[#E6DFD6] space-y-2 text-xs text-[#292524]">
                  <p className="font-semibold text-[#1C1917]">
                    Customs &amp; Import Duties Policy: {quote.shippingQuote.shippingPolicy}
                  </p>
                  <p className="leading-relaxed text-[#57534E]">{quote.shippingQuote.dutyExplanation}</p>
                  <div className="pt-2 border-t border-[#E6DFD6] grid grid-cols-3 gap-2 tabular-nums text-[11px] text-[#57534E]">
                    <span>Actual: <strong className="text-[#1C1917]">{quote.shippingQuote.actualWeightKg} kg</strong></span>
                    <span>Volumetric: <strong className="text-[#1C1917]">{quote.shippingQuote.volumetricWeightKg} kg</strong></span>
                    <span>Chargeable: <strong className="text-[#1C1917]">{quote.shippingQuote.chargeableWeightKg} kg</strong></span>
                  </div>
                </div>
              )}

              <div className="flex gap-3">
                <button type="button" onClick={() => setStep(1)} className="px-5 py-3.5 text-xs font-medium uppercase border border-[#D6CFC5]">
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="flex-1 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] bg-[#1C1917] text-white hover:bg-[#722F37]"
                >
                  Continue to Secure Payment
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-2xl font-medium">Stripe Secure Payment</h2>
                <span className="inline-flex items-center gap-1.5 text-xs text-[#57534E]">
                  <Lock className="h-3.5 w-3.5" /> PCI-DSS Hosted Checkout
                </span>
              </div>

              <div className="p-4 bg-[#FAF8F5] border border-[#E6DFD6] text-xs space-y-1.5 text-[#57534E]">
                <p className="font-medium text-[#1C1917]">No raw card details are ever stored on Living Desi servers.</p>
                <p>
                  Clicking Pay with Stripe creates a server-verified, idempotent Stripe Checkout Session supporting credit/debit cards, Apple Pay, and eligible regional methods. Order confirmation is triggered strictly after cryptographic Stripe webhook verification.
                </p>
              </div>

              {!integrations.stripe.configured && (
                <div className="p-5 bg-[#FFFBEB] border border-[#F59E0B]/40 text-xs text-[#78350F] space-y-2">
                  <p className="font-semibold text-sm flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" /> Stripe Test Mode Setup Required
                  </p>
                  <p className="leading-relaxed">
                    <code>STRIPE_SECRET_KEY</code> is not configured in this environment yet. Living Desi does not simulate fake payments. To test real end-to-end payments in Stripe Test Mode, set <code>STRIPE_SECRET_KEY=sk_test_...</code> and <code>STRIPE_WEBHOOK_SECRET=whsec_...</code> in environment secrets and restart the server.
                  </p>
                  <p className="leading-relaxed">
                    You can still test live 10-stage Order Tracking (<code>LD-2027-1001</code>), the Admin Console, and the 7-step Ahmedabad Warehouse workflow right now using the verified orders already in the system.
                  </p>
                </div>
              )}

              {stripeSetupNotice && (
                <div className="p-4 bg-[#FDF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
                  {stripeSetupNotice}
                </div>
              )}

              <div className="flex gap-3">
                <button type="button" onClick={() => setStep(2)} className="px-5 py-3.5 text-xs font-medium uppercase border border-[#D6CFC5]">
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleStripeCheckout}
                  className="flex-1 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] bg-[#722F37] text-white hover:bg-[#5A232A] disabled:opacity-60 transition-colors"
                >
                  {submitting
                    ? 'Creating Stripe Session...'
                    : `Pay ${formatPrice(quote?.totalUsd || 0)} via Stripe (${integrations.stripe.mode === 'live' ? 'Live' : 'Test Mode'})`}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Complete Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-[#E6DFD6] p-6 h-fit space-y-5">
          <h2 className="font-editorial text-2xl font-medium pb-3 border-b border-[#EFEAE2]">Order Summary</h2>
          <div className="divide-y divide-[#EFEAE2] max-h-72 overflow-y-auto">
            {cart.map((item) => {
              const p = products.find((pr) => pr.id === item.productId);
              const v = p?.variants.find((vr) => vr.id === item.variantId);
              if (!p || !v) return null;
              return (
                <div key={`${item.productId}_${item.variantId}`} className="py-3 flex items-center gap-3.5">
                  <img src={p.images[0]} alt={p.name} referrerPolicy="no-referrer" className="h-16 w-12 object-cover object-top bg-[#F2EDE6]" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#1C1917] truncate">{p.name}</p>
                    <p className="text-xs text-[#57534E]">
                      Size {v.size} · {v.color} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatPrice((v.salePriceUsd ?? v.priceUsd) * item.quantity)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex gap-2 pt-2">
            <input
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="Promo code (WELCOME10)"
              className="flex-1 h-10 px-3 text-xs border border-[#D6CFC5] uppercase"
            />
          </div>

          {quote && (
            <div className="space-y-2 pt-3 border-t border-[#EFEAE2] text-sm tabular-nums">
              <div className="flex justify-between"><span className="text-[#57534E]">Subtotal</span><span>{formatPrice(quote.subtotalUsd)}</span></div>
              {quote.discountUsd > 0 && (
                <div className="flex justify-between text-[#722F37]"><span>Discount ({quote.appliedCoupon})</span><span>-{formatPrice(quote.discountUsd)}</span></div>
              )}
              <div className="flex justify-between">
                <span className="text-[#57534E]">Shipping ({quote.shippingQuote.selectedCourier})</span>
                <span>{quote.shippingQuote.freeShippingApplied ? 'Complimentary' : formatPrice(quote.shippingQuote.shippingUsd)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57534E]">Import Duties &amp; Taxes ({quote.shippingQuote.shippingPolicy})</span>
                <span>{quote.shippingQuote.shippingPolicy === 'DDP' ? formatPrice(quote.shippingQuote.dutiesTaxesUsd) : 'Due at customs'}</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#1C1917] text-base font-semibold">
                <span>Total Due</span>
                <span>{formatPrice(quote.totalUsd)}</span>
              </div>
            </div>
          )}

          <p className="text-xs text-[#57534E] flex items-center gap-2 pt-2">
            <ShieldCheck className="h-4 w-4 text-[#722F37] shrink-0" />
            <span>Every garment undergoes 8-point quality inspection in Ahmedabad before export.</span>
          </p>
        </aside>
      </div>
    </div>
  );
}

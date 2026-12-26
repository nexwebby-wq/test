import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Globe2,
  Heart,
  Minus,
  Plus,
  RotateCcw,
  Ruler,
  ShieldCheck,
  X,
  ZoomIn,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard.tsx';
import { useStore } from '../context/StoreContext.tsx';

export function ProductDetailPage({ slug }: { slug: string }) {
  const {
    products,
    settings,
    navigate,
    formatPrice,
    addToCart,
    wishlist,
    toggleWishlist,
    recentlyViewed,
    recordRecentlyViewed,
  } = useStore();

  const product = useMemo(() => products.find((p) => p.slug === slug || p.id === slug), [products, slug]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  useEffect(() => {
    if (!product) return;
    setActiveImageIdx(0);
    setZoomed(false);
    setQuantity(1);
    const firstAvailable = product.variants.find((v) => v.availability === 'in_stock' && v.stockQty > 0) || product.variants[0];
    setSelectedVariantId(firstAvailable?.id || '');
    recordRecentlyViewed(product.id);
  }, [product, recordRecentlyViewed]);

  if (!product) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-24 text-center">
        <h1 className="font-editorial text-4xl">Piece not found</h1>
        <p className="mt-3 text-sm text-[#57534E]">This garment may have been archived or moved.</p>
        <button
          type="button"
          onClick={() => navigate('/shop/all')}
          className="mt-6 px-6 py-3 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white"
        >
          Return to Catalog
        </button>
      </div>
    );
  }

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];
  const canPurchase = Boolean(selectedVariant && selectedVariant.availability === 'in_stock' && selectedVariant.stockQty > 0);
  const unitPrice = selectedVariant ? selectedVariant.salePriceUsd ?? selectedVariant.priceUsd : 0;
  const hasSale = Boolean(selectedVariant && selectedVariant.salePriceUsd != null && selectedVariant.salePriceUsd < selectedVariant.priceUsd);
  const isWishlisted = wishlist.includes(product.id);

  const relatedProducts = products
    .filter((p) => p.id !== product.id && p.categorySlugs.some((c) => product.categorySlugs.includes(c)))
    .slice(0, 4);

  const recentProducts = recentlyViewed
    .filter((id) => id !== product.id)
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 4);

  const handleBuyNow = () => {
    if (!selectedVariant || !canPurchase) return;
    const ok = addToCart(product.id, selectedVariant.id, quantity);
    if (ok) {
      navigate('/checkout');
    }
  };

  return (
    <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-10 pb-24 lg:pb-16">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#57534E] mb-8">
        <button type="button" onClick={() => navigate('/')} className="hover:text-[#1C1917]">Home</button>
        <span className="mx-2">/</span>
        <button type="button" onClick={() => navigate(`/shop/${product.categorySlugs[0] || 'all'}`)} className="hover:text-[#1C1917] capitalize">
          {(product.categorySlugs[0] || 'Shop').replace('-', ' ')}
        </button>
        <span className="mx-2">/</span>
        <span className="text-[#1C1917]">{product.name}</span>
      </nav>

      {/* Main Split: Sticky Gallery Left + Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-14 items-start">
        {/* Gallery */}
        <div className="lg:col-span-7 lg:sticky lg:top-24">
          <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#F2EDE6]">
            <img
              src={product.images[activeImageIdx] || product.images[0]}
              alt={`${product.name} — view ${activeImageIdx + 1}`}
              referrerPolicy="no-referrer"
              onClick={() => setZoomed((z) => !z)}
              className={`h-full w-full object-cover object-top cursor-zoom-in transition-transform duration-500 ${
                zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
              }`}
            />
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
              className="absolute bottom-4 right-4 h-10 px-3 bg-white/90 text-[#1C1917] text-xs font-medium inline-flex items-center gap-1.5 border border-[#E6DFD6]"
            >
              <ZoomIn className="h-4 w-4" /> {zoomed ? 'Reset Zoom' : 'Zoom'}
            </button>
          </div>

          {product.images.length > 1 && (
            <div className="mt-4 grid grid-cols-4 gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={`${img}_${idx}`}
                  type="button"
                  onClick={() => {
                    setActiveImageIdx(idx);
                    setZoomed(false);
                  }}
                  className={`aspect-[3/4] overflow-hidden bg-[#F2EDE6] border-2 transition-colors ${
                    activeImageIdx === idx ? 'border-[#1C1917]' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt={`${product.name} thumbnail ${idx + 1}`} referrerPolicy="no-referrer" className="h-full w-full object-cover object-top" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-5">
          <p className="text-xs text-[#57534E]">
            {product.originCraft}
          </p>
          <h1 className="mt-2 font-editorial text-3xl sm:text-4xl font-medium text-[#1C1917] leading-tight">
            {product.name}
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E]">{product.subtitle}</p>

          {/* Price */}
          <div className="mt-5 flex items-baseline gap-3 tabular-nums pb-6 border-b border-[#E6DFD6]">
            <span className="text-2xl font-semibold text-[#1C1917]">{formatPrice(unitPrice)}</span>
            {hasSale && selectedVariant && (
              <span className="text-base text-[#78716C] line-through">{formatPrice(selectedVariant.priceUsd)}</span>
            )}
            <span className="text-xs text-[#57534E] ml-auto font-mono">SKU: {selectedVariant?.sku}</span>
          </div>

          {/* Color & Size Selector */}
          <div className="py-6 space-y-6 border-b border-[#E6DFD6]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1C1917]">
                Color: <span className="font-normal normal-case text-[#57534E]">{selectedVariant?.color}</span>
              </p>
              <div className="mt-2.5 flex items-center gap-2.5">
                {Array.from(new Map(product.variants.map((v) => [v.color, v])).values()).map((v) => (
                  <button
                    key={v.color}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    title={v.color}
                    className={`h-8 w-8 rounded-full border-2 p-0.5 ${
                      selectedVariant?.color === v.color ? 'border-[#1C1917]' : 'border-transparent'
                    }`}
                  >
                    <span className="block h-full w-full rounded-full border border-black/15" style={{ backgroundColor: v.colorHex }} />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1C1917]">Select Size</p>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#722F37] hover:underline"
                >
                  <Ruler className="h-3.5 w-3.5" /> International Size Guide
                </button>
              </div>
              <div className="mt-3 grid grid-cols-4 sm:grid-cols-5 gap-2">
                {product.variants.map((v) => {
                  const isSelected = v.id === selectedVariant?.id;
                  const unavailable = v.availability !== 'in_stock' || v.stockQty <= 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setQuantity(1);
                      }}
                      className={`h-11 text-xs font-medium border transition-colors ${
                        isSelected
                          ? 'bg-[#1C1917] text-white border-[#1C1917]'
                          : unavailable
                            ? 'bg-[#F5F1EB] text-[#A8A095] border-[#E6DFD6] line-through'
                            : 'bg-white text-[#1C1917] border-[#D6CFC5] hover:border-[#1C1917]'
                      }`}
                    >
                      {v.size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Verified Stock Availability Status (Explicit Text, Never Hue-Only) */}
            <div className="text-xs">
              {selectedVariant?.availability === 'in_stock' && selectedVariant.stockQty > 0 ? (
                <p className="flex items-center gap-2 text-[#166534] font-medium">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>
                    In Stock — Verified ({selectedVariant.stockQty} available · checked{' '}
                    {new Date(selectedVariant.lastCheckedAt).toLocaleDateString()})
                  </span>
                </p>
              ) : selectedVariant?.availability === 'unknown' ? (
                <p className="flex items-center gap-2 text-[#9A3412] font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Stock Unverified — Purchasing is temporarily disabled until our Ahmedabad team confirms live supplier availability.
                  </span>
                </p>
              ) : (
                <p className="flex items-center gap-2 text-[#991B1B] font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Out of Stock — This size is currently unavailable for purchase.</span>
                </p>
              )}
            </div>

            {/* Quantity & Actions */}
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-[#D6CFC5] bg-white h-12">
                <button
                  type="button"
                  disabled={!canPurchase || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-10 h-full flex items-center justify-center disabled:opacity-40"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center text-sm font-medium tabular-nums">{quantity}</span>
                <button
                  type="button"
                  disabled={!canPurchase || !selectedVariant || quantity >= selectedVariant.stockQty}
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="w-10 h-full flex items-center justify-center disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!canPurchase}
                onClick={() => selectedVariant && addToCart(product.id, selectedVariant.id, quantity)}
                className="flex-1 h-12 px-6 text-xs font-semibold uppercase tracking-[0.14em] bg-[#1C1917] text-white hover:bg-[#722F37] disabled:bg-[#D6CFC5] disabled:text-[#78716C] disabled:cursor-not-allowed transition-colors"
              >
                {canPurchase ? 'Add to Bag' : 'Unavailable for Purchase'}
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                className="h-12 w-12 border border-[#D6CFC5] bg-white flex items-center justify-center hover:border-[#1C1917] transition-colors shrink-0"
              >
                <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-[#722F37] text-[#722F37]' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              disabled={!canPurchase}
              onClick={handleBuyNow}
              className="w-full h-12 text-xs font-semibold uppercase tracking-[0.14em] bg-[#722F37] text-white hover:bg-[#5A232A] disabled:bg-[#E6DFD6] disabled:text-[#78716C] disabled:cursor-not-allowed transition-colors"
            >
              Buy Now — Express USA &amp; Canada Checkout
            </button>
          </div>

          {/* Description, Specs & International Delivery Details */}
          <div className="py-6 space-y-6 text-sm text-[#292524]">
            <div>
              <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#1C1917] mb-2">Editorial Notes</h2>
              <p className="leading-relaxed text-[#57534E]">{product.description}</p>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-4 border-t border-[#EFEAE2]">
              <div className="flex justify-between gap-4 text-xs">
                <span className="text-[#57534E]">Composition</span>
                <span className="text-right font-medium text-[#1C1917]">{product.fabric}</span>
              </div>
              <div className="flex justify-between gap-4 text-xs">
                <span className="text-[#57534E]">Fit Guidance</span>
                <span className="text-right font-medium text-[#1C1917]">{product.fitNotes}</span>
              </div>
              <div className="flex justify-between gap-4 text-xs">
                <span className="text-[#57534E]">Garment Care</span>
                <span className="text-right font-medium text-[#1C1917]">{product.careInstructions}</span>
              </div>
              {selectedVariant && (
                <div className="flex justify-between gap-4 text-xs tabular-nums">
                  <span className="text-[#57534E]">Parcel Specs</span>
                  <span className="text-right font-medium text-[#1C1917]">
                    {selectedVariant.weightKg} kg · {selectedVariant.lengthCm}×{selectedVariant.widthCm}×{selectedVariant.heightCm} cm
                  </span>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E6DFD6] p-5 space-y-3 text-xs text-[#57534E]">
              <div className="flex items-start gap-3">
                <Globe2 className="h-4 w-4 text-[#722F37] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#1C1917]">International Delivery (USA &amp; Canada)</p>
                  <p className="mt-0.5 leading-relaxed">
                    Dispatched from Ahmedabad after 8-point QC via DHL Express or FedEx International. Complimentary shipping on orders over ${settings?.freeShippingThresholdUsd || 250} USD. Current policy: <strong className="text-[#1C1917]">{settings?.shippingPolicy || 'DDP'}</strong>.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-4 w-4 text-[#722F37] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#1C1917]">Ahmedabad Quality Verification</p>
                  <p className="mt-0.5 leading-relaxed">Inspected for weave integrity, stitching, measurements, and export packaging prior to dispatch.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <RotateCcw className="h-4 w-4 text-[#722F37] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#1C1917]">14-Day Return &amp; Exchange Window</p>
                  <p className="mt-0.5 leading-relaxed">
                    Eligible unworn garments with original tags may be returned or exchanged within 14 days of delivery.{' '}
                    <button type="button" onClick={() => navigate('/policies/returns')} className="text-[#722F37] underline">
                      Read full policy
                    </button>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-20 pt-14 border-t border-[#E6DFD6]">
          <h2 className="font-editorial text-3xl font-medium text-[#1C1917] mb-8">You May Also Appreciate</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {recentProducts.length > 0 && (
        <section className="mt-16 pt-14 border-t border-[#E6DFD6]">
          <h2 className="font-editorial text-3xl font-medium text-[#1C1917] mb-8">Recently Viewed</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recentProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Sticky Mobile Add-to-Cart Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-white border-t border-[#E6DFD6] px-4 py-3 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#1C1917] truncate">{product.name}</p>
          <p className="text-sm font-semibold tabular-nums text-[#722F37]">{formatPrice(unitPrice)} · {selectedVariant?.size}</p>
        </div>
        <button
          type="button"
          disabled={!canPurchase}
          onClick={() => selectedVariant && addToCart(product.id, selectedVariant.id, quantity)}
          className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white disabled:bg-[#D6CFC5] disabled:text-[#78716C] whitespace-nowrap shrink-0"
        >
          {canPurchase ? 'Add to Bag' : 'Unavailable'}
        </button>
      </div>

      {/* Size Guide Modal */}
      {sizeGuideOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setSizeGuideOpen(false)}>
          <div className="w-full max-w-2xl bg-white border border-[#E6DFD6] p-6 sm:p-8 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-4 border-b border-[#E6DFD6]">
              <h2 className="font-editorial text-2xl font-medium">International Size Conversion Guide</h2>
              <button type="button" onClick={() => setSizeGuideOpen(false)} aria-label="Close size guide">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 text-xs text-[#57534E]">Measurements refer to body dimensions in inches. All garments are checked against these tolerances at our Ahmedabad hub.</p>

            <h3 className="mt-6 font-sans text-xs font-semibold uppercase tracking-wider">Women&apos;s Kurtas, Anarkalis &amp; Sets</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[#1C1917] text-[#57534E]">
                    <th className="py-2 pr-4">Living Desi</th>
                    <th className="py-2 pr-4">US / CA</th>
                    <th className="py-2 pr-4">India</th>
                    <th className="py-2 pr-4">Bust (in)</th>
                    <th className="py-2 pr-4">Waist (in)</th>
                    <th className="py-2">Hip (in)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE2]">
                  {[
                    ['XS', '2', '32', '32–33', '25–26', '35–36'],
                    ['S', '4–6', '34–36', '34–35', '27–28', '37–38'],
                    ['M', '8', '38', '36–37', '29–30', '39–40'],
                    ['L', '10–12', '40', '38–40', '31–33', '41–43'],
                    ['XL', '14', '42', '41–43', '34–36', '44–46'],
                  ].map((row) => (
                    <tr key={row[0]}>
                      {row.map((cell, i) => (
                        <td key={i} className={`py-2 pr-4 ${i === 0 ? 'font-semibold text-[#1C1917]' : 'text-[#57534E]'}`}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="mt-6 font-sans text-xs font-semibold uppercase tracking-wider">Men&apos;s Kurtas, Nehru Jackets &amp; Bandhgalas</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[#1C1917] text-[#57534E]">
                    <th className="py-2 pr-4">Size</th>
                    <th className="py-2 pr-4">US / CA Suit</th>
                    <th className="py-2 pr-4">Chest (in)</th>
                    <th className="py-2 pr-4">Shoulder (in)</th>
                    <th className="py-2">Waist (in)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE2]">
                  {[
                    ['S', '36–38', '36–38', '17.0', '30–31'],
                    ['M', '38–40', '39–40', '17.75', '32–33'],
                    ['L', '42', '41–42', '18.5', '34–35'],
                    ['XL', '44', '43–44', '19.25', '36–38'],
                  ].map((row) => (
                    <tr key={row[0]}>
                      {row.map((cell, i) => (
                        <td key={i} className={`py-2 pr-4 ${i === 0 ? 'font-semibold text-[#1C1917]' : 'text-[#57534E]'}`}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

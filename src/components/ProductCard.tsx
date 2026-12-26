import React, { useState } from 'react';
import { Heart } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { Product } from '../../shared/types.ts';

interface ProductCardProps {
  product: Product;
  layout?: 'grid' | 'list';
}

export function ProductCard({ product, layout = 'grid' }: ProductCardProps) {
  const { navigate, formatPrice, wishlist, toggleWishlist, addToCart } = useStore();
  const [imgError, setImgError] = useState(false);

  const isWishlisted = wishlist.includes(product.id);
  const inStockVariants = product.variants.filter((v) => v.availability === 'in_stock' && v.stockQty > 0);
  const primaryVariant = inStockVariants[0] || product.variants[0];
  const lowestPrice = Math.min(...product.variants.map((v) => v.salePriceUsd ?? v.priceUsd));
  const highestOriginal = Math.max(...product.variants.map((v) => v.priceUsd));
  const hasSale = product.variants.some((v) => v.salePriceUsd != null && v.salePriceUsd < v.priceUsd);
  const isAvailable = inStockVariants.length > 0;
  const primaryImage = product.images[0] || '';
  const secondaryImage = product.images[1] || primaryImage;

  const statusText = isAvailable
    ? product.isNewArrival
      ? 'New Arrival'
      : hasSale
        ? 'Seasonal Edit'
        : 'Verified Stock'
    : 'Unavailable';

  const openDetail = () => navigate(`/product/${product.slug}`);

  if (layout === 'list') {
    return (
      <article className="group grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-6 border-b border-[#E6DFD6] pb-8">
        <button
          type="button"
          onClick={openDetail}
          className="relative aspect-[3/4] w-full overflow-hidden bg-[#F2EDE6] text-left focus-visible:ring-2 focus-visible:ring-[#722F37]"
        >
          {!imgError && primaryImage ? (
            <img
              src={primaryImage}
              alt={product.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#EFEAE2] p-6 text-center">
              <span className="font-editorial text-xl text-[#57534E]">{product.name}</span>
            </div>
          )}
        </button>

        <div className="flex flex-col justify-between py-1">
          <div>
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs tracking-wide text-[#57534E]">
                {statusText} <span aria-hidden="true">·</span> {product.fabric.split('·')[0].trim()}
              </p>
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#1C1917] hover:bg-[#F2EDE6] transition-colors"
              >
                <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-[#722F37] text-[#722F37]' : ''}`} />
              </button>
            </div>
            <button
              type="button"
              onClick={openDetail}
              className="mt-1 text-left font-editorial text-2xl font-medium text-[#1C1917] hover:text-[#722F37] transition-colors"
            >
              {product.name}
            </button>
            <p className="mt-1 text-sm text-[#57534E]">{product.subtitle}</p>
            <p className="mt-3 text-sm leading-relaxed text-[#57534E] line-clamp-2 max-w-2xl">{product.description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
              <span>Sizes:</span>
              {product.variants.map((v) => (
                <span
                  key={v.id}
                  className={v.availability === 'in_stock' && v.stockQty > 0 ? 'text-[#1C1917] font-medium' : 'line-through opacity-45'}
                >
                  {v.size}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#ECE6DD]">
            <div className="flex items-baseline gap-2.5 tabular-nums">
              <span className="text-base font-semibold text-[#1C1917]">{formatPrice(lowestPrice)}</span>
              {hasSale && highestOriginal > lowestPrice && (
                <span className="text-sm text-[#57534E] line-through">{formatPrice(highestOriginal)}</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={openDetail}
                className="px-4 py-2 text-xs font-medium text-[#1C1917] border border-[#1C1917]/20 hover:border-[#1C1917] transition-colors whitespace-nowrap"
              >
                View Details
              </button>
              <button
                type="button"
                disabled={!isAvailable || !primaryVariant}
                onClick={() => primaryVariant && addToCart(product.id, primaryVariant.id, 1)}
                className="px-4 py-2 text-xs font-medium text-white bg-[#1C1917] hover:bg-[#722F37] disabled:bg-[#D6CFC5] disabled:text-[#78716C] disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                {isAvailable ? `Quick Add (${primaryVariant?.size})` : 'Unavailable'}
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col transition-transform duration-200 hover:-translate-y-0.5">
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#F2EDE6]">
        <button
          type="button"
          onClick={openDetail}
          className="block h-full w-full text-left focus-visible:ring-2 focus-visible:ring-[#722F37]"
        >
          {!imgError && primaryImage ? (
            <>
              <img
                src={primaryImage}
                alt={product.name}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover object-top transition-opacity duration-500 group-hover:opacity-0"
              />
              <img
                src={secondaryImage}
                alt={`${product.name} alternate view`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover object-top opacity-0 transition-opacity duration-500 group-hover:opacity-100"
              />
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[#EFEAE2] p-6 text-center">
              <span className="font-editorial text-2xl text-[#1C1917]">{product.name}</span>
              <span className="mt-2 text-xs text-[#57534E]">{product.subtitle}</span>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/85 backdrop-blur-sm text-[#1C1917] hover:bg-white transition-colors"
        >
          <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-[#722F37] text-[#722F37]' : ''}`} />
        </button>

        <div className="absolute inset-x-3 bottom-3 opacity-0 translate-y-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0">
          <button
            type="button"
            disabled={!isAvailable || !primaryVariant}
            onClick={() => primaryVariant && addToCart(product.id, primaryVariant.id, 1)}
            className="w-full py-2.5 px-4 text-xs font-medium tracking-wide bg-white/95 text-[#1C1917] hover:bg-[#1C1917] hover:text-white disabled:bg-white/80 disabled:text-[#78716C] disabled:cursor-not-allowed transition-colors"
          >
            {isAvailable ? `Quick Add · Size ${primaryVariant?.size}` : 'Currently Unavailable'}
          </button>
        </div>
      </div>

      <div className="mt-3.5 flex flex-1 flex-col justify-between">
        <div>
          <p className="text-[12px] text-[#57534E]">
            {statusText} <span aria-hidden="true">·</span> {product.variants[0]?.color}
          </p>
          <button
            type="button"
            onClick={openDetail}
            className="mt-1 block text-left text-[15px] font-medium leading-snug text-[#1C1917] hover:text-[#722F37] transition-colors"
          >
            {product.name}
          </button>
        </div>

        <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-semibold text-[#1C1917]">{formatPrice(lowestPrice)}</span>
            {hasSale && highestOriginal > lowestPrice && (
              <span className="text-xs text-[#78716C] line-through">{formatPrice(highestOriginal)}</span>
            )}
          </div>
          <span className="text-xs text-[#78716C]">
            {product.variants.length > 1 ? `${inStockVariants.length}/${product.variants.length} sizes` : isAvailable ? 'In Stock' : 'Out of Stock'}
          </span>
        </div>
      </div>
    </article>
  );
}

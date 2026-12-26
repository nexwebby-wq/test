import React, { useMemo, useState } from 'react';
import { LayoutGrid, List, SlidersHorizontal, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard.tsx';
import { useStore } from '../context/StoreContext.tsx';

const CATEGORY_TITLES: Record<string, { title: string; subtitle: string }> = {
  all: { title: 'All Collections', subtitle: 'Complete international catalog inspected in Ahmedabad and shipped to USA & Canada.' },
  women: { title: "Women's Clothing", subtitle: 'Banarasi Anarkalis, Chanderi kurta sets, heirloom sarees, and contemporary silhouettes.' },
  men: { title: "Men's Clothing", subtitle: 'Structured bandhgalas, raw silk Nehru jackets, and organic linen kurtas.' },
  'ethnic-wear': { title: 'Ethnic Wear', subtitle: 'Ceremonial ensembles and handwoven heirlooms crafted by Indian artisan guilds.' },
  'kurtas-kurtis': { title: 'Kurtas & Kurtis', subtitle: 'Effortless day-to-evening kurtas in handloom cotton-silk and organic linen.' },
  'dresses-sets': { title: 'Dresses & Sets', subtitle: 'Coordinated kurta-palazzo sets and contemporary draped festive ensembles.' },
  'shirts-tops': { title: 'Shirts & Tops', subtitle: 'Mandarin-collar linen shirts and hand-stitched silk-cotton tunics.' },
  accessories: { title: 'Accessories', subtitle: 'Zardozi silk velvet potlis, pearl jhumkas, and handwoven pashmina stoles.' },
  'new-arrivals': { title: 'New Arrivals', subtitle: 'Freshly curated pieces from our 2027 seasonal ateliers.' },
  'best-sellers': { title: 'Best Sellers', subtitle: 'Most requested Living Desi pieces across the United States and Canada.' },
  sale: { title: 'Seasonal Sale', subtitle: 'Select archival silhouettes offered with verified stock availability.' },
};

export function ShopPage({ categorySlug }: { categorySlug: string }) {
  const { products, route, navigate } = useStore();
  const queryParams = new URLSearchParams(route.includes('?') ? route.split('?')[1] : '');
  const initialSearch = queryParams.get('search') || '';

  const [search, setSearch] = useState(initialSearch);
  const [selectedSize, setSelectedSize] = useState<string>('all');
  const [selectedColor, setSelectedColor] = useState<string>('all');
  const [maxPrice, setMaxPrice] = useState<number>(500);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'popularity' | 'newest' | 'price_asc' | 'price_desc'>('popularity');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [visibleCount, setVisibleCount] = useState<number>(8);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const meta = CATEGORY_TITLES[categorySlug] || CATEGORY_TITLES.all;

  const allSizes = useMemo(() => {
    const s = new Set<string>();
    products.forEach((p) => p.variants.forEach((v) => s.add(v.size)));
    return Array.from(s);
  }, [products]);

  const allColors = useMemo(() => {
    const c = new Set<string>();
    products.forEach((p) => p.variants.forEach((v) => c.add(v.color)));
    return Array.from(c);
  }, [products]);

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (categorySlug && categorySlug !== 'all') {
      if (categorySlug === 'new-arrivals') list = list.filter((p) => p.isNewArrival);
      else if (categorySlug === 'best-sellers') list = list.filter((p) => p.isBestSeller);
      else if (categorySlug === 'sale') {
        list = list.filter((p) => p.variants.some((v) => v.salePriceUsd != null && v.salePriceUsd < v.priceUsd));
      } else {
        list = list.filter((p) => p.categorySlugs.includes(categorySlug));
      }
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.fabric.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q),
      );
    }

    if (selectedSize !== 'all') {
      list = list.filter((p) => p.variants.some((v) => v.size === selectedSize));
    }

    if (selectedColor !== 'all') {
      list = list.filter((p) => p.variants.some((v) => v.color === selectedColor));
    }

    list = list.filter((p) => Math.min(...p.variants.map((v) => v.salePriceUsd ?? v.priceUsd)) <= maxPrice);

    if (inStockOnly) {
      list = list.filter((p) => p.variants.some((v) => v.availability === 'in_stock' && v.stockQty > 0));
    }

    if (sortBy === 'price_asc') {
      list.sort(
        (a, b) =>
          Math.min(...a.variants.map((v) => v.salePriceUsd ?? v.priceUsd)) -
          Math.min(...b.variants.map((v) => v.salePriceUsd ?? v.priceUsd)),
      );
    } else if (sortBy === 'price_desc') {
      list.sort(
        (a, b) =>
          Math.min(...b.variants.map((v) => v.salePriceUsd ?? v.priceUsd)) -
          Math.min(...a.variants.map((v) => v.salePriceUsd ?? v.priceUsd)),
      );
    } else if (sortBy === 'newest') {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else {
      list.sort((a, b) => b.popularityScore - a.popularityScore);
    }

    return list;
  }, [products, categorySlug, search, selectedSize, selectedColor, maxPrice, inStockOnly, sortBy]);

  const clearAllFilters = () => {
    setSearch('');
    setSelectedSize('all');
    setSelectedColor('all');
    setMaxPrice(500);
    setInStockOnly(false);
    setSortBy('popularity');
  };

  const hasActiveFilters =
    Boolean(search.trim()) || selectedSize !== 'all' || selectedColor !== 'all' || maxPrice < 500 || inStockOnly;

  const filterPanel = (
    <div className="space-y-7">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[#1C1917] mb-2">Search</label>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Silk, kurta, burgundy..."
          className="w-full h-10 px-3 text-sm bg-white border border-[#D6CFC5] focus:border-[#1C1917] focus:outline-none"
        />
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#1C1917] mb-2.5">Collections</p>
        <div className="flex flex-col gap-1.5 text-sm">
          {Object.entries(CATEGORY_TITLES).map(([slug, info]) => (
            <button
              key={slug}
              type="button"
              onClick={() => {
                setMobileFilterOpen(false);
                navigate(`/shop/${slug}`);
              }}
              className={`text-left py-1 transition-colors ${
                categorySlug === slug ? 'font-semibold text-[#722F37]' : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {info.title}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#1C1917] mb-2.5">Size</p>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedSize('all')}
            className={`px-3 py-1.5 text-xs border transition-colors ${
              selectedSize === 'all' ? 'bg-[#1C1917] text-white border-[#1C1917]' : 'bg-white border-[#D6CFC5] text-[#292524]'
            }`}
          >
            All
          </button>
          {allSizes.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setSelectedSize(sz)}
              className={`px-3 py-1.5 text-xs border transition-colors ${
                selectedSize === sz ? 'bg-[#1C1917] text-white border-[#1C1917]' : 'bg-white border-[#D6CFC5] text-[#292524]'
              }`}
            >
              {sz}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[#1C1917] mb-2">Color</label>
        <select
          value={selectedColor}
          onChange={(e) => setSelectedColor(e.target.value)}
          className="w-full h-10 px-3 text-sm bg-white border border-[#D6CFC5] focus:border-[#1C1917]"
        >
          <option value="all">All Colors</option>
          {allColors.map((col) => (
            <option key={col} value={col}>
              {col}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-semibold uppercase tracking-wider text-[#1C1917]">Max Price</span>
          <span className="tabular-nums font-medium text-[#57534E]">Up to ${maxPrice} USD</span>
        </div>
        <input
          type="range"
          min={80}
          max={500}
          step={10}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-[#722F37]"
        />
      </div>

      <label className="flex items-center gap-2.5 text-sm text-[#292524] cursor-pointer">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => setInStockOnly(e.target.checked)}
          className="h-4 w-4 accent-[#722F37]"
        />
        <span>Verified in-stock only</span>
      </label>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={clearAllFilters}
          className="w-full py-2.5 text-xs font-medium uppercase tracking-wider border border-[#1C1917] text-[#1C1917] hover:bg-[#1C1917] hover:text-white transition-colors"
        >
          Clear All Filters
        </button>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-12">
      {/* Header Banner */}
      <div className="pb-8 border-b border-[#E6DFD6]">
        <p className="text-xs text-[#57534E]">
          <button type="button" onClick={() => navigate('/')} className="hover:text-[#1C1917]">Home</button>
          <span className="mx-2">/</span>
          <span>{meta.title}</span>
        </p>
        <h1 className="mt-3 font-editorial text-4xl sm:text-5xl font-medium text-[#1C1917]">{meta.title}</h1>
        <p className="mt-2 text-sm text-[#57534E] max-w-2xl">{meta.subtitle}</p>
      </div>

      {/* Toolbar */}
      <div className="py-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#EFEAE2]">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#D6CFC5] bg-white"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
          </button>
          <p className="text-sm text-[#57534E] tabular-nums">
            Showing <strong className="text-[#1C1917]">{Math.min(visibleCount, filteredProducts.length)}</strong> of{' '}
            <strong className="text-[#1C1917]">{filteredProducts.length}</strong> pieces
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="sr-only" htmlFor="shop-sort">Sort products</label>
          <select
            id="shop-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-10 px-3 text-xs font-medium bg-white border border-[#D6CFC5] focus:border-[#1C1917]"
          >
            <option value="popularity">Sort: Popularity</option>
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <div className="hidden sm:flex border border-[#D6CFC5] bg-white">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`h-10 w-10 flex items-center justify-center ${viewMode === 'grid' ? 'bg-[#1C1917] text-white' : 'text-[#57534E]'}`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`h-10 w-10 flex items-center justify-center ${viewMode === 'list' ? 'bg-[#1C1917] text-white' : 'text-[#57534E]'}`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-10">
        <aside className="hidden lg:block">{filterPanel}</aside>

        <div>
          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#E6DFD6] p-12 text-center">
              <p className="font-editorial text-2xl text-[#1C1917]">No pieces match your current filters</p>
              <p className="mt-2 text-sm text-[#57534E]">Adjust your size, color, or price range to browse our collection.</p>
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-6 px-6 py-3 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37]"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <>
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-10'
                    : 'flex flex-col gap-8'
                }
              >
                {filteredProducts.slice(0, visibleCount).map((product) => (
                  <ProductCard key={product.id} product={product} layout={viewMode} />
                ))}
              </div>

              {visibleCount < filteredProducts.length && (
                <div className="mt-12 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + 6)}
                    className="px-8 py-3 text-xs font-semibold uppercase tracking-wider border border-[#1C1917] text-[#1C1917] hover:bg-[#1C1917] hover:text-white transition-colors"
                  >
                    Load More Pieces
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/45" onClick={() => setMobileFilterOpen(false)} />
          <div className="relative z-10 w-[85%] max-w-sm bg-[#FAF8F5] h-full p-6 overflow-y-auto">
            <div className="flex items-center justify-between pb-4 mb-6 border-b border-[#E6DFD6]">
              <h2 className="font-editorial text-2xl">Filter Collection</h2>
              <button type="button" onClick={() => setMobileFilterOpen(false)} aria-label="Close filters">
                <X className="h-5 w-5" />
              </button>
            </div>
            {filterPanel}
          </div>
        </div>
      )}
    </div>
  );
}

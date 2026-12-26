import React, { useState } from 'react';
import {
  Heart,
  Menu,
  Minus,
  PackageSearch,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';

export function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const {
    route,
    navigate,
    settings,
    products,
    user,
    currency,
    setCurrency,
    formatPrice,
    cart,
    cartOpen,
    setCartOpen,
    searchOpen,
    setSearchOpen,
    updateCartQuantity,
    removeFromCart,
    cartCount,
    cartSubtotalUsd,
    wishlist,
    toasts,
    dismissToast,
  } = useStore();

  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const pathname = route.split('?')[0];

  const navLinks = [
    { label: 'Home', path: '/' },
    { label: 'Women', path: '/shop/women' },
    { label: 'Men', path: '/shop/men' },
    { label: 'Ethnic Wear', path: '/shop/ethnic-wear' },
    { label: 'New Arrivals', path: '/shop/new-arrivals' },
    { label: 'Accessories', path: '/shop/accessories' },
  ];

  const searchResults = searchQuery.trim()
    ? products
        .filter((p) => {
          const q = searchQuery.trim().toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            p.subtitle.toLowerCase().includes(q) ||
            p.fabric.toLowerCase().includes(q) ||
            p.categorySlugs.some((c) => c.includes(q))
          );
        })
        .slice(0, 6)
    : [];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    navigate(q ? `/shop/all?search=${encodeURIComponent(q)}` : '/shop/all');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1C1917]">
      {/* Slim Dismissible Announcement Bar */}
      {!announcementDismissed && settings?.announcementText && (
        <div className="bg-[#1C1917] text-[#FAF8F5] text-xs py-2 px-4">
          <div className="mx-auto max-w-[1380px] flex items-center justify-between gap-4">
            <span className="hidden sm:inline text-[#D6CFC5] whitespace-nowrap shrink-0">Ahmedabad · USA · Canada</span>
            <p className="truncate text-center flex-1 font-normal tracking-wide">{settings.announcementText}</p>
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              aria-label="Dismiss announcement"
              className="text-[#D6CFC5] hover:text-white p-0.5 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur-md border-b border-[#E6DFD6]">
        <div className="mx-auto max-w-[1380px] h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden flex h-10 w-10 items-center justify-center -ml-2 text-[#1C1917] hover:text-[#722F37]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="font-editorial text-2xl sm:text-[27px] font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0"
            >
              Living Desi
            </button>
          </div>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7">
            {navLinks.map((link) => {
              const isActive = pathname === link.path;
              return (
                <button
                  key={link.path}
                  type="button"
                  onClick={() => navigate(link.path)}
                  className={`text-[13px] font-medium tracking-wide whitespace-nowrap shrink-0 pb-0.5 border-b transition-colors ${
                    isActive
                      ? 'text-[#722F37] border-[#722F37]'
                      : 'text-[#292524] border-transparent hover:text-[#722F37] hover:border-[#722F37]/40'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Utility Icons */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search catalog"
              className="flex h-10 w-10 items-center justify-center text-[#1C1917] hover:text-[#722F37] transition-colors"
            >
              <Search className="h-[19px] w-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/account')}
              aria-label="Customer account"
              className="hidden sm:flex h-10 w-10 items-center justify-center text-[#1C1917] hover:text-[#722F37] transition-colors relative"
            >
              <User className="h-[19px] w-[19px]" />
              {user && <span className="sr-only">Signed in as {user.fullName}</span>}
            </button>
            <button
              type="button"
              onClick={() => navigate('/account?tab=wishlist')}
              aria-label="Saved wishlist"
              className="hidden sm:flex h-10 w-10 items-center justify-center text-[#1C1917] hover:text-[#722F37] transition-colors relative"
            >
              <Heart className="h-[19px] w-[19px]" />
              {wishlist.length > 0 && (
                <span className="absolute top-1.5 right-1 text-[10px] font-semibold tabular-nums text-[#722F37]">
                  {wishlist.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Open shopping bag"
              className="flex h-10 items-center gap-1.5 px-2.5 text-[#1C1917] hover:text-[#722F37] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-[19px] w-[19px]" />
              <span className="text-xs font-semibold tabular-nums">{cartCount}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Editorial Footer */}
      <footer className="bg-[#1C1917] text-[#E7E2DA] mt-20">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-white/10">
            <div className="lg:col-span-2">
              <p className="font-editorial text-3xl text-white">Living Desi</p>
              <p className="mt-2 text-sm text-[#C7BFB4]">Indian Roots. Global Style.</p>
              <p className="mt-4 text-sm leading-relaxed text-[#A8A095] max-w-md">
                Curated handloom silks, contemporary kurtas, and heirloom occasionwear verified at our Ahmedabad,
                Gujarat quality hub and delivered internationally to the United States and Canada.
              </p>
              <div className="mt-6 flex items-center gap-4 text-xs">
                <span className="text-[#A8A095]">Currency:</span>
                <button
                  type="button"
                  onClick={() => setCurrency('USD')}
                  className={`pb-0.5 border-b transition-colors ${currency === 'USD' ? 'text-white border-white font-medium' : 'text-[#A8A095] border-transparent hover:text-white'}`}
                >
                  USD ($)
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('CAD')}
                  className={`pb-0.5 border-b transition-colors ${currency === 'CAD' ? 'text-white border-white font-medium' : 'text-[#A8A095] border-transparent hover:text-white'}`}
                >
                  CAD (CA$)
                </button>
              </div>
            </div>

            <div>
              <h3 className="font-sans text-xs font-semibold tracking-wider uppercase text-white">Shop</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#C7BFB4]">
                <li><button type="button" onClick={() => navigate('/shop/women')} className="hover:text-white">Women&apos;s Clothing</button></li>
                <li><button type="button" onClick={() => navigate('/shop/men')} className="hover:text-white">Men&apos;s Clothing</button></li>
                <li><button type="button" onClick={() => navigate('/shop/ethnic-wear')} className="hover:text-white">Ethnic Wear</button></li>
                <li><button type="button" onClick={() => navigate('/shop/kurtas-kurtis')} className="hover:text-white">Kurtas &amp; Kurtis</button></li>
                <li><button type="button" onClick={() => navigate('/shop/dresses-sets')} className="hover:text-white">Dresses &amp; Sets</button></li>
                <li><button type="button" onClick={() => navigate('/shop/shirts-tops')} className="hover:text-white">Shirts &amp; Tops</button></li>
                <li><button type="button" onClick={() => navigate('/shop/accessories')} className="hover:text-white">Accessories</button></li>
                <li><button type="button" onClick={() => navigate('/shop/sale')} className="hover:text-white">Seasonal Sale</button></li>
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-xs font-semibold tracking-wider uppercase text-white">Client Care</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#C7BFB4]">
                <li><button type="button" onClick={() => navigate('/track-order')} className="hover:text-white">Track Your Order</button></li>
                <li><button type="button" onClick={() => navigate('/size-guide')} className="hover:text-white">International Size Guide</button></li>
                <li><button type="button" onClick={() => navigate('/support')} className="hover:text-white">Contact Concierge</button></li>
                <li><button type="button" onClick={() => navigate('/faq')} className="hover:text-white">Frequently Asked Questions</button></li>
                <li><button type="button" onClick={() => navigate('/policies/shipping')} className="hover:text-white">Shipping &amp; Duties Policy</button></li>
                <li><button type="button" onClick={() => navigate('/policies/returns')} className="hover:text-white">Returns &amp; Refunds</button></li>
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-xs font-semibold tracking-wider uppercase text-white">Account &amp; Operations</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#C7BFB4]">
                <li><button type="button" onClick={() => navigate('/account')} className="hover:text-white">Customer Account</button></li>
                <li><button type="button" onClick={() => navigate('/policies/privacy')} className="hover:text-white">Privacy Policy</button></li>
                <li><button type="button" onClick={() => navigate('/policies/terms')} className="hover:text-white">Terms &amp; Conditions</button></li>
                <li className="pt-2 border-t border-white/10">
                  <button type="button" onClick={() => navigate('/admin')} className="hover:text-white">Admin Console</button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/warehouse')} className="hover:text-white">Ahmedabad Warehouse</button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#A8A095]">
            <p>© {new Date().getFullYear()} Living Desi. Quality Hub: Ahmedabad, Gujarat, India · Delivering to USA &amp; Canada.</p>
            <p>{settings?.supportEmail || 'concierge@livingdesi.com'}</p>
          </div>
        </div>
      </footer>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/45" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 w-[84%] max-w-sm bg-[#FAF8F5] h-full flex flex-col p-6 overflow-y-auto">
            <div className="flex items-center justify-between pb-5 border-b border-[#E6DFD6]">
              <span className="font-editorial text-2xl font-semibold">Living Desi</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="py-6 flex flex-col gap-1">
              {[
                ...navLinks,
                { label: 'Kurtas & Kurtis', path: '/shop/kurtas-kurtis' },
                { label: 'Dresses & Sets', path: '/shop/dresses-sets' },
                { label: 'Shirts & Tops', path: '/shop/shirts-tops' },
                { label: 'Best Sellers', path: '/shop/best-sellers' },
                { label: 'Sale', path: '/shop/sale' },
              ].map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate(item.path);
                  }}
                  className="text-left py-2.5 text-base font-medium text-[#1C1917] hover:text-[#722F37] border-b border-[#EFEAE2]"
                >
                  {item.label}
                </button>
              ))}
            </nav>
            <div className="mt-auto pt-4 space-y-2.5 text-sm">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/track-order');
                }}
                className="flex items-center gap-2 py-2 text-[#1C1917]"
              >
                <PackageSearch className="h-4 w-4" /> Track Order
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/account');
                }}
                className="flex items-center gap-2 py-2 text-[#1C1917]"
              >
                <User className="h-4 w-4" /> {user ? user.fullName : 'Sign In / Register'}
              </button>
              <div className="pt-3 flex items-center gap-4 text-xs text-[#57534E]">
                <button type="button" onClick={() => { setMobileMenuOpen(false); navigate('/admin'); }}>Admin Console</button>
                <span>·</span>
                <button type="button" onClick={() => { setMobileMenuOpen(false); navigate('/warehouse'); }}>Ahmedabad Hub</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-16 px-4" onClick={() => setSearchOpen(false)}>
          <div
            className="w-full max-w-2xl bg-white border border-[#E6DFD6] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-3 border-b border-[#1C1917] pb-3">
              <Search className="h-5 w-5 text-[#57534E] shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Banarasi silk, Nehru jackets, sarees, kurtas, potlis..."
                className="w-full text-base bg-transparent focus:outline-none"
              />
              <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search" className="p-1">
                <X className="h-5 w-5" />
              </button>
            </form>

            {searchQuery.trim() ? (
              <div className="mt-5">
                {searchResults.length === 0 ? (
                  <p className="text-sm text-[#57534E] py-4">No pieces matched &ldquo;{searchQuery}&rdquo;. Try searching silk, linen, kurta, or saree.</p>
                ) : (
                  <div className="divide-y divide-[#EFEAE2]">
                    {searchResults.map((p) => {
                      const lowest = Math.min(...p.variants.map((v) => v.salePriceUsd ?? v.priceUsd));
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            navigate(`/product/${p.slug}`);
                          }}
                          className="w-full py-3 flex items-center gap-4 text-left hover:bg-[#FAF8F5] transition-colors"
                        >
                          <img
                            src={p.images[0]}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="h-14 w-11 object-cover object-top bg-[#F2EDE6] shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-[#1C1917] truncate">{p.name}</p>
                            <p className="text-xs text-[#57534E] truncate">{p.subtitle}</p>
                          </div>
                          <span className="text-sm font-semibold tabular-nums shrink-0">{formatPrice(lowest)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleSearchSubmit}
                  className="mt-4 w-full py-2.5 text-xs font-medium uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37] transition-colors"
                >
                  View All Results
                </button>
              </div>
            ) : (
              <div className="mt-5">
                <p className="text-xs text-[#57534E] mb-3">Popular Collections</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: 'New Arrivals', path: '/shop/new-arrivals' },
                    { label: 'Banarasi Anarkalis', path: '/shop/women' },
                    { label: 'Nehru Jackets & Bandhgalas', path: '/shop/men' },
                    { label: 'Heirloom Sarees', path: '/shop/ethnic-wear' },
                    { label: 'Festive Accessories', path: '/shop/accessories' },
                  ].map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        navigate(item.path);
                      }}
                      className="px-3 py-1.5 text-xs border border-[#E6DFD6] hover:border-[#1C1917] transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Shopping Bag Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/45" onClick={() => setCartOpen(false)} />
          <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 border-b border-[#E6DFD6] flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-medium">Shopping Bag ({cartCount})</h2>
              <button type="button" onClick={() => setCartOpen(false)} aria-label="Close bag" className="p-2 -mr-2">
                <X className="h-5 w-5" />
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <ShoppingBag className="h-8 w-8 text-[#A8A095] mb-3" />
                <p className="font-editorial text-2xl text-[#1C1917]">Your bag is empty</p>
                <p className="mt-2 text-sm text-[#57534E]">Explore our handloom silks, kurtas, and festive silhouettes.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    navigate('/shop/new-arrivals');
                  }}
                  className="mt-6 px-6 py-3 text-xs font-medium uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37] transition-colors"
                >
                  Shop New Arrivals
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#EFEAE2]">
                  {cart.map((item) => {
                    const product = products.find((p) => p.id === item.productId);
                    const variant = product?.variants.find((v) => v.id === item.variantId);
                    if (!product || !variant) return null;
                    const price = variant.salePriceUsd ?? variant.priceUsd;
                    return (
                      <div key={`${item.productId}_${item.variantId}`} className="py-4 flex gap-4">
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="h-24 w-[72px] object-cover object-top bg-[#F2EDE6] shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCartOpen(false);
                                navigate(`/product/${product.slug}`);
                              }}
                              className="text-left text-sm font-medium text-[#1C1917] hover:text-[#722F37] line-clamp-2"
                            >
                              {product.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.productId, item.variantId)}
                              aria-label="Remove item"
                              className="text-[#78716C] hover:text-[#722F37] p-1"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-1 text-xs text-[#57534E]">
                            Size {variant.size} · {variant.color}
                          </p>
                          <div className="mt-3 flex items-center justify-between">
                            <div className="flex items-center border border-[#E6DFD6]">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item.productId, item.variantId, item.quantity - 1)}
                                aria-label="Decrease quantity"
                                className="h-8 w-8 flex items-center justify-center hover:bg-[#FAF8F5]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-8 text-center text-xs font-medium tabular-nums">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item.productId, item.variantId, item.quantity + 1)}
                                aria-label="Increase quantity"
                                className="h-8 w-8 flex items-center justify-center hover:bg-[#FAF8F5]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <span className="text-sm font-semibold tabular-nums">{formatPrice(price * item.quantity)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[#E6DFD6] p-6 bg-[#FAF8F5]">
                  {settings && cartSubtotalUsd < settings.freeShippingThresholdUsd ? (
                    <p className="text-xs text-[#57534E] mb-3">
                      Add <strong className="text-[#1C1917]">{formatPrice(settings.freeShippingThresholdUsd - cartSubtotalUsd)}</strong> more for complimentary express shipping to USA &amp; Canada.
                    </p>
                  ) : (
                    <p className="text-xs text-[#722F37] font-medium mb-3">
                      Qualifies for complimentary express international shipping.
                    </p>
                  )}
                  <div className="flex items-center justify-between text-sm mb-4">
                    <span className="text-[#57534E]">Subtotal</span>
                    <span className="text-base font-semibold tabular-nums">{formatPrice(cartSubtotalUsd)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setCartOpen(false);
                        navigate('/cart');
                      }}
                      className="py-3 px-4 text-xs font-medium uppercase tracking-wider border border-[#1C1917] text-[#1C1917] hover:bg-[#1C1917] hover:text-white transition-colors"
                    >
                      View Bag
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCartOpen(false);
                        navigate('/checkout');
                      }}
                      className="py-3 px-4 text-xs font-medium uppercase tracking-wider bg-[#722F37] text-white hover:bg-[#5A232A] transition-colors"
                    >
                      Checkout
                    </button>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-3 text-sm shadow-lg border flex items-center justify-between gap-3 ${
                t.type === 'error'
                  ? 'bg-[#2B1216] text-white border-[#722F37]'
                  : 'bg-[#1C1917] text-[#FAF8F5] border-white/15'
              }`}
            >
              <span>{t.text}</span>
              <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss message" className="opacity-70 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

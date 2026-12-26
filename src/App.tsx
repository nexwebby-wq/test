import React, { useEffect } from 'react';
import { StorefrontLayout } from './components/Layout.tsx';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import { AccountPage, TrackOrderPage } from './pages/AccountAndTrackingPages.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { CartPage, CheckoutPage } from './pages/CartAndCheckoutPages.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { ShopPage } from './pages/ShopPage.tsx';
import { FaqPage, PolicyPage, SupportPage } from './pages/SupportAndInfoPages.tsx';
import { WarehouseDashboardPage } from './pages/WarehouseDashboardPage.tsx';

function AppRouter() {
  const { route, loading } = useStore();
  const pathname = route.split('?')[0].replace(/\/+$/, '') || '/';

  // Update page-specific SEO titles dynamically
  useEffect(() => {
    const titleMap: Record<string, string> = {
      '/': 'Living Desi – Indian Roots. Global Style. | Premium Indian Fashion',
      '/shop/women': "Women's Indian Fashion & Silk Sets | Living Desi",
      '/shop/men': "Men's Kurtas, Nehru Jackets & Bandhgalas | Living Desi",
      '/shop/ethnic-wear': 'Ethnic Wear & Heirloom Sarees | Living Desi',
      '/shop/new-arrivals': 'New Arrivals | Living Desi',
      '/shop/best-sellers': 'Best Sellers | Living Desi',
      '/shop/accessories': 'Handcrafted Indian Accessories | Living Desi',
      '/cart': 'Shopping Bag | Living Desi',
      '/checkout': 'International Checkout | Living Desi',
      '/track-order': 'Track Your International Order | Living Desi',
      '/account': 'Client Account | Living Desi',
      '/support': 'Client Concierge & Support | Living Desi',
      '/faq': 'Frequently Asked Questions | Living Desi',
      '/size-guide': 'International Size Guide | Living Desi',
      '/admin': 'Admin Console | Living Desi',
      '/warehouse': 'Ahmedabad Warehouse Operations | Living Desi',
    };
    document.title = titleMap[pathname] || 'Living Desi – Indian Roots. Global Style.';
  }, [pathname]);

  // Isolated operational dashboards (Admin & Ahmedabad Warehouse)
  if (pathname === '/admin') {
    return <AdminDashboardPage />;
  }
  if (pathname === '/warehouse') {
    return <WarehouseDashboardPage />;
  }

  let content: React.ReactNode;
  if (loading) {
    content = (
      <div className="mx-auto max-w-[1380px] px-4 py-28 text-center">
        <p className="font-editorial text-3xl text-[#1C1917]">Living Desi</p>
        <p className="mt-2 text-xs uppercase tracking-[0.2em] text-[#78716C]">Loading collection...</p>
      </div>
    );
  } else if (pathname === '/') {
    content = <HomePage />;
  } else if (pathname.startsWith('/shop/')) {
    const slug = pathname.slice('/shop/'.length) || 'all';
    content = <ShopPage categorySlug={slug} />;
  } else if (pathname === '/shop') {
    content = <ShopPage categorySlug="all" />;
  } else if (pathname.startsWith('/product/')) {
    const slug = pathname.slice('/product/'.length);
    content = <ProductDetailPage slug={slug} />;
  } else if (pathname === '/cart') {
    content = <CartPage />;
  } else if (pathname === '/checkout' || pathname === '/checkout/success') {
    content = <CheckoutPage />;
  } else if (pathname === '/track-order') {
    content = <TrackOrderPage />;
  } else if (pathname === '/account') {
    content = <AccountPage />;
  } else if (pathname === '/support') {
    content = <SupportPage />;
  } else if (pathname === '/faq') {
    content = <FaqPage />;
  } else if (pathname === '/size-guide') {
    content = <PolicyPage type="size-guide" />;
  } else if (pathname === '/policies/shipping') {
    content = <PolicyPage type="shipping" />;
  } else if (pathname === '/policies/returns') {
    content = <PolicyPage type="returns" />;
  } else if (pathname === '/policies/privacy') {
    content = <PolicyPage type="privacy" />;
  } else if (pathname === '/policies/terms') {
    content = <PolicyPage type="terms" />;
  } else {
    content = <HomePage />;
  }

  return <StorefrontLayout>{content}</StorefrontLayout>;
}

export default function App() {
  return (
    <StoreProvider>
      <AppRouter />
    </StoreProvider>
  );
}

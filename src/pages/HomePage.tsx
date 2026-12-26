import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Globe2, ShieldCheck, Sparkles } from 'lucide-react';
import { ProductCard } from '../components/ProductCard.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest } from '../lib/api.ts';

const HERO_IMG = '/src/assets/images/hero_living_desi_1798211579554.jpg';
const WOMEN_IMG = '/src/assets/images/women_anarkali_editorial_1798211578221.jpg';
const MEN_IMG = '/src/assets/images/men_kurta_editorial_1798211578680.jpg';
const FESTIVE_IMG = '/src/assets/images/women_festive_set_1798211580153.jpg';
const SAREE_IMG = '/src/assets/images/ethnic_saree_editorial_1798211628035.jpg';
const ACC_IMG = '/src/assets/images/accessories_craft_editorial_1798211581554.jpg';

const REVIEWS = [
  {
    name: 'Priya Deshmukh',
    city: 'San Francisco, CA',
    item: 'Zoya Banarasi Silk Anarkali Set',
    quote:
      'Ordered for my brother’s sangeet in Napa. Knowing it passed an 8-point inspection in Ahmedabad before DHL dispatch gave me complete peace of mind—arrived in five days with duties settled upfront.',
  },
  {
    name: 'Rohan Malhotra',
    city: 'Toronto, ON',
    item: 'Aarav Raw Silk Nehru Jacket Set',
    quote:
      'Finally an Indian menswear label that fits like modern international tailoring. The raw silk drape and breathable linen kurta held up through a full evening reception without feeling heavy.',
  },
  {
    name: 'Ananya Krishnan',
    city: 'New York, NY',
    item: 'Kashi Ivory & Antique Gold Silk Saree',
    quote:
      'The matte gold zari looks even more refined in person. Tracking every milestone from supplier confirmation to Ahmedabad quality inspection made international ordering completely transparent.',
  },
];

export function HomePage() {
  const { navigate, products, settings, notify } = useStore();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false);

  const newArrivals = products.filter((p) => p.isNewArrival).slice(0, 4);
  const bestSellers = products.filter((p) => p.isBestSeller).slice(0, 4);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail.trim() }),
      });
      notify(res.message, 'success');
      setNewsletterEmail('');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to subscribe.', 'error');
    } finally {
      setNewsletterSubmitting(false);
    }
  };

  return (
    <div>
      {/* Full-Bleed Editorial Hero */}
      <section className="relative w-full min-h-[76vh] lg:min-h-[82vh] flex items-end overflow-hidden bg-[#1C1917]">
        <img
          src={HERO_IMG}
          alt="Living Desi editorial campaign featuring ivory Chanderi silk kurta set and tailored charcoal bandhgala"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/15" />

        <div className="relative z-10 mx-auto w-full max-w-[1380px] px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20 pt-28">
          <div className="max-w-2xl text-[#FAF8F5]">
            <p className="text-xs tracking-[0.2em] uppercase text-[#E7DFD3]">
              Ahmedabad Atelier · International Dispatch to USA &amp; Canada
            </p>
            <h1 className="mt-4 font-editorial text-5xl sm:text-6xl lg:text-7xl font-normal leading-[1.04] tracking-tight text-white">
              {settings?.heroHeadline || 'Indian Roots. Global Style.'}
            </h1>
            <p className="mt-5 text-base sm:text-lg leading-relaxed text-[#E7E2DA] max-w-xl">
              {settings?.heroSubheadline ||
                'Heirloom Indian textiles tailored for contemporary international wardrobes. Every piece is individually inspected at our Ahmedabad hub before global express delivery.'}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigate('/shop/women')}
                className="px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] bg-[#FAF8F5] text-[#1C1917] hover:bg-[#722F37] hover:text-white transition-colors whitespace-nowrap"
              >
                Shop Women
              </button>
              <button
                type="button"
                onClick={() => navigate('/shop/men')}
                className="px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] border border-white/75 text-white hover:bg-white hover:text-[#1C1917] transition-colors whitespace-nowrap"
              >
                Shop Men
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* New Arrivals */}
      <section className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E6DFD6]">
          <div>
            <p className="text-xs tracking-[0.16em] uppercase text-[#722F37]">Season 2027</p>
            <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-medium text-[#1C1917]">New Arrivals</h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/shop/new-arrivals')}
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1C1917] hover:text-[#722F37] transition-colors self-start sm:self-auto"
          >
            Explore All New Arrivals <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10">
          {newArrivals.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* Shop by Category — Editorial Asymmetric Showcase */}
      <section className="bg-white border-y border-[#E6DFD6] py-20">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8">
            <div>
              <p className="text-xs tracking-[0.16em] uppercase text-[#57534E]">Curated Departments</p>
              <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-medium text-[#1C1917]">Shop by Category</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/shop/all')}
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1C1917] hover:text-[#722F37]"
            >
              Browse Full Catalog <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { title: "Women's Clothing", caption: 'Banarasi Anarkalis & Handloom Sets', img: WOMEN_IMG, path: '/shop/women' },
              { title: "Men's Tailoring", caption: 'Raw Silk Nehru Jackets & Bandhgalas', img: MEN_IMG, path: '/shop/men' },
              { title: 'Heirloom Sarees', caption: 'Kanjeevaram & Chanderi Drapes', img: SAREE_IMG, path: '/shop/ethnic-wear' },
              { title: 'Festive Accessories', caption: 'Zardozi Potlis, Jhumkas & Pashminas', img: ACC_IMG, path: '/shop/accessories' },
            ].map((cat) => (
              <button
                key={cat.path}
                type="button"
                onClick={() => navigate(cat.path)}
                className="group relative aspect-[3/4] overflow-hidden bg-[#F2EDE6] text-left focus-visible:ring-2 focus-visible:ring-[#722F37]"
              >
                <img
                  src={cat.img}
                  alt={cat.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                  <p className="font-editorial text-2xl font-medium">{cat.title}</p>
                  <p className="mt-1 text-xs text-white/80">{cat.caption}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Best Sellers */}
      <section className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E6DFD6]">
          <div>
            <p className="text-xs tracking-[0.16em] uppercase text-[#57534E]">Most Requested Worldwide</p>
            <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-medium text-[#1C1917]">Best Sellers</h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/shop/best-sellers')}
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1C1917] hover:text-[#722F37]"
          >
            Shop All Best Sellers <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10">
          {bestSellers.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* Featured Editorial Split & Why Shop Living Desi */}
      <section className="bg-[#1C1917] text-[#FAF8F5]">
        <div className="mx-auto max-w-[1380px] grid grid-cols-1 lg:grid-cols-2 items-stretch">
          <div className="relative min-h-[420px]">
            <img
              src={FESTIVE_IMG}
              alt="Handloom terracotta kurta set crafted by Indian artisans"
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
          </div>

          <div className="px-6 py-16 sm:px-12 lg:px-16 flex flex-col justify-center">
            <p className="text-xs tracking-[0.18em] uppercase text-[#D6CFC5]">The Ahmedabad Quality Standard</p>
            <h2 className="mt-3 font-editorial text-3xl sm:text-4xl lg:text-5xl font-normal text-white leading-tight">
              Inspected by hand in India before crossing an ocean.
            </h2>
            <p className="mt-5 text-sm sm:text-base leading-relaxed text-[#C7BFB4]">
              Every Living Desi garment travels from our partner weaver guilds in Varanasi, Kutch, and Jaipur to our
              dedicated Ahmedabad hub. Before international dispatch, our staff verifies stitching, sizing, fabric
              integrity, and export packaging—with every milestone logged live on your order tracker.
            </p>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-white/15">
              <div>
                <ShieldCheck className="h-5 w-5 text-[#D6CFC5] mb-2.5" />
                <p className="text-sm font-medium text-white">8-Point Ahmedabad QC</p>
                <p className="mt-1 text-xs text-[#A8A095] leading-relaxed">
                  Verified fabric weave, measurements, and finishing prior to sealing.
                </p>
              </div>
              <div>
                <Globe2 className="h-5 w-5 text-[#D6CFC5] mb-2.5" />
                <p className="text-sm font-medium text-white">USA &amp; Canada Express</p>
                <p className="mt-1 text-xs text-[#A8A095] leading-relaxed">
                  Transparent {settings?.shippingPolicy || 'DDP'} customs calculation via DHL &amp; FedEx.
                </p>
              </div>
              <div>
                <CheckCircle2 className="h-5 w-5 text-[#D6CFC5] mb-2.5" />
                <p className="text-sm font-medium text-white">Verified Live Stock</p>
                <p className="mt-1 text-xs text-[#A8A095] leading-relaxed">
                  Unverified supplier variants are automatically locked from checkout.
                </p>
              </div>
            </div>

            <div className="mt-9 flex flex-wrap gap-4">
              <button
                type="button"
                onClick={() => navigate('/track-order')}
                className="px-6 py-3 text-xs font-semibold uppercase tracking-wider bg-[#FAF8F5] text-[#1C1917] hover:bg-[#722F37] hover:text-white transition-colors"
              >
                Track an Order
              </button>
              <button
                type="button"
                onClick={() => navigate('/policies/shipping')}
                className="px-6 py-3 text-xs font-semibold uppercase tracking-wider border border-white/35 text-white hover:border-white transition-colors"
              >
                Shipping &amp; Duties Info
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Reviews — Adjacent to Quality Proof */}
      <section className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-xl">
          <p className="text-xs tracking-[0.16em] uppercase text-[#57534E]">Client Notes</p>
          <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-medium text-[#1C1917]">
            Worn across San Francisco, Toronto, and New York.
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          {REVIEWS.map((r) => (
            <blockquote key={r.name} className="bg-white border border-[#E6DFD6] p-7 flex flex-col justify-between">
              <p className="text-sm leading-relaxed text-[#292524]">&ldquo;{r.quote}&rdquo;</p>
              <footer className="mt-6 pt-4 border-t border-[#EFEAE2]">
                <p className="text-sm font-semibold text-[#1C1917]">{r.name}</p>
                <p className="text-xs text-[#57534E]">
                  {r.city} <span aria-hidden="true">·</span> {r.item}
                </p>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>

      {/* Community Editorial Strip & Newsletter */}
      <section className="bg-white border-t border-[#E6DFD6] py-20">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5">
              <p className="text-xs tracking-[0.16em] uppercase text-[#722F37]">@livingdesiofficial</p>
              <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-medium text-[#1C1917]">
                Private Previews &amp; Seasonal Lookbooks
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#57534E]">
                Join our international client list for early access to limited loom editions, festive capsule releases,
                and complimentary styling guidance from our Ahmedabad atelier.
              </p>

              <form onSubmit={handleNewsletter} className="mt-6 flex flex-col sm:flex-row gap-3">
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="flex-1 h-12 px-4 text-sm bg-[#FAF8F5] border border-[#D6CFC5] focus:border-[#1C1917] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={newsletterSubmitting}
                  className="h-12 px-6 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {newsletterSubmitting ? 'Joining...' : 'Subscribe'}
                </button>
              </form>
              <p className="mt-2.5 text-xs text-[#78716C]">
                New subscribers may apply code <span className="font-mono text-[#1C1917]">WELCOME10</span> for 10% off orders over $100 USD.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { img: WOMEN_IMG, label: 'Banarasi Edit', path: '/shop/women' },
                { img: MEN_IMG, label: 'Tailored Menswear', path: '/shop/men' },
                { img: SAREE_IMG, label: 'Kanjeevaram Drapes', path: '/shop/ethnic-wear' },
                { img: ACC_IMG, label: 'Artisan Accents', path: '/shop/accessories' },
              ].map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => navigate(tile.path)}
                  className="group relative aspect-[3/4] overflow-hidden bg-[#F2EDE6]"
                >
                  <img
                    src={tile.img}
                    alt={tile.label}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-left">
                    <span className="text-xs font-medium text-white">{tile.label}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

import React, { useState } from 'react';
import { ChevronDown, Mail, MapPin } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest } from '../lib/api.ts';

export function SupportPage() {
  const { settings, user, notify } = useStore();
  const [name, setName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [orderNumber, setOrderNumber] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ticket: { ticketNumber: string } }>('/api/support', {
        method: 'POST',
        body: JSON.stringify({ name, email, orderNumber, subject, message }),
      });
      setCreatedTicket(res.ticket.ticketNumber);
      setSubject('');
      setMessage('');
      notify(`Support request ${res.ticket.ticketNumber} received.`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to submit request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5 space-y-6">
          <p className="text-xs tracking-[0.16em] uppercase text-[#722F37]">Client Concierge</p>
          <h1 className="font-editorial text-4xl sm:text-5xl font-medium">How can we assist you?</h1>
          <p className="text-sm leading-relaxed text-[#57534E]">
            Whether you need exact garment measurements, wedding group coordination, or customs documentation assistance for USA or Canada deliveries, our concierge team responds within one business day.
          </p>
          <div className="pt-4 border-t border-[#E6DFD6] space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="h-4 w-4 text-[#722F37] mt-1 shrink-0" />
              <div>
                <p className="font-medium text-[#1C1917]">Concierge Email</p>
                <p className="text-[#57534E]">{settings?.supportEmail || 'concierge@livingdesi.com'}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="h-4 w-4 text-[#722F37] mt-1 shrink-0" />
              <div>
                <p className="font-medium text-[#1C1917]">Ahmedabad Quality &amp; Dispatch Hub</p>
                <p className="text-[#57534E]">{settings?.ahmedabadHubAddress || 'Ahmedabad, Gujarat, India'}</p>
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-7 bg-white border border-[#E6DFD6] p-6 sm:p-8 space-y-4">
          <h2 className="font-editorial text-2xl font-medium">Send a Support Request</h2>
          {createdTicket && (
            <div className="p-4 bg-[#FAF8F5] border border-[#166534]/30 text-xs text-[#166534]">
              Thank you. Your ticket <strong className="font-mono">{createdTicket}</strong> has been logged in our client care queue.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name *" className="h-11 px-3.5 text-sm border border-[#D6CFC5]" />
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address *" className="h-11 px-3.5 text-sm border border-[#D6CFC5]" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="Order Number (Optional)" className="h-11 px-3.5 text-sm border border-[#D6CFC5] uppercase" />
            <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject *" className="h-11 px-3.5 text-sm border border-[#D6CFC5]" />
          </div>
          <textarea required minLength={10} rows={5} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="How can our concierge or sizing team help? *" className="w-full p-3.5 text-sm border border-[#D6CFC5]" />
          <button type="submit" disabled={submitting} className="w-full h-12 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37] disabled:opacity-50">
            {submitting ? 'Submitting...' : 'Submit Support Request'}
          </button>
        </form>
      </div>
    </div>
  );
}

const FAQS = [
  {
    q: 'How does Living Desi ensure garment quality on international orders?',
    a: 'Every piece is sourced from authorized Indian weaving guilds and ateliers, then physically received at our Ahmedabad, Gujarat quality hub. Our trained staff completes an 8-point inspection—verifying SKU, size, color, stitching, fabric finish, and export packaging—before international courier handoff.',
  },
  {
    q: 'Are customs duties and import taxes included for USA and Canada?',
    a: 'At checkout, Living Desi clearly states whether Delivered Duty Paid (DDP) or Delivered At Place (DAP) applies. Under DDP, estimated import duties and taxes are calculated upfront so no customs fees are requested at your door.',
  },
  {
    q: 'How is international shipping cost calculated?',
    a: 'International air couriers (DHL Express, FedEx International, UPS Worldwide) price shipments by chargeable weight—the greater of actual parcel weight (kg) and volumetric weight (L × W × H ÷ 5000). Orders meeting our complimentary threshold ship free.',
  },
  {
    q: 'Why are some sizes marked temporarily unavailable?',
    a: 'We never display unverified supplier inventory as live stock. If a variant is out of stock or its supplier verification check has expired, checkout for that specific variant is automatically disabled until manually verified.',
  },
  {
    q: 'How can I track my order from India to North America?',
    a: 'Visit the Track Your Order page with your order number and email, or sign in to your Customer Account to view our live 10-step timeline including Ahmedabad QC completion and your international courier tracking link.',
  },
];

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-14">
      <p className="text-xs tracking-[0.16em] uppercase text-[#722F37]">Client Care</p>
      <h1 className="mt-2 font-editorial text-4xl sm:text-5xl font-medium">Frequently Asked Questions</h1>
      <div className="mt-10 divide-y divide-[#E6DFD6] border-y border-[#E6DFD6]">
        {FAQS.map((item, idx) => (
          <div key={item.q} className="py-5">
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
              className="w-full flex items-center justify-between gap-4 text-left"
            >
              <span className="text-base font-medium text-[#1C1917]">{item.q}</span>
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${openIdx === idx ? 'rotate-180' : ''}`} />
            </button>
            {openIdx === idx && <p className="mt-3 text-sm leading-relaxed text-[#57534E]">{item.a}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PolicyPage({ type }: { type: 'shipping' | 'returns' | 'privacy' | 'terms' | 'size-guide' }) {
  const { settings } = useStore();
  const titles: Record<typeof type, string> = {
    shipping: 'International Shipping & Customs Policy',
    returns: 'Returns & Refunds Policy',
    privacy: 'Privacy Policy',
    terms: 'Terms & Conditions',
    'size-guide': 'International Size Guide',
  };

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-14 space-y-6 text-sm leading-relaxed text-[#292524]">
      <p className="text-xs tracking-[0.16em] uppercase text-[#722F37]">Living Desi Standards</p>
      <h1 className="font-editorial text-4xl sm:text-5xl font-medium text-[#1C1917]">{titles[type]}</h1>

      {type === 'shipping' && (
        <>
          <p>
            Living Desi fulfills all international orders through our dedicated inspection and export facility in{' '}
            <strong>{settings?.ahmedabadHubAddress || 'Ahmedabad, Gujarat, India'}</strong>. We currently deliver across
            the United States and Canada via configurable express couriers including DHL Express, FedEx International,
            UPS Worldwide, Aramex, and India Post EMS where active.
          </p>
          <h2 className="font-editorial text-2xl pt-4 text-[#1C1917]">Chargeable Weight Calculation</h2>
          <p>
            Every parcel is weighed and measured during Step 5 packing in Ahmedabad. Chargeable weight equals the higher
            of actual scale weight (kg) or volumetric weight calculated as <code>(Length cm × Width cm × Height cm) ÷ 5000</code>.
          </p>
          <h2 className="font-editorial text-2xl pt-4 text-[#1C1917]">Duties &amp; Taxes ({settings?.shippingPolicy || 'DDP'})</h2>
          <p>
            Shipping charges, import duties, and taxes are always itemized separately before Stripe payment. Under our
            current <strong>{settings?.shippingPolicy || 'DDP'}</strong> policy,{' '}
            {settings?.shippingPolicy === 'DAP'
              ? 'local customs duties and brokerage fees may be collected directly by the courier upon delivery.'
              : 'estimated USA and Canada import duties and taxes are settled upfront at checkout.'}
          </p>
        </>
      )}

      {type === 'returns' && (
        <>
          <p>
            Unworn, unwashed garments with all original Living Desi tags and artisanal packaging intact may be requested
            for return, size exchange, or store credit within <strong>14 calendar days</strong> of confirmed courier delivery.
          </p>
          <p>
            Initiate requests directly from your Customer Account under <em>Returns &amp; Refunds</em>. Refunds are
            processed back to your original Stripe payment method after inspection approval.
          </p>
        </>
      )}

      {type === 'privacy' && (
        <>
          <p>
            Living Desi collects only the contact, shipping, and order details necessary to fulfill and deliver your
            international orders. We never store raw credit card numbers—all payment card processing is handled
            exclusively by Stripe.
          </p>
          <p>
            Role-based access controls strictly separate customer records, Ahmedabad warehouse fulfillment manifests,
            and administrative financial reports.
          </p>
        </>
      )}

      {type === 'terms' && (
        <>
          <p>
            All orders placed on Living Desi are subject to live supplier availability verification. Orders are
            confirmed only upon verified Stripe payment webhook completion. Because handloom silks and artisanal
            embroideries are crafted by hand, subtle variations in weave texture are authentic hallmarks of handloom work.
          </p>
        </>
      )}

      {type === 'size-guide' && (
        <div className="space-y-6">
          <p>
            All Living Desi silhouettes are graded to contemporary international sizing while preserving traditional
            drape. If you fall between sizes, we recommend sizing up for structured silks and bandhgalas.
          </p>
          <div className="overflow-x-auto bg-white border border-[#E6DFD6] p-5">
            <h2 className="font-editorial text-2xl mb-3">Women&apos;s Measurements (Inches)</h2>
            <table className="w-full text-xs text-left tabular-nums">
              <thead>
                <tr className="border-b border-[#1C1917]">
                  <th className="py-2">Size</th><th className="py-2">US / CA</th><th className="py-2">Bust</th><th className="py-2">Waist</th><th className="py-2">Hip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE2]">
                <tr><td className="py-2 font-semibold">XS</td><td>2</td><td>32–33&quot;</td><td>25–26&quot;</td><td>35–36&quot;</td></tr>
                <tr><td className="py-2 font-semibold">S</td><td>4–6</td><td>34–35&quot;</td><td>27–28&quot;</td><td>37–38&quot;</td></tr>
                <tr><td className="py-2 font-semibold">M</td><td>8</td><td>36–37&quot;</td><td>29–30&quot;</td><td>39–40&quot;</td></tr>
                <tr><td className="py-2 font-semibold">L</td><td>10–12</td><td>38–40&quot;</td><td>31–33&quot;</td><td>41–43&quot;</td></tr>
                <tr><td className="py-2 font-semibold">XL</td><td>14</td><td>41–43&quot;</td><td>34–36&quot;</td><td>44–46&quot;</td></tr>
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto bg-white border border-[#E6DFD6] p-5">
            <h2 className="font-editorial text-2xl mb-3">Men&apos;s Measurements (Inches)</h2>
            <table className="w-full text-xs text-left tabular-nums">
              <thead>
                <tr className="border-b border-[#1C1917]">
                  <th className="py-2">Size</th><th className="py-2">Suit Size</th><th className="py-2">Chest</th><th className="py-2">Shoulder</th><th className="py-2">Waist</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE2]">
                <tr><td className="py-2 font-semibold">S</td><td>36–38</td><td>36–38&quot;</td><td>17.0&quot;</td><td>30–31&quot;</td></tr>
                <tr><td className="py-2 font-semibold">M</td><td>38–40</td><td>39–40&quot;</td><td>17.75&quot;</td><td>32–33&quot;</td></tr>
                <tr><td className="py-2 font-semibold">L</td><td>42</td><td>41–42&quot;</td><td>18.5&quot;</td><td>34–35&quot;</td></tr>
                <tr><td className="py-2 font-semibold">XL</td><td>44</td><td>43–44&quot;</td><td>19.25&quot;</td><td>36–38&quot;</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

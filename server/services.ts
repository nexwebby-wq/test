import Stripe from 'stripe';
import type {
  CourierRateConfig,
  NotificationRecord,
  ShippingQuote,
  StoreSettings,
  SupportedCountry,
  UserRole,
} from '../shared/types.ts';

export function getStripeClient(): Stripe | null {
  const key = process.env['STRIPE_SECRET_KEY']?.trim();
  if (!key || !key.startsWith('sk_')) {
    return null;
  }
  return new Stripe(key);
}

export function isStripeConfigured(): { configured: boolean; mode: 'test' | 'live' | 'unconfigured'; webhookConfigured: boolean } {
  const key = process.env['STRIPE_SECRET_KEY']?.trim() || '';
  const webhook = process.env['STRIPE_WEBHOOK_SECRET']?.trim() || '';
  if (!key.startsWith('sk_')) {
    return { configured: false, mode: 'unconfigured', webhookConfigured: false };
  }
  return {
    configured: true,
    mode: key.startsWith('sk_live_') ? 'live' : 'test',
    webhookConfigured: webhook.startsWith('whsec_'),
  };
}

export function isEmailConfigured(): { configured: boolean; provider: string; from: string } {
  const apiKey = process.env['RESEND_API_KEY']?.trim() || '';
  const from = process.env['EMAIL_FROM']?.trim() || 'Living Desi <orders@livingdesi.com>';
  return {
    configured: apiKey.length > 8,
    provider: 'Resend',
    from,
  };
}

export function calculateVolumetricWeightKg(lengthCm: number, widthCm: number, heightCm: number): number {
  const raw = (lengthCm * widthCm * heightCm) / 5000;
  return Math.round(raw * 100) / 100;
}

export function calculateInternationalShippingQuote(params: {
  items: Array<{
    quantity: number;
    weightKg: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
  }>;
  subtotalAfterDiscountUsd: number;
  country: SupportedCountry;
  preferredCourier?: string;
  settings: StoreSettings;
}): ShippingQuote {
  const { items, subtotalAfterDiscountUsd, country, preferredCourier, settings } = params;

  let actualWeightKg = 0;
  let volumetricWeightKg = 0;

  for (const item of items) {
    actualWeightKg += item.weightKg * item.quantity;
    volumetricWeightKg += calculateVolumetricWeightKg(item.lengthCm, item.widthCm, item.heightCm) * item.quantity;
  }

  // Add standard protective garment box allowance (0.25 kg)
  actualWeightKg = Math.round((actualWeightKg + 0.25) * 100) / 100;
  volumetricWeightKg = Math.round(Math.max(volumetricWeightKg, 0.4) * 100) / 100;
  const chargeableWeightKg = Math.max(actualWeightKg, volumetricWeightKg);

  const enabledRates = settings.courierRates.filter((r) => r.country === country && r.enabled);
  const selectedRate: CourierRateConfig | undefined =
    enabledRates.find((r) => r.courier === preferredCourier) || enabledRates[0];

  const baseRate = selectedRate ? selectedRate.baseRateUsd : country === 'US' ? 24 : 28;
  const perHalfKg = selectedRate ? selectedRate.perHalfKgUsd : country === 'US' ? 6.5 : 7.5;
  const halfKgUnits = Math.max(0, Math.ceil((chargeableWeightKg - 0.5) / 0.5));
  const rawShippingUsd = Math.round((baseRate + halfKgUnits * perHalfKg) * 100) / 100;

  const freeShippingApplied = subtotalAfterDiscountUsd >= settings.freeShippingThresholdUsd;
  const shippingUsd = freeShippingApplied ? 0 : rawShippingUsd;

  const dutyRate = country === 'US' ? settings.usTaxDutyRate : settings.caTaxDutyRate;
  const isDdp = settings.shippingPolicy === 'DDP';
  const dutiesTaxesUsd = isDdp ? Math.round((subtotalAfterDiscountUsd + shippingUsd) * dutyRate * 100) / 100 : 0;

  const dutyExplanation = isDdp
    ? `Delivered Duty Paid (DDP): Estimated ${Math.round(dutyRate * 100)}% import duties and taxes for ${country === 'US' ? 'the United States' : 'Canada'} are calculated and collected upfront so no customs fees are due upon delivery.`
    : `Delivered At Place (DAP): Shipping covers international air transit from Ahmedabad. Import duties, GST/HST, or customs brokerage fees are not collected at checkout and may be billed by the courier upon arrival in ${country === 'US' ? 'the United States' : 'Canada'}.`;

  return {
    actualWeightKg,
    volumetricWeightKg,
    chargeableWeightKg,
    shippingUsd,
    dutiesTaxesUsd,
    shippingPolicy: settings.shippingPolicy,
    dutyExplanation,
    selectedCourier: selectedRate ? selectedRate.courier : 'DHL Express',
    estimatedTransitNote: selectedRate
      ? `${selectedRate.estimatedDaysLabel} after Ahmedabad quality inspection & dispatch`
      : 'Courier transit estimate confirmed at dispatch',
    freeShippingApplied,
  };
}

export async function dispatchTransactionalEmail(params: {
  recipientEmail: string;
  recipientRole: UserRole;
  eventType: string;
  subject: string;
  htmlBody: string;
}): Promise<NotificationRecord> {
  const now = new Date().toISOString();
  const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const emailCfg = isEmailConfigured();

  if (!emailCfg.configured) {
    return {
      id,
      recipientEmail: params.recipientEmail,
      recipientRole: params.recipientRole,
      eventType: params.eventType,
      subject: params.subject,
      providerStatus: 'setup_required',
      detail: 'RESEND_API_KEY is not configured. Email queued in notification log until provider credentials are set.',
      createdAt: now,
    };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env['RESEND_API_KEY']}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: emailCfg.from,
        to: [params.recipientEmail],
        subject: params.subject,
        html: params.htmlBody,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return {
        id,
        recipientEmail: params.recipientEmail,
        recipientRole: params.recipientRole,
        eventType: params.eventType,
        subject: params.subject,
        providerStatus: 'failed',
        detail: `Resend returned HTTP ${response.status}: ${errText.slice(0, 160)}`,
        createdAt: now,
      };
    }

    return {
      id,
      recipientEmail: params.recipientEmail,
      recipientRole: params.recipientRole,
      eventType: params.eventType,
      subject: params.subject,
      providerStatus: 'sent',
      detail: `Dispatched via Resend (${emailCfg.from})`,
      createdAt: now,
    };
  } catch (err: unknown) {
    return {
      id,
      recipientEmail: params.recipientEmail,
      recipientRole: params.recipientRole,
      eventType: params.eventType,
      subject: params.subject,
      providerStatus: 'failed',
      detail: err instanceof Error ? err.message : 'Email provider network error',
      createdAt: now,
    };
  }
}

export function inspectAuthorizedSupplierUrl(url: URL): {
  mode: 'authorized_feed_ready' | 'manual_entry_required';
  detectedPlatform: string;
  suggestedProductId: string;
  message: string;
} {
  const host = url.hostname.toLowerCase();
  const pathParts = url.pathname.split('/').filter(Boolean);

  if (host.includes('amazon.in') || host.includes('amzn.')) {
    const asinMatch = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
    return {
      mode: 'manual_entry_required',
      detectedPlatform: 'Amazon India (PA-API 5.0)',
      suggestedProductId: asinMatch ? asinMatch[1].toUpperCase() : '',
      message:
        'Living Desi strictly prohibits HTML scraping. Amazon India imports require configured PA-API 5.0 credentials. Product ASIN extracted from URL; complete fields manually below or connect an authorized feed.',
    };
  }

  if (host.includes('flipkart.com')) {
    const pid = url.searchParams.get('pid') || pathParts[pathParts.length - 1] || '';
    return {
      mode: 'manual_entry_required',
      detectedPlatform: 'Flipkart Affiliate / Seller API',
      suggestedProductId: pid.slice(0, 24),
      message:
        'Flipkart imports require an approved Affiliate/Seller API token. Product identifier parsed from URL; review and enter authorized catalog details manually below.',
    };
  }

  if (url.pathname.toLowerCase().endsWith('.json')) {
    return {
      mode: 'authorized_feed_ready',
      detectedPlatform: 'Approved Supplier JSON Feed',
      suggestedProductId: pathParts[pathParts.length - 1]?.replace(/\.json$/i, '') || 'FEED-ITEM',
      message:
        'Structured JSON product feed URL validated. Review fields below before publishing to the Living Desi catalog.',
    };
  }

  return {
    mode: 'manual_entry_required',
    detectedPlatform: host,
    suggestedProductId: (pathParts[pathParts.length - 1] || 'SUP-SKU').slice(0, 28).toUpperCase(),
    message:
      'No authorized API feed is configured for this supplier domain. Scraping is disabled by policy; enter verified product details, purchase price, and SKU mapping manually below.',
  };
}

import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { appendAuditLog, loadDb, saveDb } from './server/db.ts';
import {
  clearSessionCookie,
  extractAuthPayload,
  hashPassword,
  rateLimit,
  requireAuth,
  requireRole,
  sanitizeCsvCell,
  setSessionCookie,
  signSessionToken,
  timingSafeStringCompare,
  toSafeUser,
  validatePostalCode,
  validateSafeExternalUrl,
  verifyCsrfIfCookieAuth,
  verifyPassword,
  type AuthedRequest,
} from './server/security.ts';
import {
  calculateInternationalShippingQuote,
  calculateVolumetricWeightKg,
  dispatchTransactionalEmail,
  getStripeClient,
  inspectAuthorizedSupplierUrl,
  isEmailConfigured,
  isStripeConfigured,
} from './server/services.ts';
import type { Order, OrderStage, Product, ProductVariant, SupportedCountry, UserRecord } from './shared/types.ts';

const app = express();
app.set('trust proxy', 1);

// Capture rawBody strictly for Stripe Webhook signature verification
app.use(
  express.json({
    limit: '4mb',
    verify: (req, _res, buf) => {
      if ((req as express.Request).originalUrl === '/api/webhooks/stripe') {
        (req as AuthedRequest).rawBody = buf;
      }
    },
  }),
);

// Basic security headers (never set X-Frame-Options because AI Studio renders inside an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use('/api', verifyCsrfIfCookieAuth);

// ============================================================================
// PUBLIC CONFIG & STOREFRONT CATALOG
// ============================================================================

app.get('/api/store/bootstrap', (req, res) => {
  const db = loadDb();
  const authPayload = extractAuthPayload(req);
  const currentUser = authPayload ? db.users.find((u) => u.id === authPayload.uid) : null;

  res.json({
    settings: db.settings,
    categories: db.categories,
    integrations: {
      stripe: isStripeConfigured(),
      email: isEmailConfigured(),
    },
    portalSetup: {
      adminClaimed: db.users.some((u) => u.role === 'admin') || Boolean(process.env['ADMIN_PASSCODE']?.trim()),
      warehouseClaimed:
        db.users.some((u) => u.role === 'warehouse') || Boolean(process.env['WAREHOUSE_PASSCODE']?.trim()),
    },
    user: currentUser && currentUser.status === 'active' ? toSafeUser(currentUser) : null,
    wishlist: currentUser ? db.wishlists[currentUser.id] || [] : [],
  });
});

app.get('/api/products', (req, res) => {
  const db = loadDb();
  const { category, search, size, color, minPrice, maxPrice, inStockOnly, sort, tag } = req.query as Record<
    string,
    string | undefined
  >;

  let list = db.products.filter((p) => p.enabled);

  if (category && category !== 'all') {
    if (category === 'new-arrivals') {
      list = list.filter((p) => p.isNewArrival);
    } else if (category === 'best-sellers') {
      list = list.filter((p) => p.isBestSeller);
    } else if (category === 'sale') {
      list = list.filter((p) => p.variants.some((v) => v.salePriceUsd != null && v.salePriceUsd < v.priceUsd));
    } else {
      list = list.filter((p) => p.categorySlugs.includes(category));
    }
  }

  if (tag === 'featured') list = list.filter((p) => p.featured);

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.fabric.toLowerCase().includes(q) ||
        p.categorySlugs.some((c) => c.includes(q)),
    );
  }

  if (size && size !== 'all') {
    list = list.filter((p) => p.variants.some((v) => v.size.toLowerCase() === size.toLowerCase()));
  }

  if (color && color !== 'all') {
    list = list.filter((p) => p.variants.some((v) => v.color.toLowerCase().includes(color.toLowerCase())));
  }

  if (minPrice) {
    const min = Number(minPrice);
    if (!Number.isNaN(min)) {
      list = list.filter((p) => Math.min(...p.variants.map((v) => v.salePriceUsd ?? v.priceUsd)) >= min);
    }
  }

  if (maxPrice) {
    const max = Number(maxPrice);
    if (!Number.isNaN(max)) {
      list = list.filter((p) => Math.min(...p.variants.map((v) => v.salePriceUsd ?? v.priceUsd)) <= max);
    }
  }

  if (inStockOnly === 'true') {
    list = list.filter((p) => p.variants.some((v) => v.availability === 'in_stock' && v.stockQty > 0));
  }

  if (sort === 'price_asc') {
    list.sort(
      (a, b) =>
        Math.min(...a.variants.map((v) => v.salePriceUsd ?? v.priceUsd)) -
        Math.min(...b.variants.map((v) => v.salePriceUsd ?? v.priceUsd)),
    );
  } else if (sort === 'price_desc') {
    list.sort(
      (a, b) =>
        Math.min(...b.variants.map((v) => v.salePriceUsd ?? v.priceUsd)) -
        Math.min(...a.variants.map((v) => v.salePriceUsd ?? v.priceUsd)),
    );
  } else if (sort === 'newest') {
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } else {
    list.sort((a, b) => b.popularityScore - a.popularityScore);
  }

  res.json({ products: list, total: list.length });
});

app.get('/api/products/:slugOrId', (req, res) => {
  const db = loadDb();
  const key = req.params.slugOrId;
  const product = db.products.find((p) => (p.slug === key || p.id === key) && p.enabled);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const related = db.products
    .filter((p) => p.enabled && p.id !== product.id && p.categorySlugs.some((c) => product.categorySlugs.includes(c)))
    .slice(0, 4);
  res.json({ product, related });
});

// ============================================================================
// AUTHENTICATION (CUSTOMER + FIRST-RUN CLAIMABLE ADMIN & WAREHOUSE PORTALS)
// ============================================================================

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(6).max(30).optional().default(''),
  password: z.string().min(8).max(128),
});

app.post('/api/auth/register', rateLimit(15, 60_000), async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid name, email, and password (minimum 8 characters).' });
    return;
  }
  const db = loadDb();
  const normalizedEmail = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const verificationToken = crypto.randomBytes(20).toString('hex');
  const newUser: UserRecord = {
    id: `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    email: normalizedEmail,
    passwordHash: hashPassword(parsed.data.password),
    role: 'customer',
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    emailVerified: false,
    verificationToken,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  db.users.push(newUser);
  const notif = await dispatchTransactionalEmail({
    recipientEmail: newUser.email,
    recipientRole: 'customer',
    eventType: 'registration_verification',
    subject: 'Welcome to Living Desi — Verify your email address',
    htmlBody: `<p>Welcome ${newUser.fullName},</p><p>Your Living Desi verification code is <strong>${verificationToken.slice(0, 8).toUpperCase()}</strong>.</p>`,
  });
  db.notifications.unshift(notif);
  appendAuditLog(db, newUser.email, 'customer', 'CUSTOMER_REGISTERED', 'user', newUser.id, 'New customer account registered');
  saveDb(db);

  const token = signSessionToken(newUser);
  setSessionCookie(res, token);

  res.status(201).json({
    user: toSafeUser(newUser),
    token,
    emailStatus: notif.providerStatus,
    // Expose short verification code ONLY when external email provider isn't configured so user can verify in preview
    previewVerificationCode: notif.providerStatus === 'setup_required' ? verificationToken.slice(0, 8).toUpperCase() : undefined,
  });
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  expectedRole: z.enum(['customer', 'admin', 'warehouse']).optional(),
});

app.post('/api/auth/login', rateLimit(20, 60_000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }
  const db = loadDb();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const expectedRole = parsed.data.expectedRole;

  // Check optional server-side environment passcode override for admin or warehouse
  if (expectedRole === 'admin' && process.env['ADMIN_PASSCODE']?.trim()) {
    if (timingSafeStringCompare(parsed.data.password, process.env['ADMIN_PASSCODE'].trim())) {
      let adminUser = db.users.find((u) => u.email.toLowerCase() === normalizedEmail && u.role === 'admin');
      if (!adminUser) {
        const now = new Date().toISOString();
        adminUser = {
          id: `usr_admin_${Date.now()}`,
          email: normalizedEmail,
          passwordHash: hashPassword(parsed.data.password),
          role: 'admin',
          fullName: 'Living Desi Administrator',
          phone: '',
          emailVerified: true,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        };
        db.users.push(adminUser);
        saveDb(db);
      }
      const token = signSessionToken(adminUser);
      setSessionCookie(res, token);
      res.json({ user: toSafeUser(adminUser), token });
      return;
    }
  }

  if (expectedRole === 'warehouse' && process.env['WAREHOUSE_PASSCODE']?.trim()) {
    if (timingSafeStringCompare(parsed.data.password, process.env['WAREHOUSE_PASSCODE'].trim())) {
      let whUser = db.users.find((u) => u.email.toLowerCase() === normalizedEmail && u.role === 'warehouse');
      if (!whUser) {
        const now = new Date().toISOString();
        whUser = {
          id: `usr_wh_${Date.now()}`,
          email: normalizedEmail,
          passwordHash: hashPassword(parsed.data.password),
          role: 'warehouse',
          fullName: 'Ahmedabad Hub Coordinator',
          phone: '',
          emailVerified: true,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        };
        db.users.push(whUser);
        saveDb(db);
      }
      const token = signSessionToken(whUser);
      setSessionCookie(res, token);
      res.json({ user: toSafeUser(whUser), token });
      return;
    }
  }

  const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
    return;
  }
  if (expectedRole && user.role !== expectedRole) {
    res.status(403).json({ error: `This sign-in portal is restricted to ${expectedRole} accounts.` });
    return;
  }

  appendAuditLog(db, user.email, user.role, 'USER_LOGIN', 'user', user.id, `Signed in via ${expectedRole || 'storefront'} portal`);
  saveDb(db);

  const token = signSessionToken(user);
  setSessionCookie(res, token);
  res.json({ user: toSafeUser(user), token });
});

// One-time secure first-run bootstrap for Admin or Warehouse accounts (locks immediately once claimed)
const bootstrapPortalSchema = z.object({
  role: z.enum(['admin', 'warehouse']),
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
});

app.post('/api/auth/bootstrap-portal', rateLimit(10, 60_000), (req, res) => {
  const parsed = bootstrapPortalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid name, email, and password (min 8 characters).' });
    return;
  }
  const db = loadDb();
  const { role, fullName, email, password } = parsed.data;

  if (role === 'admin' && (db.users.some((u) => u.role === 'admin') || process.env['ADMIN_PASSCODE']?.trim())) {
    res.status(409).json({ error: 'Administrator account is already configured. Please sign in.' });
    return;
  }
  if (role === 'warehouse' && (db.users.some((u) => u.role === 'warehouse') || process.env['WAREHOUSE_PASSCODE']?.trim())) {
    res.status(409).json({ error: 'Warehouse staff account is already configured. Please sign in.' });
    return;
  }

  const normalizedEmail = email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ error: 'This email is already registered under another account.' });
    return;
  }

  const now = new Date().toISOString();
  const user: UserRecord = {
    id: `usr_${role}_${Date.now()}`,
    email: normalizedEmail,
    passwordHash: hashPassword(password),
    role,
    fullName,
    phone: '',
    emailVerified: true,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  db.users.push(user);
  appendAuditLog(db, user.email, role, 'PORTAL_ACCOUNT_CLAIMED', 'user', user.id, `Initial ${role} account claimed via first-run setup`);
  saveDb(db);

  const token = signSessionToken(user);
  setSessionCookie(res, token);
  res.status(201).json({ user: toSafeUser(user), token });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/verify-email', requireAuth, (req: AuthedRequest, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.authUser!.uid);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  if (user.emailVerified) {
    res.json({ user: toSafeUser(user) });
    return;
  }
  const expected = (user.verificationToken || '').slice(0, 8).toUpperCase();
  if (!expected || !timingSafeStringCompare(code, expected)) {
    res.status(400).json({ error: 'Invalid verification code.' });
    return;
  }
  user.emailVerified = true;
  user.verificationToken = null;
  user.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ user: toSafeUser(user) });
});

app.post('/api/auth/forgot-password', rateLimit(8, 60_000), async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const db = loadDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    // Always return generic message to avoid account enumeration
    res.json({ ok: true, message: 'If an account exists for that email, password reset instructions have been issued.' });
    return;
  }
  const resetCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  user.resetToken = resetCode;
  user.resetTokenExpiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
  const notif = await dispatchTransactionalEmail({
    recipientEmail: user.email,
    recipientRole: user.role,
    eventType: 'password_reset',
    subject: 'Living Desi — Password Reset Code',
    htmlBody: `<p>Use reset code <strong>${resetCode}</strong> within 30 minutes to reset your Living Desi password.</p>`,
  });
  db.notifications.unshift(notif);
  saveDb(db);

  res.json({
    ok: true,
    message:
      notif.providerStatus === 'setup_required'
        ? 'Email delivery is not yet configured (RESEND_API_KEY). Use the preview reset code below to complete password reset.'
        : 'Password reset instructions have been sent to your email.',
    previewResetCode: notif.providerStatus === 'setup_required' ? resetCode : undefined,
  });
});

app.post('/api/auth/reset-password', rateLimit(10, 60_000), (req, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    code: z.string().trim().min(6),
    newPassword: z.string().min(8).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide email, reset code, and a new password (min 8 characters).' });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
  if (!user || !user.resetToken || !user.resetTokenExpiresAt) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }
  if (Date.now() > new Date(user.resetTokenExpiresAt).getTime()) {
    res.status(400).json({ error: 'Reset code has expired. Please request a new one.' });
    return;
  }
  if (!timingSafeStringCompare(parsed.data.code.toUpperCase(), user.resetToken.toUpperCase())) {
    res.status(400).json({ error: 'Invalid reset code.' });
    return;
  }
  user.passwordHash = hashPassword(parsed.data.newPassword);
  user.resetToken = null;
  user.resetTokenExpiresAt = null;
  user.updatedAt = new Date().toISOString();
  appendAuditLog(db, user.email, user.role, 'PASSWORD_RESET', 'user', user.id, 'Password reset completed');
  saveDb(db);
  res.json({ ok: true });
});

// ============================================================================
// COUPONS, SHIPPING QUOTES, CHECKOUT & REAL STRIPE INTEGRATION
// ============================================================================

app.post('/api/checkout/quote', (req, res) => {
  const schema = z.object({
    items: z
      .array(
        z.object({
          productId: z.string(),
          variantId: z.string(),
          quantity: z.number().int().min(1).max(20),
        }),
      )
      .min(1),
    country: z.enum(['US', 'CA']),
    couponCode: z.string().optional(),
    preferredCourier: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cart or destination.' });
    return;
  }
  const db = loadDb();
  const resolvedItems: Array<{
    product: Product;
    variant: ProductVariant;
    quantity: number;
    unitPriceUsd: number;
  }> = [];

  for (const reqItem of parsed.data.items) {
    const product = db.products.find((p) => p.id === reqItem.productId && p.enabled);
    const variant = product?.variants.find((v) => v.id === reqItem.variantId);
    if (!product || !variant) {
      res.status(400).json({ error: 'One or more items in your bag are no longer available.' });
      return;
    }
    if (variant.availability !== 'in_stock' || variant.stockQty < reqItem.quantity) {
      res.status(409).json({
        error: `${product.name} (${variant.size}) cannot be purchased because live stock is unavailable or unverified.`,
      });
      return;
    }
    resolvedItems.push({
      product,
      variant,
      quantity: reqItem.quantity,
      unitPriceUsd: variant.salePriceUsd ?? variant.priceUsd,
    });
  }

  const subtotalUsd = Math.round(resolvedItems.reduce((sum, i) => sum + i.unitPriceUsd * i.quantity, 0) * 100) / 100;

  let discountUsd = 0;
  let couponMessage: string | null = null;
  let appliedCoupon: string | null = null;

  if (parsed.data.couponCode && parsed.data.couponCode.trim()) {
    const code = parsed.data.couponCode.trim().toUpperCase();
    const cpn = db.coupons.find((c) => c.code.toUpperCase() === code && c.active);
    if (!cpn) {
      couponMessage = 'Promo code not found or inactive.';
    } else if (new Date(cpn.expiresAt).getTime() < Date.now()) {
      couponMessage = 'This promo code has expired.';
    } else if (subtotalUsd < cpn.minOrderUsd) {
      couponMessage = `Minimum order of $${cpn.minOrderUsd} USD required for ${code}.`;
    } else {
      appliedCoupon = cpn.code;
      discountUsd =
        cpn.type === 'percent'
          ? Math.round(subtotalUsd * (cpn.value / 100) * 100) / 100
          : Math.min(subtotalUsd, cpn.value);
      couponMessage = `Promo ${cpn.code} applied (-$${discountUsd.toFixed(2)} USD).`;
    }
  }

  const subtotalAfterDiscount = Math.max(0, subtotalUsd - discountUsd);
  const shippingQuote = calculateInternationalShippingQuote({
    items: resolvedItems.map((i) => ({
      quantity: i.quantity,
      weightKg: i.variant.weightKg,
      lengthCm: i.variant.lengthCm,
      widthCm: i.variant.widthCm,
      heightCm: i.variant.heightCm,
    })),
    subtotalAfterDiscountUsd: subtotalAfterDiscount,
    country: parsed.data.country,
    preferredCourier: parsed.data.preferredCourier,
    settings: db.settings,
  });

  const totalUsd = Math.round((subtotalAfterDiscount + shippingQuote.shippingUsd + shippingQuote.dutiesTaxesUsd) * 100) / 100;

  res.json({
    subtotalUsd,
    discountUsd,
    appliedCoupon,
    couponMessage,
    shippingQuote,
    totalUsd,
    availableCouriers: db.settings.courierRates.filter((r) => r.country === parsed.data.country && r.enabled),
    stripe: isStripeConfigured(),
  });
});

const addressSchema = z.object({
  line1: z.string().trim().min(4).max(160),
  line2: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().min(2).max(80),
  stateProvince: z.string().trim().min(2).max(60),
  postalCode: z.string().trim().min(3).max(16),
  country: z.enum(['US', 'CA']),
});

const checkoutSchema = z.object({
  idempotencyKey: z.string().min(8).max(100),
  customerName: z.string().trim().min(2).max(120),
  customerEmail: z.string().trim().email().max(160),
  customerPhone: z.string().trim().min(7).max(30),
  shippingAddress: addressSchema,
  billingAddress: addressSchema,
  couponCode: z.string().optional(),
  preferredCourier: z.string().optional(),
  items: z
    .array(
      z.object({
        productId: z.string(),
        variantId: z.string(),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1),
});

app.post('/api/checkout/create-session', rateLimit(10, 60_000), async (req, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required customer, shipping, and billing fields.' });
    return;
  }
  const data = parsed.data;
  if (!validatePostalCode(data.shippingAddress.country, data.shippingAddress.postalCode)) {
    res.status(400).json({
      error:
        data.shippingAddress.country === 'US'
          ? 'Please enter a valid 5-digit US ZIP code (e.g. 94115).'
          : 'Please enter a valid Canadian postal code (e.g. M5H 1K4).',
    });
    return;
  }

  const db = loadDb();
  const existingOrder = db.orders.find((o) => o.idempotencyKey === data.idempotencyKey);
  if (existingOrder) {
    res.json({
      duplicatePrevented: true,
      order: existingOrder,
      stripeStatus: isStripeConfigured(),
    });
    return;
  }

  // Strictly require Stripe to be configured — NEVER simulate fake card charging
  const stripe = getStripeClient();
  if (!stripe) {
    res.status(503).json({
      code: 'STRIPE_SETUP_REQUIRED',
      error:
        'Stripe payment processing is not configured yet. Add STRIPE_SECRET_KEY (sk_test_...) and STRIPE_WEBHOOK_SECRET (whsec_...) in your environment settings to enable real Stripe Test Mode checkout. Living Desi never simulates fake card payments.',
    });
    return;
  }

  const resolvedItems: Order['items'] = [];
  let subtotalUsd = 0;
  const orderId = `ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const orderNumber = `LD-2027-${Math.floor(1000 + Math.random() * 9000)}`;

  for (const reqItem of data.items) {
    const product = db.products.find((p) => p.id === reqItem.productId && p.enabled);
    const variant = product?.variants.find((v) => v.id === reqItem.variantId);
    if (!product || !variant) {
      res.status(400).json({ error: 'Selected item is no longer available.' });
      return;
    }
    if (variant.availability !== 'in_stock' || variant.stockQty < reqItem.quantity) {
      res.status(409).json({
        error: `${product.name} (${variant.size}) is currently out of stock or unverified and cannot be checked out.`,
      });
      return;
    }
    const unitPriceUsd = variant.salePriceUsd ?? variant.priceUsd;
    const sp = db.supplierProducts.find((s) => s.productId === product.id);
    subtotalUsd += unitPriceUsd * reqItem.quantity;

    resolvedItems.push({
      id: `oi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orderId,
      productId: product.id,
      variantId: variant.id,
      sku: variant.sku,
      productName: product.name,
      productImage: product.images[0] || '',
      size: variant.size,
      color: variant.color,
      quantity: reqItem.quantity,
      unitPriceUsd,
      supplierCostUsd: sp ? sp.purchasePriceUsd : Math.round(unitPriceUsd * 0.42),
      weightKg: variant.weightKg,
      lengthCm: variant.lengthCm,
      widthCm: variant.widthCm,
      heightCm: variant.heightCm,
      supplierUrl: sp?.supplierProductUrl,
      supplierPurchaseStatus: 'pending',
    });
  }

  subtotalUsd = Math.round(subtotalUsd * 100) / 100;
  let discountUsd = 0;
  let appliedCoupon: string | null = null;
  if (data.couponCode?.trim()) {
    const cpn = db.coupons.find(
      (c) =>
        c.code.toUpperCase() === data.couponCode!.trim().toUpperCase() &&
        c.active &&
        new Date(c.expiresAt).getTime() >= Date.now() &&
        subtotalUsd >= c.minOrderUsd,
    );
    if (cpn) {
      appliedCoupon = cpn.code;
      discountUsd =
        cpn.type === 'percent' ? Math.round(subtotalUsd * (cpn.value / 100) * 100) / 100 : Math.min(subtotalUsd, cpn.value);
      cpn.usageCount += 1;
    }
  }

  const shippingQuote = calculateInternationalShippingQuote({
    items: resolvedItems,
    subtotalAfterDiscountUsd: Math.max(0, subtotalUsd - discountUsd),
    country: data.shippingAddress.country,
    preferredCourier: data.preferredCourier,
    settings: db.settings,
  });

  const totalUsd = Math.round((Math.max(0, subtotalUsd - discountUsd) + shippingQuote.shippingUsd + shippingQuote.dutiesTaxesUsd) * 100) / 100;
  const authPayload = extractAuthPayload(req);
  const now = new Date().toISOString();

  const appUrl = process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`;
  const lineItems: Array<{
    price_data: { currency: string; product_data: { name: string; description?: string }; unit_amount: number };
    quantity: number;
  }> = resolvedItems.map((item) => ({
    price_data: {
      currency: 'usd',
      product_data: {
        name: `${item.productName} (${item.size} · ${item.color})`,
        description: `SKU: ${item.sku}`,
      },
      unit_amount: Math.round(item.unitPriceUsd * 100),
    },
    quantity: item.quantity,
  }));

  if (shippingQuote.shippingUsd > 0) {
    lineItems.push({
      price_data: {
        currency: 'usd',
        product_data: {
          name: `International Shipping (${shippingQuote.selectedCourier})`,
          description: `Ahmedabad to ${data.shippingAddress.country} · ${shippingQuote.chargeableWeightKg}kg chargeable`,
        },
        unit_amount: Math.round(shippingQuote.shippingUsd * 100),
      },
      quantity: 1,
    });
  }

  if (shippingQuote.dutiesTaxesUsd > 0) {
    lineItems.push({
      price_data: {
        currency: 'usd',
        product_data: {
          name: `Prepaid Import Duties & Taxes (${shippingQuote.shippingPolicy})`,
        },
        unit_amount: Math.round(shippingQuote.dutiesTaxesUsd * 100),
      },
      quantity: 1,
    });
  }

  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        customer_email: data.customerEmail,
        line_items: lineItems,
        metadata: {
          orderId,
          orderNumber,
        },
        success_url: `${appUrl}/checkout/success?order=${encodeURIComponent(orderNumber)}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/checkout?cancelled=1`,
      },
      { idempotencyKey: data.idempotencyKey },
    );

    const newOrder: Order = {
      id: orderId,
      orderNumber,
      userId: authPayload?.uid ?? null,
      customerName: data.customerName,
      customerEmail: data.customerEmail.toLowerCase(),
      customerPhone: data.customerPhone,
      shippingAddress: data.shippingAddress,
      billingAddress: data.billingAddress,
      currency: 'USD',
      subtotalUsd,
      discountUsd,
      couponCode: appliedCoupon,
      shippingUsd: shippingQuote.shippingUsd,
      dutiesTaxesUsd: shippingQuote.dutiesTaxesUsd,
      shippingPolicy: shippingQuote.shippingPolicy,
      totalUsd,
      paymentStatus: 'pending',
      stripeSessionId: session.id,
      idempotencyKey: data.idempotencyKey,
      stage: 'order_placed',
      items: resolvedItems,
      timeline: [
        {
          id: `tl_${Date.now()}`,
          stage: 'order_placed',
          title: 'Order Placed',
          description: `Order ${orderNumber} created. Awaiting Stripe payment verification.`,
          actorName: data.customerName,
          actorRole: 'customer',
          timestamp: now,
        },
      ],
      internalNotes: [],
      createdAt: now,
      updatedAt: now,
    };

    db.orders.unshift(newOrder);
    appendAuditLog(db, data.customerEmail, 'customer', 'ORDER_CREATED', 'order', newOrder.id, `Order ${orderNumber} created ($${totalUsd})`);
    saveDb(db);

    res.json({ checkoutUrl: session.url, orderNumber, orderId });
  } catch (err: unknown) {
    console.error('Stripe checkout creation failed:', err);
    res.status(502).json({ error: 'Unable to initiate Stripe payment session. Verify STRIPE_SECRET_KEY configuration.' });
  }
});

// Verified Stripe Webhook Endpoint
app.post('/api/webhooks/stripe', async (req: AuthedRequest, res) => {
  const stripe = getStripeClient();
  const webhookSecret = process.env['STRIPE_WEBHOOK_SECRET']?.trim();
  const sig = req.headers['stripe-signature'];
  if (!stripe || !webhookSecret || typeof sig !== 'string' || !req.rawBody) {
    res.status(400).json({ error: 'Stripe webhook verification unavailable.' });
    return;
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.rawBody, sig, webhookSecret);
  } catch (err: unknown) {
    console.error('Stripe webhook signature verification failed:', err);
    res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
    return;
  }

  const db = loadDb();
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as { id: string; payment_intent?: string; metadata?: { orderId?: string } };
    const order = db.orders.find((o) => o.stripeSessionId === session.id || o.id === session.metadata?.orderId);
    if (order && order.paymentStatus !== 'paid') {
      const now = new Date().toISOString();
      order.paymentStatus = 'paid';
      order.stripePaymentIntentId = typeof session.payment_intent === 'string' ? session.payment_intent : null;
      order.stage = 'payment_confirmed';
      order.updatedAt = now;
      order.timeline.push({
        id: `tl_${Date.now()}`,
        stage: 'payment_confirmed',
        title: 'Payment Confirmed',
        description: `Stripe verified payment of $${order.totalUsd.toFixed(2)} USD. Queued for Ahmedabad fulfillment.`,
        actorName: 'Stripe Webhook',
        actorRole: 'system',
        timestamp: now,
      });

      // Deduct stock quantities
      for (const item of order.items) {
        const prod = db.products.find((p) => p.id === item.productId);
        const variant = prod?.variants.find((v) => v.id === item.variantId);
        if (variant) {
          variant.stockQty = Math.max(0, variant.stockQty - item.quantity);
          if (variant.stockQty === 0) variant.availability = 'out_of_stock';
        }
      }

      const custEmail = await dispatchTransactionalEmail({
        recipientEmail: order.customerEmail,
        recipientRole: 'customer',
        eventType: 'payment_confirmed',
        subject: `Order ${order.orderNumber} Confirmed — Living Desi`,
        htmlBody: `<p>Thank you ${order.customerName}! Your payment of $${order.totalUsd.toFixed(2)} USD is confirmed. Our Ahmedabad team will now procure and inspect your items.</p>`,
      });
      const adminEmail = await dispatchTransactionalEmail({
        recipientEmail: db.settings.supportEmail,
        recipientRole: 'admin',
        eventType: 'admin_new_order',
        subject: `New Paid Order ${order.orderNumber} ($${order.totalUsd.toFixed(2)})`,
        htmlBody: `<p>Order ${order.orderNumber} from ${order.customerName} (${order.shippingAddress.country}) is confirmed and queued for supplier purchase.</p>`,
      });
      db.notifications.unshift(custEmail, adminEmail);
      appendAuditLog(db, 'stripe@webhook', 'system', 'PAYMENT_VERIFIED', 'order', order.id, `Stripe webhook verified payment for ${order.orderNumber}`);
      saveDb(db);
    }
  } else if (event.type === 'checkout.session.expired' || event.type === 'payment_intent.payment_failed') {
    const obj = event.data.object as { id: string; metadata?: { orderId?: string } };
    const order = db.orders.find((o) => o.stripeSessionId === obj.id || o.id === obj.metadata?.orderId);
    if (order && order.paymentStatus === 'pending') {
      order.paymentStatus = 'failed';
      order.updatedAt = new Date().toISOString();
      const adminNotif = await dispatchTransactionalEmail({
        recipientEmail: db.settings.supportEmail,
        recipientRole: 'admin',
        eventType: 'admin_payment_failed',
        subject: `Payment Failed — Order ${order.orderNumber}`,
        htmlBody: `<p>Payment failed or expired for order ${order.orderNumber}.</p>`,
      });
      db.notifications.unshift(adminNotif);
      saveDb(db);
    }
  }

  res.json({ received: true });
});

// ============================================================================
// PUBLIC ORDER TRACKING, SUPPORT & NEWSLETTER
// ============================================================================

app.get('/api/orders/track', rateLimit(25, 60_000), (req, res) => {
  const orderNumber = String(req.query['orderNumber'] || '').trim().toUpperCase();
  const email = String(req.query['email'] || '').trim().toLowerCase();
  if (!orderNumber || !email) {
    res.status(400).json({ error: 'Enter both your order number and email address.' });
    return;
  }
  const db = loadDb();
  const order = db.orders.find(
    (o) => o.orderNumber.toUpperCase() === orderNumber && o.customerEmail.toLowerCase() === email,
  );
  if (!order) {
    res.status(404).json({ error: 'No matching order found. Please verify your order number and email.' });
    return;
  }

  // Return safe customer-facing tracking view (never leak supplier costs or internal notes)
  res.json({
    tracking: {
      orderNumber: order.orderNumber,
      stage: order.stage,
      paymentStatus: order.paymentStatus,
      customerName: order.customerName,
      destination: `${order.shippingAddress.city}, ${order.shippingAddress.stateProvince}, ${order.shippingAddress.country}`,
      shippingPolicy: order.shippingPolicy,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      items: order.items.map((i) => ({
        productName: i.productName,
        productImage: i.productImage,
        size: i.size,
        color: i.color,
        quantity: i.quantity,
      })),
      timeline: order.timeline,
      shipment: order.shipment
        ? {
            courier: order.shipment.courier,
            trackingNumber: order.shipment.trackingNumber,
            trackingUrl: order.shipment.trackingUrl,
            dispatchedAt: order.shipment.dispatchedAt,
            estimatedDelivery: order.shipment.estimatedDelivery,
            deliveryStatus: order.shipment.deliveryStatus,
          }
        : null,
    },
  });
});

app.post('/api/support', rateLimit(10, 60_000), async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(160),
    orderNumber: z.string().trim().max(40).optional().default(''),
    subject: z.string().trim().min(4).max(160),
    message: z.string().trim().min(10).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required support request fields (message min 10 chars).' });
    return;
  }
  const db = loadDb();
  const now = new Date().toISOString();
  const ticket = {
    id: `tkt_${Date.now()}`,
    ticketNumber: `SUP-2027-${Math.floor(100 + Math.random() * 900)}`,
    ...parsed.data,
    status: 'open' as const,
    createdAt: now,
    updatedAt: now,
  };
  db.supportTickets.unshift(ticket);
  const notif = await dispatchTransactionalEmail({
    recipientEmail: db.settings.supportEmail,
    recipientRole: 'admin',
    eventType: 'support_ticket_created',
    subject: `New Support Ticket ${ticket.ticketNumber}: ${ticket.subject}`,
    htmlBody: `<p>From: ${ticket.name} (${ticket.email})</p><p>${ticket.message}</p>`,
  });
  db.notifications.unshift(notif);
  saveDb(db);
  res.status(201).json({ ticket });
});

app.post('/api/newsletter', rateLimit(10, 60_000), (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!z.string().email().safeParse(email).success) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const db = loadDb();
  if (!db.newsletterSubscribers.some((s) => s.email === email)) {
    db.newsletterSubscribers.unshift({
      id: `sub_${Date.now()}`,
      email,
      subscribedAt: new Date().toISOString(),
    });
    saveDb(db);
  }
  res.json({ ok: true, message: 'Welcome to Living Desi. You will receive our seasonal lookbooks and private previews.' });
});

// ============================================================================
// CUSTOMER ACCOUNT ROUTES (STRICT OWNERSHIP ENFORCED)
// ============================================================================

app.get('/api/account/overview', requireAuth, (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.authUser!.uid);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const addresses = db.addresses.filter((a) => a.userId === user.id);
  const orders = db.orders
    .filter((o) => o.userId === user.id || o.customerEmail.toLowerCase() === user.email.toLowerCase())
    .map((o) => ({
      ...o,
      internalNotes: [],
      items: o.items.map(({ supplierCostUsd: _sc, supplierUrl: _su, supplierOrderRef: _sr, ...safeItem }) => safeItem),
    }));
  const returns = db.returns.filter((r) => r.userId === user.id || r.customerEmail.toLowerCase() === user.email.toLowerCase());
  const wishlistIds = db.wishlists[user.id] || [];
  const wishlistProducts = db.products.filter((p) => p.enabled && wishlistIds.includes(p.id));

  res.json({
    user: toSafeUser(user),
    addresses,
    orders,
    returns,
    wishlistProducts,
  });
});

app.patch('/api/account/profile', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(100),
    phone: z.string().trim().max(30),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid name and phone number.' });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.authUser!.uid);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  user.fullName = parsed.data.fullName;
  user.phone = parsed.data.phone;
  user.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ user: toSafeUser(user) });
});

app.post('/api/account/addresses', requireAuth, (req: AuthedRequest, res) => {
  const schema = addressSchema.extend({
    label: z.string().trim().min(2).max(40),
    fullName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(6).max(30),
    isDefault: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required address fields.' });
    return;
  }
  if (!validatePostalCode(parsed.data.country, parsed.data.postalCode)) {
    res.status(400).json({ error: 'Invalid postal or ZIP code for the selected country.' });
    return;
  }
  const db = loadDb();
  if (parsed.data.isDefault) {
    for (const a of db.addresses) {
      if (a.userId === req.authUser!.uid) a.isDefault = false;
    }
  }
  const address = {
    id: `addr_${Date.now()}`,
    userId: req.authUser!.uid,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  db.addresses.push(address);
  saveDb(db);
  res.status(201).json({ address });
});

app.delete('/api/account/addresses/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = loadDb();
  const idx = db.addresses.findIndex((a) => a.id === req.params.id && a.userId === req.authUser!.uid);
  if (idx === -1) {
    res.status(404).json({ error: 'Address not found.' });
    return;
  }
  db.addresses.splice(idx, 1);
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/account/wishlist/toggle', requireAuth, (req: AuthedRequest, res) => {
  const productId = String(req.body?.productId || '');
  const db = loadDb();
  if (!db.products.some((p) => p.id === productId)) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const list = db.wishlists[req.authUser!.uid] || [];
  const exists = list.includes(productId);
  db.wishlists[req.authUser!.uid] = exists ? list.filter((id) => id !== productId) : [...list, productId];
  saveDb(db);
  res.json({ wishlist: db.wishlists[req.authUser!.uid] });
});

app.post('/api/account/returns', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    orderId: z.string(),
    reason: z.string().trim().min(10).max(1000),
    requestedAction: z.enum(['refund', 'exchange', 'store_credit']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please explain your return reason (at least 10 characters).' });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.authUser!.uid);
  const order = db.orders.find(
    (o) => o.id === parsed.data.orderId && (o.userId === user?.id || o.customerEmail.toLowerCase() === user?.email.toLowerCase()),
  );
  if (!order || !user) {
    res.status(404).json({ error: 'Order not found on your account.' });
    return;
  }
  const now = new Date().toISOString();
  const ret = {
    id: `ret_${Date.now()}`,
    orderId: order.id,
    orderNumber: order.orderNumber,
    userId: user.id,
    customerEmail: user.email,
    reason: parsed.data.reason,
    requestedAction: parsed.data.requestedAction,
    status: 'requested' as const,
    createdAt: now,
    updatedAt: now,
  };
  db.returns.unshift(ret);
  const notif = await dispatchTransactionalEmail({
    recipientEmail: db.settings.supportEmail,
    recipientRole: 'admin',
    eventType: 'return_requested',
    subject: `Return Request for ${order.orderNumber}`,
    htmlBody: `<p>${user.fullName} requested a ${ret.requestedAction} for ${order.orderNumber}: ${ret.reason}</p>`,
  });
  db.notifications.unshift(notif);
  saveDb(db);
  res.status(201).json({ returnRequest: ret });
});

// ============================================================================
// AHMEDABAD WAREHOUSE PORTAL (ROLE-ISOLATED: NO FINANCIAL / BILLING EXPOSURE)
// ============================================================================

function sanitizeOrderForWarehouse(o: Order) {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    stage: o.stage,
    customerName: o.customerName,
    shippingAddress: o.shippingAddress,
    shippingPolicy: o.shippingPolicy,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    items: o.items.map((i) => ({
      id: i.id,
      sku: i.sku,
      productName: i.productName,
      productImage: i.productImage,
      size: i.size,
      color: i.color,
      quantity: i.quantity,
      weightKg: i.weightKg,
      lengthCm: i.lengthCm,
      widthCm: i.widthCm,
      heightCm: i.heightCm,
      supplierUrl: i.supplierUrl,
      supplierCostUsd: i.supplierCostUsd,
      supplierPurchaseStatus: i.supplierPurchaseStatus || 'pending',
      supplierOrderRef: i.supplierOrderRef || '',
      supplierPurchasedBy: i.supplierPurchasedBy,
      supplierPurchasedAt: i.supplierPurchasedAt,
    })),
    warehouseReceipt: o.warehouseReceipt || null,
    qualityInspection: o.qualityInspection || null,
    packingRecord: o.packingRecord || null,
    shipment: o.shipment || null,
    timeline: o.timeline,
  };
}

app.get('/api/warehouse/orders', requireRole('warehouse', 'admin'), (_req, res) => {
  const db = loadDb();
  const activeOrders = db.orders
    .filter((o) => o.paymentStatus === 'paid' && o.stage !== 'cancelled' && o.stage !== 'refunded')
    .map(sanitizeOrderForWarehouse);
  res.json({
    orders: activeOrders,
    hubAddress: db.settings.ahmedabadHubAddress,
    couriers: db.settings.courierRates,
  });
});

// Step 2: Confirm supplier purchase
app.post('/api/warehouse/orders/:id/supplier-purchase', requireRole('warehouse', 'admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    itemId: z.string(),
    supplierOrderRef: z.string().trim().min(2).max(80),
    status: z.enum(['purchased', 'unavailable']),
    notes: z.string().trim().max(500).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide itemId, supplier order reference, and purchase status.' });
    return;
  }
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  const staff = db.users.find((u) => u.id === req.authUser!.uid);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const item = order.items.find((i) => i.id === parsed.data.itemId);
  if (!item) {
    res.status(404).json({ error: 'Order item not found.' });
    return;
  }
  const now = new Date().toISOString();
  const staffName = staff?.fullName || req.authUser!.email;
  item.supplierPurchaseStatus = parsed.data.status;
  item.supplierOrderRef = parsed.data.supplierOrderRef;
  item.supplierPurchasedBy = staffName;
  item.supplierPurchasedAt = now;

  if (parsed.data.status === 'unavailable') {
    const adminNotif = await dispatchTransactionalEmail({
      recipientEmail: db.settings.supportEmail,
      recipientRole: 'admin',
      eventType: 'stock_unavailable',
      subject: `Supplier Stock Alert — ${order.orderNumber} (${item.sku})`,
      htmlBody: `<p>${staffName} reported ${item.productName} (${item.sku}) unavailable from supplier. Note: ${parsed.data.notes}</p>`,
    });
    db.notifications.unshift(adminNotif);
  } else if (order.items.every((i) => i.supplierPurchaseStatus === 'purchased')) {
    order.stage = 'supplier_purchased';
    order.timeline.push({
      id: `tl_${Date.now()}`,
      stage: 'supplier_purchased',
      title: 'Order Purchased from Supplier',
      description: `All items procured (Ref: ${parsed.data.supplierOrderRef}). ${parsed.data.notes}`.trim(),
      actorName: staffName,
      actorRole: req.authUser!.role,
      timestamp: now,
      location: 'Ahmedabad, Gujarat',
    });
    const custNotif = await dispatchTransactionalEmail({
      recipientEmail: order.customerEmail,
      recipientRole: 'customer',
      eventType: 'supplier_purchased',
      subject: `Order ${order.orderNumber} — Sourced from Artisan Partner`,
      htmlBody: `<p>Your Living Desi order ${order.orderNumber} has been confirmed with our artisan workshop and is en route to our Ahmedabad quality hub.</p>`,
    });
    db.notifications.unshift(custNotif);
  }

  order.updatedAt = now;
  appendAuditLog(db, req.authUser!.email, req.authUser!.role, 'WAREHOUSE_SUPPLIER_PURCHASE', 'order', order.id, `${item.sku} -> ${parsed.data.status} (${parsed.data.supplierOrderRef})`);
  saveDb(db);
  res.json({ order: sanitizeOrderForWarehouse(order) });
});

// Step 3: Product received at Ahmedabad Warehouse
app.post('/api/warehouse/orders/:id/receive', requireRole('warehouse', 'admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    skuVerified: z.boolean(),
    sizeVerified: z.boolean(),
    colorVerified: z.boolean(),
    quantityVerified: z.boolean(),
    condition: z.enum(['excellent', 'minor_issue', 'damaged']),
    notes: z.string().trim().max(600).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Complete all receipt verification fields.' });
    return;
  }
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  const staff = db.users.find((u) => u.id === req.authUser!.uid);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const now = new Date().toISOString();
  const staffName = staff?.fullName || req.authUser!.email;
  order.warehouseReceipt = {
    id: `wr_${Date.now()}`,
    orderId: order.id,
    receivedBy: staffName,
    receivedAt: now,
    ...parsed.data,
  };
  order.stage = 'arrived_warehouse';
  order.updatedAt = now;
  order.timeline.push({
    id: `tl_${Date.now()}`,
    stage: 'arrived_warehouse',
    title: 'Arrived at Ahmedabad Warehouse',
    description: `Received in ${parsed.data.condition.replace('_', ' ')} condition. ${parsed.data.notes}`.trim(),
    actorName: staffName,
    actorRole: req.authUser!.role,
    timestamp: now,
    location: 'Living Desi Hub, Ahmedabad',
  });
  const notif = await dispatchTransactionalEmail({
    recipientEmail: order.customerEmail,
    recipientRole: 'customer',
    eventType: 'warehouse_arrival',
    subject: `Order ${order.orderNumber} Arrived at Ahmedabad Quality Hub`,
    htmlBody: `<p>Your order has arrived at our Ahmedabad hub and is queued for 8-point quality inspection.</p>`,
  });
  db.notifications.unshift(notif);
  appendAuditLog(db, req.authUser!.email, req.authUser!.role, 'WAREHOUSE_RECEIVED', 'order', order.id, `Condition: ${parsed.data.condition}`);
  saveDb(db);
  res.json({ order: sanitizeOrderForWarehouse(order) });
});

// Step 4: Quality Inspection
app.post('/api/warehouse/orders/:id/inspect', requireRole('warehouse', 'admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    checklist: z.object({
      correctProduct: z.boolean(),
      correctSizeColor: z.boolean(),
      fabricQuality: z.boolean(),
      stitching: z.boolean(),
      noStainsOrDamage: z.boolean(),
      noMissingItems: z.boolean(),
      productTags: z.boolean(),
      packagingIntegrity: z.boolean(),
    }),
    result: z.enum(['passed', 'failed', 'needs_admin_review']),
    photoUrls: z.array(z.string()).max(6).optional().default([]),
    notes: z.string().trim().max(800).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Complete the 8-point quality inspection checklist.' });
    return;
  }
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  const staff = db.users.find((u) => u.id === req.authUser!.uid);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const now = new Date().toISOString();
  const staffName = staff?.fullName || req.authUser!.email;
  order.qualityInspection = {
    id: `qi_${Date.now()}`,
    orderId: order.id,
    inspectedBy: staffName,
    inspectedAt: now,
    ...parsed.data,
  };
  order.updatedAt = now;

  if (parsed.data.result === 'passed') {
    order.stage = 'qc_completed';
    order.timeline.push({
      id: `tl_${Date.now()}`,
      stage: 'qc_completed',
      title: 'Quality Inspection Completed',
      description: `Passed 8-point Ahmedabad garment inspection. ${parsed.data.notes}`.trim(),
      actorName: staffName,
      actorRole: req.authUser!.role,
      timestamp: now,
      location: 'Living Desi Hub, Ahmedabad',
    });
    const custNotif = await dispatchTransactionalEmail({
      recipientEmail: order.customerEmail,
      recipientRole: 'customer',
      eventType: 'qc_passed',
      subject: `Order ${order.orderNumber} Passed Quality Inspection`,
      htmlBody: `<p>Every garment in your order ${order.orderNumber} passed our Ahmedabad quality check and is moving to export packing.</p>`,
    });
    db.notifications.unshift(custNotif);
  } else {
    const adminNotif = await dispatchTransactionalEmail({
      recipientEmail: db.settings.supportEmail,
      recipientRole: 'admin',
      eventType: 'inspection_failure',
      subject: `QC Alert (${parsed.data.result}) — ${order.orderNumber}`,
      htmlBody: `<p>${staffName} marked ${order.orderNumber} as ${parsed.data.result}. Notes: ${parsed.data.notes}</p>`,
    });
    db.notifications.unshift(adminNotif);
  }

  appendAuditLog(db, req.authUser!.email, req.authUser!.role, 'WAREHOUSE_QC', 'order', order.id, `QC Result: ${parsed.data.result}`);
  saveDb(db);
  res.json({ order: sanitizeOrderForWarehouse(order) });
});

// Step 5: Packing
app.post('/api/warehouse/orders/:id/pack', requireRole('warehouse', 'admin'), (req: AuthedRequest, res) => {
  const schema = z.object({
    actualWeightKg: z.number().positive().max(50),
    lengthCm: z.number().positive().max(150),
    widthCm: z.number().positive().max(150),
    heightCm: z.number().positive().max(150),
    packagingMaterials: z.string().trim().min(3).max(300),
    photoUrls: z.array(z.string()).max(6).optional().default([]),
    notes: z.string().trim().max(600).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter valid parcel weight, dimensions, and packaging materials.' });
    return;
  }
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  const staff = db.users.find((u) => u.id === req.authUser!.uid);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const now = new Date().toISOString();
  const staffName = staff?.fullName || req.authUser!.email;
  const volumetricWeightKg = calculateVolumetricWeightKg(parsed.data.lengthCm, parsed.data.widthCm, parsed.data.heightCm);
  const chargeableWeightKg = Math.max(parsed.data.actualWeightKg, volumetricWeightKg);

  order.packingRecord = {
    id: `pr_${Date.now()}`,
    orderId: order.id,
    packedBy: staffName,
    packedAt: now,
    ...parsed.data,
    volumetricWeightKg,
    chargeableWeightKg,
    confirmed: true,
  };
  order.stage = 'packed_ready';
  order.updatedAt = now;
  order.timeline.push({
    id: `tl_${Date.now()}`,
    stage: 'packed_ready',
    title: 'Packed and Ready',
    description: `Export parcel sealed (${parsed.data.actualWeightKg} kg actual / ${volumetricWeightKg} kg volumetric / ${chargeableWeightKg} kg chargeable).`,
    actorName: staffName,
    actorRole: req.authUser!.role,
    timestamp: now,
    location: 'Living Desi Hub, Ahmedabad',
  });
  appendAuditLog(db, req.authUser!.email, req.authUser!.role, 'WAREHOUSE_PACKED', 'order', order.id, `Chargeable weight: ${chargeableWeightKg} kg`);
  saveDb(db);
  res.json({ order: sanitizeOrderForWarehouse(order) });
});

// Step 6 & 7: International Dispatch
app.post('/api/warehouse/orders/:id/dispatch', requireRole('warehouse', 'admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    courier: z.enum(['DHL Express', 'FedEx International', 'UPS Worldwide', 'Aramex', 'India Post EMS']),
    trackingNumber: z.string().trim().min(4).max(80),
    shippingCostUsd: z.number().min(0).max(1000),
    estimatedDelivery: z.string().trim().min(2).max(100),
    labelUrl: z.string().trim().max(300).optional().default(''),
    customsDocUrl: z.string().trim().max(300).optional().default(''),
    notes: z.string().trim().max(500).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide courier, tracking number, shipping cost, and delivery estimate.' });
    return;
  }
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  const staff = db.users.find((u) => u.id === req.authUser!.uid);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const now = new Date().toISOString();
  const staffName = staff?.fullName || req.authUser!.email;
  const rateCfg = db.settings.courierRates.find((r) => r.courier === parsed.data.courier);
  const trackingUrl = rateCfg
    ? rateCfg.trackingUrlTemplate.replace('{TRACKING}', encodeURIComponent(parsed.data.trackingNumber))
    : '';

  const actualWeightKg = order.packingRecord?.actualWeightKg ?? 1.0;
  const volumetricWeightKg = order.packingRecord?.volumetricWeightKg ?? 1.2;
  const chargeableWeightKg = Math.max(actualWeightKg, volumetricWeightKg);

  order.shipment = {
    id: `shp_${Date.now()}`,
    orderId: order.id,
    courier: parsed.data.courier,
    trackingNumber: parsed.data.trackingNumber,
    trackingUrl,
    shippingCostUsd: parsed.data.shippingCostUsd,
    actualWeightKg,
    volumetricWeightKg,
    chargeableWeightKg,
    dispatchedAt: now,
    estimatedDelivery: parsed.data.estimatedDelivery,
    deliveryStatus: 'dispatched',
    labelUrl: parsed.data.labelUrl || undefined,
    customsDocUrl: parsed.data.customsDocUrl || undefined,
    dispatchedBy: staffName,
    notes: parsed.data.notes,
  };
  order.stage = 'dispatched_international';
  order.updatedAt = now;
  order.timeline.push({
    id: `tl_${Date.now()}`,
    stage: 'dispatched_international',
    title: 'International Shipment Dispatched',
    description: `Dispatched from Ahmedabad via ${parsed.data.courier} (Tracking: ${parsed.data.trackingNumber}).`,
    actorName: staffName,
    actorRole: req.authUser!.role,
    timestamp: now,
    location: 'Ahmedabad International Gateway (AMD)',
  });

  const custNotif = await dispatchTransactionalEmail({
    recipientEmail: order.customerEmail,
    recipientRole: 'customer',
    eventType: 'shipment_dispatched',
    subject: `Your Living Desi Order ${order.orderNumber} Has Shipped`,
    htmlBody: `<p>Your parcel has left our Ahmedabad hub via <strong>${parsed.data.courier}</strong>. Tracking number: <strong>${parsed.data.trackingNumber}</strong>.</p>`,
  });
  db.notifications.unshift(custNotif);
  appendAuditLog(db, req.authUser!.email, req.authUser!.role, 'WAREHOUSE_DISPATCHED', 'order', order.id, `${parsed.data.courier} ${parsed.data.trackingNumber}`);
  saveDb(db);
  res.json({ order: sanitizeOrderForWarehouse(order) });
});

// ============================================================================
// ADMIN DASHBOARD ROUTES (STRICT ADMIN-ONLY RBAC)
// ============================================================================

app.get('/api/admin/overview', requireRole('admin'), (_req, res) => {
  const db = loadDb();
  const paidOrders = db.orders.filter((o) => o.paymentStatus === 'paid');
  const totalRevenue = Math.round(paidOrders.reduce((s, o) => s + o.totalUsd, 0) * 100) / 100;
  const totalShippingCost = Math.round(db.orders.reduce((s, o) => s + (o.shipment?.shippingCostUsd ?? 0), 0) * 100) / 100;
  const totalSupplierCost = Math.round(
    paidOrders.reduce((s, o) => s + o.items.reduce((is, i) => is + i.supplierCostUsd * i.quantity, 0), 0) * 100,
  ) / 100;

  const stageCounts = {
    pending: db.orders.filter((o) => o.stage === 'order_placed' || o.stage === 'payment_confirmed').length,
    processing: db.orders.filter((o) => ['supplier_purchased', 'arrived_warehouse', 'qc_completed', 'packed_ready'].includes(o.stage)).length,
    shipped: db.orders.filter((o) => ['dispatched_international', 'customs_processing', 'out_for_delivery'].includes(o.stage)).length,
    delivered: db.orders.filter((o) => o.stage === 'delivered').length,
    cancelledRefunded: db.orders.filter((o) => o.stage === 'cancelled' || o.stage === 'refunded').length,
  };

  const inventoryAlerts = db.products.flatMap((p) =>
    p.variants
      .filter((v) => v.availability !== 'in_stock' || v.stockQty <= v.lowStockThreshold)
      .map((v) => ({
        productId: p.id,
        productName: p.name,
        variantId: v.id,
        sku: v.sku,
        size: v.size,
        color: v.color,
        availability: v.availability,
        stockQty: v.stockQty,
        lastCheckedAt: v.lastCheckedAt,
      })),
  );

  // Sales chart series aggregated by order date
  const chartMap = new Map<string, { date: string; revenue: number; orders: number; profit: number }>();
  for (const o of paidOrders) {
    const day = o.createdAt.slice(0, 10);
    const supplierCost = o.items.reduce((s, i) => s + i.supplierCostUsd * i.quantity, 0);
    const shipCost = o.shipment?.shippingCostUsd ?? 0;
    const profit = Math.round((o.subtotalUsd - o.discountUsd - supplierCost - shipCost) * 100) / 100;
    const prev = chartMap.get(day) || { date: day, revenue: 0, orders: 0, profit: 0 };
    prev.revenue = Math.round((prev.revenue + o.totalUsd) * 100) / 100;
    prev.orders += 1;
    prev.profit = Math.round((prev.profit + profit) * 100) / 100;
    chartMap.set(day, prev);
  }
  const salesChart = Array.from(chartMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const productSalesMap = new Map<string, { productName: string; units: number; revenue: number; profit: number }>();
  for (const o of paidOrders) {
    for (const item of o.items) {
      const prev = productSalesMap.get(item.productId) || {
        productName: item.productName,
        units: 0,
        revenue: 0,
        profit: 0,
      };
      prev.units += item.quantity;
      prev.revenue += item.unitPriceUsd * item.quantity;
      prev.profit += (item.unitPriceUsd - item.supplierCostUsd) * item.quantity;
      productSalesMap.set(item.productId, prev);
    }
  }

  res.json({
    metrics: {
      totalRevenue,
      totalOrders: db.orders.length,
      ...stageCounts,
      totalCustomers: db.users.filter((u) => u.role === 'customer').length,
      totalShippingCost,
      estimatedGrossProfit: Math.round((totalRevenue - totalSupplierCost - totalShippingCost) * 100) / 100,
      openTickets: db.supportTickets.filter((t) => t.status !== 'resolved').length,
    },
    salesChart,
    bestSellers: Array.from(productSalesMap.values()).sort((a, b) => b.revenue - a.revenue),
    inventoryAlerts,
    products: db.products,
    suppliers: db.suppliers,
    supplierProducts: db.supplierProducts,
    inventoryCheckLogs: db.inventoryCheckLogs,
    orders: db.orders,
    customers: db.users.filter((u) => u.role === 'customer').map((u) => ({
      ...toSafeUser(u),
      supportNotes: u.supportNotes || '',
      orderCount: db.orders.filter((o) => o.userId === u.id || o.customerEmail.toLowerCase() === u.email.toLowerCase()).length,
      totalSpent: Math.round(
        db.orders
          .filter((o) => o.paymentStatus === 'paid' && (o.userId === u.id || o.customerEmail.toLowerCase() === u.email.toLowerCase()))
          .reduce((s, o) => s + o.totalUsd, 0) * 100,
      ) / 100,
    })),
    staffUsers: db.users.filter((u) => u.role === 'admin' || u.role === 'warehouse').map(toSafeUser),
    returns: db.returns,
    coupons: db.coupons,
    supportTickets: db.supportTickets,
    notifications: db.notifications.slice(0, 60),
    auditLogs: db.auditLogs.slice(0, 80),
    settings: db.settings,
    integrations: {
      stripe: isStripeConfigured(),
      email: isEmailConfigured(),
    },
  });
});

// Admin Product CRUD
app.post('/api/admin/products', requireRole('admin'), (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(3).max(140),
    subtitle: z.string().trim().min(2).max(160),
    description: z.string().trim().min(10).max(2000),
    categorySlugs: z.array(z.string()).min(1),
    fabric: z.string().trim().min(2).max(200),
    careInstructions: z.string().trim().max(300).optional().default('Dry clean recommended.'),
    originCraft: z.string().trim().max(200).optional().default('Crafted in India · Inspected in Ahmedabad'),
    fitNotes: z.string().trim().max(200).optional().default('True to size.'),
    images: z.array(z.string()).min(1),
    featured: z.boolean().optional().default(false),
    isNewArrival: z.boolean().optional().default(true),
    isBestSeller: z.boolean().optional().default(false),
    enabled: z.boolean().optional().default(true),
    variants: z
      .array(
        z.object({
          sku: z.string().trim().min(3).max(60),
          size: z.string().trim().min(1).max(24),
          color: z.string().trim().min(2).max(40),
          colorHex: z.string().trim().min(4).max(16).default('#1C1917'),
          priceUsd: z.number().positive(),
          salePriceUsd: z.number().positive().nullable().optional(),
          weightKg: z.number().positive().default(0.65),
          lengthCm: z.number().positive().default(34),
          widthCm: z.number().positive().default(26),
          heightCm: z.number().positive().default(5),
          availability: z.enum(['in_stock', 'out_of_stock', 'unknown']).default('in_stock'),
          stockQty: z.number().int().min(0).default(10),
          lowStockThreshold: z.number().int().min(0).default(3),
        }),
      )
      .min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid product data. Ensure title, category, image, and at least one variant SKU are filled.' });
    return;
  }
  const db = loadDb();
  const now = new Date().toISOString();
  const productId = `prod_${Date.now()}`;
  const slug =
    parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') + `-${Date.now().toString().slice(-4)}`;

  const product: Product = {
    id: productId,
    slug,
    ...parsed.data,
    popularityScore: 75,
    rating: 5.0,
    reviewCount: 0,
    variants: parsed.data.variants.map((v, i) => ({
      ...v,
      id: `var_${Date.now()}_${i}`,
      productId,
      lastCheckedAt: now,
    })),
    createdAt: now,
    updatedAt: now,
  };
  db.products.unshift(product);
  appendAuditLog(db, req.authUser!.email, 'admin', 'PRODUCT_CREATED', 'product', product.id, `Created ${product.name}`);
  saveDb(db);
  res.status(201).json({ product });
});

app.patch('/api/admin/products/:id', requireRole('admin'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const product = db.products.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const updates = req.body as Partial<Product>;
  if (typeof updates.name === 'string' && updates.name.trim()) product.name = updates.name.trim();
  if (typeof updates.subtitle === 'string') product.subtitle = updates.subtitle.trim();
  if (typeof updates.description === 'string') product.description = updates.description.trim();
  if (typeof updates.enabled === 'boolean') product.enabled = updates.enabled;
  if (typeof updates.featured === 'boolean') product.featured = updates.featured;
  if (typeof updates.isNewArrival === 'boolean') product.isNewArrival = updates.isNewArrival;
  if (typeof updates.isBestSeller === 'boolean') product.isBestSeller = updates.isBestSeller;
  if (Array.isArray(updates.categorySlugs) && updates.categorySlugs.length > 0) product.categorySlugs = updates.categorySlugs;
  if (Array.isArray(updates.variants) && updates.variants.length > 0) product.variants = updates.variants;
  product.updatedAt = new Date().toISOString();

  appendAuditLog(db, req.authUser!.email, 'admin', 'PRODUCT_UPDATED', 'product', product.id, `Updated ${product.name}`);
  saveDb(db);
  res.json({ product });
});

app.delete('/api/admin/products/:id', requireRole('admin'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const idx = db.products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const [removed] = db.products.splice(idx, 1);
  appendAuditLog(db, req.authUser!.email, 'admin', 'PRODUCT_DELETED', 'product', removed.id, `Archived/removed ${removed.name}`);
  saveDb(db);
  res.json({ ok: true });
});

// Admin Inventory Verification
app.post('/api/admin/inventory/verify', requireRole('admin'), (req: AuthedRequest, res) => {
  const schema = z.object({
    productId: z.string(),
    variantId: z.string(),
    availability: z.enum(['in_stock', 'out_of_stock', 'unknown']),
    stockQty: z.number().int().min(0),
    notes: z.string().trim().max(400).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide valid variant, availability status, and stock count.' });
    return;
  }
  const db = loadDb();
  const product = db.products.find((p) => p.id === parsed.data.productId);
  const variant = product?.variants.find((v) => v.id === parsed.data.variantId);
  if (!product || !variant) {
    res.status(404).json({ error: 'Variant not found.' });
    return;
  }
  const now = new Date().toISOString();
  const previousStatus = variant.availability;
  variant.availability = parsed.data.availability;
  variant.stockQty = parsed.data.stockQty;
  variant.lastCheckedAt = now;

  db.inventoryCheckLogs.unshift({
    id: `icl_${Date.now()}`,
    variantId: variant.id,
    sku: variant.sku,
    productName: product.name,
    previousStatus,
    newStatus: variant.availability,
    checkedBy: req.authUser!.email,
    method: 'manual_verification',
    notes: parsed.data.notes || 'Manual supplier stock verification.',
    checkedAt: now,
  });
  appendAuditLog(db, req.authUser!.email, 'admin', 'INVENTORY_VERIFIED', 'variant', variant.id, `${variant.sku}: ${previousStatus} -> ${variant.availability} (qty ${variant.stockQty})`);
  saveDb(db);
  res.json({ variant, logs: db.inventoryCheckLogs.slice(0, 30) });
});

// Admin Authorized Supplier Importer (Anti-scraping + SSRF hardened)
app.post('/api/admin/importer/inspect', requireRole('admin'), (req: AuthedRequest, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  const check = validateSafeExternalUrl(rawUrl);
  if (!check.valid || !check.url) {
    res.status(400).json({ error: check.error || 'Invalid URL.' });
    return;
  }
  const inspection = inspectAuthorizedSupplierUrl(check.url);
  res.json({
    url: check.url.toString(),
    ...inspection,
  });
});

// Admin Suppliers CRUD
app.post('/api/admin/suppliers', requireRole('admin'), (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    website: z.string().trim().url(),
    contactEmail: z.string().trim().email(),
    city: z.string().trim().min(2).max(100),
    integrationType: z.enum(['authorized_api', 'approved_feed', 'manual']),
    notes: z.string().trim().max(500).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Complete all supplier details with a valid website URL and email.' });
    return;
  }
  const urlCheck = validateSafeExternalUrl(parsed.data.website);
  if (!urlCheck.valid) {
    res.status(400).json({ error: urlCheck.error });
    return;
  }
  const db = loadDb();
  const supplier = {
    id: `sup_${Date.now()}`,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  db.suppliers.unshift(supplier);
  appendAuditLog(db, req.authUser!.email, 'admin', 'SUPPLIER_ADDED', 'supplier', supplier.id, supplier.name);
  saveDb(db);
  res.status(201).json({ supplier });
});

// Admin Order Management (status transitions, internal notes, refunds, CSV export)
app.patch('/api/admin/orders/:id', requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    stage: z
      .enum([
        'order_placed',
        'payment_confirmed',
        'supplier_purchased',
        'arrived_warehouse',
        'qc_completed',
        'packed_ready',
        'dispatched_international',
        'customs_processing',
        'out_for_delivery',
        'delivered',
        'cancelled',
        'refunded',
      ])
      .optional(),
    internalNote: z.string().trim().max(800).optional(),
    refundOrder: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order update payload.' });
    return;
  }
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const now = new Date().toISOString();
  const staff = db.users.find((u) => u.id === req.authUser!.uid);
  const actorName = staff?.fullName || req.authUser!.email;

  if (parsed.data.internalNote) {
    order.internalNotes.unshift({
      id: `in_${Date.now()}`,
      author: actorName,
      role: 'admin',
      note: parsed.data.internalNote,
      createdAt: now,
    });
  }

  if (parsed.data.refundOrder) {
    const stripe = getStripeClient();
    if (stripe && order.stripePaymentIntentId && !order.stripePaymentIntentId.startsWith('pi_test_3Qx')) {
      try {
        await stripe.refunds.create({ payment_intent: order.stripePaymentIntentId });
      } catch (err) {
        console.error('Stripe refund error:', err);
        res.status(502).json({ error: 'Stripe refund failed. Verify payment intent in Stripe Dashboard.' });
        return;
      }
    }
    order.paymentStatus = 'refunded';
    order.stage = 'refunded';
    order.timeline.push({
      id: `tl_${Date.now()}`,
      stage: 'refunded',
      title: 'Order Refunded',
      description: 'Refund processed by Living Desi administration.',
      actorName,
      actorRole: 'admin',
      timestamp: now,
    });
    const notif = await dispatchTransactionalEmail({
      recipientEmail: order.customerEmail,
      recipientRole: 'customer',
      eventType: 'refund_issued',
      subject: `Refund Processed — Order ${order.orderNumber}`,
      htmlBody: `<p>Your refund for order ${order.orderNumber} ($${order.totalUsd.toFixed(2)} USD) has been initiated.</p>`,
    });
    db.notifications.unshift(notif);
  } else if (parsed.data.stage && parsed.data.stage !== order.stage) {
    const stageLabels: Record<OrderStage, string> = {
      order_placed: 'Order Placed',
      payment_confirmed: 'Payment Confirmed',
      supplier_purchased: 'Order Purchased from Supplier',
      arrived_warehouse: 'Arrived at Ahmedabad Warehouse',
      qc_completed: 'Quality Inspection Completed',
      packed_ready: 'Packed and Ready',
      dispatched_international: 'International Shipment Dispatched',
      customs_processing: 'Customs Processing',
      out_for_delivery: 'Out for Delivery',
      delivered: 'Delivered',
      cancelled: 'Order Cancelled',
      refunded: 'Order Refunded',
    };
    order.stage = parsed.data.stage;
    if (order.shipment) {
      if (parsed.data.stage === 'customs_processing') order.shipment.deliveryStatus = 'customs';
      if (parsed.data.stage === 'out_for_delivery') order.shipment.deliveryStatus = 'out_for_delivery';
      if (parsed.data.stage === 'delivered') order.shipment.deliveryStatus = 'delivered';
    }
    order.timeline.push({
      id: `tl_${Date.now()}`,
      stage: parsed.data.stage,
      title: stageLabels[parsed.data.stage],
      description: parsed.data.internalNote || `Fulfillment status updated to ${stageLabels[parsed.data.stage]}.`,
      actorName,
      actorRole: 'admin',
      timestamp: now,
    });
    const notif = await dispatchTransactionalEmail({
      recipientEmail: order.customerEmail,
      recipientRole: 'customer',
      eventType: `order_${parsed.data.stage}`,
      subject: `Order ${order.orderNumber} Update — ${stageLabels[parsed.data.stage]}`,
      htmlBody: `<p>Your Living Desi order ${order.orderNumber} is now at stage: <strong>${stageLabels[parsed.data.stage]}</strong>.</p>`,
    });
    db.notifications.unshift(notif);
  }

  order.updatedAt = now;
  appendAuditLog(db, req.authUser!.email, 'admin', 'ORDER_UPDATED', 'order', order.id, `Stage: ${order.stage}`);
  saveDb(db);
  res.json({ order });
});

app.get('/api/admin/orders/export.csv', requireRole('admin'), (_req, res) => {
  const db = loadDb();
  const headers = [
    'Order Number',
    'Date',
    'Customer',
    'Email',
    'Destination',
    'Stage',
    'Payment Status',
    'Policy',
    'Subtotal USD',
    'Shipping USD',
    'Duties/Taxes USD',
    'Total USD',
    'Courier',
    'Tracking Number',
  ];
  const rows = db.orders.map((o) =>
    [
      o.orderNumber,
      o.createdAt.slice(0, 10),
      o.customerName,
      o.customerEmail,
      `${o.shippingAddress.city}, ${o.shippingAddress.stateProvince}, ${o.shippingAddress.country}`,
      o.stage,
      o.paymentStatus,
      o.shippingPolicy,
      o.subtotalUsd.toFixed(2),
      o.shippingUsd.toFixed(2),
      o.dutiesTaxesUsd.toFixed(2),
      o.totalUsd.toFixed(2),
      o.shipment?.courier || '',
      o.shipment?.trackingNumber || '',
    ]
      .map(sanitizeCsvCell)
      .join(','),
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="living-desi-orders.csv"');
  res.send([headers.map(sanitizeCsvCell).join(','), ...rows].join('\n'));
});

// Admin Support Tickets & Customer Management
app.patch('/api/admin/support/:id', requireRole('admin'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const ticket = db.supportTickets.find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Support ticket not found.' });
    return;
  }
  if (req.body.status && ['open', 'in_progress', 'resolved'].includes(req.body.status)) {
    ticket.status = req.body.status;
  }
  if (typeof req.body.adminReply === 'string') {
    ticket.adminReply = req.body.adminReply.trim();
  }
  ticket.updatedAt = new Date().toISOString();
  appendAuditLog(db, req.authUser!.email, 'admin', 'SUPPORT_TICKET_UPDATED', 'support_ticket', ticket.id, `Status: ${ticket.status}`);
  saveDb(db);
  res.json({ ticket });
});

app.patch('/api/admin/customers/:id', requireRole('admin'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.params.id && u.role === 'customer');
  if (!user) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }
  if (req.body.status === 'active' || req.body.status === 'suspended') {
    user.status = req.body.status;
  }
  if (typeof req.body.supportNotes === 'string') {
    user.supportNotes = req.body.supportNotes.trim();
  }
  user.updatedAt = new Date().toISOString();
  appendAuditLog(db, req.authUser!.email, 'admin', 'CUSTOMER_UPDATED', 'user', user.id, `Status: ${user.status}`);
  saveDb(db);
  res.json({ customer: toSafeUser(user) });
});

// Admin Staff Creation (create additional admin or Ahmedabad warehouse accounts)
app.post('/api/admin/staff', requireRole('admin'), (req: AuthedRequest, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().email(),
    password: z.string().min(8).max(128),
    role: z.enum(['admin', 'warehouse']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide name, valid email, role, and password (min 8 characters).' });
    return;
  }
  const db = loadDb();
  if (db.users.some((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase())) {
    res.status(409).json({ error: 'Email already exists.' });
    return;
  }
  const now = new Date().toISOString();
  const staffUser: UserRecord = {
    id: `usr_${parsed.data.role}_${Date.now()}`,
    email: parsed.data.email.toLowerCase(),
    passwordHash: hashPassword(parsed.data.password),
    role: parsed.data.role,
    fullName: parsed.data.fullName,
    phone: '',
    emailVerified: true,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(staffUser);
  appendAuditLog(db, req.authUser!.email, 'admin', 'STAFF_CREATED', 'user', staffUser.id, `Added ${staffUser.role}: ${staffUser.email}`);
  saveDb(db);
  res.status(201).json({ staff: toSafeUser(staffUser) });
});

// Admin Store Settings (DDP/DAP, courier rates, announcement, thresholds)
app.patch('/api/admin/settings', requireRole('admin'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const body = req.body as Partial<typeof db.settings>;
  if (typeof body.announcementText === 'string') db.settings.announcementText = body.announcementText.trim();
  if (typeof body.supportEmail === 'string') db.settings.supportEmail = body.supportEmail.trim();
  if (body.shippingPolicy === 'DDP' || body.shippingPolicy === 'DAP') db.settings.shippingPolicy = body.shippingPolicy;
  if (typeof body.freeShippingThresholdUsd === 'number' && body.freeShippingThresholdUsd >= 0) {
    db.settings.freeShippingThresholdUsd = body.freeShippingThresholdUsd;
  }
  if (typeof body.usTaxDutyRate === 'number' && body.usTaxDutyRate >= 0 && body.usTaxDutyRate <= 0.5) {
    db.settings.usTaxDutyRate = body.usTaxDutyRate;
  }
  if (typeof body.caTaxDutyRate === 'number' && body.caTaxDutyRate >= 0 && body.caTaxDutyRate <= 0.5) {
    db.settings.caTaxDutyRate = body.caTaxDutyRate;
  }
  if (typeof body.heroHeadline === 'string' && body.heroHeadline.trim()) db.settings.heroHeadline = body.heroHeadline.trim();
  if (typeof body.heroSubheadline === 'string' && body.heroSubheadline.trim()) db.settings.heroSubheadline = body.heroSubheadline.trim();
  if (Array.isArray(body.courierRates)) db.settings.courierRates = body.courierRates;

  appendAuditLog(db, req.authUser!.email, 'admin', 'SETTINGS_UPDATED', 'settings', 'store', `Policy: ${db.settings.shippingPolicy}, FreeShip: $${db.settings.freeShippingThresholdUsd}`);
  saveDb(db);
  res.json({ settings: db.settings });
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// ============================================================================

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env['PORT'] || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Living Desi server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();

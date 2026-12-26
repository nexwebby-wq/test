-- Living Desi International Fashion Ecommerce Platform
-- Migration 001: Complete Relational PostgreSQL / Supabase Schema (26 Core Tables)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Core Users (links to Supabase auth.users via id)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('customer', 'admin', 'warehouse')) DEFAULT 'customer',
  status TEXT NOT NULL CHECK (status IN ('active', 'suspended')) DEFAULT 'active',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Customer Profiles
CREATE TABLE IF NOT EXISTS public.customer_profiles (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  preferred_currency TEXT NOT NULL DEFAULT 'USD' CHECK (preferred_currency IN ('USD', 'CAD')),
  support_notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Addresses
CREATE TABLE IF NOT EXISTS public.addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  line1 TEXT NOT NULL,
  line2 TEXT,
  city TEXT NOT NULL,
  state_province TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL CHECK (country IN ('US', 'CA')),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Admin Users
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '["catalog","orders","inventory","settings","reports"]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Ahmedabad Warehouse Staff
CREATE TABLE IF NOT EXISTS public.warehouse_staff (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  hub_location TEXT NOT NULL DEFAULT 'Ahmedabad, Gujarat, India',
  shift_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 7. Products
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  subtitle TEXT,
  description TEXT NOT NULL,
  category_slugs TEXT[] NOT NULL DEFAULT '{}',
  fabric TEXT,
  care_instructions TEXT,
  origin_craft TEXT,
  fit_notes TEXT,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_new_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  is_best_seller BOOLEAN NOT NULL DEFAULT FALSE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  popularity_score INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Product Variants
CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE,
  size TEXT NOT NULL,
  color TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#1C1917',
  price_usd NUMERIC(10, 2) NOT NULL CHECK (price_usd >= 0),
  sale_price_usd NUMERIC(10, 2) CHECK (sale_price_usd IS NULL OR sale_price_usd >= 0),
  weight_kg NUMERIC(6, 3) NOT NULL DEFAULT 0.650,
  length_cm NUMERIC(6, 2) NOT NULL DEFAULT 34.0,
  width_cm NUMERIC(6, 2) NOT NULL DEFAULT 26.0,
  height_cm NUMERIC(6, 2) NOT NULL DEFAULT 5.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Suppliers
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  website TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  city TEXT NOT NULL,
  integration_type TEXT NOT NULL CHECK (integration_type IN ('authorized_api', 'approved_feed', 'manual')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Supplier Products
CREATE TABLE IF NOT EXISTS public.supplier_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  supplier_product_url TEXT NOT NULL,
  supplier_product_id TEXT NOT NULL,
  purchase_price_inr NUMERIC(10, 2) NOT NULL,
  purchase_price_usd NUMERIC(10, 2) NOT NULL,
  availability TEXT NOT NULL CHECK (availability IN ('in_stock', 'out_of_stock', 'unknown')) DEFAULT 'unknown',
  variant_mapping TEXT,
  last_order_reference TEXT,
  notes TEXT,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Inventory Status (per variant)
CREATE TABLE IF NOT EXISTS public.inventory_status (
  variant_id UUID PRIMARY KEY REFERENCES public.product_variants(id) ON DELETE CASCADE,
  availability TEXT NOT NULL CHECK (availability IN ('in_stock', 'out_of_stock', 'unknown')) DEFAULT 'unknown',
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 3,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Inventory Check Logs
CREATE TABLE IF NOT EXISTS public.inventory_check_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  checked_by TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('manual_verification', 'scheduled_feed', 'api_sync')),
  notes TEXT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Coupons
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('percent', 'fixed')),
  value NUMERIC(10, 2) NOT NULL CHECK (value > 0),
  min_order_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ NOT NULL,
  usage_count INTEGER NOT NULL DEFAULT 0
);

-- 14. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  shipping_address JSONB NOT NULL,
  billing_address JSONB NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  subtotal_usd NUMERIC(10, 2) NOT NULL,
  discount_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  coupon_code TEXT,
  shipping_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  duties_taxes_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  shipping_policy TEXT NOT NULL CHECK (shipping_policy IN ('DDP', 'DAP')),
  total_usd NUMERIC(10, 2) NOT NULL,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded', 'partially_refunded')) DEFAULT 'pending',
  stage TEXT NOT NULL DEFAULT 'order_placed',
  idempotency_key TEXT NOT NULL UNIQUE,
  timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Order Items
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  size TEXT NOT NULL,
  color TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_usd NUMERIC(10, 2) NOT NULL,
  supplier_cost_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  supplier_purchase_status TEXT DEFAULT 'pending',
  supplier_order_ref TEXT,
  supplier_purchased_by UUID REFERENCES public.users(id),
  supplier_purchased_at TIMESTAMPTZ
);

-- 16. Payments (never stores raw card PAN or CVV)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  stripe_session_id TEXT UNIQUE,
  stripe_payment_intent_id TEXT UNIQUE,
  amount_usd NUMERIC(10, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL,
  webhook_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Shipments
CREATE TABLE IF NOT EXISTS public.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  courier TEXT NOT NULL,
  tracking_number TEXT NOT NULL,
  tracking_url TEXT,
  shipping_cost_usd NUMERIC(10, 2) NOT NULL,
  actual_weight_kg NUMERIC(6, 3) NOT NULL,
  volumetric_weight_kg NUMERIC(6, 3) NOT NULL,
  chargeable_weight_kg NUMERIC(6, 3) NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'dispatched',
  estimated_delivery TEXT,
  label_url TEXT,
  customs_doc_url TEXT,
  dispatched_by UUID REFERENCES public.users(id),
  dispatched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Warehouse Receipts (Ahmedabad Hub)
CREATE TABLE IF NOT EXISTS public.warehouse_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  received_by UUID REFERENCES public.users(id),
  sku_verified BOOLEAN NOT NULL DEFAULT FALSE,
  size_verified BOOLEAN NOT NULL DEFAULT FALSE,
  color_verified BOOLEAN NOT NULL DEFAULT FALSE,
  quantity_verified BOOLEAN NOT NULL DEFAULT FALSE,
  condition TEXT NOT NULL CHECK (condition IN ('excellent', 'minor_issue', 'damaged')),
  notes TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Quality Inspections
CREATE TABLE IF NOT EXISTS public.quality_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  inspected_by UUID REFERENCES public.users(id),
  checklist JSONB NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('passed', 'failed', 'needs_admin_review')),
  photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. Packing Records
CREATE TABLE IF NOT EXISTS public.packing_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  packed_by UUID REFERENCES public.users(id),
  actual_weight_kg NUMERIC(6, 3) NOT NULL,
  length_cm NUMERIC(6, 2) NOT NULL,
  width_cm NUMERIC(6, 2) NOT NULL,
  height_cm NUMERIC(6, 2) NOT NULL,
  volumetric_weight_kg NUMERIC(6, 3) NOT NULL,
  chargeable_weight_kg NUMERIC(6, 3) NOT NULL,
  packaging_materials TEXT NOT NULL,
  photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  packed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. Returns
CREATE TABLE IF NOT EXISTS public.returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  requested_action TEXT NOT NULL CHECK (requested_action IN ('refund', 'exchange', 'store_credit')),
  status TEXT NOT NULL CHECK (status IN ('requested', 'approved', 'rejected', 'refunded')) DEFAULT 'requested',
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22. Refunds
CREATE TABLE IF NOT EXISTS public.refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  stripe_refund_id TEXT UNIQUE,
  amount_usd NUMERIC(10, 2) NOT NULL,
  reason TEXT,
  processed_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 23. Wishlists & 24. Wishlist Items
CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wishlist_items (
  wishlist_id UUID NOT NULL REFERENCES public.wishlists(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (wishlist_id, product_id)
);

-- 25. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email TEXT NOT NULL,
  recipient_role TEXT NOT NULL,
  event_type TEXT NOT NULL,
  subject TEXT NOT NULL,
  provider_status TEXT NOT NULL CHECK (provider_status IN ('sent', 'setup_required', 'failed')),
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 26. Support Tickets
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  order_number TEXT,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')) DEFAULT 'open',
  admin_reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 27. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_order_number ON public.orders(order_number);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_stage ON public.orders(stage);
CREATE INDEX IF NOT EXISTS idx_variants_product_id ON public.product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

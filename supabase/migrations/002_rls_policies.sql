-- Living Desi — Migration 002: Row Level Security (RLS) Policies for Supabase PostgreSQL

-- Helper functions to inspect caller role cleanly without recursive policies
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT role FROM public.users WHERE auth_uid = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT id FROM public.users WHERE auth_uid = auth.uid() LIMIT 1;
$$;

-- Enable RLS across all sensitive tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_check_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quality_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packing_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Public catalog read access (enabled products only)
CREATE POLICY "Public read enabled products" ON public.products
  FOR SELECT USING (enabled = TRUE OR public.current_app_role() = 'admin');

CREATE POLICY "Public read variants" ON public.product_variants
  FOR SELECT USING (TRUE);

CREATE POLICY "Public read inventory availability" ON public.inventory_status
  FOR SELECT USING (TRUE);

-- Strict Customer Isolation
CREATE POLICY "Users read own record" ON public.users
  FOR SELECT USING (auth_uid = auth.uid() OR public.current_app_role() = 'admin');

CREATE POLICY "Customers manage own profile" ON public.customer_profiles
  FOR ALL USING (user_id = public.current_app_user_id() OR public.current_app_role() = 'admin');

CREATE POLICY "Customers manage own addresses" ON public.addresses
  FOR ALL USING (user_id = public.current_app_user_id() OR public.current_app_role() = 'admin');

CREATE POLICY "Customers read own orders" ON public.orders
  FOR SELECT USING (
    user_id = public.current_app_user_id()
    OR public.current_app_role() IN ('admin', 'warehouse')
  );

CREATE POLICY "Customers manage own returns" ON public.returns
  FOR ALL USING (user_id = public.current_app_user_id() OR public.current_app_role() = 'admin');

CREATE POLICY "Customers manage own wishlist" ON public.wishlists
  FOR ALL USING (user_id = public.current_app_user_id());

-- Warehouse Isolation: Cannot read payments, refunds, audit logs, or admin settings
CREATE POLICY "Admin only payments" ON public.payments
  FOR ALL USING (public.current_app_role() = 'admin');

CREATE POLICY "Admin only refunds" ON public.refunds
  FOR ALL USING (public.current_app_role() = 'admin');

CREATE POLICY "Admin only audit logs" ON public.audit_logs
  FOR SELECT USING (public.current_app_role() = 'admin');

CREATE POLICY "Warehouse and admin receipts" ON public.warehouse_receipts
  FOR ALL USING (public.current_app_role() IN ('warehouse', 'admin'));

CREATE POLICY "Warehouse and admin quality inspections" ON public.quality_inspections
  FOR ALL USING (public.current_app_role() IN ('warehouse', 'admin'));

CREATE POLICY "Warehouse and admin packing records" ON public.packing_records
  FOR ALL USING (public.current_app_role() IN ('warehouse', 'admin'));

CREATE POLICY "Warehouse and admin shipments" ON public.shipments
  FOR ALL USING (public.current_app_role() IN ('warehouse', 'admin'));

CREATE POLICY "Customers read own shipment tracking" ON public.shipments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = shipments.order_id AND o.user_id = public.current_app_user_id()
    )
  );

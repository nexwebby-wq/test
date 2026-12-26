export type UserRole = 'customer' | 'admin' | 'warehouse';

export type InventoryAvailability = 'in_stock' | 'out_of_stock' | 'unknown';

export type OrderStage =
  | 'order_placed'
  | 'payment_confirmed'
  | 'supplier_purchased'
  | 'arrived_warehouse'
  | 'qc_completed'
  | 'packed_ready'
  | 'dispatched_international'
  | 'customs_processing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'partially_refunded';

export type ShippingPolicyMode = 'DDP' | 'DAP';

export type SupportedCountry = 'US' | 'CA';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  fullName: string;
  phone: string;
  emailVerified: boolean;
  verificationToken?: string | null;
  resetToken?: string | null;
  resetTokenExpiresAt?: string | null;
  status: 'active' | 'suspended';
  supportNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafeUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  phone: string;
  emailVerified: boolean;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface Address {
  id: string;
  userId: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  stateProvince: string;
  postalCode: string;
  country: SupportedCountry;
  isDefault: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  parentSlug?: string;
  description: string;
  editorialImage: string;
  sortOrder: number;
}

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  size: string;
  color: string;
  colorHex: string;
  priceUsd: number;
  salePriceUsd?: number | null;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  availability: InventoryAvailability;
  stockQty: number;
  lowStockThreshold: number;
  lastCheckedAt: string;
  supplierVariantCode?: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  categorySlugs: string[];
  fabric: string;
  careInstructions: string;
  originCraft: string;
  fitNotes: string;
  images: string[];
  featured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  enabled: boolean;
  popularityScore: number;
  rating: number;
  reviewCount: number;
  variants: ProductVariant[];
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  website: string;
  contactEmail: string;
  city: string;
  integrationType: 'authorized_api' | 'approved_feed' | 'manual';
  notes: string;
  createdAt: string;
}

export interface SupplierProduct {
  id: string;
  productId: string;
  supplierId: string;
  supplierProductUrl: string;
  supplierProductId: string;
  purchasePriceInr: number;
  purchasePriceUsd: number;
  availability: InventoryAvailability;
  variantMapping: string;
  lastOrderReference?: string;
  notes: string;
  lastCheckedAt: string;
}

export interface InventoryCheckLog {
  id: string;
  variantId: string;
  sku: string;
  productName: string;
  previousStatus: InventoryAvailability;
  newStatus: InventoryAvailability;
  checkedBy: string;
  method: 'manual_verification' | 'scheduled_feed' | 'api_sync';
  notes: string;
  checkedAt: string;
}

export interface OrderTimelineEvent {
  id: string;
  stage: OrderStage;
  title: string;
  description: string;
  actorName: string;
  actorRole: UserRole | 'system';
  timestamp: string;
  location?: string;
  photoUrl?: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  productImage: string;
  size: string;
  color: string;
  quantity: number;
  unitPriceUsd: number;
  supplierCostUsd: number;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  supplierUrl?: string;
  supplierPurchaseStatus?: 'pending' | 'purchased' | 'unavailable';
  supplierOrderRef?: string;
  supplierPurchasedBy?: string;
  supplierPurchasedAt?: string;
}

export interface WarehouseReceipt {
  id: string;
  orderId: string;
  receivedBy: string;
  receivedAt: string;
  skuVerified: boolean;
  sizeVerified: boolean;
  colorVerified: boolean;
  quantityVerified: boolean;
  condition: 'excellent' | 'minor_issue' | 'damaged';
  notes: string;
}

export interface QualityInspection {
  id: string;
  orderId: string;
  inspectedBy: string;
  inspectedAt: string;
  checklist: {
    correctProduct: boolean;
    correctSizeColor: boolean;
    fabricQuality: boolean;
    stitching: boolean;
    noStainsOrDamage: boolean;
    noMissingItems: boolean;
    productTags: boolean;
    packagingIntegrity: boolean;
  };
  result: 'passed' | 'failed' | 'needs_admin_review';
  photoUrls: string[];
  notes: string;
}

export interface PackingRecord {
  id: string;
  orderId: string;
  packedBy: string;
  packedAt: string;
  actualWeightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  packagingMaterials: string;
  photoUrls: string[];
  confirmed: boolean;
  notes: string;
}

export interface Shipment {
  id: string;
  orderId: string;
  courier: 'DHL Express' | 'FedEx International' | 'UPS Worldwide' | 'Aramex' | 'India Post EMS';
  trackingNumber: string;
  trackingUrl: string;
  shippingCostUsd: number;
  actualWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  dispatchedAt: string;
  estimatedDelivery: string;
  deliveryStatus: 'dispatched' | 'in_transit' | 'customs' | 'out_for_delivery' | 'delivered' | 'exception';
  labelUrl?: string;
  customsDocUrl?: string;
  dispatchedBy: string;
  notes: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: {
    line1: string;
    line2?: string;
    city: string;
    stateProvince: string;
    postalCode: string;
    country: SupportedCountry;
  };
  billingAddress: {
    line1: string;
    line2?: string;
    city: string;
    stateProvince: string;
    postalCode: string;
    country: SupportedCountry;
  };
  currency: 'USD' | 'CAD';
  subtotalUsd: number;
  discountUsd: number;
  couponCode?: string | null;
  shippingUsd: number;
  dutiesTaxesUsd: number;
  shippingPolicy: ShippingPolicyMode;
  totalUsd: number;
  paymentStatus: PaymentStatus;
  stripeSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  idempotencyKey: string;
  stage: OrderStage;
  items: OrderItem[];
  timeline: OrderTimelineEvent[];
  warehouseReceipt?: WarehouseReceipt | null;
  qualityInspection?: QualityInspection | null;
  packingRecord?: PackingRecord | null;
  shipment?: Shipment | null;
  internalNotes: Array<{ id: string; author: string; role: UserRole; note: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  customerEmail: string;
  reason: string;
  requestedAction: 'refund' | 'exchange' | 'store_credit';
  status: 'requested' | 'approved' | 'rejected' | 'refunded';
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrderUsd: number;
  active: boolean;
  expiresAt: string;
  usageCount: number;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  name: string;
  email: string;
  orderNumber?: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id: string;
  recipientEmail: string;
  recipientRole: UserRole;
  eventType: string;
  subject: string;
  providerStatus: 'sent' | 'setup_required' | 'failed';
  detail: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorEmail: string;
  actorRole: UserRole | 'system';
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface CourierRateConfig {
  id: string;
  courier: 'DHL Express' | 'FedEx International' | 'UPS Worldwide' | 'Aramex' | 'India Post EMS';
  country: SupportedCountry;
  baseRateUsd: number;
  perHalfKgUsd: number;
  enabled: boolean;
  estimatedDaysLabel: string;
  trackingUrlTemplate: string;
}

export interface StoreSettings {
  brandName: string;
  tagline: string;
  supportEmail: string;
  ahmedabadHubAddress: string;
  announcementText: string;
  defaultCurrency: 'USD' | 'CAD';
  cadExchangeRate: number;
  shippingPolicy: ShippingPolicyMode;
  freeShippingThresholdUsd: number;
  usTaxDutyRate: number;
  caTaxDutyRate: number;
  courierRates: CourierRateConfig[];
  heroHeadline: string;
  heroSubheadline: string;
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface ShippingQuote {
  actualWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  shippingUsd: number;
  dutiesTaxesUsd: number;
  shippingPolicy: ShippingPolicyMode;
  dutyExplanation: string;
  selectedCourier: string;
  estimatedTransitNote: string;
  freeShippingApplied: boolean;
}

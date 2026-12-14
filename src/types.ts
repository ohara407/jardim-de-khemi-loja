export type ProductCategory =
  | 'Todos'
  | 'Óleos & CBD'
  | 'Massagem'
  | 'Lubrificantes'
  | 'Cachaças Artesanais';

export type Model3DType =
  | 'dropper'
  | 'uv_jar'
  | 'pump'
  | 'salt_jar'
  | 'rosin_jar';

export type ImageKey =
  | 'elixir_oil'
  | 'lubri_oil'
  | 'seiva_jambu'
  | 'ouro_liquido'
  | 'uv_flower'
  | 'massage_elixir'
  | 'terpene_salts'
  | 'live_rosin';

export interface Product {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  category: Exclude<ProductCategory, 'Todos'>;
  priceCents: number;
  stock: number;
  bottleStock: number;
  restockQty: number;
  badge: string;
  coaBatch: string;
  thcCbdRatio: string;
  volumeLabel: string;
  terpenes: string;
  description: string;
  imageKey: ImageKey;
  imageUrl?: string;
  modelType: Model3DType;
  featured: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface CartItem {
  productId: number;
  quantity: number;
}

export type PaymentMethod = 'PIX' | 'MERCADO_PAGO' | 'WHATSAPP';

export type DeviceType = 'mobile' | 'desktop';

export interface StoreSettings {
  brandName: string;
  whatsappNumber: string;
  pixKey: string;
  pixReceiverName: string;
  pixCity: string;
  mercadoPagoUrl: string;
  freeShippingMinCents: number;
  standardShippingCents: number;
}

export interface AdminEnvLocks {
  whatsappLocked: boolean;
  pixLocked: boolean;
  mercadoPagoUrlLocked: boolean;
  mercadoPagoApiActive: boolean;
  adminPasscodeLocked: boolean;
}

export interface PublicStoreConfig {
  brandName: string;
  freeShippingMinCents: number;
  standardShippingCents: number;
  hasWhatsapp: boolean;
  hasPixKey: boolean;
  hasMercadoPagoUrl: boolean;
}

export interface OrderReceipt {
  orderCode: string;
  customerName: string;
  customerWhatsapp: string;
  items: Array<{
    productId: number;
    name: string;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
  }>;
  subtotalCents: number;
  couponCode: string | null;
  discountCents: number;
  pixDiscountCents: number;
  shippingCents: number;
  totalCents: number;
  paymentMethod: PaymentMethod;
  status: string;
  pixCode?: string;
  pixFallback?: boolean;
  pixKeyConfigured?: boolean;
  mercadoPagoRef?: string;
  mercadoPagoUrl?: string;
  whatsappUrl?: string;
  createdAt: string;
}

export interface FunnelDeviceStats {
  page_view: number;
  vitrine_interact: number;
  add_to_cart: number;
  checkout_open: number;
  order_created: number;
  whatsapp_lead: number;
  ordersCount: number;
  revenueCents: number;
}

export interface AdminAnalytics {
  mobile: FunnelDeviceStats;
  desktop: FunnelDeviceStats;
  totalRevenueCents: number;
  totalOrders: number;
  totalLeads: number;
  avgTicketCents: number;
}

export interface AdminOrderRow {
  id: number;
  orderCode: string;
  customerName: string;
  customerWhatsapp: string;
  itemsSummary: string;
  subtotalCents: number;
  couponCode: string | null;
  discountCents: number;
  pixDiscountCents: number;
  shippingCents: number;
  totalCents: number;
  paymentMethod: PaymentMethod;
  deviceType: DeviceType;
  status: string;
  createdAt: string;
}

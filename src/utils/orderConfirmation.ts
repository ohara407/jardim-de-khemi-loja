import type { OrderReceipt } from '../types';

const RECEIPT_CACHE_PREFIX = 'khemi:mercado-pago-order:';
const RECEIPT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

type ReceiptStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isReceiptItem(value: unknown): value is OrderReceipt['items'][number] {
  return (
    isRecord(value) &&
    typeof value.productId === 'number' &&
    Number.isInteger(value.productId) &&
    typeof value.name === 'string' &&
    typeof value.quantity === 'number' &&
    Number.isInteger(value.quantity) &&
    value.quantity > 0 &&
    typeof value.unitPriceCents === 'number' &&
    Number.isFinite(value.unitPriceCents) &&
    typeof value.lineTotalCents === 'number' &&
    Number.isFinite(value.lineTotalCents)
  );
}

function isValidCachedReceipt(value: unknown, orderCode: string): value is OrderReceipt {
  if (!isRecord(value) || value.orderCode !== orderCode) return false;
  if (
    value.paymentMethod !== 'MERCADO_PAGO' ||
    typeof value.customerName !== 'string' ||
    typeof value.customerWhatsapp !== 'string' ||
    !Array.isArray(value.items) ||
    value.items.length === 0 ||
    typeof value.totalCents !== 'number' ||
    !Number.isFinite(value.totalCents) ||
    typeof value.createdAt !== 'string' ||
    (value.couponCode !== null && typeof value.couponCode !== 'string') ||
    !['subtotalCents', 'discountCents', 'pixDiscountCents', 'shippingCents'].every(
      (key) => typeof value[key] === 'number' && Number.isFinite(value[key])
    )
  ) {
    return false;
  }

  const phoneDigits = value.customerWhatsapp.replace(/\D/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 11) return false;

  return value.items.every(isReceiptItem);
}

function cacheKey(orderCode: string): string {
  return `${RECEIPT_CACHE_PREFIX}${orderCode}`;
}

export function cacheMercadoPagoReceipt(
  receipt: OrderReceipt,
  storage: ReceiptStorage,
  now = Date.now()
): void {
  if (receipt.paymentMethod !== 'MERCADO_PAGO') return;
  storage.setItem(cacheKey(receipt.orderCode), JSON.stringify({ savedAt: now, receipt }));
}

export function restoreMercadoPagoReceipt(
  orderCode: string,
  storage: ReceiptStorage,
  now = Date.now()
): OrderReceipt | null {
  const key = cacheKey(orderCode);
  const raw = storage.getItem(key);
  if (!raw) return null;

  let cached: unknown;
  try {
    cached = JSON.parse(raw);
  } catch {
    storage.removeItem(key);
    return null;
  }

  if (
    !isRecord(cached) ||
    typeof cached.savedAt !== 'number' ||
    now - cached.savedAt < 0 ||
    now - cached.savedAt > RECEIPT_CACHE_TTL_MS ||
    !isValidCachedReceipt(cached.receipt, orderCode)
  ) {
    storage.removeItem(key);
    return null;
  }

  return { ...cached.receipt, status: 'Checkout Mercado Pago' };
}

export function clearMercadoPagoReceipt(orderCode: string, storage: ReceiptStorage): void {
  storage.removeItem(cacheKey(orderCode));
}

export function isPaidOrderStatus(status: string): boolean {
  return ['paid', 'pago', 'separando', 'enviado'].includes(status.trim().toLowerCase());
}

export function buildOrderFollowupWhatsAppUrl(
  orderCode: string,
  customerWhatsapp: string
): string | null {
  const phoneDigits = customerWhatsapp.replace(/\D/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 11) return null;

  const message = `Olá! O pedido ${orderCode} foi pago. Poderiam me informar a previsão de envio?`;
  return `https://wa.me/55${phoneDigits}?text=${encodeURIComponent(message)}`;
}

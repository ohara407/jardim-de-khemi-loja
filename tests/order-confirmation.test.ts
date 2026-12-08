import assert from 'node:assert/strict';
import test from 'node:test';
import type { OrderReceipt } from '../src/types.ts';
import {
  buildOrderFollowupWhatsAppUrl,
  cacheMercadoPagoReceipt,
  isPaidOrderStatus,
  restoreMercadoPagoReceipt,
} from '../src/utils/orderConfirmation.ts';

const receipt: OrderReceipt = {
  orderCode: 'KHM-M1ABC-123ABC',
  customerName: 'Cliente',
  customerWhatsapp: '(11) 96327-8494',
  items: [
    {
      productId: 1,
      name: 'Óleo botânico',
      quantity: 2,
      unitPriceCents: 5000,
      lineTotalCents: 10000,
    },
  ],
  subtotalCents: 10000,
  couponCode: null,
  discountCents: 0,
  pixDiscountCents: 0,
  shippingCents: 0,
  totalCents: 10000,
  paymentMethod: 'MERCADO_PAGO',
  status: 'Checkout Mercado Pago',
  createdAt: '2026-12-08T12:00:00.000Z',
};

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

test('restores a cached Mercado Pago receipt as pending and discards expired data', () => {
  const storage = createStorage();
  const now = 1_800_000_000_000;

  cacheMercadoPagoReceipt(receipt, storage, now);
  assert.equal(
    restoreMercadoPagoReceipt(receipt.orderCode, storage, now)?.status,
    'Checkout Mercado Pago'
  );
  assert.equal(
    restoreMercadoPagoReceipt(receipt.orderCode, storage, now + 24 * 60 * 60 * 1000 + 1),
    null
  );
});

test('recognizes localized paid and fulfillment statuses only', () => {
  assert.equal(isPaidOrderStatus('paid'), true);
  assert.equal(isPaidOrderStatus('Pago'), true);
  assert.equal(isPaidOrderStatus('Separando'), true);
  assert.equal(isPaidOrderStatus('Checkout Mercado Pago'), false);
});

test('creates a WhatsApp follow-up link with the order code and shipping question', () => {
  const url = buildOrderFollowupWhatsAppUrl(receipt.orderCode, receipt.customerWhatsapp);
  assert.ok(url?.startsWith('https://wa.me/5511963278494?text='));
  assert.ok(url?.includes(encodeURIComponent(receipt.orderCode)));
  assert.ok(url?.includes(encodeURIComponent('previsão de envio?')));
});

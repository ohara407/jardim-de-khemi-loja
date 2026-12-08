import crypto from 'node:crypto';

export interface MercadoPagoPreferenceLine {
  productId: number;
  name: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface MercadoPagoPreferenceItem {
  id: string;
  title: string;
  quantity: number;
  unit_price: number;
  currency_id: 'BRL';
}

export function buildMercadoPagoPreferenceItems(
  lines: MercadoPagoPreferenceLine[],
  discountCents: number,
  shippingCents: number
): MercadoPagoPreferenceItem[] {
  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  if (
    subtotalCents <= 0 ||
    lines.some(
      (line) =>
        !Number.isInteger(line.productId) ||
        !Number.isInteger(line.quantity) ||
        line.quantity < 1 ||
        !Number.isInteger(line.unitPriceCents) ||
        line.unitPriceCents < 0 ||
        line.lineTotalCents !== line.quantity * line.unitPriceCents
    ) ||
    !Number.isInteger(discountCents) ||
    discountCents < 0 ||
    discountCents > subtotalCents ||
    !Number.isInteger(shippingCents) ||
    shippingCents < 0
  ) {
    throw new Error('Valores inválidos para preferência Mercado Pago.');
  }

  let allocatedDiscount = 0;
  const items = lines.flatMap((line, index) => {
    const lineDiscount =
      index === lines.length - 1
        ? discountCents - allocatedDiscount
        : Math.floor((discountCents * line.lineTotalCents) / subtotalCents);
    allocatedDiscount += lineDiscount;

    const discountPerUnit = Math.floor(lineDiscount / line.quantity);
    const discountedUnits = lineDiscount % line.quantity;
    const baseUnitPriceCents = line.unitPriceCents - discountPerUnit;
    const entries: MercadoPagoPreferenceItem[] = [];
    const regularUnits = line.quantity - discountedUnits;

    if (regularUnits > 0) {
      entries.push({
        id: String(line.productId),
        title: line.name,
        quantity: regularUnits,
        unit_price: baseUnitPriceCents / 100,
        currency_id: 'BRL',
      });
    }
    if (discountedUnits > 0) {
      entries.push({
        id: String(line.productId),
        title: line.name,
        quantity: discountedUnits,
        unit_price: (baseUnitPriceCents - 1) / 100,
        currency_id: 'BRL',
      });
    }
    return entries;
  });

  if (shippingCents > 0) {
    items.push({
      id: 'shipping',
      title: 'Frete',
      quantity: 1,
      unit_price: shippingCents / 100,
      currency_id: 'BRL',
    });
  }
  return items;
}

export function verifyMercadoPagoSignature(input: {
  paymentId: string;
  requestId: string;
  signatureHeader: string;
  secret: string;
}): boolean {
  const fields = new Map<string, string>();
  for (const field of input.signatureHeader.split(',')) {
    const [key, ...parts] = field.trim().split('=');
    if (!key || fields.has(key)) return false;
    fields.set(key, parts.join('='));
  }
  const timestamp = fields.get('ts');
  const supplied = fields.get('v1');
  if (
    !input.secret ||
    !input.requestId ||
    !timestamp ||
    !/^\d+$/.test(timestamp) ||
    !supplied ||
    !/^[a-f\d]{64}$/i.test(supplied)
  ) {
    return false;
  }

  const manifest = `id:${input.paymentId.toLowerCase()};request-id:${input.requestId};ts:${timestamp};`;
  const expected = crypto.createHmac('sha256', input.secret).update(manifest).digest();
  const provided = Buffer.from(supplied, 'hex');
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

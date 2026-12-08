import crypto from 'node:crypto';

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

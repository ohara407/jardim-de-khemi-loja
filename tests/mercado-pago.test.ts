import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { verifyMercadoPagoSignature } from '../src/payments/mercado-pago.ts';

const secret = 'local-test-webhook-secret';
const paymentId = '123456789';
const requestId = 'request-abc';
const timestamp = '1730000000';

function signedHeader(id: string, request: string, ts: string) {
  const manifest = `id:${id.toLowerCase()};request-id:${request};ts:${ts};`;
  const signature = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  return `ts=${ts},v1=${signature}`;
}

test('accepts a Mercado Pago signature for the canonical manifest', () => {
  assert.equal(
    verifyMercadoPagoSignature({
      paymentId: paymentId.toUpperCase(),
      requestId,
      signatureHeader: signedHeader(paymentId, requestId, timestamp),
      secret,
    }),
    true
  );
});

test('rejects invalid signatures and malformed signature headers', () => {
  const valid = signedHeader(paymentId, requestId, timestamp);
  const tampered = valid.replace(/v1=([a-f\d])/i, (_match, first: string) =>
    `v1=${first.toLowerCase() === '0' ? '1' : '0'}`
  );
  assert.equal(
    verifyMercadoPagoSignature({
      paymentId,
      requestId,
      signatureHeader: tampered,
      secret,
    }),
    false
  );
  assert.equal(
    verifyMercadoPagoSignature({
      paymentId,
      requestId,
      signatureHeader: 'ts=bad,v1=deadbeef',
      secret,
    }),
    false
  );
});

import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import helmet from 'helmet';
import { hashPassword, verifyScryptPassword } from './src/auth/password.ts';
import {
  buildMercadoPagoPreferenceItems,
  verifyMercadoPagoSignature,
  type MercadoPagoPreferenceLine,
} from './src/payments/mercado-pago.ts';
import {
  bottleFromEmptyAdmin,
  attachPaymentId,
  cancelPendingCheckout,
  createOrderTransaction,
  createProductAdmin,
  dbHealthCheck,
  endDatabasePool,
  getAdminAnalytics,
  getAdminEnvLocks,
  getSetting,
  getStoreSettings,
  initializeDatabase,
  listOrdersAdmin,
  listProducts,
  markOrderPaid,
  pool,
  recordFunnelEvent,
  ORDER_STATUSES,
  setSetting,
  updateProductAdmin,
  updateOrderStatus,
  updateStoreSettings,
} from './src/db/postgres.ts';
import type { DeviceType, ImageKey, PaymentMethod, Product } from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const APP_MODE: 'storefront' | 'admin' | 'full' =
  process.env.APP_MODE === 'storefront' || process.env.APP_MODE === 'admin'
    ? process.env.APP_MODE
    : 'full';

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() ?? '';
const STOREFRONT_URL = 'https://jardim-de-khemi-loja.vercel.app';
const MAX_PRODUCT_IMAGE_LENGTH = 400_000;

const TOKEN_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

function safeStringCompare(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function isValidEmail(raw: unknown): raw is string {
  return (
    typeof raw === 'string' &&
    raw.trim().length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw.trim())
  );
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function issueAdminToken(email?: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      email: email ?? 'admin',
      exp: Date.now() + TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!safeStringCompare(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

async function getConfiguredAdminEmail(): Promise<string> {
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? '';
  if (envEmail) return envEmail;
  const dbEmail = (await getSetting('admin_email'))?.trim().toLowerCase() ?? '';
  return dbEmail;
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação administrativa necessária.' });
    return;
  }
  const token = auth.slice('Bearer '.length).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Sessão expirada ou inválida.' });
    return;
  }
  next();
}

function sanitizeCsvField(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

function sanitizeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function isValidProductImageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_PRODUCT_IMAGE_LENGTH) return false;
  const image = value.trim();
  if (!image) return true;
  if (image.startsWith('data:')) {
    return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(image);
  }
  try {
    const url = new URL(image);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function stripDiacriticsAscii(value: string, maxLen: number): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 .,-]/g, '')
    .trim()
    .slice(0, maxLen)
    .toUpperCase();
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function buildPixBrCode(params: {
  pixKey: string;
  receiverName: string;
  city: string;
  amountCents: number;
  txId: string;
}): string {
  const gui = tlv('00', 'BR.GOV.BCB.PIX');
  const keyField = tlv('01', params.pixKey.trim().slice(0, 77));
  const merchantAccount = tlv('26', `${gui}${keyField}`);

  const amountStr = (params.amountCents / 100).toFixed(2);
  const cleanName = stripDiacriticsAscii(params.receiverName, 25) || 'O JARDIM DE KHEMI';
  const cleanCity = stripDiacriticsAscii(params.city, 15) || 'SAO PAULO';
  const cleanTxId = params.txId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 25) || 'KHM0001';

  const body =
    tlv('00', '01') +
    merchantAccount +
    tlv('52', '0000') +
    tlv('53', '986') +
    tlv('54', amountStr) +
    tlv('58', 'BR') +
    tlv('59', cleanName) +
    tlv('60', cleanCity) +
    tlv('62', tlv('05', cleanTxId)) +
    '6304';

  return `${body}${crc16Ccitt(body)}`;
}

function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGIN?.trim() ?? '';
  if (!raw) return [];
  try {
    const parsed = new URL(raw);
    if (
      parsed.origin !== raw ||
      parsed.username ||
      parsed.password ||
      (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:')
    ) {
      return [];
    }
    return [parsed.origin];
  } catch {
    return [];
  }
}

function requireSameOriginAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const origin = req.headers.origin;
  const allowedList = getAllowedOrigins();
  if (origin && !allowedList.includes(origin)) {
    res.status(403).json({ error: 'Origem não autorizada para operação administrativa.' });
    return;
  }
  if (origin && allowedList.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, OPTIONS');
  }
  if (req.method === 'OPTIONS') {
    if (origin && allowedList.includes(origin)) {
      res.status(204).end();
    } else {
      res.status(403).end();
    }
    return;
  }
  next();
}

function createRateLimiter(options: { windowMs: number; max: number; message: string }) {
  const hits = new Map<string, number[]>();
  let lastSweep = Date.now();

  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const now = Date.now();
    if (now - lastSweep > options.windowMs) {
      for (const [k, timestamps] of hits.entries()) {
        const fresh = timestamps.filter((ts) => now - ts < options.windowMs);
        if (fresh.length === 0) hits.delete(k);
        else hits.set(k, fresh);
      }
      lastSweep = now;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const existing = (hits.get(clientIp) ?? []).filter((ts) => now - ts < options.windowMs);
    if (existing.length >= options.max) {
      res.status(429).json({ error: options.message });
      return;
    }
    existing.push(now);
    hits.set(clientIp, existing);
    next();
  };
}

async function createMercadoPagoPreference(params: {
  orderCode: string;
  items: MercadoPagoPreferenceLine[];
  discountCents: number;
  shippingCents: number;
  couponCode: string | null;
  customerName: string;
  customerEmail: string;
}): Promise<{ preferenceId?: string; initPoint?: string }> {
  const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim();
  if (!accessToken || accessToken.length < 10) {
    return {};
  }

  const resp = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: buildMercadoPagoPreferenceItems(
        params.items,
        params.discountCents,
        params.shippingCents
      ),
      payer: {
        name: params.customerName.slice(0, 80),
        email: params.customerEmail || undefined,
      },
      external_reference: params.orderCode,
      statement_descriptor: 'O JARDIM DE KHEMI',
      notification_url: getMercadoPagoNotificationUrl(),
      back_urls: {
        success: `${STOREFRONT_URL}/?payment=success&order=${encodeURIComponent(params.orderCode)}`,
        pending: `${STOREFRONT_URL}/?payment=pending&order=${encodeURIComponent(params.orderCode)}`,
        failure: `${STOREFRONT_URL}/?payment=failure&order=${encodeURIComponent(params.orderCode)}`,
      },
      auto_return: 'approved',
      additional_info: params.couponCode ? `Cupom aplicado: ${params.couponCode}` : undefined,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!resp.ok) {
    console.warn(`Mercado Pago preference failed with HTTP ${resp.status}.`);
    throw new Error('Não foi possível iniciar o checkout Mercado Pago.');
  }
  const data = (await resp.json()) as { id?: string; init_point?: string };
  const initPoint =
    typeof data.init_point === 'string' ? sanitizeHttpUrl(data.init_point) : undefined;
  if (!data.id || !initPoint) {
    throw new Error('Resposta incompleta do Mercado Pago ao criar checkout.');
  }
  return { preferenceId: data.id, initPoint };
}

function getMercadoPagoNotificationUrl(): string {
  const configured = process.env.MERCADO_PAGO_WEBHOOK_URL?.trim();
  if (configured) {
    const safeUrl = sanitizeHttpUrl(configured);
    if (!safeUrl.startsWith('https://')) {
      throw new Error('MERCADO_PAGO_WEBHOOK_URL precisa ser uma URL HTTPS válida.');
    }
    return safeUrl;
  }
  const hostname =
    process.env.VERCEL_URL?.trim() || process.env.RENDER_EXTERNAL_HOSTNAME?.trim();
  if (hostname && /^[a-z\d.-]+$/i.test(hostname)) {
    return `https://${hostname}/api/webhooks/mercadopago`;
  }
  return `${STOREFRONT_URL}/api/webhooks/mercadopago`;
}

async function createMercadoPagoPixPayment(params: {
  orderCode: string;
  totalCents: number;
  customerName: string;
  customerEmail: string;
}): Promise<{ paymentId: string; pixCode: string }> {
  const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim();
  if (!accessToken) throw new Error('Token do Mercado Pago não configurado.');
  const response = await fetch('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': params.orderCode,
    },
    body: JSON.stringify({
      transaction_amount: Number((params.totalCents / 100).toFixed(2)),
      description: `Pedido ${params.orderCode} · O Jardim de Khemi`,
      payment_method_id: 'pix',
      payer: {
        email: params.customerEmail,
        first_name: params.customerName.slice(0, 80),
      },
      external_reference: params.orderCode,
      notification_url: getMercadoPagoNotificationUrl(),
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    console.warn(`Mercado Pago PIX creation failed with HTTP ${response.status}.`);
    throw new Error('Não foi possível gerar o pagamento PIX.');
  }
  const result = (await response.json()) as {
    id?: string | number;
    status?: string;
    point_of_interaction?: {
      transaction_data?: {
        qr_code?: string;
      };
    };
  };
  const paymentId = String(result.id ?? '');
  const pixCode = result.point_of_interaction?.transaction_data?.qr_code ?? '';
  if (
    !/^\d+$/.test(paymentId) ||
    !['pending', 'approved'].includes(result.status ?? '') ||
    !pixCode
  ) {
    throw new Error('Resposta incompleta do Mercado Pago ao gerar PIX.');
  }
  return { paymentId, pixCode };
}

export async function createApp(): Promise<express.Express> {
  if (process.env.NODE_ENV === 'production' && APP_MODE === 'full') {
    throw new Error('APP_MODE deve ser storefront ou admin em produção.');
  }
  if (APP_MODE === 'admin') {
    if (SESSION_SECRET.length < 32) {
      throw new Error('SESSION_SECRET deve ter pelo menos 32 caracteres no modo admin.');
    }
    if (getAllowedOrigins().length !== 1) {
      throw new Error('ALLOWED_ORIGIN deve ser a origem HTTPS exata do painel admin.');
    }
  }
  if (process.env.NODE_ENV === 'production' && APP_MODE === 'storefront') {
    const whatsapp = process.env.STORE_WHATSAPP_NUMBER?.replace(/\D/g, '') ?? '';
    if (whatsapp.length < 10 || whatsapp.length > 15) {
      throw new Error('STORE_WHATSAPP_NUMBER precisa ser configurado no serviço da loja.');
    }
    if (!process.env.STORE_PIX_KEY?.trim()) {
      throw new Error('STORE_PIX_KEY precisa ser configurada no serviço da loja.');
    }
    if (
      !process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim() ||
      !process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim()
    ) {
      throw new Error('Credenciais do Mercado Pago precisam ser configuradas no serviço da loja.');
    }
  }
  await initializeDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 12,
    message: 'Muitas tentativas de autenticação. Aguarde alguns minutos.',
  });
  const checkoutLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 25,
    message: 'Limite temporário de pedidos atingido. Aguarde alguns instantes.',
  });
  const orderStatusLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    message: 'Muitas consultas de pedido. Aguarde alguns instantes.',
  });
  const funnelLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 120,
    message: 'Muitas requisições de navegação.',
  });
  const adminLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 120,
    message: 'Muitas requisições administrativas. Aguarde alguns instantes.',
  });

  app.get('/api/health', async (_req, res) => {
    try {
      await dbHealthCheck();
      res.json({ ok: true });
    } catch (error) {
      console.error('PostgreSQL health check failed:', error);
      res.status(503).json({ ok: false });
    }
  });

  // Public Storefront API
  app.get('/api/products', async (_req, res) => {
    try {
      res.json({ products: await listProducts() });
    } catch (error) {
      console.error('Catalog query failed:', error);
      res.status(500).json({ error: 'Falha ao carregar catálogo.' });
    }
  });

  app.get('/api/orders/:code', orderStatusLimiter, async (req, res) => {
    const rawCode = req.params.code;
    const orderCode = Array.isArray(rawCode) ? rawCode[0] : rawCode;
    if (!orderCode || !/^KHM-[A-Z0-9]+-[A-F0-9]{6}$/.test(orderCode)) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    try {
      const result = await pool.query<{ status: string }>(
        'SELECT status FROM orders WHERE order_code=$1',
        [orderCode]
      );
      const order = result.rows[0];
      if (!order) {
        res.status(404).json({ error: 'Pedido não encontrado.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ orderCode, status: order.status });
    } catch (error) {
      console.error('Order status lookup failed:', error);
      res.status(500).json({ error: 'Falha ao consultar o pedido.' });
    }
  });

  app.get('/api/store-config', async (_req, res) => {
    const s = await getStoreSettings();
    const locks = getAdminEnvLocks();
    res.json({
      brandName: s.brandName,
      freeShippingMinCents: s.freeShippingMinCents,
      standardShippingCents: s.standardShippingCents,
      hasWhatsapp: s.whatsappNumber.length >= 10 && s.whatsappNumber !== '5511999999999',
      hasPixKey: s.pixKey.trim().length > 0 || locks.mercadoPagoApiActive,
      hasMercadoPagoUrl:
        sanitizeHttpUrl(s.mercadoPagoUrl).length > 0 || locks.mercadoPagoApiActive,
    });
  });

  app.post('/api/funnel', funnelLimiter, async (req, res) => {
    try {
      const { sessionId, eventType, deviceType, productId } = req.body ?? {};
      const allowedEvents = new Set([
        'page_view',
        'vitrine_interact',
        'add_to_cart',
        'checkout_open',
      ]);
      const allowedDevices = new Set(['mobile', 'desktop']);
      if (
        typeof sessionId !== 'string' ||
        sessionId.length < 4 ||
        sessionId.length > 64 ||
        !allowedEvents.has(eventType) ||
        !allowedDevices.has(deviceType)
      ) {
        res.status(400).json({ error: 'Parâmetros de evento inválidos.' });
        return;
      }
      await recordFunnelEvent({
        sessionId,
        eventType,
        deviceType: deviceType as DeviceType,
        productId: typeof productId === 'number' ? productId : null,
      });
      res.status(201).json({ ok: true });
    } catch (error) {
      console.error('Funnel event insert failed:', error);
      res.status(500).json({ error: 'Erro ao registrar métrica.' });
    }
  });

  app.post('/api/checkout', checkoutLimiter, async (req, res) => {
    try {
      const {
        customerName,
        customerEmail,
        customerWhatsapp,
        items,
        couponCode,
        paymentMethod,
        deviceType,
        sessionId,
      } = req.body ?? {};

      if (typeof customerName !== 'string' || customerName.trim().length < 2) {
        res.status(400).json({ error: 'Informe seu nome completo.' });
        return;
      }
      const safeEmail = typeof customerEmail === 'string' ? customerEmail.trim().toLowerCase() : '';
      if (safeEmail && !isValidEmail(safeEmail)) {
        res.status(400).json({ error: 'Informe um e-mail válido.' });
        return;
      }
      const digitsOnly =
        typeof customerWhatsapp === 'string' ? customerWhatsapp.replace(/\D/g, '') : '';
      if (digitsOnly.length < 10 || digitsOnly.length > 13) {
        res.status(400).json({ error: 'Informe um número de WhatsApp válido com DDD.' });
        return;
      }
      if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
        res.status(400).json({ error: 'Sacola vazia ou inválida.' });
        return;
      }

      const cleanItems: Array<{ productId: number; quantity: number }> = [];
      for (const raw of items) {
        const pid = Number(raw?.productId);
        const qty = Number(raw?.quantity);
        if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0 || qty > 50) {
          res.status(400).json({ error: 'Quantidade ou produto inválido.' });
          return;
        }
        cleanItems.push({ productId: pid, quantity: qty });
      }

      const validMethods = new Set<PaymentMethod>(['PIX', 'MERCADO_PAGO', 'WHATSAPP']);
      if (!validMethods.has(paymentMethod)) {
        res.status(400).json({ error: 'Método de pagamento inválido.' });
        return;
      }

      const safeDevice: DeviceType = deviceType === 'mobile' ? 'mobile' : 'desktop';
      const safeSession =
        typeof sessionId === 'string' && sessionId.length >= 4 ? sessionId.slice(0, 64) : 'anon';

      const storeSettings = await getStoreSettings();
      const hasMercadoPagoAccess = Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim());
      if (
        paymentMethod === 'PIX' &&
        !hasMercadoPagoAccess &&
        !storeSettings.pixKey.trim()
      ) {
        res.status(503).json({ error: 'Pagamento por PIX ainda não está configurado.' });
        return;
      }
      if (paymentMethod === 'PIX' && hasMercadoPagoAccess && !isValidEmail(safeEmail)) {
        res.status(400).json({ error: 'Informe um e-mail válido para gerar o PIX.' });
        return;
      }
      if (paymentMethod === 'WHATSAPP' && !storeSettings.whatsappNumber.trim()) {
        res.status(503).json({ error: 'Atendimento por WhatsApp ainda não está configurado.' });
        return;
      }
      if (
        paymentMethod === 'MERCADO_PAGO' &&
        !process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim() &&
        !sanitizeHttpUrl(storeSettings.mercadoPagoUrl)
      ) {
        res.status(503).json({ error: 'Checkout Mercado Pago ainda não está configurado.' });
        return;
      }

      const receipt = await createOrderTransaction({
        customerName: customerName.trim().slice(0, 80),
        customerEmail: safeEmail.slice(0, 254),
        customerWhatsapp: customerWhatsapp.trim().slice(0, 24),
        items: cleanItems,
        couponCode: typeof couponCode === 'string' ? couponCode : undefined,
        paymentMethod,
        deviceType: safeDevice,
        sessionId: safeSession,
      });

      const formatBRL = (cents: number) =>
        (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

      const pixKeyConfigured = storeSettings.pixKey.trim().length > 0 || hasMercadoPagoAccess;
      const effectivePixKey = storeSettings.pixKey.trim();

      let pixCode: string | undefined;
      let pixFallback = false;
      if (paymentMethod === 'PIX' && hasMercadoPagoAccess) {
        let mpPayment: { paymentId: string; pixCode: string } | undefined;
        try {
          mpPayment = await createMercadoPagoPixPayment({
            orderCode: receipt.orderCode,
            totalCents: receipt.totalCents,
            customerName: receipt.customerName,
            customerEmail: safeEmail,
          });
        } catch (error) {
          console.warn('Mercado Pago PIX creation failed; checking static PIX fallback.');
          if (!effectivePixKey) {
            console.error('Static PIX fallback is not configured.', error);
            await cancelPendingCheckout(receipt.orderCode);
            res.status(502).json({ error: 'Não foi possível gerar o pagamento PIX.' });
            return;
          }
          pixCode = buildPixBrCode({
            pixKey: effectivePixKey,
            receiverName: storeSettings.pixReceiverName,
            city: storeSettings.pixCity,
            amountCents: receipt.totalCents,
            txId: receipt.orderCode,
          });
          pixFallback = true;
        }
        if (mpPayment) {
          if (!(await attachPaymentId(receipt.orderCode, mpPayment.paymentId))) {
            await cancelPendingCheckout(receipt.orderCode);
            res.status(502).json({ error: 'Não foi possível vincular o pagamento ao pedido.' });
            return;
          }
          pixCode = mpPayment.pixCode;
        }
      } else if (paymentMethod === 'PIX') {
        pixCode = buildPixBrCode({
          pixKey: effectivePixKey,
          receiverName: storeSettings.pixReceiverName,
          city: storeSettings.pixCity,
          amountCents: receipt.totalCents,
          txId: receipt.orderCode,
        });
      }

      let mercadoPagoRef: string | undefined;
      let mercadoPagoUrl: string | undefined;
      if (paymentMethod === 'MERCADO_PAGO') {
        if (hasMercadoPagoAccess) {
          try {
            const mpResult = await createMercadoPagoPreference({
              orderCode: receipt.orderCode,
              items: receipt.items,
              discountCents: receipt.discountCents,
              shippingCents: receipt.shippingCents,
              couponCode: receipt.couponCode,
              customerName: receipt.customerName,
              customerEmail: safeEmail,
            });
            mercadoPagoRef = mpResult.preferenceId;
            mercadoPagoUrl = mpResult.initPoint;
          } catch (error) {
            console.error('Mercado Pago preference creation failed:', error);
            await cancelPendingCheckout(receipt.orderCode);
            res.status(502).json({ error: 'Não foi possível iniciar o checkout Mercado Pago.' });
            return;
          }
        } else {
          mercadoPagoUrl = sanitizeHttpUrl(storeSettings.mercadoPagoUrl) || undefined;
        }
        if (!mercadoPagoUrl) {
          await cancelPendingCheckout(receipt.orderCode);
          res.status(502).json({ error: 'Não foi possível iniciar o checkout Mercado Pago.' });
          return;
        }
      }

      const itemLines = receipt.items
        .map((i) => `• ${i.quantity}x ${i.name} (${formatBRL(i.lineTotalCents)})`)
        .join('\n');
      const waText = encodeURIComponent(
        `Olá! Gostaria de confirmar meu pedido *${receipt.orderCode}* no *${storeSettings.brandName}*:\n\n${itemLines}\n\nTotal: *${formatBRL(
          receipt.totalCents
        )}*\nPagamento: ${paymentMethod}\nCliente: ${receipt.customerName}\nWhatsApp: ${receipt.customerWhatsapp}`
      );
      const waPhone = storeSettings.whatsappNumber.replace(/\D/g, '');
      const whatsappUrl = `https://wa.me/${waPhone}?text=${waText}`;
      res.status(201).json({
        receipt: {
          ...receipt,
          pixCode,
          pixFallback,
          pixKeyConfigured,
          mercadoPagoRef,
          mercadoPagoUrl,
          whatsappUrl,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao processar pedido.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/webhooks/mercadopago', async (req, res) => {
    const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim();
    if (!secret) {
      res.status(503).json({ error: 'Webhook do Mercado Pago não configurado.' });
      return;
    }

    const rawPaymentId = req.body?.data?.id ?? req.query['data.id'] ?? req.query.id;
    const paymentId =
      typeof rawPaymentId === 'string' || typeof rawPaymentId === 'number'
        ? String(rawPaymentId)
        : '';
    if (
      !paymentId ||
      !/^\d+$/.test(paymentId) ||
      !verifyMercadoPagoSignature({
        paymentId,
        requestId: req.get('x-request-id') ?? '',
        signatureHeader: req.get('x-signature') ?? '',
        secret,
      })
    ) {
      res.status(401).json({ error: 'Assinatura do webhook inválida.' });
      return;
    }

    const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim();
    if (!accessToken) {
      res.status(503).json({ error: 'Consulta do Mercado Pago não configurada.' });
      return;
    }

    try {
      const paymentResponse = await fetch(
        `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!paymentResponse.ok) {
        console.error(`Mercado Pago payment lookup failed with HTTP ${paymentResponse.status}.`);
        res.status(502).json({ error: 'Não foi possível confirmar o pagamento.' });
        return;
      }

      const payment = (await paymentResponse.json()) as {
        id?: string | number;
        status?: string;
        external_reference?: string;
        transaction_amount?: number;
        currency_id?: string;
      };
      if (String(payment.id) !== paymentId) {
        res.status(502).json({ error: 'Resposta inconsistente do Mercado Pago.' });
        return;
      }
      if (payment.status !== 'approved') {
        res.status(200).json({ ok: true, ignored: true });
        return;
      }
      if (
        typeof payment.external_reference !== 'string' ||
        typeof payment.transaction_amount !== 'number' ||
        payment.currency_id !== 'BRL'
      ) {
        res.status(422).json({ error: 'Dados de pagamento incompletos.' });
        return;
      }

      const orderResult = await pool.query<{ total_cents: number }>(
        'SELECT total_cents FROM orders WHERE order_code=$1',
        [payment.external_reference]
      );
      const order = orderResult.rows[0];
      if (!order) {
        res.status(404).json({ error: 'Pedido associado ao pagamento não encontrado.' });
        return;
      }
      if (Math.round(payment.transaction_amount * 100) !== Number(order.total_cents)) {
        res.status(422).json({ error: 'Valor do pagamento não corresponde ao pedido.' });
        return;
      }

      const marked = await markOrderPaid(payment.external_reference, paymentId);
      if (marked === 'conflict') {
        res.status(409).json({ error: 'Pedido já associado a outro pagamento.' });
        return;
      }
      if (marked === 'not_found') {
        res.status(404).json({ error: 'Pedido associado ao pagamento não encontrado.' });
        return;
      }
      res.status(200).json({ ok: true, alreadyProcessed: marked === 'already_paid' });
    } catch (error) {
      console.error('Mercado Pago webhook processing failed:', error);
      res.status(502).json({ error: 'Falha ao processar notificação de pagamento.' });
    }
  });

  // Admin Auth & Management API (strictly disabled when APP_MODE=storefront)
  if (APP_MODE === 'storefront') {
    app.use('/api/admin', (_req, res) => {
      res.status(404).json({ error: 'Not found' });
    });
  } else {
    app.use('/api/admin', requireSameOriginAdmin, adminLimiter);
  }

  app.get('/api/admin/status', async (_req, res) => {
    const hasDbHash = Boolean(await getSetting('admin_password_hash'));
    res.json({
      needsSetup: false,
      usingEnvPasscode: false,
      hasAdminEmail: Boolean(await getConfiguredAdminEmail()),
      adminReady: hasDbHash,
    });
  });

  app.post('/api/admin/login', authLimiter, async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
      res.status(400).json({ error: 'Informe a senha de acesso.' });
      return;
    }

    const normalizedEmail = normalizeEmail(email);
    const configuredEmail = await getConfiguredAdminEmail();
    const storedHash = await getSetting('admin_password_hash');
    if (!storedHash) {
      res.status(503).json({ error: 'O administrador inicial ainda não foi provisionado.' });
      return;
    }
    const emailOk = configuredEmail ? safeStringCompare(normalizedEmail, configuredEmail) : false;
    const passwordOk = await verifyScryptPassword(password, storedHash);
    if (!emailOk || !passwordOk) {
      res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      return;
    }
    res.json({ token: issueAdminToken(normalizedEmail) });
  });

  app.post('/api/admin/password', authLimiter, requireAdminAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'Informe a senha atual e a nova senha.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'A nova senha deve ter entre 8 e 128 caracteres.' });
      return;
    }
    const storedHash = await getSetting('admin_password_hash');
    if (!storedHash || !(await verifyScryptPassword(currentPassword, storedHash))) {
      res.status(401).json({ error: 'Senha atual incorreta.' });
      return;
    }
    await setSetting('admin_password_hash', await hashPassword(newPassword));
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdminAuth, async (_req, res) => {
    res.json({
      products: await listProducts(),
      analytics: await getAdminAnalytics(),
      orders: await listOrdersAdmin(),
      storeSettings: await getStoreSettings(),
      envLocks: getAdminEnvLocks(),
    });
  });

  app.patch('/api/admin/orders/:id', requireAdminAuth, async (req, res) => {
    const id = Number(req.params.id);
    const status = req.body?.status;
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de pedido inválido.' });
      return;
    }
    if (!ORDER_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Status de pedido inválido.' });
      return;
    }
    try {
      const updated = await updateOrderStatus(id, status);
      if (!updated) {
        res.status(404).json({ error: 'Pedido não encontrado.' });
        return;
      }
      res.json({ ok: true, status });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro ao atualizar pedido.';
      res.status(409).json({ error: message });
    }
  });

  app.put('/api/admin/settings', requireAdminAuth, async (req, res) => {
    const {
      whatsappNumber,
      pixKey,
      pixReceiverName,
      pixCity,
      mercadoPagoUrl,
      freeShippingMinCents,
      standardShippingCents,
    } = req.body ?? {};

    if (whatsappNumber !== undefined && typeof whatsappNumber === 'string') {
      const digits = whatsappNumber.replace(/\D/g, '');
      if (digits.length > 0 && (digits.length < 10 || digits.length > 15)) {
        res.status(400).json({
          error: 'Número de WhatsApp inválido. Use DDI + DDD + número.',
        });
        return;
      }
    }

    if (mercadoPagoUrl !== undefined && typeof mercadoPagoUrl === 'string' && mercadoPagoUrl.trim() !== '') {
      if (!sanitizeHttpUrl(mercadoPagoUrl)) {
        res.status(400).json({
          error: 'Link do Mercado Pago inválido. Informe uma URL iniciando com https://',
        });
        return;
      }
    }

    const saved = await updateStoreSettings({
      whatsappNumber: typeof whatsappNumber === 'string' ? whatsappNumber : undefined,
      pixKey: typeof pixKey === 'string' ? pixKey : undefined,
      pixReceiverName: typeof pixReceiverName === 'string' ? pixReceiverName : undefined,
      pixCity: typeof pixCity === 'string' ? pixCity : undefined,
      mercadoPagoUrl:
        typeof mercadoPagoUrl === 'string' ? sanitizeHttpUrl(mercadoPagoUrl) : undefined,
      freeShippingMinCents:
        typeof freeShippingMinCents === 'number' && Number.isFinite(freeShippingMinCents)
          ? freeShippingMinCents
          : undefined,
      standardShippingCents:
        typeof standardShippingCents === 'number' && Number.isFinite(standardShippingCents)
          ? standardShippingCents
          : undefined,
    });

    res.json({ storeSettings: saved, envLocks: getAdminEnvLocks() });
  });

  const ALLOWED_CATEGORIES = new Set<Product['category']>([
    'Óleos & CBD',
    'Massagem',
    'Lubrificantes',
    'Cachaças Artesanais',
  ]);
  const ALLOWED_IMAGE_KEYS = new Set<ImageKey>([
    'elixir_oil',
    'lubri_oil',
    'seiva_jambu',
    'ouro_liquido',
    'uv_flower',
    'massage_elixir',
    'terpene_salts',
    'live_rosin',
  ]);

  app.post('/api/admin/products', requireAdminAuth, async (req, res) => {
    const {
      name,
      subtitle,
      category,
      volumeLabel,
      description,
      priceCents,
      stock,
      bottleStock,
      restockQty,
      badge,
      imageKey,
      imageUrl,
    } = req.body ?? {};

    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Informe o nome do produto.' });
      return;
    }
    if (!ALLOWED_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Categoria inválida.' });
      return;
    }
    if (typeof priceCents !== 'number' || !Number.isFinite(priceCents) || priceCents < 0) {
      res.status(400).json({ error: 'Preço inválido.' });
      return;
    }
    if (imageUrl !== undefined && !isValidProductImageUrl(imageUrl)) {
      res.status(400).json({ error: 'URL de imagem inválida ou arquivo muito grande.' });
      return;
    }

    const created = await createProductAdmin({
      name,
      subtitle: typeof subtitle === 'string' ? subtitle : undefined,
      category,
      volumeLabel: typeof volumeLabel === 'string' && volumeLabel.trim() ? volumeLabel : 'Unidade',
      description: typeof description === 'string' ? description : undefined,
      priceCents,
      stock: typeof stock === 'number' && Number.isFinite(stock) && stock >= 0 ? stock : 0,
      bottleStock:
        typeof bottleStock === 'number' && Number.isFinite(bottleStock) && bottleStock >= 0
          ? bottleStock
          : 0,
      restockQty:
        typeof restockQty === 'number' && Number.isFinite(restockQty) && restockQty >= 0
          ? restockQty
          : 0,
      badge: typeof badge === 'string' ? badge : undefined,
      imageKey: ALLOWED_IMAGE_KEYS.has(imageKey) ? imageKey : 'elixir_oil',
      imageUrl: typeof imageUrl === 'string' ? imageUrl.trim() : undefined,
    });
    res.status(201).json({ product: created });
  });

  app.post('/api/admin/products/:id/bottle', requireAdminAuth, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de produto inválido.' });
      return;
    }
    const rawCount = Number(req.body?.count ?? 1);
    const count = Number.isInteger(rawCount) && rawCount > 0 ? rawCount : 1;
    try {
      const updated = await bottleFromEmptyAdmin(id, count);
      res.json({ product: updated });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao envasar frasco.';
      res.status(400).json({ error: message });
    }
  });

  app.patch('/api/admin/products/:id', requireAdminAuth, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de produto inválido.' });
      return;
    }
    const {
      name,
      subtitle,
      category,
      volumeLabel,
      description,
      priceCents,
      stock,
      bottleStock,
      restockQty,
      badge,
      featured,
      imageUrl,
    } = req.body ?? {};
    if (
      priceCents !== undefined &&
      (typeof priceCents !== 'number' || !Number.isFinite(priceCents) || priceCents < 0)
    ) {
      res.status(400).json({ error: 'Preço inválido.' });
      return;
    }
    if (
      stock !== undefined &&
      (typeof stock !== 'number' || !Number.isFinite(stock) || stock < 0)
    ) {
      res.status(400).json({ error: 'Estoque inválido.' });
      return;
    }
    if (
      bottleStock !== undefined &&
      (typeof bottleStock !== 'number' || !Number.isFinite(bottleStock) || bottleStock < 0)
    ) {
      res.status(400).json({ error: 'Quantidade de frascos inválida.' });
      return;
    }
    if (
      restockQty !== undefined &&
      (typeof restockQty !== 'number' || !Number.isFinite(restockQty) || restockQty < 0)
    ) {
      res.status(400).json({ error: 'Quantidade para compra inválida.' });
      return;
    }
    if (category !== undefined && !ALLOWED_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Categoria inválida.' });
      return;
    }
    if (imageUrl !== undefined && !isValidProductImageUrl(imageUrl)) {
      res.status(400).json({ error: 'URL de imagem inválida ou arquivo muito grande.' });
      return;
    }

    const updated = await updateProductAdmin(id, {
      name: typeof name === 'string' ? name : undefined,
      subtitle: typeof subtitle === 'string' ? subtitle : undefined,
      category,
      volumeLabel: typeof volumeLabel === 'string' ? volumeLabel : undefined,
      description: typeof description === 'string' ? description : undefined,
      priceCents,
      stock,
      bottleStock,
      restockQty,
      badge,
      featured,
      imageUrl: typeof imageUrl === 'string' ? imageUrl.trim() : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    res.json({ product: updated });
  });

  app.get('/api/admin/leads.csv', requireAdminAuth, async (_req, res) => {
    const orders = await listOrdersAdmin();
    const header = [
      'Codigo',
      'Nome',
      'WhatsApp',
      'Itens',
      'Cupom',
      'Subtotal_BRL',
      'Desconto_BRL',
      'Desconto_PIX_BRL',
      'Frete_BRL',
      'Total_BRL',
      'Metodo',
      'Dispositivo',
      'Status',
      'Data',
    ].join(',');

    const formatCents = (c: number) => (c / 100).toFixed(2);
    const lines = orders.map((o) =>
      [
        sanitizeCsvField(o.orderCode),
        sanitizeCsvField(o.customerName),
        sanitizeCsvField(o.customerWhatsapp),
        sanitizeCsvField(o.itemsSummary),
        sanitizeCsvField(o.couponCode ?? ''),
        sanitizeCsvField(formatCents(o.subtotalCents)),
        sanitizeCsvField(formatCents(o.discountCents)),
        sanitizeCsvField(formatCents(o.pixDiscountCents)),
        sanitizeCsvField(formatCents(o.shippingCents)),
        sanitizeCsvField(formatCents(o.totalCents)),
        sanitizeCsvField(o.paymentMethod),
        sanitizeCsvField(o.deviceType),
        sanitizeCsvField(o.status),
        sanitizeCsvField(o.createdAt),
      ].join(',')
    );

    const csv = `\uFEFF${[header, ...lines].join('\r\n')}`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="jardim-de-khemi-leads.csv"');
    res.send(csv);
  });

  const isProd = process.env.NODE_ENV === 'production';
  app.use((req, res, next) => {
    if (
      APP_MODE === 'storefront' &&
      (req.path === '/admin' || req.path.startsWith('/admin/'))
    ) {
      res.status(404).end();
      return;
    }
    next();
  });

  if (isProd && APP_MODE === 'storefront' && !process.env.VERCEL) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use((_req, res) => {
      res.status(404).json({ error: 'Not found' });
    });
  }

  return app;
}

if (!process.env.VERCEL) {
  createApp()
    .then((app) => {
      const server = app.listen(PORT, '0.0.0.0', () => {
        console.log(`O Jardim de Khemi server running on http://0.0.0.0:${PORT}`);
      });
      const shutdown = () => {
        server.close(async () => {
          await endDatabasePool();
          process.exit(0);
        });
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    })
    .catch(async (error: unknown) => {
      console.error('Server startup failed:', error);
      await endDatabasePool().catch(() => undefined);
      process.exitCode = 1;
    });
}

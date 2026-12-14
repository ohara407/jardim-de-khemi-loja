import crypto from 'node:crypto';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import type {
  AdminAnalytics,
  AdminEnvLocks,
  AdminOrderRow,
  DeviceType,
  FunnelDeviceStats,
  ImageKey,
  Model3DType,
  PaymentMethod,
  Product,
  StoreSettings,
} from '../types.ts';

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error('DATABASE_URL precisa estar configurada para conectar ao PostgreSQL.');
}

export const pool = new Pool({
  connectionString,
  max: Number(process.env.PG_POOL_MAX) || 10,
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 30_000,
});

interface ProductRow extends QueryResultRow {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  category: Product['category'];
  price_cents: number;
  stock: number;
  bottle_stock: number;
  restock_qty: number;
  badge: string;
  coa_batch: string;
  thc_cbd_ratio: string;
  volume_label: string;
  terpenes: string;
  description: string;
  image_key: ImageKey;
  image_url: string;
  model_type: Model3DType;
  featured: boolean;
  sort_order: number;
  updated_at: Date | string;
}

const mapProduct = (row: ProductRow): Product => ({
  id: Number(row.id),
  slug: row.slug,
  name: row.name,
  subtitle: row.subtitle,
  category: row.category,
  priceCents: Number(row.price_cents),
  stock: Number(row.stock),
  bottleStock: Number(row.bottle_stock),
  restockQty: Number(row.restock_qty),
  badge: row.badge,
  coaBatch: row.coa_batch,
  thcCbdRatio: row.thc_cbd_ratio,
  volumeLabel: row.volume_label,
  terpenes: row.terpenes,
  description: row.description,
  imageKey: row.image_key,
  imageUrl: row.image_url ?? '',
  modelType: row.model_type,
  featured: Boolean(row.featured),
  sortOrder: Number(row.sort_order),
  updatedAt: new Date(row.updated_at).toISOString(),
});

async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function initializeDatabase(): Promise<void> {
  const { readFile } = await import('node:fs/promises');
  const { resolve } = await import('node:path');
  await inTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [2_026_120_8]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    for (const version of [
      '001_initial',
      '002_customer_email',
      '003_product_image_url',
      '004_catalogo_aprovado',
      '005_nome_marca',
      '006_imagens_aprovadas',
    ]) {
      const migration = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [
        version,
      ]);
      if (migration.rowCount === 0) {
        const sql = await readFile(resolve(process.cwd(), 'migrations', `${version}.sql`), 'utf8');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [version]);
      }
    }
  });

  const products = [
    {
      slug: 'oleo-de-cbd-15ml',
      name: 'Néctar Kush',
      subtitle: 'Óleo de CBD · 15 ml',
      category: 'Óleos & CBD',
      price: 12000,
      stock: 1,
      bottles: 2,
      restock: 10,
      badge: '15 ml',
      batch: 'KHM-CBD-15',
      ratio: 'CBD Concentrado',
      volume: '15 ml · Conta-Gotas UV',
      terpenes: 'Mirceno · Linalol · Beta-Cariofileno',
      description:
        'A essência da matéria em sua forma mais concentrada. Néctar Kush integra a pesquisa botânica de O Jardim de Khemi, explorando os fitocanabinoides em uma composição de base oleosa.',
      image: 'elixir_oil',
      model: 'dropper',
    },
    {
      slug: 'oleo-de-massagem-30ml',
      name: 'Toque de Khemi',
      subtitle: 'Óleo de massagem · 30 ml',
      category: 'Massagem',
      price: 7000,
      stock: 1,
      bottles: 0,
      restock: 10,
      badge: '30 ml',
      batch: 'KHM-MSG-30',
      ratio: 'Uso Tópico Botânico',
      volume: '30 ml · Frasco Dosador Âmbar',
      terpenes: 'Neroli · Cedro · Lavanda Fina',
      description:
        'O cuidado começa pelo toque. Composição oleosa desenvolvida para acompanhar massagens e momentos de cuidado corporal, com inspiração na relação ancestral entre mãos, óleos e matéria viva.',
      image: 'massage_elixir',
      model: 'pump',
    },
    {
      slug: 'lubri-10ml',
      name: 'Seiva de Jambu',
      subtitle: 'Lubrificante botânico · 10 ml',
      category: 'Lubrificantes',
      price: 6000,
      stock: 1,
      bottles: 12,
      restock: 10,
      badge: '10 ml',
      batch: 'KHM-LUB-10',
      ratio: 'Botânico Íntimo',
      volume: '10 ml · Conta-Gotas de Precisão',
      terpenes: 'Óleo de coco · Jambu concentrado',
      description:
        'Da exuberância da flora brasileira nasce uma investigação sobre o toque e a sensorialidade. Composição com óleo de coco, jambu concentrado e fitocanabinoides. Base oleosa: não compatível com preservativos de látex.',
      image: 'seiva_jambu',
      model: 'dropper',
    },
    {
      slug: 'ouro-liquido-10ml',
      name: 'Ouro Líquido',
      subtitle: 'Preparação oleosa botânica · 10 ml',
      category: 'Lubrificantes',
      price: 6000,
      stock: 5,
      bottles: 10,
      restock: 10,
      badge: '10 ml',
      batch: 'KHM-ORO-10',
      ratio: 'Infusão botânica',
      volume: '10 ml · Frasco Oleoso',
      terpenes: 'Pussy Kush · Fitocanabinoides',
      description:
        'Uma composição que reúne diferentes expressões da pesquisa botânica de O Jardim de Khemi. Óleo de coco purificado e fitocanabinoides. Base oleosa: não compatível com preservativos de látex.',
      image: 'ouro_liquido',
      model: 'dropper',
    },
    {
      slug: 'cachaca-jambu-200ml',
      name: 'Jardim Elétrico',
      subtitle: 'Cachaça de Jambu · 200 ml',
      category: 'Cachaças Artesanais',
      price: 3000,
      stock: 0,
      bottles: 10,
      restock: 0,
      badge: '200 ml',
      batch: 'KHM-JMB-200',
      ratio: 'Flor de Jambu',
      volume: '200 ml · Garrafa Artesanal',
      terpenes: 'Espilantol · Notas Herbáceas Frescas',
      description:
        'Uma expressão da flora brasileira em diálogo com a tradição da cachaça. Inspirada na singularidade do jambu, esta criação explora sabores e sensações da biodiversidade brasileira.',
      image: 'terpene_salts',
      model: 'salt_jar',
    },
    {
      slug: 'cachaca-jambu-cannabis-200ml',
      name: 'Verde Arcano',
      subtitle: 'Estudo de composição botânica · 200 ml',
      category: 'Cachaças Artesanais',
      price: 3000,
      stock: 4,
      bottles: 10,
      restock: 0,
      badge: '200 ml',
      batch: 'KHM-JMC-200',
      ratio: 'Jambu + Cannabis',
      volume: '200 ml · Garrafa Esmeralda',
      terpenes: 'Espilantol · Limoneno · Pineno Herbal',
      description:
        'Duas espécies, um universo de possibilidades. Estudo experimental de O Jardim de Khemi sobre o encontro entre jambu e Cannabis.',
      image: 'uv_flower',
      model: 'uv_jar',
    },
    {
      slug: 'cachaca-pimenta-y-canela-200ml',
      name: 'Brasa Dourada',
      subtitle: 'Cachaça de Pimenta e Canela · 200 ml',
      category: 'Cachaças Artesanais',
      price: 3000,
      stock: 10,
      bottles: 10,
      restock: 0,
      badge: '200 ml',
      batch: 'KHM-PMC-200',
      ratio: 'Pimenta & Canela',
      volume: '200 ml · Garrafa Artesanal',
      terpenes: 'Capsaicina · Cinamaldeído · Cravo',
      description:
        'O encontro entre o calor das especiarias e a tradição da cachaça brasileira. Pimenta e canela encontram a cachaça em uma investigação sobre aromas, contrastes e especiarias.',
      image: 'live_rosin',
      model: 'rosin_jar',
    },
  ];

  await inTransaction(async (client) => {
    for (const [index, product] of products.entries()) {
      await client.query(
        `INSERT INTO products (
          slug, name, subtitle, category, price_cents, stock, bottle_stock, restock_qty,
          badge, coa_batch, thc_cbd_ratio, volume_label, terpenes, description,
          image_key, model_type, featured, sort_order
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,TRUE,$17)
        ON CONFLICT (slug) DO NOTHING`,
        [
          product.slug,
          product.name,
          product.subtitle,
          product.category,
          product.price,
          product.stock,
          product.bottles,
          product.restock,
          product.badge,
          product.batch,
          product.ratio,
          product.volume,
          product.terpenes,
          product.description,
          product.image,
          product.model,
          index + 1,
        ]
      );
    }

    await client.query(
      `INSERT INTO admin_settings(key, value) VALUES ('store_brand_name', 'O Jardim de Khemi')
       ON CONFLICT (key) DO NOTHING`
    );
  });
}

export async function listProducts(): Promise<Product[]> {
  const result = await pool.query<ProductRow>(
    'SELECT * FROM products ORDER BY sort_order ASC, id ASC'
  );
  return result.rows.map(mapProduct);
}

type ProductUpdates = {
  name?: string;
  subtitle?: string;
  category?: Product['category'];
  volumeLabel?: string;
  description?: string;
  priceCents?: number;
  stock?: number;
  bottleStock?: number;
  restockQty?: number;
  badge?: string;
  featured?: boolean;
  imageUrl?: string;
};

export async function updateProductAdmin(
  id: number,
  updates: ProductUpdates
): Promise<Product | null> {
  return inTransaction(async (client) => {
    const selected = await client.query<ProductRow>('SELECT * FROM products WHERE id=$1 FOR UPDATE', [
      id,
    ]);
    const existing = selected.rows[0];
    if (!existing) return null;
    await client.query(
      `UPDATE products SET
        name=$1, subtitle=$2, category=$3, volume_label=$4, description=$5,
        price_cents=$6, stock=$7, bottle_stock=$8, restock_qty=$9, badge=$10,
        featured=$11, image_url=$12, updated_at=NOW()
       WHERE id=$13`,
      [
        typeof updates.name === 'string' && updates.name.trim()
          ? updates.name.trim().slice(0, 80)
          : existing.name,
        typeof updates.subtitle === 'string' && updates.subtitle.trim()
          ? updates.subtitle.trim().slice(0, 120)
          : existing.subtitle,
        updates.category ?? existing.category,
        typeof updates.volumeLabel === 'string' && updates.volumeLabel.trim()
          ? updates.volumeLabel.trim().slice(0, 48)
          : existing.volume_label,
        typeof updates.description === 'string' && updates.description.trim()
          ? updates.description.trim().slice(0, 600)
          : existing.description,
        typeof updates.priceCents === 'number' && Number.isFinite(updates.priceCents)
          ? Math.round(Math.max(0, updates.priceCents))
          : existing.price_cents,
        typeof updates.stock === 'number' && Number.isFinite(updates.stock)
          ? Math.floor(Math.max(0, updates.stock))
          : existing.stock,
        typeof updates.bottleStock === 'number' && Number.isFinite(updates.bottleStock)
          ? Math.floor(Math.max(0, updates.bottleStock))
          : existing.bottle_stock,
        typeof updates.restockQty === 'number' && Number.isFinite(updates.restockQty)
          ? Math.floor(Math.max(0, updates.restockQty))
          : existing.restock_qty,
        typeof updates.badge === 'string' ? updates.badge.trim().slice(0, 32) : existing.badge,
        typeof updates.featured === 'boolean' ? updates.featured : existing.featured,
        updates.imageUrl ?? existing.image_url ?? '',
        id,
      ]
    );
    const updated = await client.query<ProductRow>('SELECT * FROM products WHERE id=$1', [id]);
    return mapProduct(updated.rows[0]);
  });
}

export async function bottleFromEmptyAdmin(id: number, count = 1): Promise<Product> {
  return inTransaction(async (client) => {
    const selected = await client.query<ProductRow>('SELECT * FROM products WHERE id=$1 FOR UPDATE', [
      id,
    ]);
    const product = selected.rows[0];
    if (!product) throw new Error('Produto não encontrado.');
    const quantity = Math.max(1, Math.floor(count));
    if (Number(product.bottle_stock) < quantity) {
      throw new Error(`Sem frascos vazios suficientes para ${product.name}.`);
    }
    const updated = await client.query<ProductRow>(
      `UPDATE products SET stock=stock+$1, bottle_stock=bottle_stock-$1, updated_at=NOW()
       WHERE id=$2 RETURNING *`,
      [quantity, id]
    );
    return mapProduct(updated.rows[0]);
  });
}

export async function createProductAdmin(input: {
  name: string;
  subtitle?: string;
  category: Product['category'];
  volumeLabel: string;
  description?: string;
  priceCents: number;
  stock: number;
  bottleStock: number;
  restockQty: number;
  badge?: string;
  imageKey?: ImageKey;
  imageUrl?: string;
}): Promise<Product> {
  const cleanName = input.name.trim().slice(0, 80);
  const baseSlug =
    cleanName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'produto';
  return inTransaction(async (client) => {
    const maxOrder = await client.query<{ m: number }>(
      'SELECT COALESCE(MAX(sort_order),0)::int AS m FROM products'
    );
    const inserted = await client.query<ProductRow>(
      `INSERT INTO products (
        slug,name,subtitle,category,price_cents,stock,bottle_stock,restock_qty,badge,
        coa_batch,thc_cbd_ratio,volume_label,terpenes,description,image_url,image_key,model_type,featured,sort_order
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'dropper',TRUE,$17)
      RETURNING *`,
      [
        `${baseSlug}-${crypto.randomInt(100, 999)}-${crypto.randomBytes(3).toString('hex')}`,
        cleanName,
        (input.subtitle || `Preparação Artesanal · ${input.volumeLabel}`).trim().slice(0, 120),
        input.category,
        Math.max(0, Math.round(input.priceCents)),
        Math.max(0, Math.floor(input.stock)),
        Math.max(0, Math.floor(input.bottleStock)),
        Math.max(0, Math.floor(input.restockQty)),
        (input.badge ?? input.volumeLabel).trim().slice(0, 32),
        `KHM-${crypto.randomInt(100, 999)}`,
        input.category,
        input.volumeLabel.trim().slice(0, 48),
        'Botânico Natural',
        (input.description || 'Preparação artesanal de O Jardim de Khemi em pequeno lote.').trim().slice(
          0,
          600
        ),
        input.imageUrl ?? '',
        input.imageKey ?? 'elixir_oil',
        (maxOrder.rows[0]?.m ?? 0) + 1,
      ]
    );
    return mapProduct(inserted.rows[0]);
  });
}

export async function createOrderTransaction(input: {
  customerName: string;
  customerEmail: string;
  customerWhatsapp: string;
  items: Array<{ productId: number; quantity: number }>;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  deviceType: DeviceType;
  sessionId: string;
}) {
  return inTransaction(async (client) => {
    let subtotalCents = 0;
    const resolvedItems: Array<{
      productId: number;
      name: string;
      quantity: number;
      unitPriceCents: number;
      lineTotalCents: number;
    }> = [];
    const quantities = new Map<number, number>();
    for (const item of input.items) {
      const merged = (quantities.get(item.productId) ?? 0) + item.quantity;
      if (merged <= 0 || merged > 50) throw new Error('Quantidade máxima por produto excedida.');
      quantities.set(item.productId, merged);
    }

    for (const [productId, quantity] of [...quantities.entries()].sort((a, b) => a[0] - b[0])) {
      const result = await client.query<ProductRow>(
        'SELECT * FROM products WHERE id=$1 FOR UPDATE',
        [productId]
      );
      const product = result.rows[0];
      if (!product) throw new Error(`Produto #${productId} não encontrado.`);
      if (Number(product.stock) < quantity) {
        throw new Error(`Estoque insuficiente para ${product.name} (disponível: ${product.stock}).`);
      }
      await client.query(
        'UPDATE products SET stock=stock-$1, updated_at=NOW() WHERE id=$2',
        [quantity, productId]
      );
      const lineTotalCents = Number(product.price_cents) * quantity;
      subtotalCents += lineTotalCents;
      resolvedItems.push({
        productId: Number(product.id),
        name: product.name,
        quantity,
        unitPriceCents: Number(product.price_cents),
        lineTotalCents,
      });
    }

    const settings = await readStoreSettings(client);
    const coupon = input.couponCode?.trim().toUpperCase() || null;
    const discountCents = coupon === 'VERDE10' ? Math.round(subtotalCents * 0.1) : 0;
    const afterCoupon = Math.max(0, subtotalCents - discountCents);
    const shippingCents =
      afterCoupon >= settings.freeShippingMinCents ? 0 : settings.standardShippingCents;
    const pixDiscountCents =
      input.paymentMethod === 'PIX' ? Math.round(afterCoupon * 0.05) : 0;
    const totalCents = Math.max(0, afterCoupon - pixDiscountCents + shippingCents);
    const status =
      input.paymentMethod === 'PIX'
        ? 'Aguardando PIX'
        : input.paymentMethod === 'MERCADO_PAGO'
          ? 'Checkout Mercado Pago'
          : 'Lead WhatsApp';
    const order = await client.query<{ order_code: string; created_at: Date }>(
      `INSERT INTO orders (
        order_code,customer_name,customer_email,customer_whatsapp,items_json,subtotal_cents,coupon_code,
        discount_cents,pix_discount_cents,shipping_cents,total_cents,payment_method,device_type,status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      ON CONFLICT(order_code) DO NOTHING RETURNING order_code,created_at`,
      [
        `KHM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        input.customerName,
        input.customerEmail,
        input.customerWhatsapp,
        JSON.stringify(resolvedItems),
        subtotalCents,
        coupon === 'VERDE10' ? coupon : null,
        discountCents,
        pixDiscountCents,
        shippingCents,
        totalCents,
        input.paymentMethod,
        input.deviceType,
        status,
      ]
    );
    if (!order.rows[0]) throw new Error('Não foi possível gerar um código único para o pedido.');
    const orderCode = order.rows[0].order_code;
    await client.query(
      `INSERT INTO funnel_events(session_id,event_type,device_type,product_id,metadata_json)
       VALUES ($1,$2,$3,$4,$5)`,
      [
        input.sessionId,
        input.paymentMethod === 'WHATSAPP' ? 'whatsapp_lead' : 'order_created',
        input.deviceType,
        resolvedItems[0]?.productId ?? null,
        JSON.stringify({ orderCode, totalCents, paymentMethod: input.paymentMethod }),
      ]
    );
    return {
      orderCode,
      customerName: input.customerName,
      customerWhatsapp: input.customerWhatsapp,
      items: resolvedItems,
      subtotalCents,
      couponCode: coupon === 'VERDE10' ? coupon : null,
      discountCents,
      pixDiscountCents,
      shippingCents,
      totalCents,
      paymentMethod: input.paymentMethod,
      status,
      createdAt: new Date(order.rows[0].created_at).toISOString(),
    };
  });
}

export async function recordFunnelEvent(input: {
  sessionId: string;
  eventType: string;
  deviceType: DeviceType;
  productId?: number | null;
}): Promise<void> {
  const requestedProductId =
    typeof input.productId === 'number' && Number.isInteger(input.productId) && input.productId > 0
      ? input.productId
      : null;
  const productResult = requestedProductId
    ? await pool.query<{ id: number }>('SELECT id FROM products WHERE id=$1', [requestedProductId])
    : null;
  const productId = productResult?.rows[0]?.id ?? null;
  await pool.query(
    `INSERT INTO funnel_events(session_id,event_type,device_type,product_id)
     VALUES($1,$2,$3,$4)`,
    [input.sessionId, input.eventType, input.deviceType, productId]
  );
}

const emptyStats = (): FunnelDeviceStats => ({
  page_view: 0,
  vitrine_interact: 0,
  add_to_cart: 0,
  checkout_open: 0,
  order_created: 0,
  whatsapp_lead: 0,
  ordersCount: 0,
  revenueCents: 0,
});

export async function getAdminAnalytics(): Promise<AdminAnalytics> {
  const mobile = emptyStats();
  const desktop = emptyStats();
  const events = await pool.query<{
    device_type: DeviceType;
    event_type: string;
    unique_sessions: number;
  }>(
    `SELECT device_type,event_type,COUNT(DISTINCT session_id)::int AS unique_sessions
     FROM funnel_events GROUP BY device_type,event_type`
  );
  for (const row of events.rows) {
    const target = row.device_type === 'mobile' ? mobile : desktop;
    if (row.event_type in target) {
      (target as unknown as Record<string, number>)[row.event_type] = Number(row.unique_sessions);
    }
  }
  const totals = await pool.query<{ device_type: DeviceType; cnt: number; rev: number }>(
    `SELECT device_type,COUNT(*)::int AS cnt,COALESCE(SUM(total_cents),0)::int AS rev
     FROM orders GROUP BY device_type`
  );
  for (const row of totals.rows) {
    const target = row.device_type === 'mobile' ? mobile : desktop;
    target.ordersCount = Number(row.cnt);
    target.revenueCents = Number(row.rev);
  }
  const totalOrders = mobile.ordersCount + desktop.ordersCount;
  const totalRevenueCents = mobile.revenueCents + desktop.revenueCents;
  const leadCount = await pool.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM orders');
  return {
    mobile,
    desktop,
    totalRevenueCents,
    totalOrders,
    totalLeads: Number(leadCount.rows[0]?.cnt ?? 0),
    avgTicketCents: totalOrders > 0 ? Math.round(totalRevenueCents / totalOrders) : 0,
  };
}

export async function listOrdersAdmin(): Promise<AdminOrderRow[]> {
  const result = await pool.query<{
    id: number;
    order_code: string;
    customer_name: string;
    customer_whatsapp: string;
    items_json: string;
    subtotal_cents: number;
    coupon_code: string | null;
    discount_cents: number;
    pix_discount_cents: number;
    shipping_cents: number;
    total_cents: number;
    payment_method: PaymentMethod;
    device_type: DeviceType;
    status: string;
    created_at: Date | string;
  }>('SELECT * FROM orders ORDER BY id DESC LIMIT 200');
  return result.rows.map((row) => {
    const parsed = JSON.parse(row.items_json) as Array<{ name: string; quantity: number }>;
    return {
      id: Number(row.id),
      orderCode: row.order_code,
      customerName: row.customer_name,
      customerWhatsapp: row.customer_whatsapp,
      itemsSummary: parsed.map((item) => `${item.quantity}x ${item.name}`).join(', '),
      subtotalCents: Number(row.subtotal_cents),
      couponCode: row.coupon_code,
      discountCents: Number(row.discount_cents),
      pixDiscountCents: Number(row.pix_discount_cents),
      shippingCents: Number(row.shipping_cents),
      totalCents: Number(row.total_cents),
      paymentMethod: row.payment_method,
      deviceType: row.device_type,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
    };
  });
}

export const ORDER_STATUSES = [
  'Aguardando PIX',
  'Checkout Mercado Pago',
  'Lead WhatsApp',
  'Pago',
  'Separando',
  'Enviado',
  'Cancelado',
] as const;

export async function updateOrderStatus(id: number, status: (typeof ORDER_STATUSES)[number]) {
  return inTransaction(async (client) => {
    const result = await client.query<{
      status: string;
      items_json: string;
      payment_method: PaymentMethod;
    }>('SELECT status,items_json,payment_method FROM orders WHERE id=$1 FOR UPDATE', [id]);
    const order = result.rows[0];
    if (!order) return false;
    if (
      status === 'Cancelado' &&
      !['Aguardando PIX', 'Checkout Mercado Pago', 'Lead WhatsApp'].includes(order.status)
    ) {
      throw new Error('Somente pedidos ainda não pagos podem ser cancelados.');
    }
    if (order.status === 'Cancelado' && status !== 'Cancelado') {
      throw new Error('Um pedido cancelado não pode ser reaberto.');
    }
    if (status === 'Cancelado' && order.status !== 'Cancelado') {
      const items = JSON.parse(order.items_json) as Array<{
        productId: number;
        quantity: number;
      }>;
      for (const item of items) {
        await client.query(
          'UPDATE products SET stock=stock+$1,updated_at=NOW() WHERE id=$2',
          [item.quantity, item.productId]
        );
      }
    }
    await client.query(
      `UPDATE orders SET status=$1,
        paid_at=CASE WHEN $1='Pago' THEN COALESCE(paid_at,NOW()) ELSE paid_at END
       WHERE id=$2`,
      [status, id]
    );
    return true;
  });
}

export async function getSetting(key: string): Promise<string | null> {
  const result = await pool.query<{ value: string }>(
    'SELECT value FROM admin_settings WHERE key=$1',
    [key]
  );
  return result.rows[0]?.value ?? null;
}

async function setSettingWith(client: PoolClient, key: string, value: string): Promise<void> {
  await client.query(
    `INSERT INTO admin_settings(key,value) VALUES($1,$2)
     ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`,
    [key, value]
  );
}

export async function setSetting(key: string, value: string): Promise<void> {
  await pool.query(
    `INSERT INTO admin_settings(key,value) VALUES($1,$2)
     ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`,
    [key, value]
  );
}

export async function setSettingIfUnset(key: string, value: string): Promise<boolean> {
  const result = await pool.query(
    'INSERT INTO admin_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO NOTHING',
    [key, value]
  );
  return result.rowCount === 1;
}

export async function dbHealthCheck(): Promise<boolean> {
  await pool.query('SELECT 1');
  return true;
}

export function getAdminEnvLocks(): AdminEnvLocks {
  const wa = process.env.STORE_WHATSAPP_NUMBER?.replace(/\D/g, '') ?? '';
  return {
    whatsappLocked: wa.length >= 10 && wa.length <= 15,
    pixLocked: Boolean(process.env.STORE_PIX_KEY?.trim()),
    mercadoPagoUrlLocked: Boolean(process.env.STORE_MERCADO_PAGO_URL?.trim()),
    mercadoPagoApiActive: Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim()),
    adminPasscodeLocked: false,
  };
}

async function readStoreSettings(queryable: Pick<PoolClient, 'query'>): Promise<StoreSettings> {
  const result = await queryable.query<{ key: string; value: string }>(
    'SELECT key,value FROM admin_settings WHERE key = ANY($1)',
    [[
      'store_brand_name',
      'store_whatsapp_number',
      'store_pix_key',
      'store_pix_receiver',
      'store_pix_city',
      'store_mercadopago_url',
      'store_free_shipping_cents',
      'store_standard_shipping_cents',
    ]]
  );
  const settings = new Map(result.rows.map((row) => [row.key, row.value]));
  const envWa = process.env.STORE_WHATSAPP_NUMBER?.replace(/\D/g, '').slice(0, 15) ?? '';
  const envPix = process.env.STORE_PIX_KEY?.trim().slice(0, 77) ?? '';
  const envUrl = process.env.STORE_MERCADO_PAGO_URL?.trim().slice(0, 500) ?? '';
  const free = Number(settings.get('store_free_shipping_cents'));
  const shipping = Number(settings.get('store_standard_shipping_cents'));
  return {
    brandName: settings.get('store_brand_name') || 'O Jardim de Khemi',
    whatsappNumber: envWa || settings.get('store_whatsapp_number') || '',
    pixKey: envPix || settings.get('store_pix_key') || '',
    pixReceiverName: settings.get('store_pix_receiver') || 'O JARDIM DE KHEMI',
    pixCity: settings.get('store_pix_city') || 'SAO PAULO',
    mercadoPagoUrl: envUrl || settings.get('store_mercadopago_url') || '',
    freeShippingMinCents: Number.isFinite(free) && free >= 0 ? Math.round(free) : 25000,
    standardShippingCents:
      Number.isFinite(shipping) && shipping >= 0 ? Math.round(shipping) : 2400,
  };
}

export async function getStoreSettings(): Promise<StoreSettings> {
  return readStoreSettings(pool);
}

export async function updateStoreSettings(
  updates: Partial<StoreSettings>
): Promise<StoreSettings> {
  await inTransaction(async (client) => {
    const locks = getAdminEnvLocks();
    if (typeof updates.brandName === 'string' && updates.brandName.trim()) {
      await setSettingWith(client, 'store_brand_name', updates.brandName.trim().slice(0, 64));
    }
    if (!locks.whatsappLocked && typeof updates.whatsappNumber === 'string') {
      const digits = updates.whatsappNumber.replace(/\D/g, '').slice(0, 15);
      if (digits.length >= 10) await setSettingWith(client, 'store_whatsapp_number', digits);
    }
    if (!locks.pixLocked && typeof updates.pixKey === 'string') {
      await setSettingWith(client, 'store_pix_key', updates.pixKey.trim().slice(0, 77));
    }
    if (typeof updates.pixReceiverName === 'string') {
      await setSettingWith(
        client,
        'store_pix_receiver',
        updates.pixReceiverName.trim().slice(0, 25) || 'O JARDIM DE KHEMI'
      );
    }
    if (typeof updates.pixCity === 'string') {
      await setSettingWith(client, 'store_pix_city', updates.pixCity.trim().slice(0, 15) || 'SAO PAULO');
    }
    if (!locks.mercadoPagoUrlLocked && typeof updates.mercadoPagoUrl === 'string') {
      await setSettingWith(client, 'store_mercadopago_url', updates.mercadoPagoUrl.trim().slice(0, 500));
    }
    if (
      typeof updates.freeShippingMinCents === 'number' &&
      Number.isFinite(updates.freeShippingMinCents) &&
      updates.freeShippingMinCents >= 0
    ) {
      await setSettingWith(
        client,
        'store_free_shipping_cents',
        String(Math.round(updates.freeShippingMinCents))
      );
    }
    if (
      typeof updates.standardShippingCents === 'number' &&
      Number.isFinite(updates.standardShippingCents) &&
      updates.standardShippingCents >= 0
    ) {
      await setSettingWith(
        client,
        'store_standard_shipping_cents',
        String(Math.round(updates.standardShippingCents))
      );
    }
  });
  return getStoreSettings();
}

export async function markOrderPaid(
  orderCode: string,
  paymentId: string
): Promise<'paid' | 'already_paid' | 'not_found' | 'conflict'> {
  try {
    return await inTransaction(async (client) => {
      const selected = await client.query<{ status: string; payment_id: string | null }>(
        'SELECT status,payment_id FROM orders WHERE order_code=$1 FOR UPDATE',
        [orderCode]
      );
      const order = selected.rows[0];
      if (!order) return 'not_found';
      if (
        order.payment_id === paymentId &&
        ['Pago', 'Separando', 'Enviado'].includes(order.status)
      ) {
        return 'already_paid';
      }
      if ((order.payment_id && order.payment_id !== paymentId) || order.status === 'Cancelado') {
        return 'conflict';
      }
      if (!order.payment_id) {
        const owner = await client.query(
          'SELECT 1 FROM orders WHERE payment_id=$1 AND order_code<>$2',
          [paymentId, orderCode]
        );
        if ((owner.rowCount ?? owner.rows.length) > 0) return 'conflict';
      }
      await client.query(
        `UPDATE orders SET
          status=CASE WHEN status IN ('Aguardando PIX','Checkout Mercado Pago') THEN 'Pago' ELSE status END,
          payment_id=$1,paid_at=COALESCE(paid_at,NOW())
         WHERE order_code=$2`,
        [paymentId, orderCode]
      );
      return 'paid';
    });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505'
    ) {
      return 'conflict';
    }
    throw error;
  }
}

export async function attachPaymentId(orderCode: string, paymentId: string): Promise<boolean> {
  const result = await pool.query(
    `UPDATE orders SET payment_id=$1
     WHERE order_code=$2 AND payment_id IS NULL AND status='Aguardando PIX'`,
    [paymentId, orderCode]
  );
  return result.rowCount === 1;
}

export async function cancelPendingCheckout(orderCode: string): Promise<void> {
  await inTransaction(async (client) => {
    const result = await client.query<{ status: string; items_json: string }>(
      'SELECT status,items_json FROM orders WHERE order_code=$1 FOR UPDATE',
      [orderCode]
    );
    const order = result.rows[0];
    if (!order || !['Checkout Mercado Pago', 'Aguardando PIX'].includes(order.status)) return;
    const items = JSON.parse(order.items_json) as Array<{
      productId: number;
      quantity: number;
    }>;
    for (const item of items) {
      await client.query(
        'UPDATE products SET stock=stock+$1,updated_at=NOW() WHERE id=$2',
        [item.quantity, item.productId]
      );
    }
    await client.query(
      "UPDATE orders SET status='Cancelado' WHERE order_code=$1",
      [orderCode]
    );
  });
}

export async function endDatabasePool(): Promise<void> {
  await pool.end();
}

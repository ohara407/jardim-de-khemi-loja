import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, ShoppingBag, Sun, X } from 'lucide-react';
import { BRAND_EMBLEM_IMAGE, EDEN_CONSERVATORY_IMAGE } from '../data/assetMap';
import type {
  CartItem,
  OrderReceipt,
  PaymentMethod,
  Product,
  ProductCategory,
  PublicStoreConfig,
} from '../types';
import {
  FREE_SHIPPING_THRESHOLD_CENTS,
  STANDARD_SHIPPING_CENTS,
  detectDeviceType,
  formatBRL,
  getOrCreateSessionId,
} from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { CounterBagPanel } from './CounterBagPanel';
import { EditorialShowcase } from './EditorialShowcase';
import { ProductCard } from './ProductCard';
import { ProductModal } from './ProductModal';
import { useDialogFocus } from '../hooks/useDialogFocus';
import {
  cacheMercadoPagoReceipt,
  clearMercadoPagoReceipt,
  restoreMercadoPagoReceipt,
} from '../utils/orderConfirmation';

interface StorefrontPageProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

const CATEGORIES: ProductCategory[] = [
  'Todos',
  'Óleos & CBD',
  'Massagem',
  'Lubrificantes',
  'Cachaças Artesanais',
];

const EDITORIAL_PILLARS = [
  {
    index: '01.',
    title: 'Infusões & Óleos de Precisão',
    body: 'Lotes curtos de óleo sublingual de CBD, cuidados íntimos sensoriais e cachaças infusionadas com jambu, canela e especiarias reais.',
  },
  {
    index: '02.',
    title: 'Vidro Escuro & Preservação',
    body: 'Frascos biofotônicos e âmbar que filtram a luz visível para manter aroma, potência botânica e frescor do primeiro ao último uso.',
  },
  {
    index: '03.',
    title: 'Entrega Discreta & Rápida',
    body: 'Embalagem neutra selada sem identificação externa, checkout direto por PIX ou Mercado Pago e confirmação ágil no WhatsApp.',
  },
];

export function StorefrontPage({ isDark, onToggleTheme }: StorefrontPageProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [storeConfig, setStoreConfig] = useState<PublicStoreConfig>({
    brandName: 'O Jardim de Khemi',
    freeShippingMinCents: FREE_SHIPPING_THRESHOLD_CENTS,
    standardShippingCents: STANDARD_SHIPPING_CENTS,
    hasWhatsapp: false,
    hasPixKey: false,
    hasMercadoPagoUrl: false,
  });
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>('Todos');
  const [featuredProductId, setFeaturedProductId] = useState<number>(1);
  const [inspectedProduct, setInspectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [justAddedId, setJustAddedId] = useState<number | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const sessionId = useMemo(() => getOrCreateSessionId(), []);
  useDialogFocus(mobileDrawerRef, mobileDrawerOpen, () => setMobileDrawerOpen(false));

  const trackFunnel = useCallback(
    (
      eventType: 'page_view' | 'vitrine_interact' | 'add_to_cart' | 'checkout_open',
      productId?: number
    ) => {
      fetch('/api/funnel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          eventType,
          deviceType: detectDeviceType(),
          productId: productId ?? null,
        }),
      }).catch(() => {});
    },
    [sessionId]
  );

  const fetchCatalog = useCallback(async () => {
    try {
      const [prodRes, cfgRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/store-config'),
      ]);
      if (prodRes.ok) {
        const data = (await prodRes.json()) as { products: Product[] };
        setProducts(data.products);
        if (data.products.length > 0) {
          setFeaturedProductId((prev) =>
            data.products.some((p) => p.id === prev) ? prev : data.products[0].id
          );
        }
      }
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as PublicStoreConfig;
        setStoreConfig(cfg);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
    trackFunnel('page_view');
  }, [fetchCatalog, trackFunnel]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    const orderCode = params.get('order') ?? params.get('external_reference');
    const isApprovedReturn =
      params.get('payment') === 'success' ||
      ['status', 'collection_status', 'payment_status'].some(
        (key) => params.get(key)?.toLowerCase() === 'approved'
      );
    if (!orderCode || !/^KHM-[A-Z0-9]+-[A-F0-9]{6}$/.test(orderCode) || !isApprovedReturn) {
      return;
    }

    try {
      const savedReceipt = restoreMercadoPagoReceipt(orderCode, window.localStorage);
      if (savedReceipt) {
        setReceipt(savedReceipt);
        void fetch(`/api/orders/${encodeURIComponent(orderCode)}`, { cache: 'no-store' })
          .then(async (response) => {
            if (!response.ok) return;
            const data = (await response.json()) as { orderCode: string; status: string };
            if (data.orderCode === orderCode) {
              setReceipt((current) =>
                current?.orderCode === orderCode
                  ? { ...current, status: data.status }
                  : current
              );
              if (!['Aguardando PIX', 'Checkout Mercado Pago'].includes(data.status)) {
                clearMercadoPagoReceipt(orderCode, window.localStorage);
              }
            }
          })
          .catch(() => {
            // The regular order poll retries if the immediate return check fails.
          });
      }
    } catch {
      // Storage restrictions should not block returning to the storefront.
    } finally {
      for (const key of [
        'payment',
        'order',
        'external_reference',
        'status',
        'collection_status',
        'payment_status',
        'payment_id',
      ]) {
        params.delete(key);
      }
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  useEffect(() => {
    if (!receipt || !['Aguardando PIX', 'Checkout Mercado Pago'].includes(receipt.status)) {
      return;
    }

    let active = true;
    let timer: number | undefined;
    const orderCode = receipt.orderCode;
    const pollStatus = async () => {
      try {
        const response = await fetch(`/api/orders/${encodeURIComponent(orderCode)}`, {
          cache: 'no-store',
        });
        if (response.ok) {
          const data = (await response.json()) as { orderCode: string; status: string };
          if (active && data.orderCode === orderCode) {
            setReceipt((current) =>
              current?.orderCode === orderCode ? { ...current, status: data.status } : current
            );
          }
          if (!['Aguardando PIX', 'Checkout Mercado Pago'].includes(data.status)) {
            try {
              clearMercadoPagoReceipt(orderCode, window.localStorage);
            } catch {
              // The receipt cache is optional and expires automatically.
            }
            return;
          }
        }
      } catch {
        // A later poll retries transient network errors.
      }
      if (active) timer = window.setTimeout(pollStatus, 5000);
    };

    timer = window.setTimeout(pollStatus, 5000);
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [receipt?.orderCode, receipt?.status]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'Todos') return products;
    return products.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory]);

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotalCents = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const prod = products.find((p) => p.id === item.productId);
        return sum + (prod ? prod.priceCents * item.quantity : 0);
      }, 0),
    [cart, products]
  );

  const handleAddToBag = (product: Product) => {
    if (product.stock <= 0) return;
    setReceipt(null);
    setCheckoutError(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + 1);
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: nextQty } : i
        );
      }
      return [...prev, { productId: product.id, quantity: 1 }];
    });
    setJustAddedId(product.id);
    setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 1200);
    trackFunnel('add_to_cart', product.id);
  };

  const handleUpdateQty = (productId: number, delta: number) => {
    const prod = products.find((p) => p.id === productId);
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.productId !== productId) return i;
          const maxStock = prod?.stock ?? 99;
          const next = Math.min(maxStock, i.quantity + delta);
          return { ...i, quantity: next };
        })
        .filter((i) => i.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: number) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const handleOpenMobileDrawer = () => {
    setMobileDrawerOpen(true);
    trackFunnel('checkout_open');
  };

  const handleCheckoutSubmit = async (payload: {
    customerName: string;
    customerEmail: string;
    customerWhatsapp: string;
    couponCode: string;
    paymentMethod: PaymentMethod;
  }): Promise<OrderReceipt> => {
    setIsSubmitting(true);
    setCheckoutError(null);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          items: cart,
          deviceType: detectDeviceType(),
          sessionId,
        }),
      });
      const data = (await res.json()) as { receipt?: OrderReceipt; error?: string };
      if (!res.ok || !data.receipt) {
        const errMsg = data.error ?? 'Não foi possível concluir o pedido.';
        setCheckoutError(errMsg);
        throw new Error(errMsg);
      }
      setReceipt(data.receipt);
      try {
        cacheMercadoPagoReceipt(data.receipt, window.localStorage);
      } catch {
        // The current checkout still works if browser storage is unavailable.
      }
      setCart([]);
      fetchCatalog();
      return data.receipt;
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#F7F4EC] text-[#101D14] dark:bg-[#0B120E] dark:text-[#F5F2EA]">
      <a
        href="#colecao"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-[#173320] focus:text-[#F7F4EC] dark:focus:bg-[#E2C275] dark:focus:text-[#0B120E] font-semibold text-sm"
      >
        Ir para o catálogo
      </a>

      {/* 3-Zone Editorial Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#101D14]/15 dark:border-[#E8CC86]/22 bg-[#F7F4EC]/96 dark:bg-[#0B120E]/96 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a href="#topo" className="rounded-sm">
            <BrandLogo />
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#2E4033] dark:text-[#C7D4C9]"
          >
            <a
              href="#vitrine-editorial"
              className="hover:text-[#101D14] dark:hover:text-[#E8CC86] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Curadoria
            </a>
            <a
              href="#colecao"
              className="hover:text-[#101D14] dark:hover:text-[#E8CC86] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Herbário
            </a>
            <a
              href="#pureza"
              className="hover:text-[#101D14] dark:hover:text-[#E8CC86] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Botânica
            </a>
            <a
              href="#ritual"
              className="hover:text-[#101D14] dark:hover:text-[#E8CC86] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Entrega
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Alternar para Modo Claro' : 'Alternar para Modo Escuro'}
              title={isDark ? 'Modo Claro' : 'Modo Escuro'}
              className="min-h-[44px] min-w-[44px] rounded-md text-[#101D14] dark:text-[#E8CC86] hover:bg-[#101D14]/6 dark:hover:bg-[#E8CC86]/10 flex items-center justify-center transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) {
                  handleOpenMobileDrawer();
                } else {
                  document.getElementById('pos-sidebar')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
              aria-label={`Abrir sacola de compras, ${totalItemsCount} itens`}
              className="min-h-[44px] px-4 rounded-md bg-[#173320] hover:bg-[#1F452B] text-[#F7F4EC] dark:bg-[#E2C275] dark:hover:bg-[#EDD189] dark:text-[#0B120E] font-semibold text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="font-mono">{totalItemsCount}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content + Desktop Counter POS Sidebar */}
      <div
        id="topo"
        className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 lg:pb-14 flex flex-col lg:flex-row gap-8 items-start"
      >
        <main className="flex-1 min-w-0 w-full space-y-12">
          {/* Asymmetric Split Editorial Hero — Text on solid neutral paper, uninterrupted photo right */}
          <section className="space-y-8">
            <div className="rounded-lg overflow-hidden border border-[#101D14]/15 dark:border-[#E8CC86]/25 bg-[#EFECE2] dark:bg-[#121D16] grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-8 order-2 lg:order-1">
                <div className="space-y-4">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6A4B12] dark:text-[#E8CC86]">
                    O Jardim de Khemi <span aria-hidden="true">·</span> Boticário Íntimo
                  </p>
                  <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold leading-[1.12] tracking-tight text-balance text-[#101D14] dark:text-[#F5F2EA]">
                    Botânica viva colhida para o despertar dos sentidos.
                  </h1>
                  <p className="text-sm sm:text-base text-[#2E4033] dark:text-[#C7D4C9] leading-relaxed max-w-[54ch]">
                    Óleo de CBD 15 ml, óleo de massagem 30 ml, lubrificante botânico 10 ml e cachaças artesanais de Jambu, Jambu + Cannabis e Pimenta e Canela — preparados em pequenos lotes com envio rápido.
                  </p>

                  <div className="pt-2 flex flex-wrap items-center gap-4">
                    <a
                      href="#colecao"
                      className="min-h-[44px] px-5 rounded-md bg-[#173320] hover:bg-[#1F452B] text-[#F7F4EC] dark:bg-[#E2C275] dark:hover:bg-[#EDD189] dark:text-[#0B120E] text-sm font-semibold inline-flex items-center whitespace-nowrap transition-colors"
                    >
                      Explorar Herbário
                    </a>
                    <span className="font-mono text-xs text-[#2E4033] dark:text-[#C7D4C9]">
                      Cupom VERDE10 · 5% OFF no PIX
                    </span>
                  </div>
                </div>

                {/* Quiet Editorial Colophon anchored by hairline divider */}
                <div className="pt-5 border-t border-[#101D14]/12 dark:border-[#E8CC86]/20 flex items-center gap-3.5">
                  <img
                    src={BRAND_EMBLEM_IMAGE}
                    alt="Emblema O Jardim de Khemi"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-md object-cover border border-[#101D14]/15 dark:border-[#E8CC86]/30 shrink-0"
                  />
                  <div className="min-w-0 text-xs">
                    <p className="font-mono font-semibold text-[#101D14] dark:text-[#F5F2EA]">
                      Colheita Privada · Lotes Limitados
                    </p>
                    <p className="text-[#2E4033] dark:text-[#C7D4C9] mt-0.5">
                      Frete discreto grátis acima de {formatBRL(storeConfig.freeShippingMinCents)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 relative aspect-[16/10] lg:aspect-auto lg:min-h-[420px] overflow-hidden bg-[#0E1712] border-b lg:border-b-0 lg:border-l border-[#101D14]/12 dark:border-[#E8CC86]/20 order-1 lg:order-2">
                <img
                  src={EDEN_CONSERVATORY_IMAGE}
                  alt="Conservatório O Jardim de Khemi banhado por luz da manhã"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover animate-eden-reel"
                />
                <div aria-hidden="true" className="eden-sunlight-drift pointer-events-none absolute inset-0" />
              </div>
            </div>

            {/* Natural Editorial Showcase */}
            {products.length > 0 && (
              <EditorialShowcase
                products={products}
                selectedProductId={featuredProductId}
                onSelectProduct={(prod) => setFeaturedProductId(prod.id)}
                onInspect={setInspectedProduct}
                onAddToBag={handleAddToBag}
                onInteract={(pid) => trackFunnel('vitrine_interact', pid)}
              />
            )}
          </section>

          {/* Static Grid Category Filter + Herbarium Gallery */}
          <section id="colecao" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[#101D14]/12 dark:border-[#E8CC86]/20">
              <div>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#101D14] dark:text-[#F5F2EA]">
                  Herbário &amp; Estufa Particular
                </h2>
                <p className="text-sm text-[#2E4033] dark:text-[#C7D4C9] mt-1">
                  Preparações botânicas com frescor preservado em vidro escuro e envio discreto.
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#6A4B12] dark:text-[#E8CC86] whitespace-nowrap">
                {filteredProducts.length} preparações disponíveis
              </span>
            </div>

            <div
              role="group"
              aria-label="Filtrar por categoria"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2"
            >
              {CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCategory(category)}
                    className={`min-h-[44px] px-3 rounded-md text-xs sm:text-[13px] font-semibold border transition-colors truncate ${
                      active
                        ? 'bg-[#173320] text-[#F7F4EC] border-[#173320] dark:bg-[#E2C275] dark:text-[#0B120E] dark:border-[#E2C275]'
                        : 'bg-white dark:bg-[#121D16] text-[#101D14] dark:text-[#F5F2EA] border-[#101D14]/20 dark:border-[#E8CC86]/25 hover:border-[#6A4B12] dark:hover:border-[#E8CC86]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-[360px] rounded-lg bg-[#E8E2D4] dark:bg-[#121D16] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    isHighlighted={product.id === featuredProductId}
                    justAdded={justAddedId === product.id}
                    onInspect={setInspectedProduct}
                    onAddToBag={handleAddToBag}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Editorial Ruled Monograph — replaces 3 generic icon feature cards */}
          <section id="pureza" className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-4">
            {EDITORIAL_PILLARS.map((item, idx) => (
              <div
                key={item.index}
                id={idx === 2 ? 'ritual' : undefined}
                className="pt-5 border-t border-[#101D14]/20 dark:border-[#E8CC86]/30 space-y-2.5"
              >
                <span className="font-mono text-xs font-semibold text-[#6A4B12] dark:text-[#E8CC86] block">
                  {item.index}
                </span>
                <h3 className="font-serif text-lg font-semibold text-[#101D14] dark:text-[#F5F2EA]">
                  {item.title}
                </h3>
                <p className="text-sm text-[#2E4033] dark:text-[#C7D4C9] leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </section>

          <footer className="pt-8 border-t border-[#101D14]/15 dark:border-[#E8CC86]/22 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#2E4033] dark:text-[#C7D4C9]">
            <p className="font-serif text-sm font-medium text-[#101D14] dark:text-[#F5F2EA]">
              {storeConfig.brandName} <span aria-hidden="true">·</span> Conservatório &amp; Boticário Íntimo
            </p>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <p className="font-mono font-medium">
                Cupom VERDE10 <span aria-hidden="true">·</span> PIX 5% OFF <span aria-hidden="true">·</span> Frete Grátis acima de {formatBRL(storeConfig.freeShippingMinCents)}
              </p>
              <a
                href="https://rustdesk.com/download/"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 rounded-md border border-[#101D14]/25 dark:border-[#E8CC86]/35 text-[#101D14] dark:text-[#F5F2EA] font-semibold inline-flex items-center justify-center hover:border-[#6A4B12] dark:hover:border-[#E8CC86] transition-colors"
              >
                Baixar RustDesk para suporte
              </a>
            </div>
          </footer>
        </main>

        {/* Desktop Sticky Counter POS Sidebar */}
        <aside
          id="pos-sidebar"
          aria-label="Balcão do Boticário"
          className="hidden lg:block w-[370px] xl:w-[396px] shrink-0 sticky top-24 p-6 rounded-lg bg-white dark:bg-[#121D16] border border-[#101D14]/15 dark:border-[#E8CC86]/25"
        >
          <div className="flex items-baseline justify-between gap-2 pb-3 mb-4 border-b border-[#101D14]/12 dark:border-[#E8CC86]/20">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#101D14] dark:text-[#F5F2EA]">
                Balcão do Boticário
              </h2>
              <p className="text-xs text-[#2E4033] dark:text-[#C7D4C9]">
                Finalize em 2 campos sem cadastro
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#6A4B12] dark:text-[#E8CC86] whitespace-nowrap">
              {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'itens'}
            </span>
          </div>

          <CounterBagPanel
            products={products}
            cart={cart}
            freeShippingMinCents={storeConfig.freeShippingMinCents}
            standardShippingCents={storeConfig.standardShippingCents}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveItem}
            onCheckoutSubmit={handleCheckoutSubmit}
            onResetReceipt={() => setReceipt(null)}
            receipt={receipt}
            isSubmitting={isSubmitting}
            checkoutError={checkoutError}
          />
        </aside>
      </div>

      {/* Compact Mobile Fixed Bottom Counter POS Bar (keeps combined sticky height < 15% of viewport) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#101D14]/20 dark:border-[#E8CC86]/30 bg-[#F7F4EC]/98 dark:bg-[#0E1812]/98 backdrop-blur-md px-4 py-2">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="font-mono text-[11px] font-medium text-[#2E4033] dark:text-[#C7D4C9] block leading-tight">
              {totalItemsCount === 0
                ? 'Sacola vazia'
                : `${totalItemsCount} ${totalItemsCount === 1 ? 'item' : 'itens'} na sacola`}
            </span>
            <span className="font-mono text-sm font-semibold text-[#101D14] dark:text-[#E8CC86] block leading-tight">
              {totalItemsCount === 0
                ? `Frete grátis ${formatBRL(storeConfig.freeShippingMinCents)}+`
                : formatBRL(cartSubtotalCents)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleOpenMobileDrawer}
            className="min-h-[44px] px-4 rounded-md bg-[#173320] hover:bg-[#1F452B] text-[#F7F4EC] dark:bg-[#E2C275] dark:hover:bg-[#EDD189] dark:text-[#0B120E] text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{receipt ? 'Ver Pedido' : 'Finalizar'}</span>
          </button>
        </div>
      </div>

      {/* Mobile Counter POS Checkout Bottom-Sheet Drawer */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/70"
          ref={mobileDrawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Balcão do Boticário"
          tabIndex={-1}
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-full max-h-[88dvh] overflow-y-auto rounded-t-xl bg-[#F7F4EC] dark:bg-[#111C15] text-[#101D14] dark:text-[#F5F2EA] border-t border-[#101D14]/20 dark:border-[#E8CC86]/35 p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#101D14]/15 dark:border-[#E8CC86]/25">
              <div>
                <h2 className="font-serif text-xl font-semibold">Balcão do Boticário</h2>
                <p className="text-xs text-[#2E4033] dark:text-[#C7D4C9]">
                  Finalize em segundos por PIX, Mercado Pago ou WhatsApp
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Fechar sacola"
                data-dialog-autofocus
                className="min-h-[44px] min-w-[44px] rounded-md border border-[#101D14]/25 dark:border-[#E8CC86]/35 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <CounterBagPanel
              products={products}
              cart={cart}
              freeShippingMinCents={storeConfig.freeShippingMinCents}
              standardShippingCents={storeConfig.standardShippingCents}
              onUpdateQty={handleUpdateQty}
              onRemoveItem={handleRemoveItem}
              onCheckoutSubmit={handleCheckoutSubmit}
              onResetReceipt={() => setReceipt(null)}
              receipt={receipt}
              isSubmitting={isSubmitting}
              checkoutError={checkoutError}
            />
          </div>
        </div>
      )}

      {/* Product Inspection Modal */}
      <ProductModal
        product={inspectedProduct}
        onClose={() => setInspectedProduct(null)}
        onAddToBag={handleAddToBag}
      />
    </div>
  );
}

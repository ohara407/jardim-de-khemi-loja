import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type { CartItem, OrderReceipt, PaymentMethod, Product } from '../types';
import {
  FREE_SHIPPING_THRESHOLD_CENTS,
  STANDARD_SHIPPING_CENTS,
  formatBRL,
  formatWhatsAppInput,
} from '../utils/format';
import { buildOrderFollowupWhatsAppUrl, isPaidOrderStatus } from '../utils/orderConfirmation';

interface CounterBagPanelProps {
  products: Product[];
  cart: CartItem[];
  freeShippingMinCents?: number;
  standardShippingCents?: number;
  onUpdateQty: (productId: number, delta: number) => void;
  onRemoveItem: (productId: number) => void;
  onCheckoutSubmit: (payload: {
    customerName: string;
    customerEmail: string;
    customerWhatsapp: string;
    couponCode: string;
    paymentMethod: PaymentMethod;
  }) => Promise<OrderReceipt>;
  onResetReceipt?: () => void;
  receipt: OrderReceipt | null;
  isSubmitting: boolean;
  checkoutError: string | null;
}

export function CounterBagPanel({
  products,
  cart,
  freeShippingMinCents = FREE_SHIPPING_THRESHOLD_CENTS,
  standardShippingCents = STANDARD_SHIPPING_CENTS,
  onUpdateQty,
  onRemoveItem,
  onCheckoutSubmit,
  onResetReceipt,
  receipt,
  isSubmitting,
  checkoutError,
}: CounterBagPanelProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [pixQrCodeUrl, setPixQrCodeUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!receipt?.pixCode) {
      setPixQrCodeUrl(null);
      return;
    }
    QRCode.toDataURL(receipt.pixCode, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 240,
    })
      .then((url) => {
        if (active) setPixQrCodeUrl(url);
      })
      .catch(() => {
        if (active) setPixQrCodeUrl(null);
      });
    return () => {
      active = false;
    };
  }, [receipt?.pixCode]);

  const lineItems = cart
    .map((ci) => {
      const product = products.find((p) => p.id === ci.productId);
      if (!product) return null;
      return { product, quantity: ci.quantity };
    })
    .filter((item): item is { product: Product; quantity: number } => item !== null);

  const subtotalCents = lineItems.reduce(
    (sum, item) => sum + item.product.priceCents * item.quantity,
    0
  );

  const couponDiscountCents =
    appliedCoupon === 'VERDE10' ? Math.round(subtotalCents * 0.1) : 0;
  const afterCouponCents = Math.max(0, subtotalCents - couponDiscountCents);
  const qualifiesFreeShipping =
    afterCouponCents >= freeShippingMinCents || afterCouponCents === 0;
  const shippingCents =
    afterCouponCents === 0 ? 0 : qualifiesFreeShipping ? 0 : standardShippingCents;
  const missingForFreeShipping = Math.max(
    0,
    freeShippingMinCents - afterCouponCents
  );

  const pixDiscountCents = Math.round(afterCouponCents * 0.05);
  const totalStandardCents = afterCouponCents + shippingCents;
  const totalPixCents = Math.max(0, afterCouponCents - pixDiscountCents + shippingCents);

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (code === 'VERDE10') {
      setAppliedCoupon('VERDE10');
      setCouponFeedback('Cupom VERDE10 aplicado (10% OFF).');
    } else if (!code) {
      setAppliedCoupon(null);
      setCouponFeedback(null);
    } else {
      setAppliedCoupon(null);
      setCouponFeedback('Cupom inválido. Tente VERDE10.');
    }
  };

  const handleTriggerPayment = async (method: PaymentMethod) => {
    setLocalError(null);
    if (lineItems.length === 0) {
      setLocalError('Adicione ao menos um item à sacola.');
      return;
    }
    if (customerName.trim().length < 2) {
      setLocalError('Informe seu nome para identificar o pedido.');
      return;
    }
    const digits = customerWhatsapp.replace(/\D/g, '');
    if (digits.length < 10) {
      setLocalError('Informe seu WhatsApp com DDD.');
      return;
    }
    if (
      method === 'PIX' &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail.trim())
    ) {
      setLocalError('Informe um e-mail válido para gerar o PIX.');
      return;
    }

    await onCheckoutSubmit({
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim(),
      customerWhatsapp: customerWhatsapp.trim(),
      couponCode: appliedCoupon ?? '',
      paymentMethod: method,
    });
  };

  const handleCopyPix = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      // Fallback ignored safely
    }
  };

  if (receipt) {
    if (isPaidOrderStatus(receipt.status)) {
      const followupUrl = buildOrderFollowupWhatsAppUrl(
        receipt.orderCode,
        receipt.customerWhatsapp
      );

      return (
        <div className="space-y-4">
          <section
            role="status"
            className="rounded-lg border border-[#174B2D]/25 dark:border-[#E8CC86]/30 bg-[#F0F4E9] dark:bg-[#17251A] p-5 space-y-3"
          >
            <div className="flex items-start gap-3 text-[#174B2D] dark:text-[#E8CC86]">
              <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" />
              <h3 className="font-serif text-xl font-semibold leading-snug">
                Pagamento confirmado · Sua preparação está reservada
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-[#2E4033] dark:text-[#D2DED1]">
              Seu lote já foi separado. O envio será feito em embalagem 100% neutra e discreta,
              sem identificação externa. O código de rastreio será enviado diretamente no
              WhatsApp informado.
            </p>
          </section>

          <div className="rounded-md border border-[#101D14]/15 dark:border-[#E8CC86]/25 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#2E4033] dark:text-[#C7D4C9]">
                Pedido
              </span>
              <span className="font-mono text-lg font-bold text-[#6A4B12] dark:text-[#E8CC86]">
                {receipt.orderCode}
              </span>
            </div>
            <div className="border-t border-[#101D14]/12 dark:border-[#E8CC86]/20 pt-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#2E4033] dark:text-[#C7D4C9]">
                Itens pagos
              </p>
              {receipt.items.map((item) => (
                <div
                  key={item.productId}
                  className="flex justify-between gap-3 text-sm text-[#101D14] dark:text-[#F5F2EA]"
                >
                  <span className="min-w-0">
                    {item.quantity}x {item.name}
                  </span>
                  <span className="font-mono shrink-0">{formatBRL(item.lineTotalCents)}</span>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t border-[#101D14]/12 dark:border-[#E8CC86]/20 pt-2 font-semibold">
                <span>Total pago</span>
                <span className="font-mono">{formatBRL(receipt.totalCents)}</span>
              </div>
            </div>
          </div>

          {followupUrl ? (
            <a
              href={followupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[50px] rounded-md bg-[#174B2D] hover:bg-[#123D24] text-[#FAF7F0] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Acompanhar entrega no WhatsApp</span>
            </a>
          ) : (
            <p role="alert" className="text-sm text-[#8E241A] dark:text-[#F49B92]">
              Não foi possível criar o link do WhatsApp. Confira o número informado no pedido.
            </p>
          )}

          {onResetReceipt && (
            <button
              type="button"
              onClick={onResetReceipt}
              className="w-full min-h-[44px] rounded-md border border-[#101D14]/25 dark:border-[#E8CC86]/30 text-sm font-semibold hover:border-[#6A4B12] dark:hover:border-[#E8CC86] transition-colors"
            >
              Voltar à loja
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="pb-3 border-b border-[#101D14]/15 dark:border-[#E8CC86]/25 space-y-1.5">
          <div className="flex items-center gap-2 text-[#173320] dark:text-[#E8CC86]">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span className="font-mono text-xs font-semibold uppercase tracking-wider">
              Pedido Registrado · {receipt.orderCode}
            </span>
          </div>
          <h3 className="font-serif text-xl font-semibold text-[#101D14] dark:text-[#F5F2EA]">
            {receipt.status}
          </h3>
          <p className="text-xs text-[#2E4033] dark:text-[#C7D4C9]">
            Cliente: {receipt.customerName} · {receipt.customerWhatsapp}
          </p>
        </div>

        <div className="space-y-1.5 text-sm pb-3 border-b border-[#101D14]/15 dark:border-[#E8CC86]/25">
          {receipt.items.map((item) => (
            <div key={item.productId} className="flex justify-between gap-2 text-[#101D14] dark:text-[#F5F2EA]">
              <span className="truncate">
                {item.quantity}x {item.name}
              </span>
              <span className="font-mono shrink-0">{formatBRL(item.lineTotalCents)}</span>
            </div>
          ))}
          {receipt.discountCents > 0 && (
            <div className="flex justify-between text-xs font-semibold text-[#174B2D] dark:text-[#9FD8A8]">
              <span>Cupom {receipt.couponCode}</span>
              <span className="font-mono">-{formatBRL(receipt.discountCents)}</span>
            </div>
          )}
          {receipt.pixDiscountCents > 0 && (
            <div className="flex justify-between text-xs font-semibold text-[#174B2D] dark:text-[#9FD8A8]">
              <span>Desconto PIX (5%)</span>
              <span className="font-mono">-{formatBRL(receipt.pixDiscountCents)}</span>
            </div>
          )}
          <div className="flex justify-between text-xs text-[#2E4033] dark:text-[#C7D4C9]">
            <span>Entrega Discreta</span>
            <span className="font-mono">
              {receipt.shippingCents === 0 ? 'Grátis' : formatBRL(receipt.shippingCents)}
            </span>
          </div>
          <div className="flex justify-between font-semibold text-base pt-2 border-t border-[#101D14]/12 dark:border-[#E8CC86]/20">
            <span>Total Validado</span>
            <span className="font-mono text-[#6A4B12] dark:text-[#E8CC86]">
              {formatBRL(receipt.totalCents)}
            </span>
          </div>
        </div>

        {receipt.pixCode && (
          <div className="space-y-2.5 pb-3 border-b border-[#101D14]/15 dark:border-[#E8CC86]/25">
            <span className="font-mono text-xs font-semibold block text-[#101D14] dark:text-[#F5F2EA]">
              PIX · Escaneie ou copie o código
            </span>
            {pixQrCodeUrl && (
              <img
                src={pixQrCodeUrl}
                alt={`QR Code PIX do pedido ${receipt.orderCode}`}
                className="mx-auto w-60 h-60 rounded-md bg-white p-2"
              />
            )}
            <p className="font-mono text-[11px] break-all p-2.5 rounded-md bg-[#F7F4EC] dark:bg-[#0B120E] border border-[#101D14]/15 dark:border-[#E8CC86]/20 text-[#2E4033] dark:text-[#C7D4C9]">
              {receipt.pixCode}
            </p>
            <button
              type="button"
              onClick={() => handleCopyPix(receipt.pixCode!)}
              className="w-full min-h-[44px] rounded-md bg-[#173320] hover:bg-[#1F452B] text-[#F7F4EC] dark:bg-[#E2C275] dark:hover:bg-[#EDD189] dark:text-[#0B120E] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Copy className="w-4 h-4" />
              <span>{copiedPix ? 'Código PIX Copiado' : 'Copiar Código PIX'}</span>
            </button>
            {receipt.pixFallback && (
              <p className="text-[11px] font-medium text-[#6A4B12] dark:text-[#E8CC86]">
                PIX alternativo pela chave estática; a confirmação pode exigir validação manual.
              </p>
            )}
            {!receipt.pixFallback && receipt.status !== 'Pago' && (
              <p className="text-[11px] text-[#2E4033] dark:text-[#C7D4C9]">
                Aguardando confirmação do pagamento. Esta tela atualiza automaticamente.
              </p>
            )}
            {receipt.pixKeyConfigured === false && (
              <p className="text-[11px] font-medium text-[#6A4B12] dark:text-[#E8CC86]">
                Configure sua Chave PIX oficial em /admin para receber direto na sua conta.
              </p>
            )}
          </div>
        )}

        {receipt.mercadoPagoRef && (
          <div className="space-y-2.5 pb-3 border-b border-[#101D14]/15 dark:border-[#E8CC86]/25">
            <span className="font-mono text-xs font-semibold block text-[#101D14] dark:text-[#F5F2EA]">
              Referência Mercado Pago
            </span>
            <p className="font-mono text-sm font-semibold text-[#6A4B12] dark:text-[#E8CC86]">
              {receipt.mercadoPagoRef}
            </p>
            {receipt.mercadoPagoUrl ? (
              <a
                href={receipt.mercadoPagoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] rounded-md bg-[#173320] hover:bg-[#1F452B] text-[#F7F4EC] dark:bg-[#E2C275] dark:hover:bg-[#EDD189] dark:text-[#0B120E] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Pagar no Mercado Pago</span>
              </a>
            ) : (
              <p className="text-xs text-[#2E4033] dark:text-[#C7D4C9]">
                Confirme pelo WhatsApp abaixo para receber o link de cartão personalizado (ou configure seu token/link em /admin).
              </p>
            )}
          </div>
        )}

        {receipt.whatsappUrl && (
          <a
            href={receipt.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[48px] rounded-md bg-[#174B2D] hover:bg-[#123D24] text-[#FAF7F0] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Enviar Pedido no WhatsApp</span>
          </a>
        )}

        {onResetReceipt && (
          <button
            type="button"
            onClick={onResetReceipt}
            className="w-full min-h-[44px] rounded-md border border-[#101D14]/25 dark:border-[#E8CC86]/30 text-sm font-semibold hover:border-[#6A4B12] dark:hover:border-[#E8CC86] transition-colors"
          >
            Iniciar Novo Pedido
          </button>
        )}
      </div>
    );
  }

  const progressPct =
    freeShippingMinCents > 0
      ? Math.min(100, Math.round((afterCouponCents / freeShippingMinCents) * 100))
      : 100;

  return (
    <div className="space-y-4">
      {/* Free Shipping Meter — hairline-separated without nested card box */}
      <div className="pb-3 border-b border-[#101D14]/12 dark:border-[#E8CC86]/20">
        <p className="text-xs font-semibold text-[#101D14] dark:text-[#F5F2EA] mb-2">
          {afterCouponCents === 0
            ? `Frete grátis acima de ${formatBRL(freeShippingMinCents)}`
            : qualifiesFreeShipping
              ? 'Frete Expresso Discreto Grátis'
              : `Faltam ${formatBRL(missingForFreeShipping)} para Frete Grátis`}
        </p>
        <div className="h-1 w-full bg-[#101D14]/12 dark:bg-[#F5F2EA]/12 overflow-hidden">
          <div
            className="h-full bg-[#173320] dark:bg-[#E2C275] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Cart Items */}
      {lineItems.length === 0 ? (
        <div className="py-7 text-center border border-dashed border-[#101D14]/20 dark:border-[#E8CC86]/25 rounded-md px-4">
          <ShoppingBag className="w-6 h-6 mx-auto mb-2 text-[#6A4B12] dark:text-[#E8CC86]" />
          <p className="font-serif text-base font-semibold text-[#101D14] dark:text-[#F5F2EA]">
            Sua sacola está vazia
          </p>
          <p className="text-xs text-[#2E4033] dark:text-[#C7D4C9] mt-1">
            Toque em Adicionar em qualquer preparação botânica.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#101D14]/12 dark:divide-[#E8CC86]/20 max-h-[240px] overflow-y-auto pr-1">
          {lineItems.map(({ product, quantity }) => (
            <li key={product.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-serif text-sm font-semibold truncate text-[#101D14] dark:text-[#F5F2EA]">
                  {product.name}
                </p>
                <p className="font-mono text-xs text-[#2E4033] dark:text-[#C7D4C9]">
                  {formatBRL(product.priceCents)} cada
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onUpdateQty(product.id, -1)}
                  aria-label={`Diminuir quantidade de ${product.name}`}
                  className="min-h-[44px] min-w-[44px] rounded-md border border-[#101D14]/20 dark:border-[#E8CC86]/25 flex items-center justify-center hover:border-[#6A4B12] dark:hover:border-[#E8CC86]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-sm font-semibold w-7 text-center text-[#101D14] dark:text-[#F5F2EA]">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={quantity >= product.stock}
                  onClick={() => onUpdateQty(product.id, 1)}
                  aria-label={`Aumentar quantidade de ${product.name}`}
                  className="min-h-[44px] min-w-[44px] rounded-md border border-[#101D14]/20 dark:border-[#E8CC86]/25 disabled:opacity-40 flex items-center justify-center hover:border-[#6A4B12] dark:hover:border-[#E8CC86]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveItem(product.id)}
                  aria-label={`Remover ${product.name}`}
                  className="min-h-[44px] min-w-[44px] rounded-md text-[#8E241A] dark:text-[#F49B92] flex items-center justify-center hover:bg-[#8E241A]/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Coupon Field (VERDE10) */}
      <div className="space-y-1.5">
        <div className="flex gap-2">
          <input
            type="text"
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value)}
            placeholder="Cupom (ex: VERDE10)"
            aria-label="Código do cupom"
            className="flex-1 min-h-[44px] px-3 rounded-md bg-[#F7F4EC] dark:bg-[#0B120E] border border-[#101D14]/22 dark:border-[#E8CC86]/30 font-mono text-sm uppercase placeholder:normal-case placeholder:text-[#4E6052] dark:placeholder:text-[#96A89A] text-[#101D14] dark:text-[#F5F2EA]"
          />
          <button
            type="button"
            onClick={handleApplyCoupon}
            className="min-h-[44px] px-4 rounded-md border border-[#101D14]/22 dark:border-[#E8CC86]/30 font-semibold text-xs whitespace-nowrap text-[#101D14] dark:text-[#F5F2EA] hover:border-[#6A4B12] dark:hover:border-[#E8CC86]"
          >
            Aplicar
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          {couponFeedback ? (
            <span
              className={
                appliedCoupon === 'VERDE10'
                  ? 'text-[#174B2D] dark:text-[#9FD8A8] font-semibold'
                  : 'text-[#8E241A] dark:text-[#F49B92] font-medium'
              }
            >
              {couponFeedback}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCouponInput('VERDE10');
                setAppliedCoupon('VERDE10');
                setCouponFeedback('Cupom VERDE10 aplicado (10% OFF).');
              }}
              className="font-mono text-[11px] font-semibold text-[#6A4B12] dark:text-[#E8CC86] underline underline-offset-2 min-h-[32px]"
            >
              Aplicar cupom VERDE10 (10% OFF)
            </button>
          )}
        </div>
      </div>

      {/* Checkout contact details */}
      <div className="space-y-3 pt-3 border-t border-[#101D14]/15 dark:border-[#E8CC86]/22">
        <div>
          <label
            htmlFor="pos-name"
            className="block text-xs font-semibold text-[#2E4033] dark:text-[#C7D4C9] mb-1"
          >
            Seu Nome
          </label>
          <input
            id="pos-name"
            type="text"
            autoComplete="name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Como gostaria de ser chamado"
            className="w-full min-h-[44px] px-3.5 rounded-md bg-[#F7F4EC] dark:bg-[#0B120E] border border-[#101D14]/22 dark:border-[#E8CC86]/30 text-sm text-[#101D14] dark:text-[#F5F2EA] placeholder:text-[#4E6052] dark:placeholder:text-[#96A89A]"
          />
        </div>

        <div>
          <label
            htmlFor="pos-email"
            className="block text-xs font-semibold text-[#2E4033] dark:text-[#C7D4C9] mb-1"
          >
            E-mail (necessário para PIX)
          </label>
          <input
            id="pos-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            placeholder="voce@exemplo.com"
            className="w-full min-h-[44px] px-3.5 rounded-md bg-[#F7F4EC] dark:bg-[#0B120E] border border-[#101D14]/22 dark:border-[#E8CC86]/30 text-sm text-[#101D14] dark:text-[#F5F2EA] placeholder:text-[#4E6052] dark:placeholder:text-[#96A89A]"
          />
        </div>

        <div>
          <label
            htmlFor="pos-whatsapp"
            className="block text-xs font-semibold text-[#2E4033] dark:text-[#C7D4C9] mb-1"
          >
            WhatsApp (para rastreio &amp; entrega)
          </label>
          <input
            id="pos-whatsapp"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={customerWhatsapp}
            onChange={(e) => setCustomerWhatsapp(formatWhatsAppInput(e.target.value))}
            placeholder="(11) 99999-9999"
            className="w-full min-h-[44px] px-3.5 rounded-md bg-[#F7F4EC] dark:bg-[#0B120E] border border-[#101D14]/22 dark:border-[#E8CC86]/30 font-mono text-sm text-[#101D14] dark:text-[#F5F2EA] placeholder:text-[#4E6052] dark:placeholder:text-[#96A89A]"
          />
        </div>
      </div>

      {/* Totals Breakdown */}
      <div className="space-y-1.5 text-sm pt-3 border-t border-[#101D14]/15 dark:border-[#E8CC86]/22">
        <div className="flex justify-between text-[#2E4033] dark:text-[#C7D4C9]">
          <span>Subtotal</span>
          <span className="font-mono">{formatBRL(subtotalCents)}</span>
        </div>
        {couponDiscountCents > 0 && (
          <div className="flex justify-between font-semibold text-[#174B2D] dark:text-[#9FD8A8]">
            <span>Cupom VERDE10 (-10%)</span>
            <span className="font-mono">-{formatBRL(couponDiscountCents)}</span>
          </div>
        )}
        <div className="flex justify-between text-[#2E4033] dark:text-[#C7D4C9]">
          <span>Frete</span>
          <span className="font-mono">
            {afterCouponCents === 0
              ? '—'
              : shippingCents === 0
                ? 'Grátis'
                : formatBRL(shippingCents)}
          </span>
        </div>
        <div className="flex justify-between font-semibold text-base pt-1 text-[#101D14] dark:text-[#F5F2EA]">
          <span>Total no Cartão</span>
          <span className="font-mono">{formatBRL(totalStandardCents)}</span>
        </div>
        <div className="flex justify-between font-semibold text-base text-[#6A4B12] dark:text-[#E8CC86]">
          <span>Total no PIX (-5%)</span>
          <span className="font-mono">{formatBRL(totalPixCents)}</span>
        </div>
      </div>

      {(localError || checkoutError) && (
        <p
          role="alert"
          className="p-2.5 rounded-md bg-[#8E241A]/12 border border-[#8E241A]/35 text-xs font-semibold text-[#8E241A] dark:text-[#F49B92]"
        >
          {localError || checkoutError}
        </p>
      )}

      {/* 3 Direct Counter POS Payment Actions */}
      <div className="space-y-2 pt-1">
        <button
          type="button"
          disabled={isSubmitting || lineItems.length === 0}
          onClick={() => handleTriggerPayment('PIX')}
          className="w-full min-h-[48px] px-4 rounded-md bg-[#173320] hover:bg-[#1F452B] disabled:opacity-45 text-[#F7F4EC] dark:bg-[#E2C275] dark:hover:bg-[#EDD189] dark:text-[#0B120E] font-semibold text-sm flex items-center justify-between gap-2 transition-colors"
        >
          <span className="flex items-center gap-2">
            <QrCode className="w-4 h-4 shrink-0" />
            <span>Pagar com PIX (5% OFF)</span>
          </span>
          <span className="font-mono text-xs sm:text-sm">
            {formatBRL(totalPixCents)}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isSubmitting || lineItems.length === 0}
            onClick={() => handleTriggerPayment('MERCADO_PAGO')}
            className="min-h-[46px] px-3 rounded-md border border-[#101D14]/25 dark:border-[#E8CC86]/30 bg-transparent text-[#101D14] dark:text-[#F5F2EA] hover:border-[#6A4B12] dark:hover:border-[#E8CC86] disabled:opacity-45 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
          >
            <CreditCard className="w-4 h-4 shrink-0" />
            <span className="truncate">Mercado Pago</span>
          </button>

          <button
            type="button"
            disabled={isSubmitting || lineItems.length === 0}
            onClick={() => handleTriggerPayment('WHATSAPP')}
            className="min-h-[46px] px-3 rounded-md bg-[#174B2D] hover:bg-[#123D24] disabled:opacity-45 text-[#FAF7F0] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
}

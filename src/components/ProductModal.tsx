import { useRef } from 'react';
import { Plus, X } from 'lucide-react';
import { PRODUCT_IMAGE_MAP } from '../data/assetMap';
import { useDialogFocus } from '../hooks/useDialogFocus';
import type { Product } from '../types';
import { formatBRL } from '../utils/format';

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToBag: (product: Product) => void;
}

export function ProductModal({
  product,
  onClose,
  onAddToBag,
}: ProductModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, Boolean(product), onClose);

  if (!product) return null;
  const imgSrc = PRODUCT_IMAGE_MAP[product.imageKey];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/72"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-product-title"
      tabIndex={-1}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-xl sm:rounded-lg bg-[#F7F4EC] dark:bg-[#111C15] text-[#101D14] dark:text-[#F5F2EA] border border-[#101D14]/20 dark:border-[#E8CC86]/35 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative aspect-[4/3] w-full bg-[#E4DFD1] dark:bg-[#0B120E] border-b border-[#101D14]/15 dark:border-[#E8CC86]/20">
          <img
            src={imgSrc}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do produto"
            data-dialog-autofocus
            className="absolute top-3 right-3 min-h-[44px] min-w-[44px] rounded-md bg-[#F7F4EC]/95 dark:bg-[#111C15]/95 text-[#101D14] dark:text-[#F5F2EA] border border-[#101D14]/25 dark:border-[#E8CC86]/40 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-semibold text-[#6A4B12] dark:text-[#E8CC86]">
            <span>{product.category}</span>
            <span aria-hidden="true">·</span>
            <span>Lote {product.coaBatch}</span>
            <span aria-hidden="true">·</span>
            <span>{product.volumeLabel}</span>
          </div>

          <div>
            <h2 id="modal-product-title" className="font-serif text-2xl sm:text-3xl font-semibold">
              {product.name}
            </h2>
            <p className="text-sm text-[#2E4033] dark:text-[#C7D4C9] mt-1">
              {product.subtitle}
            </p>
          </div>

          <p className="text-sm sm:text-base leading-relaxed text-[#101D14] dark:text-[#EFECE3]">
            {product.description}
          </p>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3.5 border-y border-[#101D14]/15 dark:border-[#E8CC86]/20">
            <div>
              <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2E4033] dark:text-[#C7D4C9] block">
                Composição
              </dt>
              <dd className="font-mono text-sm font-semibold text-[#101D14] dark:text-[#F5F2EA] mt-0.5">
                {product.thcCbdRatio}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2E4033] dark:text-[#C7D4C9] block">
                Notas &amp; Terpenos
              </dt>
              <dd className="text-sm font-semibold text-[#101D14] dark:text-[#F5F2EA] mt-0.5">
                {product.terpenes}
              </dd>
            </div>
          </dl>

          <p className="text-xs font-medium text-[#2E4033] dark:text-[#C7D4C9]">
            Lote rastreável ({product.coaBatch}) <span aria-hidden="true">·</span> Envio discreto em embalagem selada.
          </p>

          <div className="pt-3 border-t border-[#101D14]/15 dark:border-[#E8CC86]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="font-mono text-2xl font-semibold block text-[#101D14] dark:text-[#F5F2EA]">
                {formatBRL(product.priceCents)}
              </span>
              <span className="font-mono text-xs font-semibold text-[#6A4B12] dark:text-[#E8CC86] mt-0.5 block">
                {formatBRL(Math.round(product.priceCents * 0.95))} com 5% OFF no PIX
              </span>
            </div>

            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => {
                onAddToBag(product);
                onClose();
              }}
              className="min-h-[48px] w-full sm:w-auto px-6 rounded-md bg-[#173320] hover:bg-[#1F452B] disabled:opacity-45 text-[#F7F4EC] dark:bg-[#E2C275] dark:hover:bg-[#EDD189] dark:text-[#0B120E] font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{product.stock > 0 ? 'Adicionar à Sacola' : 'Esgotado'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

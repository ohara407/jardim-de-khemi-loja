import { useState } from 'react';
import { Eye, Plus, Check } from 'lucide-react';
import { PRODUCT_IMAGE_MAP } from '../data/assetMap';
import type { Product } from '../types';
import { formatBRL } from '../utils/format';

interface ProductCardProps {
  product: Product;
  isHighlighted: boolean;
  justAdded: boolean;
  onInspect: (product: Product) => void;
  onAddToBag: (product: Product) => void;
}

export function ProductCard({
  product,
  isHighlighted,
  justAdded,
  onInspect,
  onAddToBag,
}: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const imgSrc = PRODUCT_IMAGE_MAP[product.imageKey];
  const outOfStock = product.stock <= 0;

  return (
    <article
      className={`apothecary-card rounded-lg flex flex-col justify-between ${
        isHighlighted
          ? 'ring-1 ring-[#6A4B12] dark:ring-[#E8CC86]'
          : ''
      }`}
    >
      <div>
        {/* Uninterrupted Product Photography Frame (no floating badges or mist) */}
        <div
          onClick={() => onInspect(product)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onInspect(product);
            }
          }}
          aria-label={`Inspecionar detalhes de ${product.name}`}
          className="relative aspect-[4/3] w-full overflow-hidden bg-[#EAE5D7] dark:bg-[#0E1712] border-b border-[#101D14]/12 dark:border-[#E8CC86]/18 cursor-pointer group"
        >
          {!imgError && imgSrc ? (
            <img
              src={imgSrc}
              alt={`${product.name} — ${product.subtitle}`}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-[#E4DFD1] dark:bg-[#16241B]">
              <span className="font-serif text-lg font-medium text-[#101D14] dark:text-[#F5F2EA]">
                {product.name}
              </span>
              <span className="font-mono text-xs text-[#2E4033] dark:text-[#C7D4C9] mt-1">
                {product.coaBatch}
              </span>
            </div>
          )}
        </div>

        {/* Clean Unboxed Typographic Metadata & Title */}
        <div className="p-5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-[#2E4033] dark:text-[#C7D4C9] font-mono">
            <span className="truncate font-medium">
              {product.category} <span aria-hidden="true">·</span> {product.volumeLabel}
            </span>
            <span
              className={`shrink-0 font-semibold ${
                outOfStock ? 'text-[#8E241A] dark:text-[#F49B92]' : 'text-[#2E4033] dark:text-[#C7D4C9]'
              }`}
            >
              {outOfStock ? 'Esgotado' : `${product.stock} un.`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onInspect(product)}
            className="text-left w-full group/title rounded-sm"
          >
            <h3 className="font-serif text-xl font-semibold text-[#101D14] dark:text-[#F5F2EA] leading-snug group-hover/title:text-[#6A4B12] dark:group-hover/title:text-[#E8CC86] transition-colors">
              {product.name}
            </h3>
            <p className="text-sm text-[#2E4033] dark:text-[#C7D4C9] line-clamp-2 mt-1">
              {product.subtitle}
            </p>
          </button>

          <p className="font-mono text-xs text-[#6A4B12] dark:text-[#E8CC86] pt-0.5">
            {product.thcCbdRatio} <span aria-hidden="true">·</span> Lote {product.coaBatch}
          </p>
        </div>
      </div>

      {/* Aligned Action Baseline */}
      <div className="px-5 pb-5 pt-3.5 border-t border-[#101D14]/10 dark:border-[#E8CC86]/15 flex items-center justify-between gap-3">
        <div>
          <span className="font-mono text-lg font-semibold text-[#101D14] dark:text-[#F5F2EA] block leading-none">
            {formatBRL(product.priceCents)}
          </span>
          <span className="font-mono text-[11px] font-medium text-[#2E4033] dark:text-[#C7D4C9] mt-1 block">
            {formatBRL(Math.round(product.priceCents * 0.95))} no PIX
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onInspect(product)}
            aria-label={`Ver detalhes de ${product.name}`}
            title="Ver ficha & notas"
            className="min-h-[44px] min-w-[44px] rounded-md border border-[#101D14]/25 dark:border-[#E8CC86]/30 bg-transparent text-[#101D14] dark:text-[#F5F2EA] hover:border-[#6A4B12] dark:hover:border-[#E8CC86] flex items-center justify-center transition-colors"
          >
            <Eye className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() => onAddToBag(product)}
            className="min-h-[44px] px-4 rounded-md bg-[#173320] hover:bg-[#1F452B] disabled:opacity-45 text-[#F7F4EC] dark:bg-[#E2C275] dark:hover:bg-[#EDD189] dark:text-[#0B120E] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4" />
                <span>Na Sacola</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>{outOfStock ? 'Esgotado' : 'Adicionar'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

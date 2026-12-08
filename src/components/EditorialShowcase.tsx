import { Eye, Plus } from 'lucide-react';
import { EDEN_CONSERVATORY_IMAGE, PRODUCT_IMAGE_MAP } from '../data/assetMap';
import type { Product } from '../types';
import { formatBRL } from '../utils/format';

interface EditorialShowcaseProps {
  products: Product[];
  selectedProductId: number;
  onSelectProduct: (product: Product) => void;
  onInspect: (product: Product) => void;
  onAddToBag: (product: Product) => void;
  onInteract: (productId: number) => void;
}

export function EditorialShowcase({
  products,
  selectedProductId,
  onSelectProduct,
  onInspect,
  onAddToBag,
  onInteract,
}: EditorialShowcaseProps) {
  const featuredItems = products.slice(0, 6);
  const selectedProduct =
    featuredItems.find((p) => p.id === selectedProductId) ?? featuredItems[0];

  if (!selectedProduct) return null;

  const imgSrc = PRODUCT_IMAGE_MAP[selectedProduct.imageKey] ?? EDEN_CONSERVATORY_IMAGE;
  const outOfStock = selectedProduct.stock <= 0;

  return (
    <section
      id="vitrine-editorial"
      aria-label="Curadoria em Destaque"
      className="rounded-lg overflow-hidden bg-white dark:bg-[#121D16] border border-[#101D14]/15 dark:border-[#E8CC86]/25"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left: Pure Edge-to-Edge Botanical Photography (no overlaid pill stickers) */}
        <div className="lg:col-span-7 relative aspect-[4/3] lg:aspect-auto lg:min-h-[400px] overflow-hidden bg-[#EAE5D7] dark:bg-[#0E1712] border-b lg:border-b-0 lg:border-r border-[#101D14]/12 dark:border-[#E8CC86]/20">
          <img
            key={selectedProduct.id}
            src={imgSrc}
            alt={`${selectedProduct.name} — ${selectedProduct.subtitle}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover animate-eden-reel"
          />
        </div>

        {/* Right: Botanical Monograph with Hairline Specification Ledger */}
        <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 font-mono text-xs text-[#6A4B12] dark:text-[#E8CC86]">
              <span className="font-semibold">
                {selectedProduct.category} <span aria-hidden="true">·</span> Lote {selectedProduct.coaBatch}
              </span>
              <span className={outOfStock ? 'text-[#8E241A] dark:text-[#F49B92] font-semibold' : ''}>
                {outOfStock ? 'Esgotado' : `${selectedProduct.stock} un.`}
              </span>
            </div>

            <div className="space-y-2">
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#101D14] dark:text-[#F5F2EA] leading-tight">
                {selectedProduct.name}
              </h2>
              <p className="font-serif text-base text-[#2E4033] dark:text-[#C7D4C9] leading-snug">
                {selectedProduct.subtitle}
              </p>
              <p className="text-sm text-[#2E4033] dark:text-[#C7D4C9] leading-relaxed pt-1">
                {selectedProduct.description}
              </p>
            </div>

            {/* Clean Hairline Specification Rows (no nested card box, no decorative icons) */}
            <dl className="border-y border-[#101D14]/12 dark:border-[#E8CC86]/20 divide-y divide-[#101D14]/10 dark:divide-[#E8CC86]/15 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="font-mono text-[#2E4033] dark:text-[#C7D4C9]">Apresentação</dt>
                <dd className="font-mono font-semibold text-right text-[#101D14] dark:text-[#F5F2EA]">
                  {selectedProduct.volumeLabel}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="font-mono text-[#2E4033] dark:text-[#C7D4C9]">Perfil</dt>
                <dd className="font-mono font-semibold text-right text-[#101D14] dark:text-[#F5F2EA]">
                  {selectedProduct.thcCbdRatio}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="font-mono text-[#2E4033] dark:text-[#C7D4C9]">Notas</dt>
                <dd className="font-semibold text-right text-[#101D14] dark:text-[#F5F2EA]">
                  {selectedProduct.terpenes}
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-4">
            {/* Editorial Numbered Index Selector */}
            <div
              className="grid grid-cols-6 gap-1.5"
              role="tablist"
              aria-label="Selecionar preparação em destaque"
            >
              {featuredItems.map((prod, idx) => {
                const active = prod.id === selectedProduct.id;
                return (
                  <button
                    key={prod.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      onSelectProduct(prod);
                      onInteract(prod.id);
                    }}
                    title={prod.name}
                    className={`min-h-[44px] px-1 rounded-md text-xs font-mono font-semibold border transition-colors ${
                      active
                        ? 'bg-[#173320] text-[#F7F4EC] border-[#173320] dark:bg-[#E2C275] dark:text-[#0B120E] dark:border-[#E2C275]'
                        : 'bg-transparent text-[#101D14] border-[#101D14]/20 hover:border-[#6A4B12] dark:text-[#F5F2EA] dark:border-[#E8CC86]/25 dark:hover:border-[#E8CC86]'
                    }`}
                  >
                    0{idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#101D14]/12 dark:border-[#E8CC86]/20 flex items-center justify-between gap-3">
              <div>
                <span className="font-mono text-xl font-semibold text-[#101D14] dark:text-[#F5F2EA] block leading-none">
                  {formatBRL(selectedProduct.priceCents)}
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#6A4B12] dark:text-[#E8CC86] mt-1 block">
                  {formatBRL(Math.round(selectedProduct.priceCents * 0.95))} no PIX
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onInspect(selectedProduct)}
                  aria-label={`Inspecionar ${selectedProduct.name}`}
                  className="min-h-[44px] min-w-[44px] rounded-md border border-[#101D14]/25 dark:border-[#E8CC86]/30 bg-transparent text-[#101D14] dark:text-[#F5F2EA] hover:border-[#6A4B12] dark:hover:border-[#E8CC86] flex items-center justify-center transition-colors"
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onAddToBag(selectedProduct)}
                  className="min-h-[44px] px-4 rounded-md bg-[#173320] hover:bg-[#1F452B] disabled:opacity-45 text-[#F7F4EC] dark:bg-[#E2C275] dark:hover:bg-[#EDD189] dark:text-[#0B120E] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>{outOfStock ? 'Esgotado' : 'Adicionar'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

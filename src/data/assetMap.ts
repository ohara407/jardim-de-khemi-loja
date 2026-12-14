import brandEmblem from '../assets/images/brand_logo_vespera_1796256465846.jpg';
import conservatory from '../assets/images/eden_hero_conservatory_1796257081228.jpg';
import elixirOil from '../assets/images/khemi_oleo_cbd_pdf.png';
import massageOil from '../assets/images/khemi_massagem_pdf.png';
import seivaJambu from '../assets/images/khemi_seiva_jambu_pdf.png';
import ouroLiquido from '../assets/images/khemi_ouro_liquido_pdf.png';
import jambuSpirit from '../assets/images/khemi_cachaca_jambu_pdf.png';
import cannabisSpirit from '../assets/images/khemi_cachaca_jambu_cannabis_pdf.png';
import spiceSpirit from '../assets/images/khemi_cachaca_pimenta_canela_pdf.png';
import type { ImageKey, Product } from '../types';

export const BRAND_EMBLEM_IMAGE = brandEmblem;
export const EDEN_CONSERVATORY_IMAGE = conservatory;

export const PRODUCT_IMAGE_MAP: Record<ImageKey, string> = {
  elixir_oil: elixirOil,
  lubri_oil: seivaJambu,
  seiva_jambu: seivaJambu,
  ouro_liquido: ouroLiquido,
  uv_flower: cannabisSpirit,
  massage_elixir: massageOil,
  terpene_salts: jambuSpirit,
  live_rosin: spiceSpirit,
};

export function getProductImage(product: Pick<Product, 'imageKey' | 'imageUrl'>): string {
  return product.imageUrl?.trim() || PRODUCT_IMAGE_MAP[product.imageKey];
}

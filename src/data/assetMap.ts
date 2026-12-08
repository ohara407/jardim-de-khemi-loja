import brandEmblem from '../assets/images/brand_logo_vespera_1796256465846.jpg';
import conservatory from '../assets/images/eden_hero_conservatory_1796257081228.jpg';
import elixirOil from '../assets/images/khemi_oleo_cbd_15ml_1796738531954.jpg';
import massageOil from '../assets/images/khemi_massagem_30ml_1796738531684.jpg';
import intimateSerum from '../assets/images/khemi_lubri_10ml_1796738533144.jpg';
import jambuSpirit from '../assets/images/khemi_cachaca_jambu_1796738529500.jpg';
import cannabisSpirit from '../assets/images/khemi_cachaca_jambu_cannabis_1796738531527.jpg';
import spiceSpirit from '../assets/images/khemi_cachaca_pimenta_canela_1796738531068.jpg';
import type { ImageKey, Product } from '../types';

export const BRAND_EMBLEM_IMAGE = brandEmblem;
export const EDEN_CONSERVATORY_IMAGE = conservatory;

export const PRODUCT_IMAGE_MAP: Record<ImageKey, string> = {
  elixir_oil: elixirOil,
  lubri_oil: intimateSerum,
  uv_flower: cannabisSpirit,
  massage_elixir: massageOil,
  terpene_salts: jambuSpirit,
  live_rosin: spiceSpirit,
};

export function getProductImage(product: Pick<Product, 'imageKey' | 'imageUrl'>): string {
  return product.imageUrl?.trim() || PRODUCT_IMAGE_MAP[product.imageKey];
}

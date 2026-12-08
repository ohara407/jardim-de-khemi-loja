import type { DeviceType } from '../types';

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatWhatsAppInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function detectDeviceType(): DeviceType {
  if (typeof window === 'undefined') return 'desktop';
  return window.innerWidth < 1024 ? 'mobile' : 'desktop';
}

export function getOrCreateSessionId(): string {
  const key = 'botanica_session_id';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing && existing.length >= 6) return existing;
    const next = `sess_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
    sessionStorage.setItem(key, next);
    return next;
  } catch {
    return `sess_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export const FREE_SHIPPING_THRESHOLD_CENTS = 25000;
export const STANDARD_SHIPPING_CENTS = 2400;

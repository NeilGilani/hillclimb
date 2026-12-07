import { randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export function id(length = 12) {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Match a URL path against a pattern where `*` matches anything. Empty pattern matches every page. */
export function globMatch(pattern, path) {
  if (!pattern || pattern === '*') return true;
  const source = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}$`).test(path || '/');
}

/**
 * Variants are plain text only. The snippet writes them with textContent, so
 * markup could never execute, but we strip it here too so that what you
 * approve in the dashboard is exactly what visitors read.
 */
export function cleanText(value, max = 600) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function normalize(text) {
  return cleanText(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|monitor|preview|scrape|curl|wget|python-requests|facebookexternalhit/i;

export function isBot(userAgent) {
  return !userAgent || BOT.test(userAgent);
}

export const now = () => Date.now();

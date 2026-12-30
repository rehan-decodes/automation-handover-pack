/** Names are the only free text in a pack, so every one of them goes through here first. */

/** Shapes of well-known keys. Also used by the cleaner. Never enough on their own. */
export const KEYS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\b[srp]k_(?:live|test)_[A-Za-z0-9]{10,}/g,
  /\bwhsec_[A-Za-z0-9+/=]{16,}/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\bya29\.[0-9A-Za-z_-]{20,}/g,
  /\bxox[abeoprs]-[0-9A-Za-z-]{10,}/g,
  /\bxapp-[0-9A-Za-z-]{10,}/g,
  /\b(?:Bearer|Basic)\s+(?!\{)[A-Za-z0-9._~+/=-]{16,}/gi,
  /\bgh[opsur]_[A-Za-z0-9]{30,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{30,}/g,
  /\bglpat-[A-Za-z0-9_-]{16,}/g,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  /\bpat[A-Za-z0-9]{14}\.[a-f0-9]{40,}/g,
  /\bpat-(?:na|eu)\d-[a-f0-9-]{30,}/g,
  /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g,
  /\b(?:ntn|secret)_[A-Za-z0-9]{30,}/g,
  /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?/g,
  /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}/g,
  /https:\/\/hooks\.slack\.com\/(?:services|workflows|triggers)\/[^\s"'\\]+/g,
  /https:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/[^\s"'\\]+/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
];

export const EMAIL = /[^\s<>"'(),;:@]+@[^\s<>"'(),;:@]+\.[^\s<>"'(),;:@]+/g;
const ADDRESS = /\b[a-z][a-z0-9+.-]*:\/\/\S+/gi;

/** A long run of letters and digits that no person would type as a name. `invoice-2026-12-30-final` is a name. */
const looksRandom = (word: string) =>
  /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i.test(word) ||
  word.split(/[-_./~]/).some((part) => part.length >= 32 || (part.length >= 16 && /\d/.test(part) && /[a-z]/i.test(part)));
const RUN = /[A-Za-z0-9_+/=.~-]{16,}/g;

export interface Safe {
  text: string;
  hidden?: 'email' | 'key';
}

export function safe(value: string, limit = 120): Safe {
  let hidden: Safe['hidden'];
  let text = value.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, 2000);
  const hide = (why: 'email' | 'key') => () => ((hidden = hidden === 'key' ? 'key' : why), '[hidden]');
  for (const shape of KEYS) text = text.replace(shape, hide('key'));
  text = text.replace(ADDRESS, (found) => host(found) ?? '[hidden]');
  text = text.replace(EMAIL, hide('email'));
  text = text.replace(RUN, (run) => (looksRandom(run) ? hide('key')() : run));
  text = text.replace(/\s+/g, ' ').trim();
  const letters = [...text];
  if (letters.length > limit) text = `${letters.slice(0, limit - 1).join('')}…`;
  return hidden ? { text, hidden } : { text };
}

/** Only the host of a web address: no path, no sign-in, no question mark. */
export function host(address: string): string | undefined {
  try {
    const { hostname } = new URL(address);
    if (!/^[a-z0-9.-]+$|^\[[0-9a-f:.]+\]$/i.test(hostname)) return undefined;
    return hostname.split('.').map((part) => (looksRandom(part) ? '[hidden]' : part)).join('.');
  } catch {
    return undefined;
  }
}

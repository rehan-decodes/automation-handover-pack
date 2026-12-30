import { defineConfig } from 'vitest/config';

// Added to the built page only: the dev server needs a socket for live reload.
// connect-src 'none' means the page cannot send your file anywhere, even by mistake.
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  base: '/automation-handover-pack/',
  build: { target: 'es2023', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  json: { stringify: true },
  plugins: [
    {
      name: 'content-security-policy',
      apply: 'build',
      transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
    },
  ],
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});

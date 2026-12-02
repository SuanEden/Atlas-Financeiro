import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const appRoot = fileURLToPath(new URL('..', import.meta.url));

describe('PWA local', () => {
  it('declara manifesto instalável sem serviços externos', () => {
    const manifest = JSON.parse(readFileSync(join(appRoot, 'public/manifest.webmanifest'), 'utf8')) as Record<string, unknown>;
    expect(manifest).toMatchObject({ name: 'Atlas Financeiro', start_url: './', scope: './', display: 'standalone' });
    expect(JSON.stringify(manifest)).not.toMatch(/https?:\/\//);
    for (const size of [192, 512]) {
      const png = readFileSync(join(appRoot, `public/icon-${size}.png`));
      expect(png.subarray(1, 4).toString()).toBe('PNG');
      expect(png.readUInt32BE(16)).toBe(size);
      expect(png.readUInt32BE(20)).toBe(size);
      expect(manifest.icons).toContainEqual({ src: `./icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any maskable' });
    }
  });

  it('mantém cache offline separado do IndexedDB financeiro', () => {
    const worker = readFileSync(join(appRoot, 'public/sw.js'), 'utf8');
    expect(worker).toContain('new URL(self.registration.scope).pathname');
    expect(worker).toContain("const CACHE_NAME = CACHE_PREFIX + '__BUILD_VERSION__'");
    expect(worker).toContain('caches.match(`${BASE}index.html`)');
    expect(worker).toContain("target.pathname === '/auth/callback'");
    expect(worker).toContain("target.pathname.startsWith('/api/')");
    expect(worker).not.toMatch(/indexedDB|deleteDatabase|\.clear\(/);
  });
});

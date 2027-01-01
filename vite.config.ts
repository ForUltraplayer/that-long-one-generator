/**
 * @file vite.config.ts
 * @brief Vite build configuration for static relative-path deployment and offline license notice assets.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const rootDir = dirname(fileURLToPath(import.meta.url));

const NOTICE_ASSETS = [
  { src: 'LICENSE', out: 'LICENSE.txt' },
  { src: 'THIRD_PARTY_NOTICES.md', out: 'THIRD_PARTY_NOTICES.txt' },
] as const;

function emitNoticeAssets(): Plugin {
  return {
    name: 'emit-notice-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        const pathname = req.url?.split('?')[0];
        const asset = NOTICE_ASSETS.find((item) => pathname === `/${item.out}`);
        if (!asset) {
          next();
          return;
        }
        const content = readFileSync(resolve(rootDir, asset.src));
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(req.method === 'HEAD' ? undefined : content);
      });
    },
    generateBundle() {
      NOTICE_ASSETS.forEach(({ src, out }) => {
        this.emitFile({
          type: 'asset',
          fileName: out,
          source: readFileSync(resolve(rootDir, src)),
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [emitNoticeAssets()],
  build: {
    target: 'esnext',
  },
});

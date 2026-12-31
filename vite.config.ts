import { runnerImport, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { metricsEndpoint, securityMeta } from './src/lib/security.ts';

/** Adds social meta tags to the home page and emits one static share page per animal and gender. */
function sharePages(): Plugin {
  let root = '';
  let metrics: string | null = null;
  const load = async () => {
    const { module: data } = await runnerImport<typeof import('./src/data/animals')>(`${root}/src/data/animals.ts`);
    const { module: share } = await runnerImport<typeof import('./src/lib/share')>(`${root}/src/lib/share.ts`);
    return { ANIMALS: data.ANIMALS, share };
  };
  return {
    name: 'share-pages',
    apply: 'build',
    configResolved(config) { root = config.root; metrics = metricsEndpoint(config.env.VITE_GOATCOUNTER_CODE); },
    async transformIndexHtml(html) {
      const { share } = await load();
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${securityMeta(false, metrics)}`).replace('</title>', `</title>\n    ${share.homeMeta()}`);
    },
    async generateBundle() {
      const { ANIMALS, share } = await load();
      for (const animal of ANIMALS) for (const gender of share.SHARE_GENDERS) {
        this.emitFile({ type: 'asset', fileName: `${share.sharePagePath(animal, gender)}index.html`, source: share.renderSharePage(animal, gender) });
      }
    },
  };
}

export default defineConfig({
  base: '/animal-vibe-lab/',
  plugins: [react(), sharePages()],
  test: { include: ['src/tests/**/*.test.ts'], environment: 'node' },
});

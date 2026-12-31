import { runnerImport, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { composeMatchCard } from './scripts/match-card.ts';
import { metricsEndpoint, securityMeta } from './src/lib/security.ts';

/** Adds social meta tags to the home page and emits the static share pages: one per character, and one with its own card per pair of characters. */
function sharePages(): Plugin {
  let root = '';
  let command = '';
  let metrics: string | null = null;
  const load = async () => {
    const { module: data } = await runnerImport<typeof import('./src/data/animals')>(`${root}/src/data/animals.ts`);
    const { module: share } = await runnerImport<typeof import('./src/lib/share')>(`${root}/src/lib/share.ts`);
    const { module: { matchAnimals } } = await runnerImport<typeof import('./src/data/matches')>(`${root}/src/data/matches.ts`);
    const pairs = share.allPairs(data.ANIMALS).map((pair) => {
      const [first, second] = pair.map(({ animal, gender }) => share.shareSlug(animal, gender));
      return { pair, card: () => composeMatchCard(root, first, second, matchAnimals(pair[0].animal.id, pair[1].animal.id).score) };
    });
    return { ANIMALS: data.ANIMALS, share, pairs };
  };
  return {
    name: 'share-pages',
    configResolved(config) { root = config.root; command = config.command; metrics = metricsEndpoint(config.env.VITE_GOATCOUNTER_CODE); },
    /** The development server makes a pair card when it is asked for one. */
    async configureServer(server) {
      const { share, pairs } = await load();
      const cards = new Map(pairs.map(({ pair, card }) => [`${server.config.base}${share.matchCardPath(pair)}`.split('?')[0], card]));
      server.middlewares.use((request, response, next) => {
        const card = cards.get(((request as { url?: string }).url ?? '').split('?')[0]);
        if (card) card().then((image) => { response.setHeader('Content-Type', 'image/jpeg'); response.end(image); }, next); else next();
      });
    },
    async transformIndexHtml(html) {
      if (command !== 'build') return html;
      const { share } = await load();
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${securityMeta(false, metrics)}`).replace('</title>', `</title>\n    ${share.homeMeta()}`);
    },
    async generateBundle() {
      const { ANIMALS, share, pairs } = await load();
      for (const animal of ANIMALS) for (const gender of share.SHARE_GENDERS) {
        this.emitFile({ type: 'asset', fileName: `${share.sharePagePath(animal, gender)}index.html`, source: share.renderSharePage(animal, gender) });
      }
      await Promise.all(pairs.map(async ({ pair, card }) => {
        this.emitFile({ type: 'asset', fileName: `${share.matchPagePath(pair)}index.html`, source: share.renderMatchPage(pair) });
        this.emitFile({ type: 'asset', fileName: share.matchCardPath(pair).split('?')[0], source: await card() });
      }));
    },
  };
}

export default defineConfig({
  base: '/animal-vibe-lab/',
  plugins: [react(), sharePages()],
  test: { include: ['src/tests/**/*.test.ts'], environment: 'node' },
});

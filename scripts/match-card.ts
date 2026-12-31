// Joins two prepared portraits and a score badge into one social card. Used by vite.config.ts, so the 528 pair cards are never committed.
import sharp from 'sharp';

const MATCH_PARTS = 'assets/match-cards';
export async function composeMatchCard(root: string, first: string, second: string, score: number): Promise<Uint8Array> {
  const part = (name: string) => `${root}/${MATCH_PARTS}/${name}`;
  return sharp({ create: { width: 1200, height: 630, channels: 3, background: '#fff' } }).composite([
    { input: part(`${first}.jpg`), left: 0, top: 0 },
    { input: part(`${second}.jpg`), left: 600, top: 0 },
    { input: part('frame.png'), left: 0, top: 0 },
    { input: part(`score-${score}.png`), left: 490, top: 190 },
  ]).jpeg({ quality: 82 }).toBuffer();
}

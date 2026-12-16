import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/animal-vibe-lab/',
  plugins: [react()],
  test: { include: ['src/tests/**/*.test.ts'], environment: 'node' },
});

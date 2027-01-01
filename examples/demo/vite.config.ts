import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: { input: ['index.html', 'starter.html'] },
  },
  server: {
    port: 3000,
  },
  base: '/react-vertical-feed/',
});

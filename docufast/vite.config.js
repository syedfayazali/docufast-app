import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  // `vercel dev` serves /api on :3000; when you run plain `npm run dev`
  // this proxy lets the payment API calls reach it.
  // Libraries in their own files: they change rarely, so after an update phones download only
  // the small part that changed and keep React, the router and Supabase from their cache.
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//.test(id)) return 'react';
          if (id.includes('node_modules/@supabase/')) return 'supabase';
          if (/node_modules\/(@tanstack|@radix-ui|lucide-react|tailwind-merge|clsx|class-variance-authority)\//.test(id)) return 'ui';
          return undefined;
        },
      },
    },
  },
  server: {
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: true } },
  },
});

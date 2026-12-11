import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          'question-bank': ['./src/data/questionBank.json'],
          'export-excel': ['xlsx'],
          'export-pdf': ['jspdf', 'jspdf-autotable'],
        },
      },
    },
  },
});

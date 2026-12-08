import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue()],
  resolve: {
    dedupe: ['vue'],
  },
  server: {
    host: true,
    port: 5175,
  },
})

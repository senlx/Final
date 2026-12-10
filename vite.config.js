import { defineConfig } from 'vite';

// 使用相对路径，使 dist 既能部署在域名根目录，也能部署在 GitHub Pages 的项目子路径下。
export default defineConfig({
  base: './',
});

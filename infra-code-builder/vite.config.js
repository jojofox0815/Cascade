import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
<<<<<<< /home/johannesf/CascadeProjects/cascade-workspace/infra-code-builder/vite.config.js
=======
  server: {
    proxy: {
      '/api/galaxy': {
        target: 'https://galaxy.ansible.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/galaxy/, ''),
        secure: true,
      },
      '/api/terraform': {
        target: 'https://registry.terraform.io',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/terraform/, ''),
        secure: true,
      },
      '/api/nuget': {
        target: 'https://azuresearch-usnc.nuget.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/nuget/, ''),
        secure: true,
      },
      '/api/ansible-docs': {
        target: 'https://docs.ansible.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/ansible-docs/, ''),
        secure: true,
        followRedirects: true,
      },
      '/api/ms-learn': {
        target: 'https://learn.microsoft.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/ms-learn/, ''),
        secure: true,
        followRedirects: true,
      },
      '/api/psgallery': {
        target: 'https://www.powershellgallery.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/psgallery/, ''),
        secure: true,
      },
    },
  },
>>>>>>> /home/johannesf/.windsurf/worktrees/cascade-workspace/cascade-workspace-8e6bec4e/infra-code-builder/vite.config.js
})

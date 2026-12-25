import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function productionCspPlugin(): Plugin {
  return {
    name: 'securevault-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' blob: data:",
        "connect-src 'none'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
      ].join('; ');
      return html.replace(
        '<meta name="referrer" content="no-referrer" />',
        `<meta http-equiv="Content-Security-Policy" content="${csp}" />\n    <meta name="referrer" content="no-referrer" />`
      );
    },
  };
}

// Relative base enables deployment on GitHub Pages, Netlify, Vercel, or any static host subpath.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), productionCspPlugin()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

process.env.NODE_ENV = 'production';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const tempOutDir = path.resolve(projectRoot, 'dist-portable');

async function buildPortableHtml() {
  if (fs.existsSync(tempOutDir)) {
    fs.rmSync(tempOutDir, { recursive: true, force: true });
  }

  await build({
    configFile: false,
    mode: 'production',
    root: projectRoot,
    base: './',
    publicDir: false,
    logLevel: 'info',
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': projectRoot,
      },
    },
    build: {
      outDir: tempOutDir,
      emptyOutDir: true,
      minify: true,
      assetsInlineLimit: 100 * 1024 * 1024,
      cssCodeSplit: false,
      modulePreload: false,
      rollupOptions: {
        output: {
          format: 'iife',
          entryFileNames: 'bundle.js',
          assetFileNames: 'assets/[name][extname]',
        },
      },
    },
  });

  const indexPath = path.join(tempOutDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    throw new Error('dist-portable/index.html was not generated.');
  }

  let html = fs.readFileSync(indexPath, 'utf8');

  // Inline external stylesheet links produced by Vite (replacer function avoids $& expansion!)
  html = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']\.\/([^"']+)["'][^>]*\/?>/gi,
    (_match, relPath) => {
      const cssPath = path.join(tempOutDir, relPath);
      if (!fs.existsSync(cssPath)) return _match;
      const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
      return `<style>${css}</style>`;
    }
  );

  // Also handle reversed attribute order (href before rel)
  html = html.replace(
    /<link\b[^>]*href=["']\.\/([^"']+\.css)["'][^>]*rel=["']stylesheet["'][^>]*\/?>/gi,
    (_match, relPath) => {
      const cssPath = path.join(tempOutDir, relPath);
      if (!fs.existsSync(cssPath)) return _match;
      const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
      return `<style>${css}</style>`;
    }
  );

  // Remove modulepreload hints if any
  html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*\/?>/gi, '');

  // Inline the single IIFE JS bundle as a classic <script> at the end of <body>
  // so it executes directly on Windows file:// with zero CORS/module errors.
  let inlinedJs = '';
  html = html.replace(
    /<script\b[^>]*src=["']\.\/([^"']+\.js)["'][^>]*><\/script>/gi,
    (_match, relPath) => {
      const jsPath = path.join(tempOutDir, relPath);
      if (!fs.existsSync(jsPath)) return _match;
      inlinedJs = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
      return '';
    }
  );

  if (!inlinedJs) {
    throw new Error('Could not find built JS bundle to inline.');
  }

  // IMPORTANT: Use replacer function () => ... so `$&`, `$$`, `$'` in minified JS are never interpreted!
  if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, () => `<script>${inlinedJs}</script>\n  </body>`);
  } else {
    html += `\n<script>${inlinedJs}</script>\n`;
  }

  const publicOut = path.resolve(projectRoot, 'public', 'Python_EDU_IDE_Portable.html');
  const rootOut = path.resolve(projectRoot, 'Python_EDU_IDE_Portable.html');

  fs.mkdirSync(path.dirname(publicOut), { recursive: true });
  fs.writeFileSync(publicOut, html, 'utf8');
  fs.writeFileSync(rootOut, html, 'utf8');

  // Cleanup temp folder
  fs.rmSync(tempOutDir, { recursive: true, force: true });

  const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built portable single-file HTML:`);
  console.log(`  - ${publicOut} (${sizeKb} KB)`);
  console.log(`  - ${rootOut} (${sizeKb} KB)`);
}

buildPortableHtml().catch((err) => {
  console.error(err);
  process.exit(1);
});

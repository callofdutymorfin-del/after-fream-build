import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Lazy virtual module that collects 100% of clean, non-recursive project files
      // for in-memory AFTER-FREAM-complete-project.zip export in Web Preview.
      {
        name: 'after-fream-source-bundle',
        resolveId(id: string) {
          if (id === 'virtual:after-fream-source-manifest') {
            return '\0virtual:after-fream-source-manifest';
          }
          return null;
        },
        load(id: string) {
          if (id !== '\0virtual:after-fream-source-manifest') {
            return null;
          }
          const rootDir = path.resolve(__dirname);
          const excludedDirs = new Set([
            'node_modules',
            'dist',
            '.git',
            '.aistudio',
            '.vite',
            '.cache',
            '.playwright-cli',
            '.vscode',
            'target',
            'build',
            'release',
          ]);
          const binaryExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ico', '.woff2']);
          const files: Array<{path: string; encoding: 'utf8' | 'base64'; content: string}> = [];

          const isExcludedFile = (rel: string, name: string): boolean => {
            const lower = name.toLowerCase();
            const relNorm = rel.replace(/\\/g, '/').toLowerCase();
            if (lower === '.env' || lower.startsWith('.env.local')) return true;
            if (
              lower.endsWith('.zip') ||
              lower.endsWith('.exe') ||
              lower.endsWith('.dll') ||
              lower.endsWith('.log') ||
              lower.endsWith('.tmp')
            ) {
              return true;
            }
            if (
              relNorm.startsWith('src-tauri/target/') ||
              relNorm.startsWith('src-tauri/binaries/') ||
              relNorm.startsWith('src-tauri/resources/')
            ) {
              return true;
            }
            return false;
          };

          const collect = (dir: string) => {
            const entries = fs.readdirSync(dir, {withFileTypes: true});
            for (const entry of entries) {
              const full = path.join(dir, entry.name);
              const rel = path.relative(rootDir, full).replace(/\\/g, '/');
              if (entry.isDirectory()) {
                if (excludedDirs.has(entry.name)) continue;
                if (
                  rel === 'src-tauri/target' ||
                  rel === 'src-tauri/binaries' ||
                  rel === 'src-tauri/resources' ||
                  rel === 'src-tauri/native-hook/build'
                ) {
                  continue;
                }
                collect(full);
                continue;
              }
              if (isExcludedFile(rel, entry.name)) continue;
              const ext = path.extname(entry.name).toLowerCase();
              if (binaryExts.has(ext)) {
                files.push({
                  path: rel,
                  encoding: 'base64',
                  content: fs.readFileSync(full).toString('base64'),
                });
              } else {
                files.push({
                  path: rel,
                  encoding: 'utf8',
                  content: fs.readFileSync(full, 'utf8'),
                });
              }
            }
          };

          collect(rootDir);
          files.sort((a, b) => a.path.localeCompare(b.path));
          return `export const PROJECT_SOURCE_FILES = ${JSON.stringify(files)};`;
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

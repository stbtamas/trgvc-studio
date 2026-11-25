import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'dist-desktop');
const OUT_FILE = path.join(OUT_DIR, 'server.cjs');

async function buildDesktopServer() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  await esbuild.build({
    entryPoints: [path.join(ROOT_DIR, 'server.ts')],
    outfile: OUT_FILE,
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    sourcemap: false,
    minify: false,
    // Production native desktop mode serves pre-built dist/ directly and never invokes Vite dev middleware
    external: ['vite', 'electron'],
    define: {
      'process.env.VEXORA_BUNDLED_DESKTOP_SERVER': '"1"',
    },
    logLevel: 'warning',
  });

  const stats = fs.statSync(OUT_FILE);
  const mb = (stats.size / (1024 * 1024)).toFixed(2);
  console.log(`[desktop-server] Built ${path.relative(ROOT_DIR, OUT_FILE)} (${mb} MB)`);
}

buildDesktopServer().catch((err) => {
  console.error('[desktop-server] Build failed:', err);
  process.exit(1);
});

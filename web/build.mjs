import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';

const watch = process.argv.includes('--watch');
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('public', 'dist', { recursive: true });
const stamp = Date.now().toString(36);
writeFileSync('dist/index.html', readFileSync('index.html', 'utf8').replaceAll('__V__', stamp));

const opts = {
  entryPoints: ['src/main.jsx', 'assets/app.css'],
  bundle: true, minify: !watch, sourcemap: true, format: 'esm', target: ['es2020'],
  outdir: 'dist/assets', entryNames: '[name]', splitting: true, chunkNames: 'chunks/[name]-[hash]',
  jsx: 'automatic', jsxImportSource: 'preact', loader: { '.svg': 'text' }, logLevel: 'info',
};
if (watch) { const ctx = await esbuild.context(opts); await ctx.watch(); }
else await esbuild.build(opts);

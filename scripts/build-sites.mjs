import { build } from '../web/node_modules/esbuild/lib/main.js';
import { cp, mkdir } from 'node:fs/promises';
await mkdir('dist/server', { recursive: true });
await build({ entryPoints: ['server/worker/src/index.ts'], outfile: 'dist/server/index.js', bundle: true, format: 'esm', platform: 'browser', target: 'es2022' });
await cp('web/dist', 'dist/client', { recursive: true });

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const viteEnvDtsPath = path.join(projectRoot, 'vite-env.d.ts');

test('Vite env types are declared so import.meta.env is recognized by TypeScript', () => {
  assert.equal(fs.existsSync(viteEnvDtsPath), true);
  const content = fs.readFileSync(viteEnvDtsPath, 'utf8');
  assert.match(content, /<reference types="vite\/client" \/>/);
});

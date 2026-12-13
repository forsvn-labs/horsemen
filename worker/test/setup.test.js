import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { APPS, manifest } from '../scripts/create-github-app.mjs';

test('default setup asks for read-only viewer permissions', () => {
  const run = spawnSync(process.execPath, [new URL('../scripts/create-github-app.mjs', import.meta.url).pathname,
    '--origin', 'https://horsemen.example', '--print-manifest'], {encoding:'utf8'});
  assert.deepEqual(JSON.parse(run.stdout).default_permissions, APPS.viewer.permissions);
  assert.doesNotMatch(run.stdout, /secret|private_key|pem/i);
  assert.equal(manifest({origin:'https://horsemen.example'}).default_permissions.contents,'read');
});

test('only the read-only viewer can be registered', () => {
  const viewer = manifest({ kind: 'viewer', origin: 'https://horsemen.example', port: 8799, dev: false });
  assert.deepEqual(viewer.default_permissions, { contents: 'read', metadata: 'read', pull_requests: 'read' });
  assert.deepEqual(viewer.callback_urls, ['https://horsemen.example/auth/callback']);
  assert.deepEqual(Object.keys(APPS), ['viewer']);
});
test('retired editor setup is rejected before registration', () => {
  const run = spawnSync(process.execPath, [new URL('../scripts/create-github-app.mjs', import.meta.url).pathname, '--editor', '--origin', 'https://horsemen.example', '--print-manifest'], { encoding: 'utf8', timeout: 10000 });
  const bad = spawnSync(process.execPath, [new URL('../scripts/create-github-app.mjs', import.meta.url).pathname, '--editor', '--origin', 'https://horsemen.example', '--session-key'], { encoding: 'utf8', timeout: 10000 });
  assert.equal(run.status, 2);
  assert.equal(bad.status, 2);
});

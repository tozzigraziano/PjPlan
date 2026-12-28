import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkSync, undocumentedVariables } from './check-compose-sync.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
const main = read('docker-compose.yml');
const nas = read('deploy/truenas/docker-compose.yml');

test('i compose reali sono allineati e le variabili sono documentate', () => {
  assert.deepEqual(checkSync(main, nas), []);
  assert.deepEqual(undocumentedVariables(main, read('.env.example')), []);
});

test('una variabile o un servizio mancante nel file TrueNAS viene segnalato', () => {
  const noEnv = nas.replace('      LOG_LEVEL: info\n', '');
  assert.match(checkSync(main, noEnv).join('\n'), /app\.environment/);
  const noBackup = nas.replace(/ {2}backup:[\s\S]*?(?= {2}# Ripristino)/, '');
  assert.match(checkSync(main, noBackup).join('\n'), /servizi diversi/);
});

test('percorsi relativi, porte 80/443 e segreti veri nel file TrueNAS sono rifiutati', () => {
  assert.match(checkSync(main, nas.replace('/mnt/tank/pjplan}/db:', '/mnt/tank/pjplan}/db:').replace('- certs:/certs:ro', '- ./certs:/certs:ro')).join('\n'), /percorso relativo/);
  assert.match(checkSync(main, nas.replace('"8443:443"', '"443:443"')).join('\n'), /porta host/);
  assert.match(checkSync(main, nas.replace('JWT_ACCESS_SECRET: CAMBIA_JWT_ACCESS', 'JWT_ACCESS_SECRET: abc123')).join('\n'), /segnaposto/);
  assert.match(checkSync(main, nas.replace('UPDATER_MODE: none', 'UPDATER_MODE: agent')).join('\n'), /UPDATER_MODE/);
});

test('una modifica alla configurazione di Caddy in un solo file viene segnalata', () => {
  assert.match(checkSync(main, nas.replace('encode zstd gzip', 'encode gzip')).join('\n'), /configs/);
});

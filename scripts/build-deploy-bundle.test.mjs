import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { buildBundle, collectEntries, crc32 } from './build-deploy-bundle.mjs';

function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'pjplan-bundle-'));
  const files = {
    'docker-compose.yml': 'name: pjplan\n',
    'docker-compose.build.yml': 'services: {}\n',
    '.env.example': 'PJPLAN_TAG=latest\n',
    'CHANGELOG.md': '# Changelog\n',
    '.env': 'POSTGRES_PASSWORD=segreto\n',
    'deploy/install.sh': '#!/usr/bin/env bash\r\necho ciao\r\n',
    'deploy/updater/updater.sh': '#!/usr/bin/env bash\n',
    'deploy/updater/updater.ps1': 'Write-Output "è"\r\n',
    'deploy/backup/test-prune.sh': 'echo test\n',
    'deploy/truenas/docker-compose.yml': 'image: x:${PJPLAN_TAG:-latest}\r\n',
    'updater/request.json': '{}',
  };
  for (const [name, content] of Object.entries(files)) {
    const full = join(root, name);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, content);
  }
  return root;
}

// Lettura minimale dello zip dalla directory centrale
function readZip(buffer) {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buffer.readUInt16LE(end + 10);
  let pos = buffer.readUInt32LE(end + 16);
  const result = new Map();
  for (let i = 0; i < count; i += 1) {
    assert.equal(buffer.readUInt32LE(pos), 0x02014b50);
    const crc = buffer.readUInt32LE(pos + 16);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const nameLength = buffer.readUInt16LE(pos + 28);
    const attrs = buffer.readUInt32LE(pos + 38) >>> 16;
    const localOffset = buffer.readUInt32LE(pos + 42);
    const name = buffer.toString('utf8', pos + 46, pos + 46 + nameLength);
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const dataStart = localOffset + 30 + localNameLength + buffer.readUInt16LE(localOffset + 28);
    const data = inflateRawSync(buffer.subarray(dataStart, dataStart + compressedSize));
    assert.equal(crc32(data), crc, `crc di ${name}`);
    result.set(name, { data, mode: attrs & 0o777 });
    pos += 46 + nameLength;
  }
  return result;
}

test('il bundle contiene solo i file di deploy, senza .env né test, con script in LF', () => {
  const root = fakeRoot();
  try {
    const names = collectEntries(root, '1.2.3').map((entry) => entry.name).sort();
    assert.deepEqual(names, [
      '.env.example',
      'CHANGELOG.md',
      'VERSION',
      'deploy/install.sh',
      'deploy/truenas/docker-compose.yml',
      'deploy/updater/updater.ps1',
      'deploy/updater/updater.sh',
      'docker-compose.build.yml',
      'docker-compose.yml',
    ]);
    const install = collectEntries(root, '1.2.3').find((entry) => entry.name === 'deploy/install.sh');
    assert.equal(install.data.toString(), '#!/usr/bin/env bash\necho ciao\n');
    assert.equal(install.mode, 0o755);
    const nas = collectEntries(root, '1.2.3').find((entry) => entry.name === 'deploy/truenas/docker-compose.yml');
    assert.equal(nas.data.toString(), 'image: x:${PJPLAN_TAG:-1.2.3}\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('tar.gz e zip hanno lo stesso contenuto e si estraggono con gli strumenti di sistema', () => {
  const root = fakeRoot();
  const out = mkdtempSync(join(tmpdir(), 'pjplan-bundle-out-'));
  try {
    const { files } = buildBundle({ root, version: '1.2.3', outDir: out, mtime: 1767225600 });
    assert.equal(files.length, 2);
    const archive = join(out, 'pjplan-deploy-1.2.3.tar.gz');
    const listed = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean).sort();
    const extractDir = join(out, 'x');
    mkdirSync(extractDir);
    execFileSync('tar', ['-xzf', archive, '-C', extractDir]);
    assert.equal(readFileSync(join(extractDir, 'VERSION'), 'utf8'), '1.2.3\n');
    assert.equal(readFileSync(join(extractDir, 'deploy/updater/updater.sh'), 'utf8'), '#!/usr/bin/env bash\n');

    const zip = readZip(readFileSync(join(out, 'pjplan-deploy-1.2.3.zip')));
    assert.deepEqual([...zip.keys()].sort(), listed);
    assert.equal(zip.get('VERSION').data.toString(), '1.2.3\n');
    assert.equal(zip.get('deploy/install.sh').mode, 0o755);
    assert.equal(zip.get('deploy/updater/updater.ps1').data.toString('utf8'), 'Write-Output "è"\r\n');
    assert.match(readFileSync(join(out, 'SHA256SUMS'), 'utf8'), /^[0-9a-f]{64} {2}pjplan-deploy-1\.2\.3\.tar\.gz\n[0-9a-f]{64} {2}pjplan-deploy-1\.2\.3\.zip\n$/);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test('versione non valida e file obbligatori mancanti sono rifiutati', () => {
  const root = fakeRoot();
  try {
    assert.throws(() => buildBundle({ root, version: 'abc', outDir: tmpdir() }), /semver/);
    rmSync(join(root, 'deploy/updater/updater.sh'));
    assert.throws(() => collectEntries(root, '1.0.0'), /obbligatorio/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

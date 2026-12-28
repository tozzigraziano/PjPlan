import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyRelease,
  compareSemver,
  extractSection,
  isEmptyBody,
  isPrerelease,
  isSemver,
} from './changelog.mjs';
import { setPackageVersion } from './release.mjs';

const SAMPLE = `# Changelog

Intro.

## [Unreleased]

### Aggiunto
- Nuova funzione.

### Modificato

### Corretto
- Errore sistemato.

### Rimosso

## [0.1.0] - 2026-12-28

### Aggiunto
- Prima versione.

[Unreleased]: https://github.com/o/r/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/o/r/releases/tag/v0.1.0
`;

test('isSemver / isPrerelease / compareSemver', () => {
  assert.ok(isSemver('1.2.3'));
  assert.ok(isSemver('1.2.3-rc.1'));
  assert.ok(!isSemver('1.2'));
  assert.ok(!isSemver('v1.2.3'));
  assert.ok(isPrerelease('1.0.0-beta.2'));
  assert.ok(!isPrerelease('1.0.0'));
  assert.ok(compareSemver('1.2.0', '1.10.0') < 0);
  assert.ok(compareSemver('1.0.0', '1.0.0-rc.1') > 0);
  assert.ok(compareSemver('1.0.0-rc.2', '1.0.0-rc.10') < 0);
  assert.equal(compareSemver('2.0.0', '2.0.0'), 0);
});

test('extractSection returns the body without the links', () => {
  assert.equal(extractSection(SAMPLE, '0.1.0'), '### Aggiunto\n- Prima versione.');
  assert.match(extractSection(SAMPLE, 'Unreleased'), /^### Aggiunto\n- Nuova funzione\./);
  assert.equal(extractSection(SAMPLE, '9.9.9'), null);
});

test('isEmptyBody ignores headings and blank lines', () => {
  assert.ok(isEmptyBody('### Aggiunto\n\n### Corretto\n'));
  assert.ok(!isEmptyBody('### Aggiunto\n- Una voce'));
});

test('applyRelease moves Unreleased, drops empty subsections and updates the links', () => {
  const result = applyRelease(SAMPLE, '0.2.0', '2027-01-15');
  assert.match(result, /## \[Unreleased\]\n\n### Aggiunto\n\n### Modificato\n\n### Corretto\n\n### Rimosso\n\n## \[0\.2\.0\] - 2027-01-15/);
  assert.equal(
    extractSection(result, '0.2.0'),
    '### Aggiunto\n- Nuova funzione.\n\n### Corretto\n- Errore sistemato.',
  );
  assert.equal(extractSection(result, '0.1.0'), '### Aggiunto\n- Prima versione.');
  assert.match(result, /\[Unreleased\]: https:\/\/github\.com\/o\/r\/compare\/v0\.2\.0\.\.\.HEAD\n\[0\.2\.0\]: https:\/\/github\.com\/o\/r\/compare\/v0\.1\.0\.\.\.v0\.2\.0\n\[0\.1\.0\]:/);
  assert.ok(result.endsWith('\n') && !result.endsWith('\n\n'));
  // Una seconda release subito dopo fallisce: Unreleased è di nuovo vuoto
  assert.throws(() => applyRelease(result, '0.3.0', '2027-01-16'), /vuota/);
});

test('applyRelease rejects invalid input', () => {
  assert.throws(() => applyRelease(SAMPLE, '1.2', '2027-01-15'), /semver/);
  assert.throws(() => applyRelease(SAMPLE, '0.1.0', '2027-01-15'), /già/);
  assert.throws(() => applyRelease(SAMPLE, '0.0.9', '2027-01-15'), /successiva/);
  assert.throws(() => applyRelease('# Changelog\n', '1.0.0', '2027-01-15'), /Unreleased/);
});

test('applyRelease works without link references and with CRLF', () => {
  const noLinks = SAMPLE.replace(/\n\[Unreleased\].*\n\[0\.1\.0\].*\n/, '\n').replace(/\n/g, '\r\n');
  const result = applyRelease(noLinks, '1.0.0', '2027-02-01');
  assert.equal(extractSection(result, '1.0.0'), '### Aggiunto\n- Nuova funzione.\n\n### Corretto\n- Errore sistemato.');
  assert.ok(!result.includes('compare/'));
});

test('setPackageVersion edits only the package own version', () => {
  const manifest = '{\n  "name": "x",\n  "private": true,\n  "version": "0.0.0",\n  "dependencies": {\n    "y": "1.0.0"\n  }\n}\n';
  assert.equal(setPackageVersion(manifest, 'x', '1.2.3', false).updated, manifest.replace('0.0.0', '1.2.3'));
  const lock =
    '{\n  "name": "x",\n  "version": "0.0.0",\n  "packages": {\n    "": {\n      "name": "x",\n      "version": "0.0.0"\n    },\n    "node_modules/y": {\n      "version": "5.0.0"\n    }\n  }\n}\n';
  const { updated, count } = setPackageVersion(lock, 'x', '1.2.3', true);
  assert.equal(count, 2);
  assert.equal(updated, lock.replaceAll('0.0.0', '1.2.3'));
});

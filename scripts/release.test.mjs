import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkNotReleased, ghCreateCommand, parseArgs, readVersion, releasePaths, unrelatedChanges, writeRelease } from './release.mjs';

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'smm-release-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('version and paths', () => {
  it('reads the version only from package.json', () => {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '2026.11.29' }));
    expect(readVersion(root)).toBe('2026.11.29');
  });

  it('rejects a version that is not a dotted number', () => {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '../evil' }));
    expect(() => readVersion(root)).toThrow(/not a plain dotted number/);
  });

  it('maps the version to the agreed layout', () => {
    const p = releasePaths(root, '2026.11.29');
    expect(p.tag).toBe('v2026.11.29');
    expect(p.html).toBe(join(root, 'releases', '2026.11.29', 'scary-money-manager-2026.11.29.html'));
    expect(p.template).toBe(join(root, 'releases', '2026.11.29', 'scary-money-manager-export-template-2026.11.29.json'));
    expect(p.latestHtml).toBe(join(root, 'releases', 'latest', 'scary-money-manager-2026.11.29.html'));
    expect(ghCreateCommand(p, '2026.11.29')).toContain('gh release create v2026.11.29');
  });

  it('parses options and refuses unknown ones', () => {
    expect(parseArgs([])).toEqual({ force: false, dryRun: false });
    expect(parseArgs(['--force', '--dry-run'])).toEqual({ force: true, dryRun: true });
    expect(() => parseArgs(['--push'])).toThrow(/Unknown option/);
  });
});

describe('immutability', () => {
  it('refuses an existing version folder, and allows it with --force', () => {
    const p = releasePaths(root, '1.0');
    expect(() => checkNotReleased(p, '1.0', false)).not.toThrow();
    mkdirSync(p.dir, { recursive: true });
    expect(() => checkNotReleased(p, '1.0', false)).toThrow(/already exists/);
    expect(() => checkNotReleased(p, '1.0', true)).not.toThrow();
  });

  it('writes both files and a latest copy, and --force overwrites and moves latest', () => {
    const p1 = releasePaths(root, '1.0');
    writeRelease(p1, 'html-1', '{"a":1}');
    expect(readFileSync(p1.html, 'utf8')).toBe('html-1');
    expect(readFileSync(p1.latestTemplate, 'utf8')).toBe('{"a":1}');

    writeRelease(p1, 'html-1b', '{"a":2}');
    expect(readFileSync(p1.html, 'utf8')).toBe('html-1b');

    const p2 = releasePaths(root, '2.0');
    writeRelease(p2, 'html-2', '{"a":3}');
    expect(readdirSync(p2.latest).sort()).toEqual([p2.htmlName, p2.templateName].sort());
    expect(existsSync(p1.latestHtml)).toBe(false);
    expect(readFileSync(p1.html, 'utf8')).toBe('html-1b');
  });
});

describe('working tree guard', () => {
  it('flags changes outside releases/ only', () => {
    const out = ' M src/a.ts\n?? releases/1.0/x.html\nA  releases/latest/y.json\n M dist/index.html\n?? ideas/.ignore/PROMPTS.md\n';
    expect(unrelatedChanges(out)).toEqual([' M src/a.ts', '?? ideas/.ignore/PROMPTS.md']);
    expect(unrelatedChanges('')).toEqual([]);
  });
});

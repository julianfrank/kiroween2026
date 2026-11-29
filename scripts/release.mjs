// Local release command: `npm run release` (add `-- --force` to replace an existing version, `-- --dry-run` to only print the plan).
// Publishes dist/index.html and the Export JSON Template under releases/<version>/ (and releases/latest/),
// commits them, tags v<version> and, when `gh` is installed and logged in, creates a GitHub Release.
// It never pushes. The version comes only from package.json.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function parseArgs(argv) {
  const known = new Set(['--force', '--dry-run']);
  const unknown = argv.filter((a) => !known.has(a));
  if (unknown.length) throw new Error(`Unknown option: ${unknown.join(' ')}. Use --force or --dry-run.`);
  return { force: argv.includes('--force'), dryRun: argv.includes('--dry-run') };
}

export function readVersion(root = ROOT) {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (typeof version !== 'string' || !/^\d+(\.\d+)*$/.test(version)) {
    throw new Error(`package.json version "${version}" is not a plain dotted number such as 2026.11.29.`);
  }
  return version;
}

/** Every path the release touches, all derived from the version. */
export function releasePaths(root, version) {
  const htmlName = `scary-money-manager-${version}.html`;
  const templateName = `scary-money-manager-export-template-${version}.json`;
  const dir = join(root, 'releases', version);
  const latest = join(root, 'releases', 'latest');
  return {
    tag: `v${version}`,
    htmlName,
    templateName,
    dir,
    latest,
    html: join(dir, htmlName),
    template: join(dir, templateName),
    latestHtml: join(latest, htmlName),
    latestTemplate: join(latest, templateName),
    dist: join(root, 'dist', 'index.html'),
  };
}

/** Releases are immutable: an existing version folder is refused unless --force. */
export function checkNotReleased(paths, version, force) {
  if (existsSync(paths.dir) && !force) {
    throw new Error(`releases/${version}/ already exists. Releases are immutable; bump the version in package.json, or run "npm run release -- --force" to overwrite it.`);
  }
}

/** Writes both versioned files and refreshes releases/latest/ with copies. */
export function writeRelease(paths, html, templateJson) {
  rmSync(paths.dir, { recursive: true, force: true });
  rmSync(paths.latest, { recursive: true, force: true });
  mkdirSync(paths.dir, { recursive: true });
  mkdirSync(paths.latest, { recursive: true });
  writeFileSync(paths.html, html);
  writeFileSync(paths.template, templateJson);
  cpSync(paths.html, paths.latestHtml);
  cpSync(paths.template, paths.latestTemplate);
}

export function ghCreateCommand(paths, version) {
  return `gh release create ${paths.tag} "releases/${version}/${paths.htmlName}" "releases/${version}/${paths.templateName}" --title "${paths.tag}" --notes "Scary Money Manager ${version}"`;
}

/** Lines of `git status --porcelain` that are not inside releases/. */
export function unrelatedChanges(porcelain) {
  return porcelain
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .filter((l) => {
      const path = l.slice(3).replace(/^"|"$/g, '').replace(/\\/g, '/');
      return !path.startsWith('releases/');
    });
}

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', ...opts });
}
function runShell(line) {
  const r = spawnSync(line, { cwd: ROOT, stdio: 'inherit', shell: true });
  if (r.status !== 0) throw new Error(`"${line}" failed (exit ${r.status}).`);
}
function git(...args) {
  const r = run('git', args);
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${(r.stderr || '').trim()}`);
  return r.stdout;
}

async function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await rl.question(`${question} [y/N] `)).trim());
  } finally {
    rl.close();
  }
}

/** The template comes straight from buildTemplate() in src/export/template.ts, loaded through Vite. */
async function buildTemplateJson(version) {
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, appType: 'custom', server: { middlewareMode: true }, logLevel: 'error' });
  try {
    const mod = await server.ssrLoadModule('/src/export/template.ts');
    return JSON.stringify(mod.buildTemplate(version), null, 2);
  } finally {
    await server.close();
  }
}

export async function main(argv = process.argv.slice(2)) {
  const { force, dryRun } = parseArgs(argv);
  const version = readVersion();
  const paths = releasePaths(ROOT, version);
  const say = (m) => console.log(dryRun ? `[dry run] ${m}` : m);
  const problems = [];

  try {
    checkNotReleased(paths, version, force);
  } catch (e) {
    problems.push(e.message);
  }
  const unrelated = unrelatedChanges(git('status', '--porcelain'));
  if (unrelated.length) {
    problems.push(`The working tree has changes outside releases/ that must not be swept into the release commit:\n  ${unrelated.join('\n  ')}\nCommit or stash them first.`);
  }
  if (git('diff', '--cached', '--name-only').trim()) problems.push('Something is already staged. Unstage it first.');
  const tagExists = Boolean(git('tag', '--list', paths.tag).trim());
  if (tagExists && !force) problems.push(`Tag ${paths.tag} already exists. Use --force to move it.`);

  if (problems.length) {
    if (!dryRun) throw new Error(problems.join('\n'));
    problems.forEach((p) => console.log(`[dry run] would fail: ${p}`));
  }

  const ghReady = run('gh', ['auth', 'status']).status === 0;
  say(`version ${version}, tag ${paths.tag}${force ? ' (--force)' : ''}`);
  say('run npm test, then npm run build');
  say(`write releases/${version}/${paths.htmlName} (copy of dist/index.html)`);
  say(`write releases/${version}/${paths.templateName} (from buildTemplate())`);
  say(`copy both to releases/latest/`);
  say(`git add releases; git commit; git tag ${paths.tag}${tagExists ? ' (move existing tag, asks first)' : ''}`);
  say(ghReady ? `gh release create ${paths.tag} with both files (asks first if the release exists)` : `gh is missing or not logged in; would print: ${ghCreateCommand(paths, version)}`);
  say('no push: push the commit and tag yourself');
  if (dryRun) return;

  if (tagExists && !(await confirm(`Tag ${paths.tag} exists. Move it to the new release commit?`))) throw new Error('Cancelled.');
  const releaseExists = ghReady && run('gh', ['release', 'view', paths.tag]).status === 0;
  if (releaseExists && !(await confirm(`GitHub Release ${paths.tag} exists. Replace it?`))) throw new Error('Cancelled.');

  runShell('npm test');
  runShell('npm run build');
  const html = readFileSync(paths.dist);
  const templateJson = await buildTemplateJson(version);
  writeRelease(paths, html, templateJson);

  git('add', '-A', '--', 'releases');
  git('commit', '-m', `chore: release ${version}`, '--', 'releases');
  git('tag', ...(tagExists ? ['-f'] : []), '-a', paths.tag, '-m', `Scary Money Manager ${version}`);
  console.log(`Committed and tagged ${paths.tag}.`);

  const files = [paths.html, paths.template];
  if (ghReady) {
    if (releaseExists) {
      const del = run('gh', ['release', 'delete', paths.tag, '--yes']);
      if (del.status !== 0) throw new Error(`gh release delete failed: ${(del.stderr || '').trim()}`);
    }
    const r = run('gh', ['release', 'create', paths.tag, ...files, '--title', paths.tag, '--notes', `Scary Money Manager ${version}`, '--verify-tag']);
    if (r.status === 0) console.log(`GitHub Release ${paths.tag} created. The tag is not pushed yet; push the commit and tag when ready.`);
    else console.log(`gh release create failed (${(r.stderr || '').trim()}). After pushing the tag, run:\n${ghCreateCommand(paths, version)}`);
  } else {
    console.log(`gh is not installed or not logged in. After pushing, run:\n${ghCreateCommand(paths, version)}`);
  }
  console.log(`Next: git push; git push origin ${paths.tag}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

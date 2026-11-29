# Local release command (`npm run release`)

Adds `scripts/release.mjs`, which copies the built `dist/index.html` and the Export Template into `releases/<version>/` and `releases/latest/`, commits only `releases/`, tags `v<version>`, and publishes with `gh` when it can. `buildTemplate()` gains an `appVersion` field.

Watch for: none blocking. (possible) If `--force` moves a tag that is already on origin, `gh release upload` attaches files to the stale remote tag until the user force-pushes the tag.

**Verdict**: APPROVED

## High-level view

The script never pushes. Every git call is a read, `add`/`commit` scoped to `releases/`, or a local `tag`. The only network call that writes is `gh release create` or `gh release upload`, and that runs only when the tag is already on origin. Otherwise the exact `gh` command is printed. The workflow file (`pages.yml`) does not mention the release.

The dry run returns before any confirmation, test or build step, file write, commit, tag or `gh` write. Its only subprocesses are `git status`, `git diff --cached`, `git tag --list` and `gh auth status`. A guard failure is printed as "would fail" instead of aborting.

The commits touch only the release script, its tests, `package.json`, `vite.config.ts` (to include `scripts/**/*.test.mjs`), `template.ts`, `export.test.ts`, `export-format.md`, `AGENTS.md` and `tasks.md`. `PROMPTS.md`, `.agents/` and `dist/index.html` are not in either commit. `releases/` is not gitignored.

<details>
<summary>Issues (3)</summary>

1. **Stale remote tag after `--force`** (possible) — a moved local tag is not reflected on origin, so `release upload` targets the old tag commit. Print a reminder to force-push the tag, or skip the upload when the local and remote tag differ.
2. **Dry run untested** (confirmed) — `main()` has no test that proves the dry run has no side effects. This was checked by reading the code and by the coder's manual run. A small test with a stubbed git would cover it.
3. **Real release not exercised** (confirmed) — the commit message says so. The commit, tag and `gh` paths have no automated coverage.

</details>

<details>
<summary>Details</summary>

### Guards and dry-run safety

Unrelated changes are filtered with `unrelatedChanges`, which exempts only `releases/` and the tracked `dist/index.html`. A staged-file check, an existing-folder check and an existing-tag check all run before any write. In a real run a guard failure throws, so a failed build or test (`runShell` throws on non-zero exit) leaves `releases/` untouched, because the files are written only after `npm test` and `npm run build` pass. The commit uses `-- releases` as a pathspec, so nothing else can be swept in. A forced re-release with identical content skips the commit.

The `.agents/` folder is untracked, so a real release will refuse until it is committed or stashed. This matches decision 7.

### Publishing

Existing-tag and existing-release moves ask for confirmation. Tests cover version parsing, the path layout, refuse-on-existing, `--force` overwrite, `latest/` replacement and the guard filter. A test on `buildTemplate` checks `appVersion`, and `EXPORT_VERSION` stays at the envelope value.

</details>

## File map

<details>
<summary>Files</summary>

- scripts/release.mjs: release command
- scripts/release.test.mjs: path, version, refusal and guard tests
- src/export/template.ts and export.test.ts: `appVersion` in the template
- package.json, vite.config.ts: script entry and test include
- export-format.md, AGENTS.md, tasks.md: docs and status

Full diff: `git diff 3da0d25 a4813d1`.

</details>

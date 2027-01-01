# Build Number Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Every build of DomuSpec says which code it was made from.

**Architecture:** `describeBuild` finds out the number from Git or from the archive file. A script writes it to
`dist/build.json` after compiling. `version.ts` reads it once at start, so a running server keeps the number of its own code.

**Tech Stack:** TypeScript, Git, vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2027-01-01-build-number-design.md`

## Global Constraints

- Numbers exactly as in the table of the spec; text `DomuSpec <number>, built YYYY-MM-DD HH:MM` in local time
- No request to the internet, and a build never fails because Git is missing
- `INSTALL_SOURCE` keeps using the plain version from `package.json`

## Review Focus

- The package lies inside another Git repository, such as a home: never take the commit of that repository
- Git is not installed, or there is no history: the build works
- An archive from GitHub: commit and release come from `build-source.txt`
- A tag of another version on the commit: not a release
- New files that are not committed yet: `.modified`

---

### Task 1: Find out and write the number

**Files:** Create `src/core/build-info.ts`, `scripts/write-build.mjs`, `build-source.txt`, `test/core/build-info.test.ts`.
Modify `.gitattributes`, `package.json` (script `build`).

**Produces:** `describeBuild(root: string, version: string): string`

- [ ] Write tests with real temporary Git repositories: release, dev, modified, untracked file, tag of another version, folder
  inside another repository, no Git, filled and unfilled `build-source.txt`. Run them. Expected: FAIL, module not found
- [ ] Implement. The folder is its own repository only if `git rev-parse --show-prefix` is empty
- [ ] `write-build.mjs` writes `{ "number": string, "builtAt": ISO string }` to `dist/build.json`. Run `npm run build`.
  Expected: the file holds the current commit
- [ ] Commit `build: write the build number`

### Task 2: Show it

**Files:** Modify `src/core/version.ts`, `src/cli.ts`, `src/commands/serve.ts`, `src/site/html.ts`, `src/site/style.css`,
`README.md`, `package.json` (version `0.2.0`). Create `CONTRIBUTING.md`. Test in `test/cli.test.ts`,
`test/commands/serve.test.ts`, `test/site/build.test.ts`, `test/package.test.ts`.

**Consumes:** `dist/build.json` from task 1

**Produces:** `BUILD: { number: string; builtAt?: string }`, `BUILD_LABEL: string`. Without `build.json`, as in the tests, the
number is `<version>-dev` and the label has no time

- [ ] Tests: `--version` prints `BUILD.number`; the first line of `serve` is `BUILD_LABEL`; every page ends with a footer that
  contains it; the installed package prints a number with the current commit or the plain version. Expected: FAIL
- [ ] Implement, raise the version, write the release steps. Run `npm test` and `npm run typecheck`. Expected: PASS
- [ ] Commit `cli: show the build number`

### Task 3: Check it with GitHub

- [ ] After the owner's go-ahead, push and install `github:rodchenkov/domuspec#build-number` in an empty folder. Expected:
  `--version` prints `0.2.0-dev+` and the commit of the branch
- [ ] After the merge, set the tag `v0.2.0` and install it. Expected: `0.2.0`

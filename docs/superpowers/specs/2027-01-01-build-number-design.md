# Build number: design

Approved by the owner on 2027-01-01.

## Why

While testing, the owner runs several builds side by side and has to see which one a page or a terminal belongs to. Until now
only `--version` showed a version, and a build from a branch had the same one as the release.

**Later, not now:** a reminder about new versions (#12) and a way to report errors (#13). Both need this number.

**This would be a failure:** a number that names other code than the one that runs.

## The number

| Build | Number |
| --- | --- |
| Release: the commit has the tag `v0.2.0` | `0.2.0` |
| Between releases | `0.2.0-dev+828f4f1` |
| With changes that are not committed | `0.2.0-dev+828f4f1.modified` |
| The commit cannot be found out | `0.2.0-dev` |

It follows [SemVer](https://semver.org): a `-dev` build comes before its release. The time of the build stands beside it,
because a commit does not show which build is newer.

## Where it is shown

- `domuspec --version`: only the number
- `domuspec serve`, first line: `DomuSpec 0.2.0-dev+828f4f1, built 2027-01-02 10:15`
- The bottom of every page: the same text

## How

- The number is written into `dist/build.json` **during the build**. Reading Git at run time would show the present commit
  for an old build.
- The version comes from `package.json`, the commit and the tag from Git.
- npm downloads packages from GitHub as an archive without Git history. `build-source.txt` is marked `export-subst` in
  `.gitattributes`, so GitHub writes the commit and the tag into it.

## Approaches

| Option | Trade-off | Verdict |
| --- | --- | --- |
| Version and commit | Names the exact code, also for local builds. Does not show which build is newer, so the time is added | **Chosen by the owner** |
| A counter from GitHub Actions | Easy to read. Local builds, the ones being tested, have none | Rejected |
| The whole version from Git tags | No manual step. npm needs the version in `package.json`, so there would be two sources | Rejected |

## Releases

The version is raised by hand in a pull request, and the tag is set after the merge. `CONTRIBUTING.md` lists the steps.

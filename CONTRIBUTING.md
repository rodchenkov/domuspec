# Contributing

## See a change in a home

```sh
npm run dev -- ../my-home
```

It shows the home with the code from `src/`, without a change in the files of the home. After a change in `src/` it builds and starts
again by itself. Reload the page to see the result. Options of `serve`, such as `--port 4281`, go after the folder.

## Build numbers

Every build says which code it was made from: in `domuspec --version`, in the first line of `serve`, and at the bottom of every
page.

| Number | Meaning |
| --- | --- |
| `0.2.0` | The release, made from the tag `v0.2.0` |
| `0.2.0-dev+828f4f1` | Made from the commit `828f4f1`, which is not the release: it can be older or newer |
| `0.2.0-dev+828f4f1.modified` | The same, with changes that are not committed |

The number is written during `npm run build`. After a change in the code, build again and start `serve` again.

## Versions

Versions follow [SemVer](https://semver.org). Before 1.0:

- **0.x.0:** something new, or a change that existing homes have to follow
- **0.0.x:** only corrections

## Release

The version in `package.json` decides. After a merge, when all tests on `main` pass, GitHub Actions sets the tag, creates the
release on GitHub, and installs it the way `README.md` says. When the version already has a tag, nothing is released.

1. In every pull request that changes what the tool does, run `npm version 0.5.0 --no-git-tag-version` with the new version.
   A change only in the documentation or the tests needs no new version. The job `version` fails when `src/` changed and the
   version is released already.
2. Merge it, and look whether the jobs `release` and `install` passed.

`README.md` contains no version: `#semver:x` is the newest tag.

Never move or reuse a tag. If something is wrong, make a new version.

# Contributing

## Build numbers

Every build says which code it was made from: in `domuspec --version`, in the first line of `serve`, and at the bottom of every
page.

| Number | Meaning |
| --- | --- |
| `0.2.0` | The release, made from the tag `v0.2.0` |
| `0.2.0-dev+828f4f1` | Made from the commit `828f4f1`, before the release |
| `0.2.0-dev+828f4f1.modified` | The same, with changes that are not committed |

The number is written during `npm run build`. After a change in the code, build again and start `serve` again.

## Versions

Versions follow [SemVer](https://semver.org). Before 1.0:

- **0.x.0:** something new, or a change that existing homes have to follow
- **0.0.x:** only corrections

## Release

1. In the pull request, run `npm version 0.2.0 --no-git-tag-version` with the new version, and put the same version into the
   command in `README.md`. A test checks that they agree.
2. Merge it. The `README` does not work until the next step is done, so do it right away.
3. Set the tag on the merge commit: `git tag -a v0.2.0 -m "DomuSpec 0.2.0"`, then `git push origin v0.2.0`.
4. In an empty folder, follow the start in `README.md`. `npx domuspec --version` must print the version without `-dev`.

Never move or reuse a tag. If something is wrong, make a new version.

The first pull request after a release raises the version. Otherwise its builds look older than the release.

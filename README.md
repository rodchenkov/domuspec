# DomuSpec

Describe your home in files, see it as a website.

DomuSpec is for people who want to know their home: which breaker switches which room, what is written down and what is
only assumed. You answer questions, an AI assistant writes the files, and the tool checks them and builds a website with your
floor plan. **It documents your home; it does not control it.**

> [!NOTE]
> This is an early version. The format of the files can still change.

## What you get

- **A floor plan** in draw.io, in real millimetres, where every room is known by name
- **Modules**, filled in one after another. Today: floor plan, walls and electrical. A home skips what it does not have
- **A website** that shows everything about the room you choose: its walls, its breakers, and how sure that is
- **An honest status:** what is missing, and what nobody has verified yet

Try it with the invented house in `example/`.

## Start

You need [Node.js](https://nodejs.org) 24 or later, [Git](https://git-scm.com), and an AI assistant that can edit files, such as Claude Code. In a new,
empty folder:

```sh
npx github:rodchenkov/domuspec#semver:x init --kind apartment
npm install
npx domuspec serve
```

Use `--kind house` for a house. Then open the folder with your assistant and say: *"Let's describe my home."* The rules for it are
in `AGENTS.md`, and it finds the next step with `npx domuspec status`.

## Commands

| Command | What it does |
| --- | --- |
| `npx domuspec status` | What is filled in, and what comes next |
| `npx domuspec guide <module>` | How to fill in a module, for the assistant |
| `npx domuspec plan draft <file>` | Creates the first plan from the corners of the rooms |
| `npx domuspec check` | Looks for mistakes in the files |
| `npx domuspec build` | Writes the website to the folder `site` |
| `npx domuspec serve` | Shows the website and updates it after each change |
| `npx domuspec --version` | Which build of the tool this is. It is also at the bottom of every page |

`serve` is visible only on your computer. With `--lan`, everyone in your network can open it, for example on a phone.

## Your data

Your files stay with you. DomuSpec sends nothing anywhere, and the website loads nothing from the internet. The files
describe where you live, so keep their repository private, and never put passwords in them. What you tell an AI assistant
goes to its provider.

## Electricity

The electrical pages help you to find a breaker and to talk to an electrician. Do not rely on them for electrical work.

## Development

```sh
npm install
npx playwright install chromium
npm test
```

Versions and releases are described in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The icons are [Material Design Icons](https://pictogrammers.com) by Pictogrammers, under the
[Apache License 2.0](src/site/icons/LICENSE.md).

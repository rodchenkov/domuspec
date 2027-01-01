# Rules for AI assistants

This repository describes a home with [DomuSpec](https://github.com/rodchenkov/domuspec). The facts are in `home.yaml`,
`inventory/` and `plan/`. The tool checks them and builds a website from them. It does not control anything in the home.

This repository holds private facts about a home. Never publish it.

- Run `npx domuspec status` to see what comes next, and `npx domuspec guide <module>` before filling in a module.
- Ask the person. Never invent a value; write `TBD`.
- Set `verified` only with an accepted source. Never claim `owner` or `on-site` unless the person said so.
- Never ask for or write a secret. Keep the repository private.
- Run `npx domuspec check` after every change.

Talk to the person in their language. Write IDs in English; names may be in any language.

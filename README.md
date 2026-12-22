# Mica for Quill

A Quill extension that puts meetings into Mica.

- **Save meeting to Mica** creates one doc per meeting in a folder you pick. Saving again updates that doc. If
  someone has edited it in Mica, the new text arrives as suggestions instead.
- **Append to a Mica doc** adds the note, minutes or open action items under a heading in a running doc, once per
  meeting.

## Status

Every file passes Quill's validator, and the behaviour tests pass against a fake Mica. Quill loads the extension from
`extensions/mica`, and signing in to Mica from Quill works. **No automation has run in Quill yet.**

## Install

1. In Quill, add an MCP server for Mica and sign in: `https://mcp.micadocs.com/mcp` (stage:
   `https://stage.mcp.micadocs.com/mcp`).
2. Run `scripts/install.sh`. It finds the id Quill gave that server and puts it in the installed copy.
3. In Quill, open Automations and click **Reload**.

Run the installer again if you remove and re-add the server, because its id may change.

To remove it, delete the `mica` folder from Quill's `extensions` folder.

## Layout

- `extension/`: what ships. `lib/quill.ts` reads from Quill, `lib/mica.ts` makes every Mica call, `lib/render.ts` is pure text.
- `dev/types/`: stand-in types for checking without the kit. Not shipped.
- `tests/`: behaviour tests.

## Commands

- `npm install`, then `npm run check`: types and tests.
- `scripts/validate.sh`: Quill's own validator on every file (needs the kit).

## Quill kit

    cp -R ~/Library/Application\ Support/Quill/extensions quill-kit

These are Quill's files. `quill-kit/` is gitignored; never commit it. Copy it again after a Quill update.

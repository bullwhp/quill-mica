# Mica for Quill

A Quill extension that puts meetings into Mica.

- **Save meeting to Mica** creates one doc per meeting in a folder you pick. Saving again updates that doc. If
  someone has edited it in Mica, the new text arrives as suggestions instead.
- **Append to a Mica doc** adds the note, minutes or open action items under a heading in a running doc, once per
  meeting.

## Status

Every file passes Quill's validator, and the behaviour tests pass against a fake Mica. **It has not run inside Quill yet.**
Three things only a real run can confirm:

1. Quill loads extensions from `extensions/mica`. Its validator finds an extension's types only there, but Quill also
   creates an empty `extensions/user` folder.
2. A Mica server added in Quill is reachable as `@quill/mcp/mica`.
3. Mica accepts Quill's sign-in redirect: it allows `https` and `http://localhost`, not `quill://`.

## Install

1. In Quill, add an MCP server named **Mica** and sign in. Stage: `https://stage.mcp.micadocs.com/mcp`. Production:
   `https://mcp.micadocs.com/mcp`.
2. Run `scripts/install.sh`, then restart Quill.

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

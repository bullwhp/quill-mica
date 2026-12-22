# Mica for Quill

A Quill extension that puts meetings into Mica.

- **Save meeting to Mica** creates one doc per meeting in a folder you pick. Saving again updates that doc. If
  someone has edited it in Mica, the new text arrives as suggestions instead.
- **Append to a Mica doc** adds the note, minutes or action items under a heading in a running doc, once per meeting.

## Status

Written from Quill's AGENT.md without access to `sdk.d.ts` or the built-in extensions. **Not yet run in Quill or
through its validator.** Before it can be installed, check:

1. `extension/manifest.json`: AGENT.md documents only `pickers` and `integrationConfigSchema`; the rest is a guess.
2. Folder layout: `functions/` and relative imports between extension files.
3. Lines marked `UNVERIFIED` in `lib/quill.ts` and `functions/appendToMicaDoc.ts`.
4. Method names on `@quill/mcp/mica` (assumed camelCase, as in `notion.createPages`), and what a call returns.
5. Whether `MicaFolderId` and `MicaDocId` can be config field types, and where that type is imported from.

## Layout

- `extension/`: what ships. `lib/quill.ts` is the only file that knows Quill's data shapes; `lib/mica.ts` makes every Mica call.
- `dev/types/`: stand-in types for local type-checking. Not shipped.
- `tests/`: behaviour tests against a fake Mica.

## Commands

- `npm install`, then `npm run check`: types and tests.
- `scripts/validate.sh`: Quill's validator (needs the kit).

## Quill kit

    cp -R ~/Library/Application\ Support/Quill/extensions quill-kit

These are Quill's files. `quill-kit/` is gitignored; never commit it.

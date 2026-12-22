# Working on quill-mica

- Read `quill-kit/AGENT.md` and `quill-kit/types/sdk.d.ts` first. They outrank `dev/types/`, which is a stand-in.
- `quill-kit/built-in/slack` and `quill-kit/built-in/notion` are the closest working examples.
- After any change run `npm run check` and `scripts/validate.sh`. Fix every error.
- Extension functions export a named `run`, not a default. Write the `ctx` type inline.
- Quill's validator sees relative imports as untyped: give callback parameters explicit types. Don't name a local
  file `lib/markdown`, `lib/notes` or `lib/domains`: it resolves to Quill's own module of that name.
- A server the user adds gets a generated id, so `mica` in the source is a placeholder that `scripts/install.sh`
  replaces. An extension whose server id Quill doesn't know loads as "unavailable" and is hidden.
- Don't set `"integration": true` in the manifest. Of Quill's own extensions only Obsidian does; Notion and Linear, which
  use an MCP server as we do, don't. Removing it did not clear "Connect Mica to enable", whose cause is still unknown.
- `standalone/` is generated from `extension/` by `npm run build`. Never edit it by hand.
- No `fetch` or other blocked globals. All Mica access goes through `extension/lib/mica.ts`.
- Never overwrite a person's edits: a doc is replaced only when `isUntouched` says so, else the change is suggested.
- Quill stores run results unencrypted: return names, ids and links, never note text.
- Never write a `<!--mica:` marker into a doc, and never commit `quill-kit/`.
- Build against Mica stage, in `Testing Contrib Drive/Quill Extension Scratch`.
- Leave merging to main to R.J.

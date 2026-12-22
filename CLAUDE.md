# Working on quill-mica

- Read `quill-kit/AGENT.md` and `quill-kit/types/sdk.d.ts` first. They outrank `dev/types/`, which is a stand-in.
- After any change run `npm run check` and `scripts/validate.sh`. Fix every error.
- No `fetch` or other blocked globals. All Mica access goes through `extension/lib/mica.ts`.
- Never overwrite a person's edits: a doc is replaced only when `isUntouched` says so, else the change is suggested.
- Never write a `<!--mica:` marker into a doc, and never commit `quill-kit/`.
- Build against Mica stage, in `Testing Contrib Drive/Quill Extension Scratch`.
- Leave merging to main to R.J.

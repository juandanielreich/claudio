---
name: project-update-231-couplings
description: Version couplings UPDATE.md didn't cover after 2.31.0 (shared dispatcher, renamed _lib_comandos exports, settings with a placeholder), measured in scratch on 2026-11-30; fixed in 2.31.1
metadata:
  type: project
---

Measured on 2026-11-30, v2.30.0 against 94fcc34, copying hooks to scratch:

- A command check from 2.30.0 (no `require.main`, registers `readPayload` on load) left next to the new libs: `echo '{}' | node check_comandos.js` exits 0 cleanly, but every real Bash command exits 1 with a TypeError (`statements is not a function`) and takes all THREE checks down, because its stdin listener registers on `require`, outside the dispatcher's try. Per-check isolation doesn't cover load-time side effects.
- Write side: the 2.30 `check_escritura.js` with the new checks, and the other way around, both block correctly (the `{reason}` contract is compatible).
- `detect_significant_event.js` without `_lib_deploy.js`: stderr and exit 0 in PostToolUse, so silent; the `'{}'` check of INSTALL Step 4 exits before loading libs and misses it.
- `git merge-file` of settings (base v2.30 with `<PATH_TO_CONFIG>`, local with real paths) conflicts on the command group; "take upstream" leaves the placeholder literal and drops the user's own hooks in that group.
- Step 2A of UPDATE.md didn't read the CHANGELOG (only 2B did), so "recopy these together" and the export mapping didn't reach the three-way path; `templates/` wasn't in its list either.

All five are addressed in 2.31.1 (UPDATE.md "Before either merge", INSTALL Step 4 with real payloads).

**Why:** the shared dispatcher turns a mix of hook file versions into a failure the documented check doesn't see.
**How to apply:** on every release that touches `hooks/`, test in scratch the mix "one old file + the rest new" with a real payload, not only `'{}'`, and check that Step 2A reaches the upgrade note.

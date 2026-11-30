---
name: repo-purpose-and-scope
description: What claudio-public is, how it's maintained, and what PRODUCT.md declares out of scope
metadata:
  type: project
---

`claudio-public` is a sanitized, public mirror of the author's private Claudio orchestration system (`OneDrive\claude-config`). Changes are ported periodically from the private config into this repo (via `git log --since=... ` diff on the private repo, per this project's own `_claude_log.md`), then generalized (personal project names, incidents, dates removed) before committing.

`PRODUCT.md` → "Out of scope (v1 public)" is the authoritative list of things intentionally excluded from this public repo: personal backup/restore system (`restore.ps1`, `restore-config`), Migration Auditor, personal project integrations, and third-party skills (`impeccable`, `debate`). Any new CLAUDE.md rule that references an external tool/skill by slash-command (like `/impeccable` or `/simplify`) should be checked against this list — if the tool isn't shipped in this repo, it belongs here too, with the same "third-party, bring your own" framing `ux-designer.md` uses for `/impeccable`. See [[stale-mirrors-of-claude-md]] for a related drift risk.

Known out-of-scope leaks still shipped (seen 2026-11-30, QA of 2.31.0): `docs/claudio-agents.png`/`.drawio` draw a Migration Auditor and no Strategist. (The unshipped `check_config_overwrite.js` named in `CLAUDE.md` and `docs/third-party-skills.md` was removed in 7e2c9ba; only CHANGELOG history keeps it.) Grep `hooks/` for every hook name a doc cites, and look at the PNG whenever it's re-rendered.

Fresh-install check that worked (2.31.0): copy `hooks/` to a temp config dir, substitute `<PATH_TO_CONFIG>` in `settings.example.json`, spawn each command with `{}` and real payloads; then move one `_lib_*.js` away to confirm the "did not load" / exit 1 rows of `hooks/README.md`. Build kill/pkill strings by concatenation: the private kill hook reads `node -e` literals.

Mixed-version check (2.31.1 QA): drop `git show v2.30.0:hooks/<check>.js` into a copy of the new `hooks/` and pipe a real Bash payload. An old `check_kill_por_nombre.js` makes `check_comandos.js` exit 1 (TypeError) on EVERY Bash and PowerShell command, not only `pkill` (re-measured on 0810542); old cwd/revert checks pass. `'{}'` already catches a missing lib in `check_comandos.js`; only `detect_significant_event.js` needs the real payload to see one. Docs that describe a failure's scope: measure it, they tend to understate.

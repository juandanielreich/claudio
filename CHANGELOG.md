# Changelog

All notable changes to the Claudio orchestration system are documented here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Releasing:** after bumping the version here, `git tag vX.Y.Z`, push the tag, and publish it as a GitHub Release (`gh release create vX.Y.Z --title vX.Y.Z --notes-from-tag`, or the web UI). Two things depend on this: `UPDATE.md`'s three-way merge needs the matching tag (a version bumped without a tag breaks it for anyone on that version), and users watching the repo for Releases are only notified once the tag is published as a Release (a tag with no Release notifies no one).

---

## [Unreleased]

---

## [2.32.0] - 2027-01-01

### Changed
- **Claudio no longer introduces itself by name.** A session opens with one line, the detected project and the summary of the last session (`CLAUDE.md` § Identity; also `README.md`, `INSTALL.md`, `UPDATE.md` and `docs/`).
- **An agent with nothing to review doesn't run at session close** (`CLAUDE.md`, session close procedure). What counts as work is now defined with a closed list of exceptions (the log and its archive, `.env`, agent memory). A session that only talked or only touched the log has no long close and isn't asked about one. Dropping an agent for any other reason is still not allowed.

### Added
- **No internal codes in the conversation** (`CLAUDE.md`, "Answering"): things are called by their name, also in buttons, questions and summaries.

### Upgrade note
- `hooks/check_log.js` only changed the two session-close reminder texts, to match the scope rule: recopy it, or copy those two strings by hand if you edited that hook. `agents/ARCHITECTURE.md` changed two lines and `agents/INDEX.md` one.

---

## [2.31.1] - 2026-11-30

### Fixed
- **`UPDATE.md` didn't carry the 2.31.0 hook recipe into the three-way merge.** Step 2A never read the CHANGELOG, so its "recopy together" note was out of its path, and a "keep theirs" on one customized command check (say, `check_kill_por_nombre.js` from 2.30.0) left a file that throws on every Bash or PowerShell command and takes the other two checks down. "Before either merge" now has a rule for files that move together (never "keep theirs": take upstream and re-apply the user's change), tells the agent to read every intermediate upgrade note in Step 2A too, and to grep the user's own hooks for `_lib_comandos`.
- **The command-check entry of `settings.json` is merged by hand:** the real config path instead of the `<PATH_TO_CONFIG>` placeholder, the user's other hooks in those groups kept, and a question before registering `check_comandos.js` if one of the three old entries was missing on purpose.
- **`_lib_deploy.js` and `templates/` are named as new files to copy.** Without `_lib_deploy.js`, `detect_significant_event.js` stopped detecting commits and deploys with only a stderr line nobody sees.
- **`INSTALL.md` Step 4 runs `check_comandos.js` and `detect_significant_event.js` with a real payload too.** With `'{}'`, `detect_significant_event.js` exits before loading its libraries, so a missing lib passed the check; and only a real command makes `check_comandos.js` load an old check mixed in with the new libraries.

### Upgrade note
- Docs only (`UPDATE.md`, `INSTALL.md`, `CHANGELOG.md`). Nothing to copy into your config. If you're updating from 2.30.0 or earlier, this is the `UPDATE.md` to follow.
- **Full export table of `hooks/_lib_comandos.js`**, for a hook of yours built on it (2.30.0 → 2.31.0): `statements` → `sentencias`; `commands` → `comandos`; `words` → `palabras`; `program` → `programa`; `readGit(...).target` → `leerGit(...).destino`; `expandedPath` → `rutaExpandida`; `joinLines` and `withoutQuotes` have no equivalent (`sentencias` joins PowerShell continuation lines itself, and `recorrer` reads quoted text by opening it instead of blanking it).

---

## [2.31.0] - 2026-11-30

### Changed
- **Technical choices aren't asked: Claudio makes them and announces them in one line** (`CLAUDE.md`, new rule under "Answering"). Which agent runs, whether a technical learning goes in, where a file lives: Claudio decides and says so, and a "no" from you stops it. You're still asked about business, taste, priority, anything that goes outward or can't be undone, and whether the long session close runs now or next session. Everything that used to ask was rewritten to match:
  - Pre-action: the Impact Analyst's items are noted in the log with a one-line notice and run at close (no more "analyze now or accumulate?"); the UX Designer's shape runs before building.
  - Session close: QA, Simplify and the Analyst always run, the UX Designer when a UI file changed. The only question is "now or next session"; "later" becomes a 🟡 PENDING item that runs first thing next session. The `multiSelect` menu is gone.
  - On-demand agents with a proactive trigger (Strategist, Architect, Production Auditor, strategic review, missing `PRODUCT.md`) run on their signal and are announced, instead of being suggested.
  - `PROPOSES LEARNING`, a new recurring task type and a new agent are triaged or created and announced; `_proposal_` files are only for changes to how you're treated or to business rules.
  - Touched: `CLAUDE.md`, `agents/ARCHITECTURE.md`, `agents/README.md`, `agents/INDEX.md`, `agents/architect.md`, `agents/strategist.md`, `agents/ux-designer.md`, `README.md`, `docs/how-it-works.md`, and the reminder texts in `hooks/check_log.js`. `docs/adapting.md` has a new section, "Approving agent runs yourself", for anyone who prefers the old behavior.
- **Memory vs log** (`CLAUDE.md`): a project's state, pending items and decisions go in its log; memory holds your corrections about how to work, the global ones in your config's memory and the per-project ones in that project's memory. It used to say memory was only for global preferences.
- **The `Done:` / `Next step:` closing lines** now also apply to a reply that leaves an action, not only to one that changed something.
- **QA and the Impact Analyst learn by escape, not by finding** (`CLAUDE.md`, "QA learns by escape"; `agents/qa.md`; `agents/impact-analyst.md`). What they find goes to their project memory; their own files change only when something they had in front of them got through, recorded in an escape register, and with a line cap. Both return an `ESCAPE` block instead of `PROPOSES LEARNING`.
- **Every QA and Analyst issue carries a severity: CRITICAL, MEDIUM or LOW** (scale in `agents/qa.md` § Output format). A CRITICAL is a rejection; fixing it is a piece that gets its own QA in the background. MEDIUM is fixed and verified by Claudio in the session. LOW stays in the agent's memory and the log archive, not in PENDING. Nothing that goes to a client or a third party is sent before its QA finishes approved.
- **`agents/qa.md` has core methods** that apply in every lens (cross-check against the source, don't approve unverified claims in client material, run instead of read, break it on purpose with a cap on expensive mutants, compare old and new, grep the old value everywhere, review the version that will be sent), a `Not verified by the briefing` section in its report, and piece mode now renders a UI in its own headless Chrome instead of leaving it for the close.
- **🟢 PENDING items carry `(added YYYY-MM-DD)` and move to the archive after 30 days**, except what waits on a decision or a real case (`CLAUDE.md` and `templates/_log_template.md`).
- **The command-reading hooks read what actually runs.** `hooks/_lib_comandos.js` is now a full reader: it opens `bash -c`, `sh -c`, `powershell -c`, `pwsh`, `cmd /c`, `iex`, `xargs`, `find -exec`, `VAR=x cmd`, `time`, `timeout`, `command`, `$(...)` inside and outside quotes, `Start-Process`, and the string literals of inline `node -e`/`python -c` code. Before, `ls | xargs pkill`, `bash -c "pkill node"` or a subagent's `xargs git checkout --` passed. A text that only names a form (a `grep "pkill"`, a log line) no longer blocks.
- **`detect_significant_event.js` detects commit, build and deploy with the same reader.** A `git push` or a `grep "git commit"` no longer counts as a commit; deploy detection covers wrangler through npx, a package manager or its path, `npm run deploy*`, fly, firebase and `railway up` (`hooks/_lib_deploy.js`).
- **The scratchpad exemption of the path check looks at the normalized path**, so a `..` out of the session scratchpad is checked again (`hooks/_lib_rutas_escritura.js`).
- **`check_escritura.js` and the new `check_comandos.js` share one dispatcher** (`hooks/_lib_despachador.js`). Each check still loads and runs in its own try: a missing or broken check is reported in the model's context ("did not load", "threw", with a request to tell the user) and the others keep blocking. The trade-off: a missing shared file of the dispatcher itself makes the hook fail with a visible error on every call instead of being impossible.
- `docs/claudio-agents.drawio` and its PNG no longer mention Haiku. `UPDATE.md` "Compare only" allows for a difference in the `env` block; `hooks/README.md` lists what `check_revertir_subagente.js` does and doesn't see.

### Added
- **`hooks/check_comandos.js`**: one `PreToolUse` entry for `Bash|PowerShell|Agent` that runs `check_cwd_sesion.js`, `check_kill_por_nombre.js` and `check_revertir_subagente.js` in a single process (one node start per command instead of three).
- **New shared files:** `hooks/_lib_despachador.js`, `hooks/_lib_rutas_escritura.js`, `hooks/_lib_deploy.js`. New suites: `scripts/probar_check_comandos.js`, `scripts/probar_lib_comandos.js`; the existing ones gained the cases above (631 in total). Run against 2.30.0, the kill suite fails 29 cases, revert 54 and cwd 6.
- **`templates/_qa_escapes.md`**: the escape register, which Claudio copies to your config folder on the first escape.
- **Rule "Code with escapes"** (`CLAUDE.md`, Rules always active): code with `\b`, `\d`, `\s` or `\r\n` is written with `Edit`/`Write`, never through a Python or Bash heredoc, a `sed` string or a script that builds it as a string. A `\b` in a plain Python string turns into an invisible backspace and the regex silently stops matching.

### Upgrade note
- The behavior change is in `CLAUDE.md` and the agent files. If you customized the agent tables in `CLAUDE.md` ("Taxonomy", "Session close procedure", "Learning triage"), `UPDATE.md` will show those sections as changed on both sides: keep your version if you want to keep approving agent runs yourself, and see `docs/adapting.md` § "Approving agent runs yourself".
- `hooks/check_log.js` only changed its reminder texts. If you edited that hook, copy its four reminder strings by hand (urgency, missing `PRODUCT.md`, and both variants of the session-close reminder); nothing else in it changed.
- **Hooks: copy files first, then edit settings.** Copy these new files into your `hooks/`: `check_comandos.js`, `_lib_despachador.js`, `_lib_rutas_escritura.js`, `_lib_deploy.js`. Then recopy these together, since they depend on each other: `_lib_comandos.js`, `_lib_hook_salida.js`, `_lib_stdin.js`, `check_escritura.js`, `check_hardcoded_paths.js`, `check_no_emdash.js`, `check_cwd_sesion.js`, `check_kill_por_nombre.js`, `check_revertir_subagente.js`, `detect_significant_event.js`. If you edited any of them, keep your copy aside and re-apply your change on the new file.
- **`settings.json`:** replace the two entries `Bash|PowerShell|Agent` → `check_cwd_sesion.js` and `Bash|PowerShell` → `check_kill_por_nombre.js` + `check_revertir_subagente.js` with the single entry in `settings.example.json` (`Bash|PowerShell|Agent` → `check_comandos.js`). Keeping the old entries runs every check twice. The `check_escritura.js` entry stays as it is.
- **If you wrote your own hook on top of `hooks/_lib_comandos.js`:** its exports changed. The old `statements`, `withoutQuotes`, `joinLines` and `readGit().target` are gone; the full old-to-new table is in the 2.31.1 upgrade note (the identifiers follow the original system, only comments and messages are in English).
- Copy `templates/_qa_escapes.md` along with the rest of `templates/`.

---

## [2.30.0] - 2026-11-23

### Added
- **New always-on rule: every reply that changed something ends with `Done:` / `Next step:`.** Two lines, in that order, set apart from the body. The next step says what follows and whose it is; if nothing is left it says `none, this is closed`. A reply that only answers a question ends with the answer. With the next step on its own line, a long reply can be read from the end instead of searching the body for it.
- **Upgrade note:** the only file touched is `CLAUDE.md`, one new bullet at the top of `## Language and tone`, right under the "Adapt to your preference" note. The `UPDATE.md` merge adds it in English even if you rewrote that section in your own language; translate it in place rather than adding a second copy. Nothing else in your setup changes, no hook or settings entry is involved.

---

## [2.29.0] - 2026-10-05

### Added

- **Three `PreToolUse` hooks for shell and agent calls**, each with its suite in `scripts/` and registered in `settings.example.json`:
  - `check_cwd_sesion.js` (`Bash|PowerShell|Agent`): blocks the next call while the session is stuck in a subfolder of the project after a `cd`, with the exact command to go back. A subagent launched from a subfolder wrote its memory to the wrong place.
  - `check_kill_por_nombre.js` (`Bash|PowerShell`): blocks killing a process by name (`taskkill /IM`, `Stop-Process -Name` and its prefixes, `pkill`, looking a process up by name and piping it to a kill). Killing by PID passes.
  - `check_revertir_subagente.js` (`Bash|PowerShell`): blocks a subagent (payload with `agent_id`) from reverting files with git. The main thread and a subagent in its own worktree pass.
- **Shared files for those hooks:** `hooks/_lib_stdin.js`, `hooks/_lib_hook_salida.js` and `hooks/_lib_comandos.js`. They have no `settings.json` entry; an update has to copy them (see `UPDATE.md`, "New files are copied").
- **`CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR=1`** in a new `env` block of `settings.example.json` (and the README copy). Claude Code then sends the main thread back to the project root after every command. `INSTALL.md`, `UPDATE.md` and `docs/setup.md` say to merge `env` key by key.
- **QA per piece** (`CLAUDE.md`, "QA per piece", plus a "Piece mode" section in `agents/qa.md`): when a deliverable, a plan sub-stage or a working feature is done, Claudio launches QA in the background on a fixed snapshot of it, one at a time. At close QA is still offered, scoped to what's left unreviewed.
- **Rule "Infrastructure steps: run them, don't hand them to the user"** in `CLAUDE.md`: look for the CLI or API route before asking for clicks in a dashboard.
- **Git Safety: never revert a file this session didn't touch** (`CLAUDE.md`), the rule `check_revertir_subagente.js` enforces for subagents.
- `agents/ux-designer.md`: kill only by the PID you launched, and never revert files with git.
- `scripts/probar_deny_motivo.js`: checks that every blocking hook hands the model its full reason.

### Changed

- **A deny hands the model the full reason.** The model reads only `permissionDecisionReason`, and `check_escritura.js` put a `short` version there, so the model lost what the long reason said about how to proceed. `short` is gone from `check_hardcoded_paths.js`, and the field always carries `reason`.
- **HISTORY takes one line per entry** (`CLAUDE.md`, "Log size", and `templates/_log_template.md`): title, date, one sentence and the commit; detail goes to `_claude_log_archive.md`. A long HISTORY gets converted entry by entry, reading each one whole, and only then does archiving by age apply.
- **No agent uses Haiku.** `deploy-infra` moves to `model: sonnet` with `effort: high`; `agents/ARCHITECTURE.md`, `INDEX.md`, `agents/README.md`, `docs/adapting.md` and `docs/how-it-works.md` stop recommending Haiku for procedural work.
- `detect_significant_event.js`: a write under `.claude/agent-memory/` is not counted as an edit, but it resets the "committed" flag, and `check_log.js` warns about uncommitted agent memory even when no edit was counted.

### Fixed

- **`check_hardcoded_paths.js` exempts the session scratchpad** (`<temp>/claude/<project>/<session>/scratchpad/`), and only it. Blocking it pushed subagents to build the path in pieces.
- **The `node_modules`/`.git`/`dist`/`build`/`.next` exemption looks at the normalized path** in `check_hardcoded_paths.js` and `check_no_emdash.js`: `proj/node_modules/../x.js` used to slip through. `.env` files are recognized in any case (`.ENV`).
- `scripts/probar_hooks.js` covers all of the above (69 cases); its new non-control cases fail on 2.28.2.

---

## [2.28.2] - 2026-09-29

### Changed

- **`settings.example.json` is the one full definition of the hooks.** `docs/setup.md` and `hooks/README.md` point to it instead of repeating the JSON. `README.md` keeps its quick-install copy, and `scripts/probar_hooks.js` now fails if that copy differs from the example; copies of this block drifted twice.
- **`UPDATE.md` has one "Before either merge" section** for the three rules both merges share (copy new files, keep the repo guard out, fix flat hook entries), instead of repeating them in Step 2A and 2B. Its Step 4 points to the hook check in `INSTALL.md` Step 4, which now takes the hook list from `settings.example.json`.
- `INSTALL.md` points to `docs/setup.md` for deleting the repo guard and to `UPDATE.md` for flat entries, instead of restating both.
- Counts that went stale on every addition (hooks, agents, what `check_log.js` does) are gone from the docs.

---

## [2.28.1] - 2026-09-29

### Fixed

- **The hook examples used a format Claude Code ignores.** `settings.example.json`, `README.md`, `docs/setup.md` and `hooks/README.md` showed flat entries (`{ "command": ... }` straight in the event array) since the first release. Claude Code requires each group to hold `"hooks": [{ "type": "command", "command": ... }]`, so an install that copied those examples had no hooks running. All four now use the nested format. **If you installed from these docs, check your `settings.json`:** `UPDATE.md` has a new "Flat hook entries" step that rewrites them, and `INSTALL.md` converts them too.
- **A missing hook file no longer disables both write checks.** `check_escritura.js` loaded its two checks outside any try, so an update that forgot to copy `hooks/_lib_text.js` (added in 2.27.0) took down the path check along with the em dash check. Each check now loads on its own; a missing one is reported on stderr and the other keeps running. New test case, red on 2.28.0.
- **The runbooks now verify the hooks by running them.** `INSTALL.md` Step 4 and `UPDATE.md` Step 4 run each hook once by hand and expect exit code 0 and nothing on stderr. Before, the checks there passed with a hook file missing.
- **Agents are told to clone first.** The "For AI agents" block says to clone the repo, with its tags, into a folder of its own, never into the config directory; the runbooks compare against files and tags on disk. The manual steps in `README.md` and `docs/setup.md` now say to copy the listed files from a clone instead of "the contents of this repo".
- "Compare only" also reads the user's `hooks/` folder and log template, so it can report a missing hook file.
- Stale counts: `README.md` said four hooks, `hooks/README.md` said `check_log.js` does four things, `docs/setup.md` said 6 agents.

---

## [2.28.0] - 2026-09-29

### Added

- **A "For AI agents" block at the top of `README.md`.** An agent handed the repo link with a vague request now finds, on the first screen, which runbook fits: install, update, or compare. Before, the pointer sat about a hundred lines down, written for humans.
- **"Compare only" mode in `UPDATE.md`.** Reads the user's config, reports what Claudio would add, what is theirs alone and what differs, and writes nothing. Works for any setup, Claudio or not.
- **`INSTALL.md` recognizes a Claudio without a version marker** by structure (registered hooks, the `_claude_log.md` convention, shared agent files), not by wording. An older English install goes to `UPDATE.md`; a translated or rewritten one goes to "Compare only" instead of getting Claudio appended, which left every rule twice. `UPDATE.md` runs the same check when there is no marker, instead of falling straight into the heading-based merge.
- **A repo guard at the top of `CLAUDE.md`**, between `claudio-repo-guard` markers. Claude Code loads that file on its own when someone opens a session inside a clone, so the session would start acting as Claudio instead of installing it. The guard says the file is payload. `INSTALL.md`, `UPDATE.md`, `docs/setup.md` and the manual steps in `README.md` all say to delete it when copying, and `UPDATE.md` strips it from both sides before a three-way merge so older bases don't bring it in.

---

## [2.27.1] - 2026-09-29

### Fixed

- **The install docs registered the old write hook.** `INSTALL.md`, `docs/setup.md` and the example in `hooks/README.md` wired `check_hardcoded_paths.js` directly, so anyone installing from them got no em dash check on writes, and none of the three registered `check_style.js`. They now list the same hooks as `settings.example.json`: `check_escritura.js` for `Write|Edit` and both `Stop` hooks. The hooks table in `docs/how-it-works.md` gained the two missing rows.

---

## [2.27.0] - 2026-09-29

### Added

- **Order rule for PENDING** (`CLAUDE.md`, "Order inside each PENDING color", with a one-line summary in `templates/_log_template.md`). Inside each color, highest day-to-day impact first. Two exceptions at the end of 🟢: what waits on a decision of the user goes last, and what can only be tested on a real case goes after that.
- **`hooks/_lib_text.js`**, the shared definition of what counts as code for the style checks. Not a hook: it has no `settings.json` entry, but `check_style.js`, `check_decision_prose.js` and `check_no_emdash.js` require it. `UPDATE.md` now says to copy new files like this one.

### Changed

- **`check_style.js` and `check_decision_prose.js` read code the same way `check_no_emdash.js` does.** Their regex missed `~~~` fences, and a triple backtick in the middle of a line (as in "type ``` to open a fence") paired with the next fence and exempted all the prose in between. They now also exempt indented code blocks (4+ spaces or a tab), and with them any prose line indented 4+ spaces, such as a deep sub-bullet. Net effect: an em dash or an options menu inside a `~~~` block no longer blocks the reply.
- `scripts/probar_hooks.js` covers the two Stop hooks end to end, with a one-line transcript per case (55 cases; four of them fail on 2.26.3).

---

## [2.26.3] - 2026-09-28

### Fixed

- **`check_style.js` and `check_decision_prose.js` no longer let a stray backtick swallow the lines below it.** Their inline-code filter crossed newlines, so text between a lone backtick and the next one (possibly paragraphs later) went unchecked. Same fix `check_no_emdash.js` got in 2.26.2.

---

## [2.26.2] - 2026-09-28

### Fixed

- **`check_no_emdash.js` reads fences the same way under `skills/` and `agents/` as everywhere else.** A line starting with inline code written with three backticks (` ```a``` and more `) was taken as a fence there and dropped whole, so an em dash later on that line passed. Both cases now share one line walk and differ only in what they keep; the unused `stripCode` is gone.

---

## [2.26.1] - 2026-09-27

### Fixed

- **`check_no_emdash.js` counts an `Edit` over the whole file**, with the replacement applied, instead of over the loose `old_string`/`new_string`. A fragment doesn't know which block it falls in, so adding a quoted em dash inside an existing ` ```text ` block was blocked, with the very exit the block message recommends.
- **Three ways an em dash still slipped through:** an untagged fence inside a list item (indented 4+ spaces), inline code written with three backticks (` ```a``` `), and an unclosed fence that swallowed the untagged block below it.
- **The log templates have no em dash** (`CLAUDE.md` and `templates/_log_template.md`): `Occurrences: N (dates)`, `**[Short title]**: ...` and `### [YYYY-MM-DD] [Short title]`. These lines are copied into every new log.

---

## [2.26.0] - 2026-09-27

### Changed

- **`check_no_emdash.js` counts em dashes inside code blocks that don't declare a language, in any `.md`.** Measured over a real corpus, nearly every untagged block with an em dash was a template or the author's own text (file trees, schemas), not a quote. A block that declares a language (` ```js `, ` ```text `) is still ignored, so a genuine quote goes in one of those or in inline backticks. An unclosed fence no longer hides anything. Indented code blocks stay exempt, since they can't declare a language. Under `skills/` and `agents/` every block still counts, as in 2.25.0.
- **`CLAUDE.md` and `README.md` describe the rule as it is now.** Before this, neither mentioned the 2.25.0 exception for `skills/` and `agents/`.

---

## [2.25.0] - 2026-09-27

### Added

- **How to split QA's trap checklist when it grows** (`agents/qa.md` § Known traps). When one technology's block keeps growing, or a trap only matters in one lens, it moves to `agents/qa-traps/<domain>.md` with a load line in every lens that needs it, added before the move. The report lists what it loaded (`Traps loaded:`), and traps are cited by their opening words, never by position, so logs don't end up pointing at the wrong item after a move.
- **The Impact Analyst cites checklist items by name**, not number, and splits domain-specific items the same way QA does.

### Changed

- **`check_no_emdash.js` counts em dashes inside code blocks under `skills/` and `agents/`.** There a code block is a template the model copies on every use (a report header, an email skeleton), not a quote, and that's how em dashes kept leaking into generated output. Inline `code` is still ignored everywhere, and code blocks elsewhere still are. The agents' own report templates were cleaned to match.

---

## [2.24.0] - 2026-09-25

### Added

- **"Done" is measured against the written criterion.** A plan stage closes against its own "Done when", not against the files touched; a criterion with a frequency isn't closed by a single run; and a note that hands work to the next stage is verified in that stage's code, not its commit message. Without it, a stage whose acceptance criterion never ran gets crossed off anyway.
- **No fact about a document is asserted from an excerpt.** Every claim about what a document says carries file, page and literal sentence from a full read, with a per-page coverage record, independent sampling by another agent, a full-text search before claiming an absence, and a mandatory `Read: N of M pages (X%)` notice at the end of any reply that relies on a document. An inference from a title or a first page sounds exactly as sure as a fact, and no hook can check that something was read.
- **Routing around a hook leaves a trace.** A session that sidesteps a hook's block, even for a known false positive, says so and records it under KNOWN ISSUES of whatever owns the hook. Otherwise the false positive is never fixed.
- **Effort guidance for Opus 5.5** in `agents/ARCHITECTURE.md` § Model per agent: `high` as the ceiling for Opus agents, `medium` for Claudio, and a note that the general `effortLevel` in the user `settings.json` doesn't apply to Opus 5.5 (use `modelSettings`) while it still applies to Fable 5.1 and earlier.

---

## [2.23.0] - 2026-09-17

### Added

- **A rule for the third-party skill registry, because installing from it can overwrite your own skills silently.** `npx skills` installs by folder name and does not go through the `check_config_overwrite.js` hook, so a registry skill that happens to share a folder name with one of yours replaces it with no warning and no error. The new `docs/third-party-skills.md` covers searching with `npx skills find`, trying one without installing via `npx skills use`, why `-a claude-code` is not optional (without it the skill lands somewhere Claude Code never reads, and nothing says so), and why installs default to the project rather than the global config. The short pointer in `CLAUDE.md` carries the overwrite risk inline, since that is the part that has to fire before anyone goes looking for the document.

---

## [2.22.0] - 2026-09-06

### Added

- **A documented way to hear about new versions, using GitHub's own release notifications rather than any code.** Claudio ships as files with no auto-updater, on purpose, so until now a user had no way to learn a new version existed short of checking the repo by hand. The README's new "Staying up to date" section explains enabling Watch (Releases only), which makes GitHub email once per new version, with nothing running on the user's machine and no phone-home. From this release on, every version is published as a GitHub Release (not just a git tag) so those notifications actually fire; tags before 2.22.0 were not Releases, so 2.22.0 is the first users are notified about. When notified, `UPDATE.md` merges the changes as before.

---

## [2.21.0] - 2026-09-06

### Added

- **`hooks/check_no_emdash.js`, a write-side hook that blocks a `Write`/`Edit` adding an em dash to a `.md` file.** Version 2.20.0 enforced the em-dash rule only on chat replies (`check_style.js`), leaving documentation uncovered, so em dashes kept slipping into `.md` files. It counts a delta, not presence: an edit that preserves a pre-existing em dash passes (the rule isn't retroactive), one that adds an em dash is blocked. Em dashes inside code fences (```` ``` ```` or `~~~`), indented code blocks, and inline spans are ignored, so a quoted one survives.
- **`hooks/check_escritura.js`, a single `PreToolUse` dispatcher** that runs `check_hardcoded_paths.js` and `check_no_emdash.js` in one process. With one hook per check, every write started `node` twice and one process existed only to say the file wasn't its concern. Each check still lives in its own file and stays importable alone.
- **`scripts/probar_hooks.js`, a test suite for the write-side hooks.** It pipes payloads end-to-end through `check_escritura.js`, exactly as Claude Code runs it, including the false-positive edge cases the fixes below address.

### Fixed

- **`check_hardcoded_paths.js` no longer blocks `C:\Users\Public` and `C:\Users\Default`.** They are Windows system folders, not usernames, so a path to them is identical on every machine and doesn't violate the rule. A `NON_USER` exclusion list handles them.
- **`check_hardcoded_paths.js` no longer blocks a path in a trailing comment.** It already skipped full comment lines; now it also strips a trailing `//` or `#` comment (only when preceded by whitespace, so a URL's `://` or a UNC `//server` in a string isn't cut).
- **The em-dash check no longer blocks an em dash inside a `~~~` tilde fence or a 4-space indented code block.** `stripCode` recognized only backtick fences and inline spans; it now recognizes those two forms too.

### Changed

- **`settings.example.json` and the README point `Write|Edit` at `check_escritura.js`** instead of `check_hardcoded_paths.js` directly, and the CLAUDE.md "System paths" and anti-AI sections now describe the em-dash write hook.

### Upgrading (if you already run a customized setup)

This release changed which hook `Write|Edit` calls. To adopt it without breaking your own changes:

1. Copy the three hook files into your hooks dir: `hooks/check_escritura.js`, `hooks/check_no_emdash.js`, and the updated `hooks/check_hardcoded_paths.js`. If you had customized `check_hardcoded_paths.js`, diff it first: the changes are the capture group in the path patterns, the `NON_USER` set, and the trailing-comment strip. Everything else is the same.
2. In your `settings.json`, change the `Write|Edit` `PreToolUse` command from `check_hardcoded_paths.js` to `check_escritura.js`. If you had extra `Write|Edit` checks of your own, add them to the `CHECKS` array at the top of `check_escritura.js` (each exports a `check(json, raw)` returning `{ reason, short? }` or `null`) instead of registering separate hooks.
3. Run `node scripts/probar_hooks.js` to confirm both checks work in your setup.

Your other hooks, agents, and CLAUDE.md customizations are untouched: this release only adds two hook files and repoints one command.

---

## [2.20.0] - 2026-08-23

### Added

- **`hooks/check_style.js`, a `Stop` hook that enforces the mechanizable half of the anti-AI baseline** on chat replies: em dashes, curly quotes, hollow filler phrases, and an opening preamble instead of the conclusion, plus two response-shape rules (one idea per bullet, short paragraphs). Version 2.19.0 added the baseline as prose only, while `PRODUCT.md` promises "real enforcement via hooks", so the new rules fell short of that promise. Registered in `settings.example.json` next to `check_decision_prose.js`.
- **`CLAUDE.md` now states which anti-AI rules a hook enforces and which stay with the model,** so the split is explicit instead of something you discover by reading the hook. Vocabulary density, inflated importance, negative parallelism and vague attribution stay with the model on purpose: judging them needs meaning, and a regex for them fires on legitimate prose.

### Fixed

- **The README's hook setup block was missing the `Stop` section entirely,** so anyone following the README instead of `settings.example.json` ended up without `check_decision_prose.js`. Both `Stop` hooks are now listed, with a note that they run after the reply is on screen and can produce two near-identical answers.

---

## [2.19.1] - 2026-08-07

### Fixed

- **2.19.0's Spanish-to-English port of the anti-AI baseline dropped a translation entry.** The telltale-vocabulary list was missing "intricate→complicated" and "comprehensive" (alongside robust/holistic) — both silently disappeared during translation despite the result reading fluently. Restored, plus the missing `---` separator after the 2.19.0 changelog entry.

---

## [2.19.0] - 2026-08-07

### Added

- **Anti-AI baseline rule set, in `### Rules always active`.** Applies to all prose (emails, reports, docs, log entries, long chat replies), not code or commit messages: telltale vocabulary to plain-word, no hollow filler phrases, no closing analysis gerunds, no negative parallelism, no inflated-importance phrasing, give the verb "to be" back its job, no vague attribution, and formatting rules (zero em dashes, straight quotes, no mechanical bold lists where prose belongs, sentence-case headings, no decorative emoji). Not retroactive against this repo's own existing files.
- **Git Safety: never reference a commit's own hash inside content that's part of that same commit** (or a later amend of it). The hash changes on every amend, breaking the reference instantly and turning a fix-the-reference amend into a loop. Reference the commit by its message instead.

---

## [2.18.0] - 2026-07-22

### Added

- **Rule: check the project's own material before claiming something cannot be done.** Verification now explicitly includes what the project already produced — its log, an agent's brief, an earlier session's analysis — not only external documentation. The existing rules cover asserting a limitation from memory and inferring a trend without reading `git log`; neither covered contradicting an analysis the project itself had already written down.

---

## [2.17.0] - 2026-07-17

### Added

- **`hooks/check_decision_prose.js` — a `Stop` hook that enforces the `AskUserQuestion` rule.** Blocks the turn from closing when a response hands the user a decision in prose (lettered options, "Option 1/2", or a question offering alternatives) without calling the tool. The rule itself shipped in 2.14.0; until now nothing enforced it.

  The reason this rule can be checked mechanically while "response length" can't: `AskUserQuestion` leaves a tool call in the transcript. It's an artifact, not a self-report — and asking for evidence in the output is the only mechanism that holds.

  Detection is deliberately literal and exits on `!text.includes('?')` before any structural regex, so it costs nothing on the normal path. **Numbered lists are excluded on purpose** — they collide with summaries and next-step lists that end in a question, and a hook that fires on correct responses gets disabled. The scan covers the current turn only; an `AskUserQuestion` from a previous turn doesn't excuse the current one.

### Changed

- `settings.example.json` and `hooks/README.md` document the new `Stop` hook.

### Added

- **QA gets the check that 2.15.0 only wrote down** (`agents/qa.md`, config/system lens): when a rule is rewritten from a narrow form into an absolute one, re-read the whole document against the new phrasing. 2.15.0 described this lesson in its notes but never gave QA the check — the entry was the record of a fix, not the fix. Filed next to its sibling, the trap about scope claims over hooks.

---

## [2.15.0] - 2026-07-16

Same day as 2.14.0, and mostly its cleanup. The review agents run over 2.14.0 found that the rule it added was contradicted by this repo's own templates, and that its changelog entry described a change that never happened here.

### Changed

- **The batched session-close menu is now an `AskUserQuestion`, not a prose menu** (`CLAUDE.md` → "Session close procedure"). 2.14.0 added a rule saying every decision goes through `AskUserQuestion` and never through prose — while the file kept prescribing a seven-option prose menu for the most frequent decision in the system. A rule that competes against a template in the same file loses to the template. The same conversion applies to the Impact Analyst and UX Designer accumulate prompts, the new-agent proposal, and the learning proposal.
- **The three mirrors of that menu are now pointers** (`README.md`, `docs/how-it-works.md`, `agents/ARCHITECTURE.md`). They restated the menu as an example and had been showing five options for months after the real one grew to seven. Copying the new format into all three would have rebuilt the same trap; the operative format now has one home.
- **`CLAUDE.md` → the answering rule dropped its rationale block.** "Why this is phrased as an order, not a length" instructed no behavior — it argued for the rule to a human reader, in a file re-sent every turn. Moved to this changelog, which is read once.

### Fixed

- **The 2.14.0 entry claimed a rule was replaced that never existed here.** It described removing "3-4 dense key points" and "context → solution → action" from this repo's `CLAUDE.md`. That text only ever lived in the author's private config; the public file has no personal tone section, so 2.14.0 was a pure addition. The entry was written from the private repo's diff without checking this one.

### Notes

- **Watch for a rule that arrives in absolute form.** "Every decision... never in prose" reads cleanly in isolation, which is exactly why nobody re-reads the rest of the document against it. When a rule is rewritten from permissive to absolute, audit what the file already prescribes under the older, looser version — the absolute form can silently outlaw a pattern the same document still teaches.

---

## [2.14.0] - 2026-07-16

Responses too long to act on. The diagnosis moved the problem: it was never length, it was order — the decision arrived buried under the reasoning that led to it.

### Added

- **`CLAUDE.md` → Rules always active — "Answering — the conclusion opens, the reasoning follows".** The conclusion, decision or question opens the response; the reasoning goes after and is optional. Any decision requiring the user to choose goes through `AskUserQuestion`, never prose — prose buries the choice under the argument, the tool structurally cannot.

### Notes

- **Prescribe an order, not a length.** "Be brief" is a semantic instruction competing against a strong generation pattern — it fails the way language-drift rules fail. Order is different: it says where the answer goes, not how much of it there is. Beware of a rule shaped like "context → solution → action": it reads as a rule about brevity while dictating exactly the shape that buries the answer.
- **The decisive evidence was negative.** A style-compression plugin had been active in every session for months, shortening every response, and the problem persisted throughout — it compresses words but does not reorder. That ruled out length as the variable more firmly than any argument could. Worth remembering before reaching for a "make it shorter" fix: check whether something already shortening the output has already failed to help.
- **Check what the harness already says before writing a formatting rule.** Claude Code's own system prompt instructs "Lead with the outcome". A local rule that contradicts it loses, and a local rule that merely restates it is dead weight in a file re-sent every turn. The clause worth writing was the one the harness does *not* cover: routing decisions to `AskUserQuestion`.

---

## [2.13.0] - 2026-07-16

Findings from a full audit of the agent system. Half of these fix the audit's own first attempt — the review agents caught more than the audit did.

### Added
- **Decision tree, new step 3: "Does it produce an artifact another agent consumes?"** If yes, wire the *consumer*, not just the producer — the reading agent's `.md` must name the artifact, and the artifact goes into "System dependencies" in INDEX.md. This is the layer that should have caught the Strategist→Architect gap and didn't: the Strategist shipped producing `STRATEGY.md`, CLAUDE.md told Claudio to pass it along, and `architect.md` never mentioned it. Agents run in isolated context without CLAUDE.md, so nothing caught the omission.
- **`architect.md` step 0:** read `STRATEGY.md` if it exists — settled framing, not reopened. Closes the chain on the consumer side.
- **`STRATEGY.md` row in INDEX.md "System dependencies".**
- **Pre-flight section in `ARCHITECTURE.md`** (this repo never had it; it dates to an earlier release upstream).
- **QA, system/config lens:** verify scope claims about a hook ("the only exception", "only X touches Y") against the file's full code, not just the section that motivated the change.

### Changed
- **Pre-flight rule reformulated — the important one.** The original said "re-read your rules and confirm compliance", indistinctly. The distinction that was missing: *asking for evidence in the output* (a field that can't be filled without doing the work) is the strong mechanism; *re-reading* only helps when there's something to recover (multiple modes, selective loading); *asking the agent to confirm* never works — that instruction is satisfied by writing that it complied, and the same process that produced the work judges whether the work happened. Applied to an agent with no modes, the original formulation produced a section with no effect. The hand-maintained list of which agents carry pre-flight was replaced by the criterion plus a reasoned exception for fully procedural agents — the list went stale in the same commit that used it.
- **Core principle no longer overclaims.** It said "hooks don't know about agents… adding an agent = only touching CLAUDE.md and INDEX.md", which its own decision tree contradicts ("update check_log.js to detect it") for pre-action agents that accumulate. The exception is now explicit, with a note: before claiming "only X touches Y" about a hook, grep the whole hook.
- **`strategist.md` pins the exact path for `STRATEGY.md`.** It said "alongside where the brief will go", which isn't a path and fails in the normal case — the project directory doesn't exist yet. The producer pins the location; the consumer references it.

---

## [2.12.1] - 2026-07-16

### Changed
- **Pointer rule moved from `File architecture` to `Learning triage at session close`, under the JUDGMENT branch.** It was in the wrong section: `File architecture` governs where *projects* live on disk, while the pointer rule governs where the text of a *rule* lives. Nobody deciding where to put a new rule reads the project-layout section — which is the exact failure mode the rule itself describes. The JUDGMENT branch already says "short rule in the body of CLAUDE.md or the agent, near the decision point"; the pointer rule is the elaboration of that sentence, so it now sits with it.
- **Pointer rule trimmed.** Cut the closing rationale ("this file loads in full every session…") and the restatement of the exception — both argued for the rule rather than deciding any case. The rule, the exception, the test, the examples, and the inline list all survive intact.

### Notes
- Caught by a quality review of the 2.12.0 diff. Two findings, both misfiled by the release itself: the pointer rule landed in a section about a different subject, and a second rule shipped in 2.12.0's Spanish original ("check the qualitative label against the sign of the number") was mechanical rather than judgment, so it belongs on the QA agent's checklist, not in the instruction body. That rule never reached this repo, so only the relocation applies here.

---

## [2.12.0] - 2026-07-16

### Added
- **Pointer rule in `File architecture`.** `CLAUDE.md` holds pointers, not detail: when a section grows past a few lines and only applies in one context, it moves to the agent or skill that needs it. The exception is explicit and matters more than the rule — anything that must fire in *every* session (the destructive-operation prohibition, read-the-log-first, the path rules) stays inline however long it gets, because a rule one hop away can be missed. Rationale: `CLAUDE.md` loads in full in every session of every project, while agents load only when invoked, so extraction moves the cost to where it's used without losing anything.
- **"Measure, don't infer" in `Rules always active`.** Before asserting a trend about anything under version control ("this only grows", "nobody reviews it"), read the `git log`. Applies to the config system itself as much as to project code.

### Notes
- Both rules came out of evaluating [microsoft/SkillOpt](https://github.com/microsoft/SkillOpt) as a possible upgrade to the learning system. **SkillOpt was rejected:** it treats a skill document as trainable weights and needs a held-out benchmark with an objective per-case score to gate edits. Skills whose output is voice or judgment have no such score, so the loop has no signal.
- The evaluation also proposed a formal pruning mechanism (validation gate, retirement file, line budgets). **That was rejected too, by measurement:** `git log` showed the system already self-prunes by judgment — two net contractions in eleven days (one commit cut 24 lines by extracting detail to an agent, another cut 3 as redundancy), plus an audit that landed 16 improvements for a net +5 lines, meaning it cut while it added. The formal mechanism would have been ceremony over something already working, with a rare-but-catastrophic downside: most durable rules exist because of a past disaster and almost never fire, so pruning by usage would delete exactly the ones worth keeping. Only the extraction pattern survived, because a commit already demonstrated it.

---

## [2.11.0] - 2026-07-15

### Added
- **Strategist agent (new).** A framing layer that runs *before* the Architect. It handles the *what* and the *why* — problem, users, functionality alternatives with trade-offs, chosen direction, minimal scope — and is forbidden from touching the technical (stack, data model, files). Delivers `STRATEGY.md`, which the Architect reads as input instead of starting from scratch. Stance is "critical partner": it questions whether the project is worth building and can recommend not building. On-demand, with a proactive Claudio suggestion at the start of a fuzzy new project; skippable when the user already knows what to build.
- **Chain Strategist → Architect → build.** Documented in `agents/ARCHITECTURE.md`: why it's a separate agent rather than a mode of the Architect (the Architect jumps to a single technical solution by design, so mixing framing and design drags stack bias into a phase that shouldn't have a stack yet).

### Changed
- `CLAUDE.md`: added the Strategist to the announcement translation table, the proactive-trigger table (before the Architect), and the new-project rule (offer the Strategist first when the what/why is fuzzy, pass `STRATEGY.md` to the Architect).
- `agents/INDEX.md`, `README.md`: registered the Strategist (now seven agents); the Architect's framing question narrowed from "what should we build?" to "how do we build it?".

---

## [2.10.2] - 2026-07-13

### Fixed
- **QA + Simplify pass on `UPDATE.md` and `docs/setup.md`.** Step 1's fallback conditions now spell out both sub-cases explicitly (no marker → treat as `0.0.0`; marker but no matching tag → use that version) instead of a dangling `0.0.0` reference Step 2B could no longer resolve. Step 2A now does a mechanical `git merge-file --diff3` pass first and only asks the user about sections that actually conflict (and skips asking when both sides converged to the same text) — cheaper than reasoning through every section by hand, and correctly reads "upstream" straight from the checkout instead of an unnecessary `git show HEAD:...` per file. Two redundant bullets describing the same "apply it" outcome were merged into one. Step 3's heading no longer implies the user needs to run `git tag` (they don't — that's this repo's job, not `~/.claude/`). `docs/setup.md`'s "Updating later" section now points to `UPDATE.md` instead of re-explaining the merge mechanism. The tagging requirement for maintainers, previously only a changelog line nobody would re-read at release time, now also lives as a standing note above `## [Unreleased]` and in the private `CLAUDE.md`'s system-paths entry for this repo.

---

## [2.10.1] - 2026-07-13

### Fixed
- **`docs/setup.md` didn't mention the version marker or tagging.** Manual installers following this guide would never get the `<!-- claudio-version -->` marker, so `UPDATE.md`'s three-way merge could never find a base for them. Added a note in Step 1 to keep the marker, and an "Updating later" section pointing to `UPDATE.md` and explaining that forks need their own tags for the three-way merge to work.

---

## [2.10.0] - 2026-07-13

### Added
- **Three-way merge for `UPDATE.md`, backed by git tags.** Every released version from 2.2.0 onward is now tagged (`vX.Y.Z`) in this repo. When a user's installed `claudio-version` marker matches a tag, `UPDATE.md` fetches that tag as the merge base and diffs base→local (the user's own edits) separately from base→upstream (what changed upstream) — it can now tell "you customized this section" apart from "this is just stale," and only asks the user when a section changed on both sides. Installs without a matching tag (pre-2.9.0, before the marker existed) fall back to the previous heading-existence check, documented as Step 2B.

### Changed
- Every future release must be tagged (`git tag vX.Y.Z`) for the three-way merge to work for users on that version — this is now a required release step, not optional bookkeeping.

---

## [2.9.1] - 2026-07-13

### Changed
- **Trimmed the two subagent-delegation rules added in 2.9.0.** A same-session Simplify pass found redundant "why" prose repeated across the rule statement and its "how to apply" paragraph, and a "don't poll" rule that re-derived an instruction already present in the `Agent` tool's own spec. Tightened both to state the rule once and keep only the concrete evidence. Also added a missed half of the lesson: isolating a phase in a subagent isn't license to make it do less work.

---

## [2.9.0] - 2026-07-13

### Added
- **`UPDATE.md` (new) + version marker.** Existing installs previously had no way to pull in new rules/agents/hooks short of re-reading the whole repo by hand. `CLAUDE.md` now carries a `<!-- claudio-version: X.Y.Z -->` marker; `UPDATE.md` is a runbook (same agent-driven pattern as `INSTALL.md`) that reads that marker, diffs it against `CHANGELOG.md`, and merges in only what's new — skipping headings the user already has, flagging real conflicts instead of overwriting, and bumping the marker when done. `INSTALL.md` now detects an existing marker and redirects to `UPDATE.md` instead of re-running first-install logic. `README.md` Quick Install cross-links both paths.

---

## [2.8.0] - 2026-07-13

### Added
- **"Delegate heavy phases to subagents" (new rule).** Any session phase that generates a lot of context not needed in full for the rest of the session (web search results, large log/file dumps, broad codebase exploration) should delegate to a subagent that returns only the compact result — its context doesn't get re-sent on every subsequent turn. Measured in a real session: 19 inline web searches accounted for ~90% of that session's token cost via repeated cache-read of accumulated context; fixed by moving the search phase to a subagent.
- **"Don't manually poll background subagents" (new rule).** Never use a `ScheduleWakeup`/`SendMessage`/`TaskOutput` loop to check whether a background agent finished — the harness notifies automatically. Same session: 14 polling turns cost ~230k weighted tokens for nothing.

---

## [2.7.0] - 2026-07-10

### Added
- **`INSTALL.md` (new).** A runbook written for an AI agent, not a human — a user can tell their own Claude Code session "read INSTALL.md from this repo and install Claudio into my global profile" and have it merge safely: detects an existing `CLAUDE.md`/`settings.json`/`agents/`, asks before replacing vs. appending, merges the `hooks` array instead of overwriting `settings.json`, and resolves the `<your-config-dir>` placeholder to the real path instead of leaving it in a live config. Explicitly tells the installing agent not to treat the repo's own `CLAUDE.md` as its current-session behavior.
- Cross-links added: `README.md` Quick Install now mentions the agent-driven path; `docs/setup.md` points to `INSTALL.md` for anyone with a pre-existing config; `PRODUCT.md` main flows list the install path.

---

## [2.6.0] - 2026-07-10

### Added
- **Project log — KNOWN ISSUES format enforced.** New required entry format (Occurrences, Symptom, Root cause, Current mitigation, Status), one entry per problem updated in place rather than duplicated. At session start, entries with ≥2 occurrences are proactively surfaced to the user.
- **`docs/diagnosing-failures.md` (new).** A disciplined 6-phase diagnosis process (red signal → reproduce/narrow → hypothesize → instrument → fix+verify → cleanup) for any recurring or flaky failure — not just code. Wired to the KNOWN ISSUES ≥2-occurrences trigger.
- **`docs/writing-great-skills.md` (new).** Condensed principles for editing agent/skill `.md` files: no-op hunt, duplication, leading words, sprawl, model-invoked vs. user-invoked, common failure modes. Referenced from the agent system section of CLAUDE.md.
- **DECISIONS MADE — 3-test filter.** A decision is only logged if it's hard to reverse, surprising without context, and a genuine trade-off. Keeps the log from accumulating decisions that don't need to survive the session.
- **CONTEXT.md — per-project domain glossary.** Created lazily, on the first ambiguous or repeated domain-specific term. Lives next to `PRODUCT.md`, updated inline as terms get resolved.
- **Log size — archiving convention.** LAST SESSION holds only the latest session; once a log exceeds ~800 lines, HISTORY entries older than a month move to `_claude_log_archive.md` with a pointer line left behind.
- **Pending requests to the user.** If the user postpones an out-of-conversation action Claudio asked for (dashboard, signup, infra confirmation), it's written to PENDING in that same turn instead of relying on conversation memory.
- **Credential-grep checklist before migrating a project to git.** Before `git init`/`gh repo create`, grep for plaintext credential patterns across all included files — not just `.env`, but config files like `.claude/settings.local.json` that can carry credentials embedded in allowed commands.
- **Simplify as a batched post-action option.** Added alongside QA and UX Designer in the session-close proposal, with guidance on when mid-session logic is "settled enough" to be worth reviewing for duplication.

---

## [2.5.0] - 2026-07-01

### Added
- **Generic and portable paths rule.** New always-on rule in CLAUDE.md ("General rule — paths are always generic and portable"): no absolute path depending on the current username or machine may be hardcoded in code, scripts, configs, or documentation. Covers PowerShell/bash scripts, app code, config files, and operational docs. Explicit exception for values that are legitimately fixed (external resource IDs, hosting project names).
- **`check_hardcoded_paths.js` (new hook, PreToolUse).** Blocks any `Write`/`Edit` on code/script/config files that contains a hardcoded absolute path with a username (`C:\Users\<name>\...`, `/home/<name>/...`, `/Users/<name>/...`). Exits silently when there's no violation. Skips `node_modules`, `.git`, `dist`, `build`, `.next`, and comment lines (trade-off: a real path hidden inside a comment isn't caught). Does not check `.md` files.
- `settings.example.json`, `hooks/README.md`, `docs/setup.md`, `docs/how-it-works.md`: updated to document the new `PreToolUse` wiring and hook.

---

## [2.4.0] - 2026-06-25

### Added
- **Debug Logging standard.** New always-on rule in CLAUDE.md: every React/Vite project gets `src/lib/logger.js` — a minimal helper that logs stage-named events in dev and errors only in production (`[stage] event data`). Naming convention: `domain/operation` in lowercase (e.g. `firebase/auth`, `pdf/parse`). For Workers and Node scripts, the same naming convention applies using `console.log` directly. The helper is also added to the file naming conventions table and the new-projects scaffold rule.
- **`restore.ps1`: Firebase and Railway token age.** The restoration summary now shows the backup date and age in days for both Firebase and Railway tokens, making it easy to spot stale credentials before starting work on a new machine.
- **Architect diagram updated.** Both drawio files updated with descriptive mode names (was: Mode A/B/C; now: *New project* / *Strategic review* / *Existing project documentation*).

---

## [2.3.0] - 2026-06-24

### Added
- **`check_log.js`: pending learnings detection.** The hook now scans agent `.md` files at every message and alerts if any `## LEARNINGS` section contains real entries (as opposed to the transit-zone instruction boilerplate). Previously, learnings proposed by agents during a session could sit unprocessed indefinitely with no reminder. The detection filters out the standard `*(Transit zone:...)` line and only fires on actual entries.

---

## [2.2.0] - 2026-06-24

### Changed
- **QA trigger generalized.** The activation signal changed from "any code file edited" to "any file edited in the session." QA now works across all project types — not just React/Vite apps.
- **QA process restructured around four lenses.** The agent now classifies the work first (Step 0) and applies the appropriate lens: *App code* (existing flow verification + known-traps checklist), *System/config* (consistency between CLAUDE.md and agents, dead references, transit zone format), *Written content* (content matches intent, tone, format), *Generated output* (script ran clean, output exists, content matches source data). For mixed sessions, each relevant lens is applied. If work doesn't fit any lens, QA declares it explicitly rather than running an inadequate process.
- **Architect modes renamed from letters to descriptive names.** Mode A → *New project*, Mode B → *Strategic review*, Mode C → *Existing project documentation*. All references in CLAUDE.md, ARCHITECTURE.md, INDEX.md, and the agent file updated. No behavioral change — purely ergonomic: agent completion messages and Claudio announcements now use the descriptive name directly.
- **Reference stack: Firebase note added.** Firebase Auth + Firestore is correct when there are multiple users, roles, or complex auth. For single-editor CRUDs without those needs, the stack now explicitly recommends evaluating Cloudflare KV/R2 first.
- `ARCHITECTURE.md`: QA signal description updated to match the new trigger.

### Added
- **QA checklist — React/Vite:** `useRef` with debounce on a mutable-key resource (e.g., week ID, item ID) → the load effect must call `clearTimeout(debounceRef.current)` before setting new state. Without this, the pending timer writes over the new document (silent corruption).
- **QA checklist — Node.js:** three new traps from real-world bot/automation failures:
  - WebSocket/bot connection state as a one-shot Promise → stays resolved after disconnect. Use a boolean flag (`open`/`close` events) + polling with explicit timeout.
  - Bots/automations with no operational alerts → silent failure is worse than no bot. Alert function must have internal try/catch to avoid recursion.
  - Unofficial or fast-moving dependencies without pinned exact version → lockfile isn't enough in fresh environments. No `^` or `~` for libs like Baileys, scrapers, or unofficial API wrappers.

---

## [2.1.0] - 2026-06-19

### Changed
- **Learning system redesigned.** Replaced passive `## LEARNINGS` accumulation with an active triage protocol at session close. Each candidate learning is now classified into one of three categories:
  - **MECHANICAL** → migrated immediately to the relevant agent's checklist
  - **JUDGMENT** → written as a short rule in the body of the file, near the decision point
  - **HISTORY** → recorded in the project log only; doesn't touch config files
- `## LEARNINGS` sections in all agents are now labeled as **temporary transit zones**, not permanent lists. Entries that remain there are explicit pending triage debt.
- `CLAUDIO'S LEARNINGS` section in CLAUDE.md removed. The three example entries (routing table judgment, hooks vs. prose rules, urgency keywords) were already implemented in the system body. Claudio applies triage but never proposes learnings itself, so it needs no transit zone of its own.
- Batched session close proposal now includes a **Learnings** signal line, so pending candidates surface in the same ritual as QA and UX review.
- Routing table note updated: removed the circular instruction to record judgment calls back into LEARNINGS.
- Learning announcement style simplified: `"Learning recorded in [file]."` (was `"[agent / Claudio]"`).
- Agent-proposed learning flow updated: Claudio now applies triage immediately and asks the user which category before writing anything.

### Added
- **QA checklist — Node.js section:** two new traps:
  - Regex with ambiguous separator pattern + `Math.max` → active false positives
  - Functions copied between scripts diverge silently → verify byte-for-byte or extract to `lib/utils.js`
- **QA checklist — General section:** two new traps:
  - Loop with per-item try-catch but no `failed[]` array → silent failure not reported to user
  - Stale documentation after service/API migration → code updated, docs forgotten
- **QA — PS5.1 checklist:** `npx -y` as an argument inside another command is parsed by PS5.1 as its own flag → always use `npx --yes` (long form)
- **CLAUDE.md:** note added that claims in `ARCHITECTURE.md` or system docs should be verified against the actual file before acting — design docs can fall out of sync with the implementation
- **CLAUDE.md:** note added that skills should include natural language phrases in their frontmatter `description` if they need to activate by conversational intent, not only by explicit `/name` command

### Removed
- All pre-existing `## LEARNINGS` entries across all agents — each was either already present in the corresponding checklist, already stated in the file body, or classified as HISTORY. Net result: same knowledge, enforced at the right layer.

---

## [2.0.1] - 2026-06-18

### Added
- `docs/claudio-agents.png` — visual diagram of the orchestrator and agent tree
- `docs/claudio-agents.drawio` — editable source for the diagram

---

## [2.0.0] - 2026-06-17

Initial public release.

### Added
- **Claudio orchestrator** (`CLAUDE.md`): identity, announcement style, session open/close procedures, git safety rules, context routing table, code hygiene and UX flow rules always active
- **Project log protocol**: `_claude_log.md` as the required session memory, template-driven, with defined sections (LAST SESSION, DECISIONS, KNOWN ISSUES, OPEN QUESTIONS, CURRENT STATE, PENDING, HISTORY)
- **Agent system** with PRE-ACTION / POST-ACTION / ON-DEMAND taxonomy and proactive trigger rules:
  - **Architect** (3 modes): new project design (Mode A), strategic review (Mode B), PRODUCT.md for existing project (Mode C)
  - **QA** (2 modes): session mode (files touched this session) and full mode (entire project against PRODUCT.md), with resilience lens for async code and a deterministic checklist by technology (PS5.1, React/Vite, Firebase)
  - **Impact Analyst**: pre-action analysis of what breaks before deleting or refactoring, with 6-point checklist and non-negotiable exit-mechanism rule
  - **UX Designer**: router toward `/impeccable` commands (shape / critique / polish), with required UI vocabulary audit
  - **Deploy & Infra**: standard deploy process, first-deploy checklist, Worker cron checklist, version single-source rule
  - **Production Auditor**: 9-category pre-deploy audit (security, resilience, secrets, quotas, idempotency, etc.)
- **Hook system** (3 hooks):
  - `check_log.js`: injects log reminder at session start; detects urgency keywords and injects Impact Analyst reminder
  - `detect_significant_event.js`: tracks session state (edits, UI files, deploy, pending items) for the batched close proposal
  - `clear_session_state.js`: resets session state after the close proposal is processed
- **Batched session close proposal**: surfaces QA, UX Designer, and Impact Analyst together at session end instead of calling them ad-hoc
- **PRODUCT.md pre-check**: Claudio updates the product spec directly before the close proposal, no agent or confirmation required
- **Agent memory**: QA and Impact Analyst have `project`-scoped persistent memory (`.claude/agent-memory/`) that travels with the repo in git
- **Semantic versioning** protocol for all deployed projects (single source in `package.json`)
- **Docs**: `agents/ARCHITECTURE.md`, `agents/INDEX.md`, `docs/adapting.md`

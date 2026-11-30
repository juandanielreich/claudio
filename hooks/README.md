# Hooks

Claudio registers the hooks listed in `settings.example.json` to enforce behavior at the right moments. Two of them are dispatchers that run several checks in one process: `check_escritura.js` runs `check_hardcoded_paths.js` and `check_no_emdash.js`, and `check_comandos.js` runs `check_cwd_sesion.js`, `check_kill_por_nombre.js` and `check_revertir_subagente.js`. Hooks are Node.js scripts wired into Claude Code's event system via `settings.json`.

## The hooks

### `check_log.js` — UserPromptSubmit

Runs on every message the user sends. It does the following:

1. **Log check**: if `_claude_log.md` doesn't exist in the current directory, injects a reminder to create it before responding. This enforces the "read the log first" rule.

2. **Urgency detection**: scans the user's prompt for urgency keywords ("critical", "urgent", "must not fail", "crucial"). If found, injects: *"Call the Impact Analyst before implementing any change."*

3. **Pending section reminders**: reads `_claude_log.md` for `## PENDING IMPACT ANALYSIS` and `## PENDING DESIGN` sections. If they exist, reminds that items are waiting.

4. **Session state summary**: if the session has accumulated edits (tracked by `detect_significant_event.js`), shows a one-line summary and the close procedure.

5. **PRODUCT.md check**: if `PRODUCT.md` doesn't exist in the project, reminds once per session to create it.

### `detect_significant_event.js` — PostToolUse

Runs after every tool call. Silently accumulates what happened in `claude_session_<hash>.json` in the temp directory:
- Every `Write` or `Edit` call increments the edit counter and records the filename
- UI files (`.jsx`, `.tsx`, `.html`, `.css`, `.vue`, `.svelte`) are tracked separately
- a deploy → marks deploy as run: wrangler (also through `npx`, a package manager or its path), a package script named `deploy*`, `fly deploy`, `firebase deploy`, `railway up` (`hooks/_lib_deploy.js` has the list; adapt it if you deploy another way)
- a build → marks build as run: a package script named `build*`, `vite build`, `next build`, `nuxt build`
- `git commit` → marks git as committed (a `git push` is not a commit)

Commands are read with `_lib_comandos.js`, the same reader the command checks use: only what actually runs counts, so a `grep "git commit"` or a `git log --grep deploy` marks nothing, and a `git commit` inside `bash -c` or after `GIT_TRACE=1` does. If the reader can't load, the command loses its event and the hook says so on stderr. `scripts/probar_hooks.js` tests the events.

This state powers the session-close run plan that `check_log.js` surfaces.

A write under `.claude/agent-memory/` (the memory a subagent such as QA keeps for itself) doesn't count as an edit: it isn't the session's own work, and with QA running per piece it would inflate the list the close reviews. It does reset the "committed" flag, because that memory has to be committed like the code, and `check_log.js` warns about it even when no edit was counted.

### `check_hardcoded_paths.js` — PreToolUse (matcher: `Write|Edit`)

Registered through `check_escritura.js`, the dispatcher that also runs `check_no_emdash.js` in the same process; `settings.json` points at the dispatcher, not at this file.

Runs before every `Write` or `Edit`. Scans the content being written for hardcoded absolute paths that depend on a username or machine (`C:\Users\<name>\...`, `/home/<name>/...`, `/Users/<name>/...`) in code/script/config files (`.js .jsx .ts .tsx .ps1 .sh .py .json .env .yaml .yml .cjs .mjs .bat .cmd`). If it finds one, it blocks the write with `decision: "block"` and a reason explaining what to use instead (`$env:USERPROFILE`, `os.homedir()`, etc.).

Skips `node_modules`, `.git`, `dist`, `build`, `.next`, and comment lines (`// # *`) — the latter to avoid blocking example paths in inline docs, at the cost of not catching a real path hidden inside a comment. Exits silently when there's no violation, so it costs nothing on the normal path. Does not check `.md` files — see the "General rule — paths are always generic and portable" section in `CLAUDE.md`.

The path is normalized once on entry (`_lib_rutas_escritura.js`), and every exemption looks at that normalized path: `proj/node_modules/../x.js` is checked like any file outside `node_modules`, and a `..` that climbs out of the scratchpad isn't exempt. `.env` files are recognized in any case (`.ENV` too). The session scratchpad Claude Code assigns (`<temp>/claude/<project>/<session>/scratchpad/`) is also exempt: it never moves between machines and is never versioned. Only that folder, and only inside the OS temp directory; the rest of the temp directory is still checked.

When it blocks, the model gets the full reason in `permissionDecisionReason`, the only field it reads on a deny; there is no short version. `scripts/probar_deny_motivo.js` checks this for every blocking hook.

### `check_comandos.js` (PreToolUse, matcher: `Bash|PowerShell|Agent`)

The dispatcher for the three checks below, the only one of them `settings.json` registers. Each check decides whether the tool is its concern (cwd looks at Bash, PowerShell and Agent; kill and revert only at Bash and PowerShell), and the first that denies wins; cwd goes first, because a session stuck in a subfolder has to go back before anything else. Each check is still runnable alone, which is how its suite runs it; `scripts/probar_check_comandos.js` runs the dispatcher.

The three read a command with `_lib_comandos.js`, which walks what actually runs: it opens wrappers (`env`, `sudo`, `time`, `timeout`, `command`, `VAR=x cmd`), shells with the command in an argument (`bash -c`, `sh -c`, `powershell -c`, `powershell <cmd>` without `-Command`, `pwsh`, `cmd /c`), `eval` and `iex`, `xargs`, `find -exec`, `$(...)` in and out of double quotes, what `Start-Process`/`start` launch, text piped into a shell (`echo "x" | bash`, a heredoc to `bash`) and, for kill and revert, the literals of inline code (`node -e`, `python -c`). What sits in a text argument (`grep "taskkill /IM"`, a commit message) stays an argument. It follows `cd`s inside the command. Not covered, on purpose: what goes in a variable (`iex $x`) or in a script file.

### What a missing file does to the dispatchers

Both dispatchers share `_lib_despachador.js`. Each check loads and runs in its own try, so one missing or broken check is reported in the model's context ("did not load", "threw", with a request to tell the user) and the others keep blocking. A missing shared file of the dispatcher itself (`_lib_despachador.js`, `_lib_stdin.js`, `_lib_hook_salida.js`) makes the hook exit with code 1, which Claude Code shows as a hook error on every call: the tool runs unchecked, but not silently. Up to 2.30.0 `check_escritura.js` wrote its own output so that no shared file could take both write checks down; it now shares the dispatcher, and the trade-off is that a forgotten `_lib_*.js` is loud instead of impossible. `scripts/probar_hooks.js` and `scripts/probar_check_comandos.js` test each row.

### `check_cwd_sesion.js` (PreToolUse, through `check_comandos.js`)

The Bash and PowerShell tools keep their working directory between calls, so a `cd agents` inside one command leaves the session in that subfolder. A relative `node scripts/...` then breaks, and a subagent launched from there writes its memory to `agents/.claude/agent-memory/`. This hook reads the real `cwd` from the payload and, if it's a subfolder of `CLAUDE_PROJECT_DIR`, blocks the call with the exact command to go back. A command that starts by going back to the root passes, and so do the worktrees Claude Code creates under `.claude/worktrees/` and any folder outside the project.

`CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR=1` in the `env` block of `settings.example.json` fixes the cause for the main thread. Claude Code's docs limit it to the main thread, so this hook stays as the backstop for subagents. Suite: `scripts/probar_cwd_sesion.js`.

### `check_kill_por_nombre.js` (PreToolUse, through `check_comandos.js`)

Blocks killing processes by name: `taskkill /IM` and `/FI`, `Stop-Process -Name` (with any prefix PowerShell accepts, `-N`, `-Nam`), `pkill`, `killall`, `wmic ... delete`, and looking a process up by name and killing what comes out in the same statement (`Get-Process chrome | Stop-Process`, `ps aux | grep x | xargs kill`), wherever the command runs (`bash -c`, `xargs`, `"$(...)"`, `Start-Process`, `subprocess.run([...])` in `python -c`). A kill by name also closes the user's own browser or dev server with the same name. Killing by PID passes, and the message says how to get a PID from a port. Text that only names the forms (a `grep`, an `echo`, a commit message, a string in `node -e` that doesn't start with the form) passes. Hooks run for subagents' tool calls too, so this covers every agent. Suite: `scripts/probar_kill_por_nombre.js`.

### `check_revertir_subagente.js` (PreToolUse, through `check_comandos.js`)

Blocks a **subagent** from reverting files with git, in each simple command that runs `git`, also behind a wrapper or inside a shell (`sudo git`, `env git`, `GIT_TRACE=1 git`, `bash -c "git ..."`, `xargs git`, `find -exec git`, `execSync('git ...')` in `node -e`). What it doesn't see is what the shared reader doesn't, such as a `git` held in a variable or run from a script file. The forms: `checkout` and `switch` (whole), `restore` (except `--staged` alone), `stash` (except `list` and `show`), `reset --hard`/`--merge`/`--keep`, `clean -f`, `apply -R`. With several sessions in the same folder, `git status` also shows someone else's work in progress, and a half-written file looks like a leftover. A subagent is recognized by the `agent_id` field Claude Code adds to the payload of a subagent's tool call. The main thread is not blocked, and neither is a subagent inside its own worktree (`.claude/worktrees/`), unless the command points out of it with `-C`, `--work-tree` or a `cd`. Suite: `scripts/probar_revertir_subagente.js`.

### `check_decision_prose.js` — Stop

Runs when Claude finishes a turn. Blocks the turn from closing if the response hands the user a decision in prose without calling `AskUserQuestion` — the rule in `CLAUDE.md` that prose buries the choice under the argument.

Why this one can be mechanical when a "response length" hook can't: the right length depends on the content, but `AskUserQuestion` is a **tool call in the transcript** — a real artifact, not a self-report. Asking for evidence in the output is the strong mechanism; asking the model to confirm it behaved never works.

Detection is deliberately literal, and exits on `!text.includes('?')` before any structural regex runs — no question, no decision, no cost on the normal path. Three patterns:
- `[A]` / `[B]` — lettered option markers (2 or more)
- `Option 1` / `Option 2` — numbered options (2 or more)
- A sentence ending in `?` that contains ` or ` — the common prose shape

**Numbered lists (`1.` / `2.`) are excluded on purpose.** They collide with summaries and next-step lists that happen to end in a question, which would make the hook fire constantly on correct responses. A hook that cries wolf gets disabled; keeping the pattern list short and literal is what keeps it trustworthy — the same tradeoff `check_hardcoded_paths.js` makes by skipping comment lines.

The walk covers the current turn only: from the end of the transcript back to the last real user message (`tool_result` entries carry `role: 'user'` but don't end a turn). An `AskUserQuestion` from a previous turn doesn't excuse the current one.

If it produces false positives in your writing, narrow the patterns rather than removing the hook — the `X or Y?` pattern is the exposed one (an informational question with "or" inside is not a decision).

### `_lib_text.js` (shared, not a hook)

Decides what counts as code, and so is exempt: backtick and tilde fences (also indented inside a list item), indented code blocks, and inline spans. `check_style.js`, `check_decision_prose.js` and `check_no_emdash.js` all require it, so it must sit in the same folder as them. An unclosed fence exempts nothing.

### `_lib_despachador.js`, `_lib_stdin.js`, `_lib_hook_salida.js`, `_lib_comandos.js`, `_lib_rutas_escritura.js`, `_lib_deploy.js` (shared, not hooks)

No `settings.json` entry of their own, but the hooks `require` them, so they must sit in the same folder; an update that skips one is covered in "What a missing file does to the dispatchers" above. `_lib_despachador.js` loads, runs and reports the checks of both dispatchers. `_lib_stdin.js` reads the payload. `_lib_hook_salida.js` writes the deny object, with the full reason in `permissionDecisionReason`, and the context line a dispatcher adds when a check didn't load. `_lib_comandos.js` is the command reader described under `check_comandos.js`; `scripts/probar_lib_comandos.js` tests it directly. `_lib_rutas_escritura.js` normalizes the path of a write once for both write checks. `_lib_deploy.js` says which command is a deploy, for `detect_significant_event.js`.

### `clear_session_state.js` — manual

Not a hook: a script you run at session close, after the close runs its agents.

```bash
node ~/.claude/hooks/clear_session_state.js
```

Deletes the `claude_session_<hash>.json` for the current directory. If the user leaves the close for next session, don't run this: state persists to the next session.

## Wiring up

Copy the `hooks` block of [`settings.example.json`](../settings.example.json) into `~/.claude/settings.json`, and the keys of its `env` block into yours; it is the one full definition. Use absolute paths. On Windows, use forward slashes or escape backslashes. Step 3 of [`docs/setup.md`](../docs/setup.md) has the details.

## How state persists between sessions

The session state file lives in the OS temp directory (`os.tmpdir()`), keyed by an MD5 hash of the project path. It persists between CC sessions until explicitly cleared. This enables the "sprint + review" flow: work for multiple sessions, then review everything at once.

The `## PENDING IMPACT ANALYSIS` section in `_claude_log.md` also persists between sessions — it's only deleted after the Impact Analyst runs.

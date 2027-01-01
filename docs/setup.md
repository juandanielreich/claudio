# Setup guide

This guide assumes a clean `~/.claude/` with no existing config. If you already have your own `CLAUDE.md`, `settings.json`, or agents and want an AI agent to merge Claudio in safely instead of following these steps by hand, use [`INSTALL.md`](../INSTALL.md) instead.

## Prerequisites

- Claude Code CLI installed and working (`claude --version`)
- Node.js available in your terminal (for the hooks)

## Step 1 — Copy the files

Clone this repo into a folder of its own (not into your config directory), then copy the files listed below from the clone into your Claude Code config directory:

| OS | Config directory |
|---|---|
| Mac / Linux | `~/.claude/` |
| Windows | `%USERPROFILE%\.claude\` |

The files that must be in the config root:
- `CLAUDE.md` — the orchestrator definition (loaded automatically by CC)
- `project-strategy.md` — reference stack (read by the Architect agent)
- `templates/_log_template.md` — template for new project logs
- `templates/_qa_escapes.md`: template for the QA escape register, which Claudio copies to your config folder on the first escape

**Keep the version marker.** `CLAUDE.md` starts with a `<!-- claudio-version: X.Y.Z -->` comment on its own line — don't strip it when you copy the file in. It's what lets `UPDATE.md` find a matching git tag later and do a real diff against what you have, instead of guessing. If you hand-merge Claudio's `CLAUDE.md` into an existing one instead of replacing it outright, carry the marker line over manually.

**Delete the repo guard.** Right under the marker there is a block from a `<!-- claudio-repo-guard:start -->` line to a `<!-- claudio-repo-guard:end -->` line. It tells an agent working inside a clone of this repo that the file is payload, not its instructions. Delete it, both marker lines included, from the copy in your config: left there, it would tell your own sessions not to act as Claudio.

## Step 2 — Make agents available

Claude Code loads agents from `~/.claude/agents/`. You have two options:

**Option A — Copy the agents folder:**
```bash
cp -r agents/ ~/.claude/agents/
```

**Option B — Symlink (recommended if you want to keep one copy):**
```bash
# Mac/Linux
ln -s /path/to/claudio-public/agents ~/.claude/agents

# Windows (PowerShell, run as admin or with Developer Mode enabled)
New-Item -ItemType SymbolicLink -Path "$env:USERPROFILE\.claude\agents" -Target "C:\path\to\claudio-public\agents"
```

After placing the agents, **restart Claude Code** — agents are loaded at session start.

## Step 3 — Wire up the hooks

Edit (or create) `~/.claude/settings.json` and add the `hooks` block of [`settings.example.json`](../settings.example.json), the one full definition of Claudio's hooks. If your file already has a `hooks` block, merge event by event instead of replacing it. Add the keys of the example's `env` block to yours too (merge key by key if you already have one).

Replace `<PATH_TO_CONFIG>` with the absolute path to your config directory. Use absolute paths: relative paths don't work in hooks. Keep the nested shape of the example (each group holds `"hooks": [{ "type": "command", "command": ... }]`); a flat `{ "command": ... }` entry is ignored.

`<PATH_TO_CONFIG>/hooks/` must hold the whole `hooks/` folder of the clone, not only the files `settings.json` names. Two registered hooks are dispatchers: `check_escritura.js` runs the two write checks and `check_comandos.js` runs the three command checks (`check_cwd_sesion.js`, `check_kill_por_nombre.js`, `check_revertir_subagente.js`), and they load those checks and the shared `_lib_*.js` files from the same folder. A missing one shows up as a hook error or as a "did not load" line, see `hooks/README.md`.

## Step 4 — Open a project

Start Claude Code in any project directory:

```bash
cd my-project
claude
```

Claudio opens with one line:
> "[Detected project: my-project]: no previous session found."

On the first message, if `_claude_log.md` doesn't exist, the hook reminds Claudio to create it. Claudio will create it using `templates/_log_template.md`.

## Verify it's working

Type any message in your project. You should see:
- Claudio open with one line (project and last session) and check the log
- If you type "this is critical", a reminder about the Impact Analyst should appear

To verify agents are loaded, type `/agents` in CC: every agent file in `agents/` (all but `ARCHITECTURE.md`, `INDEX.md` and `README.md`) should appear in the list.

## Updating later

Once installed, don't repeat these steps by hand to pick up new rules — tell your Claude Code session *"Read UPDATE.md from this repo and update my Claudio install."* See [`UPDATE.md`](../UPDATE.md) for how it works; if you're maintaining your own fork, note that it depends on each release being tagged (`git tag vX.Y.Z`).

## Troubleshooting

**Agents not showing up:** Confirm `~/.claude/agents/` exists and contains `.md` files with valid YAML frontmatter (`name:` field). Restart CC.

**Hooks not running:** Check that each entry in `settings.json` uses the nested shape of `settings.example.json` (`"hooks": [{ "type": "command", "command": ... }]` inside each group). A flat `{ "command": ... }` entry, as older versions of these docs showed, is ignored. Check that the paths are absolute and point to existing files. Run `node /path/to/hooks/check_log.js` manually to see if it errors.

**Hook errors in CC:** CC shows hook errors in the conversation. Common cause: Node.js not in PATH when CC starts. Try launching CC from a terminal that has Node available.

**`_claude_log.md` not being created:** The hook only *reminds* Claudio to create the log — Claudio creates it. If you see the reminder but no log, check that `templates/_log_template.md` exists in the config root.

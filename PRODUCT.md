PRODUCT.md — Claudio (public product — as-built of the shared system)

What it is:
Claudio is an open-source orchestration layer on top of Claude Code (Anthropic's CLI) that converts the individual assistant into a coordinated development team. A central orchestrator reads project memory before each task, decides when to call specialized agents (strategy, QA, impact analysis, architecture, UX, deploy, production audit), and enforces process rules via hooks. Audience: developers who use Claude Code and want a structured workflow — with persistent per-project memory and automatic reviews — instead of a stateless assistant between sessions.

Main flows:
- At session start in a project → Claudio reads _claude_log.md (memory) and summarizes the state in one line before acting.
- When requesting a change that deletes, moves or restructures something other things depend on → Claudio notes it for the Impact Analyst in one line, and the Analyst runs with the session close.
- When using urgency words ("critical", "must not fail") → a hook injects the reminder and the Analyst is called without asking.
- At session close with something to review → Claudio shows the run plan (every agent with something in scope: QA, Simplify, the Analyst, and the UX Designer if UI changed) and asks only whether it runs now or next session.
- When a piece is done (a deliverable, a plan sub-stage, a working feature) → Claudio launches QA in the background on a fixed snapshot of that piece, and keeps working.
- When describing a new project → Claudio runs the Strategist first and announces it (frames the problem and alternatives, produces STRATEGY.md), then the Architect, who produces a construction brief and PRODUCT.md before coding.
- At session end → Claudio updates the log and, if something is generalizable, records a learning in the corresponding agent (the team improves itself).
- Installing → a user can either follow docs/setup.md by hand, or point their own Claude Code session at INSTALL.md and ask it to install — it merges into an existing global config instead of overwriting it.
- Pointing an agent at the repo → with the link and a one-line request, the "For AI agents" block at the top of README.md sends it to install (INSTALL.md), update (UPDATE.md) or compare only (UPDATE.md, writes nothing). A Claudio without a version marker is recognized by structure; a translated one is only compared, never merged automatically. A session opened inside a clone is told by the guard at the top of CLAUDE.md that the file is payload, not its instructions.

Current design decisions:
- Orchestrator defined in global CLAUDE.md (loaded in every session).
- Per-project memory in _claude_log.md (read before any task).
- 6 agents with YAML frontmatter (name, description, tools, model, memory); invoked as native CC subagents.
- Pre-action / post-action / on-demand taxonomy (see agents/ARCHITECTURE.md).
- Real enforcement via hooks (not just prose rules): urgency keyword detection, session state accumulation, close reminders, blocking of hardcoded paths, of a session stuck in a subfolder, of killing a process by name and of a subagent reverting files with git, and decisions-in-prose blocking (the turn can't close until the choice goes through `AskUserQuestion`).
- Opinionated reference stack (React+Vite+Firebase+Cloudflare) — adaptable.

Out of scope (v1 public):
- Personal backup/restore system (restore.ps1, restore-config).
- Migration Auditor (depends on unpublished restore system).
- Personal project integrations from the original author.
- Third-party skills (impeccable, debate, simplify).
- Not a fork or replacement of Claude Code: it's a configuration layer on top. Requires Claude Code installed.
- Does not install or manage API keys or credentials for the user.

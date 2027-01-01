# Agent system architecture — Claudio

Read this file **before creating or modifying any agent**. It contains the agreed design principles and the decision tree for classifying new agents.

---

## Core principle

The intelligence of "when to use which agent" lives in CLAUDE.md, not in the scripts. Agents aren't hardcoded in any script. Adding a new agent = touching CLAUDE.md and INDEX.md.

**Single exception:** a pre-action agent that accumulates items requires `check_log.js` to know the name of its log section — that case does touch the hook. See the decision tree, point 1.

*(Before claiming "only X touches Y" about a hook, grep the whole hook. A scope claim is easier to break than a specific one, and it sounds most precise exactly when it's false.)*

---

## System files

| File | Purpose |
|---|---|
| `agents/*.md` | Definition of each agent (YAML frontmatter + body) |
| `ARCHITECTURE.md` | This file — system design |
| `INDEX.md` | Agent directory so Claudio knows what exists |
| `project-strategy.md` | Reference stack and principles the Architect **always** reads before operating. Not an agent — it's a dependency of the Architect (New project and Strategic review). |

---

## Taxonomy

### Pre-action agents
Called **before** doing something, without asking: which agent runs is a technical choice, so Claudio makes it and announces it in one line (`CLAUDE.md`, "Technical choices aren't asked"). The Analyst's items accumulate in the log to avoid interrupting the flow.

**Pattern (Impact Analyst):**
1. Claudio detects the intent (before acting)
2. Writes the item in `## PENDING IMPACT ANALYSIS` of `_claude_log.md` and says so in one line
3. Hook `check_log.js` detects the section and reminds on each message
4. At session close (or earlier, if the user asks) → the agent runs with all accumulated items
5. After running → delete that section from the log

The UX Designer's shape runs right away, before building; only the taste questions it asks go to the user.

**Current pre-action agents:**
- **Impact Analyst** → section `## PENDING IMPACT ANALYSIS`
- **UX Designer (shape)** → section `## PENDING DESIGN`

**How to know if an agent is pre-action:**
Ask: "Does calling it after the work is done make sense?" If no (because it's already done, or the correction cost is high), it's pre-action.

---

### Post-action agents
Called **after** the work is done, at session close. They don't interrupt the flow. They run whenever they have something in scope (`CLAUDE.md` § Session close procedure, "Scope"): no judgment about whether they "apply" or not.

**Pattern:**
1. Hook `detect_significant_event.js` accumulates signals in session state (`claude_session_${hash}.json`)
2. Hook `check_log.js` injects the signal summary into each message
3. At session close → Claudio shows the run plan (signals, and the agents that run) and asks one thing: run the long close now or next session
4. The agents run
5. State is cleared: `node "~/.claude/hooks/clear_session_state.js"`

**Current post-action agents:**
- **QA** → signal: any file edited in the session (process adapts its lens based on the type of work). It also runs per piece: when a piece is done, Claudio launches it in the background on a fixed snapshot of that piece (see "QA per piece" in `CLAUDE.md`)
- **UX Designer (critique/polish)** → signal: any UI file (.jsx, .tsx, .html, .css) edited
- **Deploy & Infra** → signal: build or deploy executed (auto-call, binary signal)

**How to know if an agent is post-action:**
Ask: "Does this agent verify something that was already done?" If yes → post-action.

---

### Why there are no file thresholds
Projects are heterogeneous: some have 40 React components, others are a single HTML file. A threshold of "3 files edited" fails for single-file projects. The correct rule is: **any edit activates the signal**, and the signal sets what the agent reviews. Only an empty scope keeps it from running.

---

## The cross-session accumulation mechanism

Session state (`claude_session_${hash}.json`) persists in the temp directory between sessions. It's not deleted automatically. It's only deleted when:
- The session close runs its agents
- The user explicitly asks to clear the state

The `## PENDING IMPACT ANALYSIS` section in the log also persists between sessions (it lives in the log). It's deleted manually after the Analyst runs.

**Sprint + review flow:**
- Sprint (multiple sessions): work fast, accumulate signals; a close left for later goes to PENDING
- Review moment: the next session runs the pending close first, with the full picture

---

## On-demand

Any agent can be called at any time, independent of the proactive system. The user can say "call QA", "analyze impact" directly. The proactive system is the safety net for when nobody asks.

---

## PRODUCT.md — project reference anchor

Every code project must have a `PRODUCT.md` in its root. It's the document that describes what the product *is* (not how it was built), and allows QA to do full reviews without depending on session context.

**Who creates it:**
- New project → Architect produces it as the **second deliverable of New project**, in the same session as the brief. The brief describes how to build the product; PRODUCT.md describes what the product will be. They're complementary documents with different audiences: brief → Claudio executes; PRODUCT.md → QA verifies.
- Existing project without it → Architect generates it by reverse engineering (Existing project documentation): reads code + log → produces draft → user validates

**Who updates it:** Claudio, when it detects a product change (new feature, modified flow, scope decision).

**When its absence is detected:** At session start in a code project. Claudio creates it with the Architect once per project, after finishing the requested task, and announces it.

**What it contains (minimum structure):**
- What the product is and who uses it
- Main flows (format: "When X → Y happens")
- Current technical decisions
- Out of scope

**How QA uses it:** in Full mode (on-demand), QA verifies the entire project against `PRODUCT.md`. In Session mode (normal close), QA doesn't need it — it only reviews what changed.

---

## Strategist → Architect — the framing layer before design

The Strategist is on-demand (with a proactive Claudio trigger on new projects) and runs **before** the Architect. It's neither pre-action nor post-action in the session-taxonomy sense: it's a discovery phase prior to design.

**Division of responsibilities:**
- **Strategist** → the *what* and the *why*. Problem, users, functionality alternatives with trade-offs, chosen direction, minimal scope. Forbidden to touch the technical (stack, data, files). Delivers `STRATEGY.md`.
- **Architect** → the *how*. Takes STRATEGY.md as input (if it exists) and produces the brief + PRODUCT.md.

**Why a separate agent and not a mode of the Architect:** the Architect jumps to a single technical solution by design (its flow proposes one option, doesn't explore). Mixing framing and design in the same agent drags the stack bias into the phase where there shouldn't be a stack yet. Separating them keeps the Strategist free of the technical.

**Not skipped by Claudio's judgment:** on a new project the Strategist runs before the Architect even when the what looks clear, because "it's already clear" is exactly the judgment the framing exists to test. It gains the most when the idea is fuzzy or there are several ways to approach it. The user can stop it with a "no".

---

## Discarded decisions

This section documents alternatives that were considered and why they weren't chosen. Prevents re-debating the same things in future sessions.

| Date | Alternative considered | Why it was discarded |
|---|---|---|
| 2026-06-15 | Automatic mid-session trigger: Claudio detects "I finished X" via natural language and fires QA without asking | Generates noise, false positives, interrupts the flow. Not standard practice in any tool in the ecosystem. Replaced by: explicit on-demand from user + QA full mode. Superseded on 2026-09-29 by QA per piece (see the decision history) |
| 2026-06-15 | Mid-session batched proposal (similar to close) when detecting many changes | Would require frequent user inputs — the constraint was exactly the opposite: one instruction → autonomous execution |

---

## UX Designer and /impeccable

The UX Designer has no design intelligence of its own. It's a trigger router: it decides WHEN and WHICH `/impeccable` command to use. The real capability lives in `/impeccable`.

**Prerequisite for any `/impeccable` command:**
Verify that `PRODUCT.md` exists in the project. If not → `/impeccable init` first.

---

## Pre-flight — enforcing an agent's own rules

A rule written at the top of an agent's `.md` competes, at delivery time, against everything the agent generated since. Restating it near the decision point puts it back in play. But **the form matters more than the repetition**, and there are two distinct mechanisms worth keeping apart:

- **Ask for evidence in the output** — a field that can't be filled without having done the work (paste the output of a command, name the file verified, list the status of every category). This is the strong mechanism: either there's evidence, or there's a visible hole. **Prefer it whenever the rule has an observable result.**
- **Re-read before delivering** — only useful when there's something to *recover*: the agent chose among several modes or loaded selective material, and needs to return to what it applied (QA with its four lenses; the auditors confirming every category has a status assigned). Over a short, always-visible list it recovers nothing.

**What doesn't work:** asking the agent to *confirm* it complied. That instruction is satisfied by writing that it complied — the same process that produced the work judges whether the work happened. An agent that skipped a step and didn't notice won't notice when asking itself either.

**How to apply it:** every agent whose `.md` defines rules or a checklist for its own output needs one of the two mechanisms — evidence in the output by default, re-reading if there are modes or selective loading to recover. Don't enumerate here which agents carry it: the list goes stale.

**Reasoned exception:** a fully procedural agent (like Deploy & Infra) doesn't need it. Its checklist *is* its process, not a rule about its output — the output already reports the result of each step.

**Origin:** detected while analyzing the external `task-observer` skill (rebelytics), which formalizes the "Pre-Flight Principle" as a cross-cutting practice. The evidence-vs-self-confirmation distinction came later, from applying the original formulation to an agent with no modes and getting a section with no effect.

---

## Decision tree for a new agent

```
1. Does the agent guide something that hasn't been done yet?
   Yes → PRE-ACTION
     → Does it need to accumulate items between actions?
       Yes → Add section to log, update check_log.js to detect it
       No → Run it when the intent is detected, and announce it in one line
   No → POST-ACTION
     → Is the activation signal binary (happened or not)?
       Yes → Auto-call (like Deploy & Infra)
       No → Run plan at session close

2. Does the current hook already detect the signal?
   Yes → Only add to CLAUDE.md and INDEX.md
   No → Add detection in detect_significant_event.js

3. Does it produce an artifact another agent consumes (STRATEGY.md, PRODUCT.md, a knowledge file)?
   Yes → Wire the CONSUMER, not just the producer: the .md of the agent that reads it must name
         it in its own flow, and the artifact goes into "System dependencies" in INDEX.md.
         The producer pins the exact path; the consumer references it.
   No → Continue
   Reason: Claudio knowing to pass the artifact isn't enough: agents run in isolated context,
   without CLAUDE.md. If the consumer doesn't name it, nothing catches the omission. This happened
   with the Strategist: it shipped with STRATEGY.md and the Architect never mentioned it.

4. Does it have its own specialized intelligence or does it delegate to a tool?
   Own → Create .md with the detailed process
   Delegates → .md is a routing table toward the tool (like ux-designer.md)
```

---

## Run plan format (at session close)

**PRODUCT.md pre-check (Claudio, before the run plan):** if any feature was added, modified, or discarded this session → update `PRODUCT.md` right now. No agent needed: Claudio edits it directly. It's a 1-2 minute edit.

Two parts: the detected signals as a text report, then the agents that run, each with what it will review; the only question is whether the long close runs now or next session. **The exact format lives in `CLAUDE.md` → "Session close procedure" and is not restated here.** It used to be, in three separate files, and all three were still showing a five-option menu months after the real one had grown to seven. A design doc describes the mechanism; the operative format has one home.

---

## Integration with Claude Code's native subagent system

Since 2026-06-13, agents are **CC native subagents**: each `.md` in `agents/` has YAML frontmatter that CC reads to assign name, model, tools, and memory. Agents must be in `~/.claude/agents/` to be visible across all projects — copy or create a symlink from your config folder. Files without a `name` frontmatter (INDEX.md, ARCHITECTURE.md) are ignored — they're not agents.

### Model per agent

| Agent | Model | Reason |
|---|---|---|
| architect | opus | High-impact strategic decision, once per project |
| production-auditor | opus | 9 categories with implicit states, high stakes, infrequent |
| qa | sonnet | Frequent, requires real capability (resilience lens) |
| impact-analyst | sonnet | Refined checklist, medium frequency |
| ux-designer | sonnet | Router with contextual judgment |
| deploy-infra | sonnet (effort `high`) | Procedural, follows a checklist; see the Haiku note below |

**No agent uses Haiku** (since 2026-09-30). Procedural agents used to run on it; they run on Sonnet with `effort: high` instead. In the test that settled it, a Haiku reviewer judging the same report twice didn't agree with itself, and it trimmed the quotes it was asked to keep, which is exactly what a checklist agent can't afford.

**Effort on Opus 5.5:** `high` as the ceiling for Opus agents (set `effort` in the agent's frontmatter), `medium` as the default for Claudio. At the same level Opus 5.5 thinks more than Opus 5, and Anthropic recommends keeping `xhigh` and `max` for cases where you measured a gain ("Prompting Claude Opus 5.5", § Calibrate effort). In the user `settings.json`, the general `effortLevel` does not apply to Opus 5.5: set it per model under `modelSettings`. The general value does still apply to Fable 5.1 and earlier models, so give those their own entry if the general one is lower than you want. *(Holds while `opus` resolves to Opus 5.5. Observed 2026-09-25.)*

Claudio (main agent) runs on Sonnet by default (configured in CC's UI, not in `settings.json`). Switch to Opus with `/model` for strategic sessions. Claudio's model does **not** migrate automatically with the system — it requires manual configuration in the UI.

### Persistent memory (project scope)

QA and Impact Analyst have `memory: project`. CC creates `.claude/agent-memory/<agent-name>/` **inside the project repo**, with a `MEMORY.md` that is injected into their system prompt at startup.

- **Why project scope and not user:** project-specific memory lives in the repo and migrates with `git clone`. `user` memory would live in `~/.claude/agent-memory/` (local, doesn't migrate).
- **Git Safety rule:** `.claude/agent-memory/` must be committed and NOT in `.gitignore`. Without commit + push, memory doesn't migrate to a new machine. Check the `.gitignore` of each repo where a memory-enabled agent is activated.
- **Activating memory forces Read/Write/Edit** on that agent. The QA and Analyst bodies clarify that Write/Edit are only for their memory folder, never for project code.

### Agent memory vs LEARNINGS vs Claudio memory

| Layer | Scope | Where it lives | Who curates it |
|---|---|---|---|
| Agent memory (`memory: project`) | One specific project | `.claude/agent-memory/<agent-name>/` in the repo | The agent itself |
| Agent LEARNINGS section | Generalizable to any project | The agent's `.md` in `<your-config-dir>` | Claudio at close |
| Claudio memory (`~/.claude/.../memory/`) | Global user preferences | Local machine | Claudio |

### Auto-dispatch and Claudio's timing control

CC can auto-delegate to a subagent when a task matches its `description`. This would conflict with Claudio's taxonomy (pre/post-action, run plan at close). Mitigation: **every `description` includes "do NOT auto-invoke proactively"** and describes invocation as manual by Claudio.

No auto-dispatch cases reported since implementation (2026-06-13). If in the future any agent auto-fires, harden its `description`. Note: subagents are loaded at session start — any change to `description` requires restarting CC.

---

## Design decision history

| Date | Decision | Why |
|---|---|---|
| 2026-06-08 | Pre/post-action taxonomy | The agent's timing is a fundamental property of the work, not an implementation detail |
| 2026-06-08 | No file thresholds | Heterogeneous projects (1 HTML vs 40 components) break them |
| 2026-06-08 | Batched proposal instead of separate questions | Reduces friction, allows answering everything at once |
| 2026-06-08 | Cross-session accumulation | Allows working in sprints and reviewing everything together |
| 2026-06-08 | UX Designer delegates to /impeccable | /impeccable has the capability; the agent has the criterion of when |
| 2026-06-08 | Post-action always proposes (no "applies/doesn't apply") | Claudio's judgment about significance has historically failed |
| 2026-06-13 | Agents as CC native subagents | Enables declarative model/tools/memory without custom invocation logic |
| 2026-06-13 | Model per agent (opus/sonnet/haiku) | Matches cost and capability to the task: Haiku for procedural, Opus for strategic. Since 2026-09-30 no agent uses Haiku (see "Model per agent") |
| 2026-06-13 | `memory: project` in QA and Analyst | Project-specific knowledge that grows between sessions and migrates with the repo |
| 2026-06-13 | Agents in `~/.claude/agents/` with symlink/copy from config | Single versioned source; agents are visible across all projects |
| 2026-06-15 | PRODUCT.md as project reference anchor | Established standard (Spec-Driven Development): QA can verify the full project without depending on session context. Architect (Existing project documentation) creates it retroactively for existing projects |
| 2026-09-29 | QA per piece, in the background, on a fixed snapshot (a commit, or a copy in the scratchpad where there's no git), one QA at a time | Supersedes the 2026-06-15 discarded trigger: it fires on a finished piece, not on natural language, and runs in the background without interrupting. Measured in the original system: 30 of the 31 errors caught in client material came from the one project where QA ran deliverable by deliverable, and 7 of 29 postponed close reviews never ran |
| 2026-10-12 | QA and the Analyst change only through an escape; findings go to their project memory; every issue carries a severity (CRITICAL is a rejection, MEDIUM is fixed in the session, LOW stays out of PENDING) | In the original system, a trap added per finding grew QA's checklist with no measurable effect, and of 21 defects that got through, only 2 were "QA had it in front and missed it": the rest came from what QA was handed and when it ran. Severity was added because a long list of observations hid the few that broke something |
| 2026-10-09 | Technical choices aren't asked: agents run on their signal and Claudio announces it in one line; the session close asks only "now or next session" | The user was being asked which agents to run, whether to analyze now or accumulate, whether to create a PRODUCT.md. Those are questions the person approving often can't evaluate, so the question became a formality that interrupted every block of work. Business, taste, priority and anything outward or irreversible are still asked |
| 2026-07-15 | Strategist as a separate agent, before the Architect | The Architect jumps to a single technical solution by design; a framing layer (what/why, functionality alternatives) free of stack bias was missing. Separating them keeps the Strategist non-technical |

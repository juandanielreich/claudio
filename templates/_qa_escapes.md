# QA escape register

Claudio copies this file to your config folder as `_qa_escapes.md` on the first escape, and adds one row per escape at session close (`CLAUDE.md`, "QA learns by escape").

An escape is a defect found in something that had already been called done: with a QA or Analyst approval, or without the review it should have had. A finding of QA is not an escape: it goes to QA's project memory.

## What each mechanism changes

| Mechanism | What it means | What changes |
|---|---|---|
| In front of it | The agent had the defect in its briefing and let it through | The agent's file (`agents/qa.md`, `agents/impact-analyst.md` or their traps): one line in, one line out, so the cap holds |
| Missing from the briefing | A source, a file outside the diff or a run the agent needed wasn't in its briefing | How Claudio writes the briefing (`CLAUDE.md` or the skill that launches it), not the agent |
| Wrong moment | The agent ran on an older version, or never ran | When Claudio launches it, not the agent |
| Environment | Something only the real environment shows (another machine, production data) | Nothing in the agents; note it in the project log |

**Cap:** decide a line count for `agents/qa.md` plus its traps, and another for the Analyst, the day you start this register (from your config folder: `cat agents/qa.md | wc -l`, plus any `agents/qa-traps/*.md` you add later). An "in front of it" escape that adds a line takes another out.

## Escapes

| Date | What failed | Where | Who approved it | Mechanism | Source |
|---|---|---|---|---|---|

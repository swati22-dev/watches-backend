---
name: feedback-claude-data-in-repo
description: All docs, decisions, artifacts, plans, memory and .md files go under watches-backend/.claude, following pim-be's layout
metadata:
  type: feedback
---

User (2026-12-11): use the `D:\Navgrahaa\Project\NewTech\pim-be\.claude` folder structure as the reference; every doc,
decision, artifact and md file is written inside `watches-backend/.claude/`, not in `docs/` or the home `~/.claude`.

**Why:** planning material sits next to the code, the same way as in pim-be.
**How to apply:** reference docs → `.claude/context/` (index in `context/README.md`, ADR log in `context/decisions.md`,
HTML pages in `context/artifacts/`, DDL in `context/db/`); memory → `.claude/memory/` (via `autoMemoryDirectory` in
`.claude/settings.local.json`, absolute path); plans → `.claude/plans/` (`plansDirectory` in `.claude/settings.json`);
agents → `.claude/agents/`; path-scoped rules → `.claude/rules/`. New kinds of Claude material also go under `.claude/`.
Related: [[watches-backend-phased-process]].

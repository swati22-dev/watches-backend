---
name: watches-backend-scope
description: Build scope set 2026-12-14 — schema + storefront API (S1–S7) only; admin API deferred until the user asks
metadata:
  type: project
---

On 2026-12-14 the user said: "for now focus only on schema design and storefront API. Admin API we will develop later on."

**Why:** PLP/PDP are the first deliverable; the 27 admin endpoints in api-design.md stay as the agreed design (ADR-015).
**How to apply:** In Phases 4–5 build only S1–S7 plus schema/migrations/seeds; data comes from `npm run seed:amatus`. Don't add admin endpoints unless the user asks. Phase 4 approved 2026-12-14 (user supplied .env: local Postgres on port 5433, db watches). Phase 5 storefront S1–S7 built and presented for approval 2026-12-14; next is Phase 6 review.

Related: [[watches-backend-phased-process]], [[watches-backend-tech-decisions]].

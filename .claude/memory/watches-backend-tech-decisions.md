---
name: watches-backend-tech-decisions
description: "Decided stack/conventions for watches-backend — NestJS + TypeORM + PostgreSQL, open endpoints, no deployment target yet"
metadata:
  node_type: memory
  type: project
  originSessionId: 93cb5b94-04af-452d-abfd-487fc486dd4e
  modified: 2026-12-11T11:15:03.201Z
---

Decided 2026-12-11: NestJS + TypeScript + PostgreSQL with **TypeORM** (user's choice over Prisma).
Primary keys are integer identity everywhere (user, 2026-12-14; matches pim-be), never uuid.
All API endpoints open for now (no auth, no API key). Deployment target ignored until a repo exists.

**Why:** MVP is catalogue only (PLP/PDP); auth, cart, payment come later.
**How to apply:** don't add auth guards; keep the admin/write endpoints easy to protect later. Don't plan CI/deploy yet.
Related: [[watches-backend-phased-process]], [[schema-artifact]].

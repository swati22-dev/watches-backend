---
name: watches-backend-phased-process
description: User wants the watches-backend built in 6 approved phases; schema must be shown as an HTML UML artifact before any migration
metadata:
  node_type: memory
  type: feedback
  originSessionId: 93cb5b94-04af-452d-abfd-487fc486dd4e
  modified: 2026-12-11T11:04:33.041Z
---

Work in phases, each approved before the next: 1 requirements, 2 DB schema + ER diagram, 3 API design,
4 project setup, 5 feature-by-feature implementation with tests, 6 review (security, edge cases, perf).
Every feature needs tests, migrations, short docs.

**Why:** user acts as approver; I act as senior engineer/architect.
**How to apply:** never start the next phase without explicit approval. In Phase 2, publish a detailed
UML database diagram as an HTML artifact and share the link before writing migrations.
Related: [[figma-screen-flow-doc]].

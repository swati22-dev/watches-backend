---
name: schema-artifact
description: User's baseline schema artifact plus my approved Phase 2 schema review artifact (8 tables, integer PKs) — links and status
metadata:
  type: reference
---

Baseline (user's): "Amatus product and variant schema" https://claude.ai/artifact/JtQws7TQxQW839RAHoYdCG
— products / variants / parts, jsonb-heavy, from Configuration_Matrix.xlsx.

Phase 2 schema (mine, shared by the user with named people): "Watches backend schema review"
https://claude.ai/artifact/CfZ7CSWPaNDRY3F37titZG (slug 5e769337-b14c-412a-80c9-b2b427684953).
Source: .claude/context/db/schema.sql (DDL), .claude/context/artifacts/schema-review.html (published page,
regenerate with artifacts/src/gen.mjs), .claude/context/db/validate-schema.mjs (PGlite test).
Status: approved 2026-12-14 with integer identity PKs (user's change). Migration src/database/migrations/1797230400000-CreateCatalog.ts is generated from schema.sql (Phase 4). Decisions: .claude/context/decisions.md ADR-005..010.
Phase 3 API review (mine, private): https://claude.ai/artifact/H62Ppn5sKQSdErkfTwswMT (slug 8245cbd3-480a-4a5e-a70c-516cf86c15aa),
spec .claude/context/api-design.md; schema amendment A1 product_facet_sets (ADR-014). Phase 3 approved 2026-12-14 (user said "start with phase 4").
Amendments section added 2026-12-15 (version 1797333385-b3a3): A1 product_facet_sets, A2 designs (ADR-019, awaiting Phase 5 approval). New tables go there as amendments; the approved diagram stays unchanged.
Related: [[figma-screen-flow-doc]], [[watches-backend-tech-decisions]].

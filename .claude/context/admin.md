# Admin API and screen (2026-12-15, ADR-018)

The screen has no JSON boxes: every field is an input, dropdown or checkbox, and the screen builds the JSON the API takes. The API still accepts JSON bodies, e.g. for scripts.

Spec: `api-design.md` §3. Open screen at **http://localhost:3000/admin** (same server as the API). No login: roles and permissions come later.

## Screen (`admin/`: index.html, app.css, app.js — plain JS, no build step)
| Page | What you can do |
|---|---|
| Products | Search and filter by status. Create a product (as draft) and edit it in sections: Basics (currency dropdown), Listing card (card specs as checkboxes), Details, Images (gallery lists), SEO, Engraving (fonts table; locations table with font checkboxes and a default-font dropdown). Publish / archive / delete; the error lists what is missing to publish |
| Product → Steps | Choose part types, labels, order, and "group options by" from a dropdown of that part type's attributes. Steps can be renamed and reordered, but not added once the product has builds |
| Product → Builds | List with SKU search and status filter. Add a build with one dropdown per step. **Generate builds**: tick options per step, preview every combination with a SKU from a template (`{dial}` → option code), untick what you don't want, create (all or nothing, max 500; failing rows are marked). Recalculate derived data |
| Build | Edit selection (dropdown per step), own price (empty = base price), status, default, featured + rank, card title, images front/side/back/thumbnail (or fill from the product's render pattern), source sheet/column |
| Parts & options | Parts by part type. A part page lists its options with build counts. Add, edit or delete options; attributes are rows of [attribute ▾] [value ▾], offering what other options use plus "New…". Options and parts in use cannot be deleted (make them inactive) |
| Part types | Add, rename, reorder, delete when unused |

Every save sends the `updatedAt` it read. If someone else saved in between, the screen shows "changed by someone else"; reload and redo.

## API code (`src/modules/catalog/admin/`)
| File | Role |
|---|---|
| `catalog-admin.controller.ts` | All 27 routes (`PartsAdminController`, `ProductsAdminController`) |
| `part-types.admin.service.ts`, `parts.admin.service.ts`, `products.admin.service.ts`, `variants.admin.service.ts` | Rules from §3, each write in one transaction |
| `selection.ts` | `{ partType: optionKey }` → option ids, with every problem reported |
| `admin.helpers.ts` | camelCase mapping, optimistic-lock update, in-use error, id pipe |
| `dto/` | Request validation incl. the jsonb shapes |

## Rules worth knowing
- **Codes and SKUs never change** (PATCH refuses them with 400); neither does a part's part type.
- **Selection:** a build needs one active option for every step; missing steps are 422 `INCOMPLETE_VARIANT`, anything else wrong is 422 `INVALID_SELECTION`.
- **Default and derived data:** `isDefault: true` moves the default. Every build write, and every base price change, refreshes from price, build count and filter sets. So does editing an option's attributes, for each product using it.
- **Bulk:** up to 500 builds, all or nothing. 422 `BULK_INVALID` lists `{ index, field, reason }` per problem: `SKU_EXISTS`, `COMBINATION_EXISTS`, `DUPLICATE_IN_BATCH`, `MISSING_STEP`, `UNKNOWN_OPTION`, `FEATURED_WITHOUT_RANK`, `TWO_DEFAULTS`, ….
- **Publishing** needs a step, an active build and an active default build. Delete is for draft or archived products only; their builds go with them.

## Tests
- `admin/catalog-admin.service.spec.ts`: every rule above on PGlite with the Amatus sample (no server).
- `test/admin.e2e-spec.ts`: over HTTP against `.env`. Serves `/admin`; builds a product from scratch (part types → parts → options → product → steps → bulk builds → publish → storefront); error mapping (409 stale/duplicate/in use, 400, 404, 422); price edit; archive + delete. It cleans up its own `-e2e` records.
- The screen: no automated test in the repo yet. On 2026-12-15 a jsdom script drove it against a local server: create product with engraving, steps with group-by, generate 2 builds, publish refused then allowed after setting a default, build media/source, option attribute dropdowns. It passed with no script errors. Not yet tried in a real browser.

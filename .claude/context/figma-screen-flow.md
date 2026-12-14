# Figma reference: Watch website screen flow

Source (live, has screenshots): https://claude.ai/artifact/799AGtz3wzg3nxE2HCKLGF
Snapshot taken: 2026-12-11 (doc dated 2026-12-10, author Jigar). Direct Figma access is not available;
this is the stand-in for the Figma file "Amatus watches (NC Copy)". Re-read the live doc if it may have changed.

## Journeys

| Journey | Figma flow | Ends with |
| --- | --- | --- |
| 1. Watch microsite: home, listing (PLP), product page (PDP) with configurator | Flow 1 | Book appointment / pre-order by phone |
| 2. Configurator on the main Austen & Blake site (desktop) | Desktop 1, Desktop 2 | Add to bag |
| 3. Same configurator on a phone | Mobile 1, Mobile 2 | Add to bag |

## Data-relevant details per screen

### Listing (PLP)
- Breadcrumb Home / Watches, **Filter & Sort**, result count ("15 results"), Trustpilot rating.
- Card: images with arrows, name (AMATUS AB376, AB465, AB792, AB638), Dial, Strap, Case, Movement,
  **From £1,800**, **Configure**, wishlist heart. Click → PDP.

### Product page / configurator (PDP)
- Breadcrumb Home / Watches / Amatus. Main image + side view + back view (glass back shows movement);
  **all three views change with the configuration**.
- Name, price, short description, share, wishlist.
- **Dial**: 5 colours (Black, Blue, Steel, White, Gold) × 2 index versions (Steel single, Gold single).
  Label example: "Blue dial steel single".
- **Case** (main site only): Steel polished, Steel matt, Gold polished, Gold matt. Label example "Yellow Gold Matt".
  Note: "the configuration matrix has 2 cases".
- **Bezel**: Steel, Fluted steel, Gold, Fluted gold. (Label example "Chamfered Steel".)
- **Strap / bracelet & clasp**: Black, Brown, Rivet gold, Rivet steel, Metal bar. Label example "Black Vegan Leather".
  Shown on a ghosted watch.
- **Engraving** (3 positions): Dial max 10 chars, Back max 16, Plaque max 20. Fonts: Font 1 / Font 2;
  journeys disagree on which position allows the font choice (microsite: back & plaque choose, dial Font 1;
  main site: dial chooses, back & plaque Font 1). Each field shows an image of where text goes.
- Total price (needs to be live; prototype shows static £1,800 / £1,750). Finance "from £19.47/month" (V12).
- Shipping: est. 2–3 working weeks (main site); config matrix says 4 weeks, 6 with engraving.
- Product info: Description, Technical specifications / Watch details, Warranty & aftercare,
  delivery/returns, FAQs (expandable), story tiles (Customisation & engraving, Craftsmanship, Materials, Movement).
- "You'll also love" carousel (related products).

### Other screens (out of backend MVP scope)
Home page, footer, search panel (suggestions + "Discover all watches"), account sign-in/create,
customisation story page, appointment panel (Manchester store, 33 King Street, hours), pre-order panel,
add to bag. No basket, checkout, order confirmation, saved designs or wishlist screens exist yet.

## Open inconsistencies flagged in the doc
- How to buy: appointment/pre-order (microsite) vs basket (main site).
- Case: none (microsite) vs four (main site) vs two (matrix).
- Engraving font rules differ.
- Price: £1,800 vs £1,750.
- Delivery time: 2–3 weeks vs 4/6 weeks.
- Listing says 15 results but shows 4 watches repeated.
- Choice-name label beside each step should always reflect the current choice.

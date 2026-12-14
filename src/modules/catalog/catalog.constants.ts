/**
 * Listing filters (api-design.md S1/S2, ADR-013/014): a filter is `<partType>.<attribute>`. Adding one here needs a
 * full rebuild of product_facet_sets (refreshAllDerived).
 */
export const FACET_FILTERS = [
  {
    key: 'dial.colour',
    partType: 'dial',
    attribute: 'colour',
    label: 'Dial colour',
  },
  { key: 'case.metal', partType: 'case', attribute: 'metal', label: 'Case' },
  {
    key: 'strap.material',
    partType: 'strap',
    attribute: 'material',
    label: 'Strap',
  },
] as const;

/** Shopper-facing labels for facet values; anything not listed is shown as "Off white" from "off-white". */
export const FACET_VALUE_LABELS: Readonly<Record<string, string>> = {
  'yg-pvd': 'Yellow gold PVD',
  'off-white': 'Off white',
};

export function facetValueLabel(value: string): string {
  return (
    FACET_VALUE_LABELS[value] ??
    value.charAt(0).toUpperCase() + value.slice(1).replace(/-/g, ' ')
  );
}

export type FacetKey = (typeof FACET_FILTERS)[number]['key'];

/** Letters, digits, space and . , & ' - (api-design.md S7) when a location sets no charset of its own. */
export const ENGRAVING_DEFAULT_CHARSET = "^[A-Za-z0-9 .,&'-]*$";

/** Readable messages for constraint violations; the error filter shows them instead of its generic text. */
export const CATALOG_CONSTRAINT_MESSAGES: Readonly<Record<string, string>> = {
  part_types_code_uq: 'A part type with this code already exists',
  parts_code_uq: 'A part with this code already exists',
  part_values_code_uq: 'This part already has an option with this code',
  products_code_uq: 'A product with this code already exists',
  products_slug_uq: 'A product with this slug already exists',
  variants_sku_uq: 'A build with this SKU already exists',
  variants_combination_uq:
    'This product already has a build with these options',
  variants_one_default_uq: 'A product can have only one default build',
  variants_featured_ck: 'A featured build needs a listing rank',
  variant_parts_pkey: 'A build can have only one option per step',
  variant_parts_value_fk:
    'The option does not exist for this part type, or builds still use it',
  variant_parts_step_fk:
    'The product does not offer this step, or builds still use it',
  products_lead_ck:
    'Engraved lead time must be at least the standard lead time',
};

/** Shapes stored in jsonb columns (schema-review page, "What sits inside the jsonb columns"). Validated by DTOs on write. */

export interface ProductSeo {
  metaTitle?: string;
  metaDescription?: string;
  canonicalUrl?: string;
  ogImage?: string | null;
  keywords?: string[];
}

export interface ProductSpecs {
  movement?: string | null;
  diameterMm?: number | null;
  waterResistance?: string | null;
  [key: string]: string | number | null | undefined;
}

export interface ProductDetails {
  shortDescription?: string | null;
  description?: string | null;
  specs?: ProductSpecs;
  markets?: string[];
  warranty?: string | null;
  delivery?: string | null;
}

export interface ProductMedia {
  plpCard?: string | null;
  gallery?: string[];
  lifestyle?: string[];
  /** e.g. /renders/amatus/{sku}/{view}.webp */
  renderPattern?: string;
}

export interface ProductPlp {
  badge?: string | null;
  /** labels shown on the card: a part type name (Dial, Strap, Case) or a details.specs key (Movement) */
  cardSpecs?: string[];
  showFromPrice?: boolean;
}

export interface EngravingFont {
  code: string;
  label: string;
}

export interface EngravingLocation {
  code: string;
  label: string;
  maxChars: number;
  fonts: string[];
  defaultFont: string;
  /** regex the text must match; default ENGRAVING_DEFAULT_CHARSET */
  charset?: string;
}

export interface Engraving {
  /** decimal string, e.g. "0.00" */
  surcharge: string;
  fonts: EngravingFont[];
  locations: EngravingLocation[];
}

export interface VariantMedia {
  front?: string;
  side?: string;
  back?: string;
  thumbnail?: string | null;
}

export interface MatrixSource {
  sheet: string;
  column: string;
}

/** part_values.attributes: colour, indexes, metal, finish, pattern, material, hardware_metal … */
export type ValueAttributes = Record<string, string>;

/** product_facet_sets.facets: "<partType>.<attribute>" → value */
export type FacetSet = Record<string, string>;

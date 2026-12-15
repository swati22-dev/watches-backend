import { QuoteRequestDto } from './quote-request.dto.js';
import { QuoteEngravingDto } from './storefront-responses.dto.js';

/** Body of POST /products/:slug/designs: the build and its engravings, checked with the S7 rules. */
export class CreateDesignDto extends QuoteRequestDto {}

/** A saved design (share link). Immutable once made. */
export class DesignDto {
  /** short public code, 8 characters from A–Z and 2–9 without O and I, e.g. 8F3K2QXA */
  code!: string;
  productSlug!: string;
  sku!: string;
  /** what was accepted: trimmed text, the location's default font filled in */
  engravings!: QuoteEngravingDto[];
  /** false once the build is no longer on sale (inactive); the link still opens but cannot be ordered as is */
  available!: boolean;
  createdAt!: string;
}

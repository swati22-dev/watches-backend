/**
 * Storefront response shapes (api-design.md §2). Classes so the Swagger plugin documents them; the service returns
 * plain objects of these types.
 */
export class MoneyDto {
  /** decimal string, e.g. "1800.00" */
  amount!: string;
  /** ISO 4217, e.g. GBP */
  currency!: string;
}

export class CardSpecDto {
  label!: string;
  value!: string | null;
}

export class ProductCardDto {
  slug!: string;
  code!: string;
  title!: string;
  fromPrice!: MoneyDto | null;
  showFromPrice!: boolean;
  variantCount!: number;
  badge!: string | null;
  cardImage!: string | null;
  cardSpecs!: CardSpecDto[];
  defaultSku!: string | null;
}

export class FilterValueDto {
  value!: string;
  label!: string;
  /** products with a build that has this value and matches the other filters */
  count!: number;
}

export class FilterDto {
  key!: string;
  label!: string;
  values!: FilterValueDto[];
}

export class PriceRangeDto {
  min!: MoneyDto | null;
  max!: MoneyDto | null;
}

export class ListingFiltersDto {
  filters!: FilterDto[];
  price!: PriceRangeDto;
}

export class FeaturedVariantDto {
  sku!: string;
  title!: string;
  productSlug!: string;
  price!: MoneyDto;
  image!: string | null;
  /** part type code → option display name */
  summary!: Record<string, string>;
}

export class OptionDto {
  /** "<partCode>.<valueCode>", e.g. apex-dial.blue-steel */
  key!: string;
  label!: string;
  displayName!: string;
  partName!: string;
  attributes!: Record<string, string>;
  swatchUrl!: string | null;
  sortOrder!: number;
}

export class StepDto {
  partType!: string;
  label!: string;
  groupBy!: string | null;
  sortOrder!: number;
  options!: OptionDto[];
}

export class VariantDto {
  sku!: string;
  /** part type code → option key */
  selection!: Record<string, string>;
  price!: MoneyDto;
  media!: Record<string, string | null>;
  leadTimeWeeks!: number;
}

export class VariantDetailDto extends VariantDto {
  productSlug!: string;
}

export class LeadTimesDto {
  standardWeeks!: number;
  engravedWeeks!: number;
}

export class EngravingRulesDto {
  surcharge!: MoneyDto;
  fonts!: { code: string; label: string }[];
  locations!: {
    code: string;
    label: string;
    maxChars: number;
    fonts: string[];
    defaultFont: string;
  }[];
}

export class ProductDetailDto {
  slug!: string;
  code!: string;
  title!: string;
  price!: MoneyDto;
  fromPrice!: MoneyDto | null;
  seo!: Record<string, unknown>;
  details!: Record<string, unknown>;
  media!: { gallery: string[]; lifestyle: string[] };
  leadTimes!: LeadTimesDto;
  steps!: StepDto[];
  /** null when the product offers no engraving */
  engraving!: EngravingRulesDto | null;
  defaultVariant!: VariantDto;
}

export class ConfiguratorStepDto {
  partType!: string;
  selected!: string | null;
  available!: string[];
}

export class ConfiguratorDto {
  steps!: ConfiguratorStepDto[];
  complete!: boolean;
  matchingBuilds!: number;
  variant!: VariantDto | null;
}

export class QuoteLineDto {
  label!: string;
  amount!: string;
}

export class QuoteEngravingDto {
  location!: string;
  font!: string;
  text!: string;
}

export class QuoteDto {
  sku!: string;
  lines!: QuoteLineDto[];
  total!: MoneyDto;
  leadTimeWeeks!: number;
  engravings!: QuoteEngravingDto[];
}

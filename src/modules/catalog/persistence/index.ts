export { PartType } from './part-type.entity.js';
export { Part } from './part.entity.js';
export { PartValue } from './part-value.entity.js';
export { Product, ProductStatus } from './product.entity.js';
export { ProductStep } from './product-step.entity.js';
export { Variant, VariantStatus, combinationKey } from './variant.entity.js';
export { VariantPart } from './variant-part.entity.js';
export { ProductFacetSet } from './product-facet-set.entity.js';

import { PartType } from './part-type.entity.js';
import { Part } from './part.entity.js';
import { PartValue } from './part-value.entity.js';
import { Product } from './product.entity.js';
import { ProductStep } from './product-step.entity.js';
import { Variant } from './variant.entity.js';
import { VariantPart } from './variant-part.entity.js';
import { ProductFacetSet } from './product-facet-set.entity.js';

export const CATALOG_ENTITIES = [
  PartType,
  Part,
  PartValue,
  Product,
  ProductStep,
  Variant,
  VariantPart,
  ProductFacetSet,
];

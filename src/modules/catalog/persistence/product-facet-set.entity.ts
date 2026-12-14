import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { FacetSet } from '../catalog.types.js';

/** Derived (ADR-014): one row per distinct mix of filter values among a product's active builds. Written only by refreshDerived(). */
@Entity({ name: 'product_facet_sets' })
export class ProductFacetSet {
  @PrimaryColumn({ type: 'integer' })
  productId: number;

  @PrimaryColumn({ type: 'jsonb' })
  facets: FacetSet;

  @Column({ type: 'integer' })
  buildCount: number;
}

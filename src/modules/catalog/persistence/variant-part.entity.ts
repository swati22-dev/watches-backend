import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { PartValue } from './part-value.entity.js';
import { Variant } from './variant.entity.js';

/**
 * One option per configurator step per build. The migration adds three composite FKs (to variants, product_steps and
 * part_values) that TypeORM can't express; the relations here are for reading only.
 */
@Entity({ name: 'variant_parts' })
export class VariantPart {
  @PrimaryColumn({ type: 'integer' })
  variantId: number;

  @PrimaryColumn({ type: 'integer' })
  partTypeId: number;

  @Column({ type: 'integer' })
  productId: number;

  @Column({ type: 'integer' })
  partValueId: number;

  @ManyToOne(() => Variant, (v) => v.parts, {
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'variant_id' })
  variant?: Relation<Variant>;

  @ManyToOne(() => PartValue, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'part_value_id' })
  partValue?: Relation<PartValue>;
}

import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { PartType } from './part-type.entity.js';
import { Product } from './product.entity.js';

/** Which part types a product's configurator offers, in which order. */
@Entity({ name: 'product_steps' })
export class ProductStep {
  @PrimaryColumn({ type: 'integer' })
  productId: number;

  @PrimaryColumn({ type: 'integer' })
  partTypeId: number;

  @ManyToOne(() => Product, (p) => p.steps, {
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @ManyToOne(() => PartType, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'part_type_id' })
  partType?: Relation<PartType>;

  @Column({ type: 'text' })
  label: string;

  /** attribute key the PDP groups options by first, e.g. colour */
  @Column({ type: 'text', nullable: true })
  groupBy: string | null;

  @Column({ type: 'smallint' })
  sortOrder: number;
}

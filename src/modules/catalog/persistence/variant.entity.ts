import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import type { MatrixSource, VariantMedia } from '../catalog.types.js';
import { Product } from './product.entity.js';
import { VariantPart } from './variant-part.entity.js';

export enum VariantStatus {
  Active = 'active',
  Inactive = 'inactive',
}

/** One valid build from the configuration matrix. */
@Entity({ name: 'variants' })
export class Variant {
  @PrimaryGeneratedColumn('identity', { generatedIdentity: 'ALWAYS' })
  id: number;

  @Column({ type: 'integer' })
  productId: number;

  @ManyToOne(() => Product, (p) => p.variants, {
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @Column({ type: 'text' })
  sku: string;

  /** sorted "partTypeId:partValueId" pairs joined by "|" (combinationKey()) */
  @Column({ type: 'text' })
  combinationKey: string;

  @Column({
    type: 'enum',
    enum: VariantStatus,
    enumName: 'variant_status',
    default: VariantStatus.Active,
  })
  status: VariantStatus;

  /** null: the product's base price */
  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
  price: string | null;

  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ type: 'integer', nullable: true })
  plpRank: number | null;

  @Column({ type: 'text', nullable: true })
  cardTitle: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  media: VariantMedia;

  @Column({ type: 'jsonb', nullable: true })
  source: MatrixSource | null;

  @OneToMany(() => VariantPart, (vp) => vp.variant)
  parts?: Relation<VariantPart[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

/** The variant's combination_key: one "partTypeId:partValueId" per step, sorted by part type id, joined by "|". */
export function combinationKey(
  picks: ReadonlyArray<{ partTypeId: number; partValueId: number }>,
): string {
  return [...picks]
    .sort((a, b) => a.partTypeId - b.partTypeId)
    .map((p) => `${p.partTypeId}:${p.partValueId}`)
    .join('|');
}

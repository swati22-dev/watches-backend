import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import type {
  Engraving,
  ProductDetails,
  ProductMedia,
  ProductPlp,
  ProductSeo,
} from '../catalog.types.js';
import { ProductStep } from './product-step.entity.js';
import { Variant } from './variant.entity.js';

export enum ProductStatus {
  Draft = 'draft',
  Active = 'active',
  Archived = 'archived',
}

@Entity({ name: 'products' })
export class Product {
  @PrimaryGeneratedColumn('identity', { generatedIdentity: 'ALWAYS' })
  id: number;

  @Column({ type: 'text' })
  code: string;

  @Column({ type: 'text' })
  slug: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text' })
  title: string;

  @Column({
    type: 'enum',
    enum: ProductStatus,
    enumName: 'product_status',
    default: ProductStatus.Draft,
  })
  status: ProductStatus;

  /** numeric(10,2) comes back from pg as a string; keep it a string (money is never a float) */
  @Column({ type: 'numeric', precision: 10, scale: 2 })
  basePrice: string;

  @Column({ type: 'char', length: 3, default: 'GBP' })
  currency: string;

  /** derived: lowest active build price (ADR-008) */
  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
  fromPrice: string | null;

  /** derived: active builds (ADR-008) */
  @Column({ type: 'integer', default: 0 })
  variantCount: number;

  @Column({ type: 'integer', default: 0 })
  plpSortRank: number;

  @Column({ type: 'smallint', default: 4 })
  leadTimeWeeks: number;

  @Column({ type: 'smallint', default: 6 })
  engravedLeadTimeWeeks: number;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  seo: ProductSeo;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  details: ProductDetails;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  media: ProductMedia;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  plp: ProductPlp;

  /** null: the product offers no engraving */
  @Column({ type: 'jsonb', nullable: true })
  engraving: Engraving | null;

  @Column({ type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @OneToMany(() => ProductStep, (s) => s.product)
  steps?: Relation<ProductStep[]>;

  @OneToMany(() => Variant, (v) => v.product)
  variants?: Relation<Variant[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

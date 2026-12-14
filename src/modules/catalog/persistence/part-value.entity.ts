import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import type { ValueAttributes } from '../catalog.types.js';
import { Part } from './part.entity.js';

/** One selectable option of a part family. Its option key on the storefront is `<part.code>.<code>`. */
@Entity({ name: 'part_values' })
export class PartValue {
  @PrimaryGeneratedColumn('identity', { generatedIdentity: 'ALWAYS' })
  id: number;

  @Column({ type: 'integer' })
  partId: number;

  @ManyToOne(() => Part, (p) => p.values, {
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'part_id' })
  part?: Relation<Part>;

  /** copied from the part; pinned by the composite FK (part_id, part_type_id) → parts */
  @Column({ type: 'integer' })
  partTypeId: number;

  @Column({ type: 'text' })
  code: string;

  @Column({ type: 'text' })
  label: string;

  @Column({ type: 'text' })
  displayName: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  attributes: ValueAttributes;

  @Column({ type: 'text', nullable: true })
  swatchUrl: string | null;

  @Column({ type: 'smallint', default: 0 })
  sortOrder: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

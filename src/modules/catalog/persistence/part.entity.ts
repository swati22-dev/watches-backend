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
import { PartType } from './part-type.entity.js';
import { PartValue } from './part-value.entity.js';

/** A part family from the configuration matrix (Apex Dial, Fluted Bezel …), shared by all products. */
@Entity({ name: 'parts' })
export class Part {
  @PrimaryGeneratedColumn('identity', { generatedIdentity: 'ALWAYS' })
  id: number;

  @Column({ type: 'integer' })
  partTypeId: number;

  @ManyToOne(() => PartType, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'part_type_id' })
  partType?: Relation<PartType>;

  @Column({ type: 'text' })
  code: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'smallint', default: 0 })
  sortOrder: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @OneToMany(() => PartValue, (v) => v.part)
  values?: Relation<PartValue[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

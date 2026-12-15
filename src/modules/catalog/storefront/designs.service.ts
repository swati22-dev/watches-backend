import { randomInt } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  AppException,
  NotFoundException,
} from '../../../common/errors/app.exception.js';
import { ErrorCode } from '../../../common/errors/error-codes.js';
import { SqlDb } from '../../../database/sql-db.js';
import type { Engraving } from '../catalog.types.js';
import type { CreateDesignDto, DesignDto } from './dto/design.dto.js';
import { checkEngravings } from './engraving.js';
import { InvalidSelectionException } from './storefront.service.js';

/** No 0/O or 1/I, so a code read aloud or copied by hand is unambiguous. */
export const DESIGN_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const DESIGN_CODE = /^[A-HJ-NP-Z2-9]{8}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Same as the storefront's VISIBLE: a design of a product that is no longer shown is a dead link. */
const VISIBLE = `p.status = 'active' AND p.variant_count > 0`;

interface DesignRow {
  code: string;
  product_slug: string;
  sku: string;
  engravings: DesignDto['engravings'];
  available: boolean;
  created_at: Date | string;
}

export function newDesignCode(): string {
  let code = '';
  for (let i = 0; i < 8; i++)
    code += DESIGN_CODE_CHARS[randomInt(DESIGN_CODE_CHARS.length)];
  return code;
}

/** Saved designs: the storefront's share links (ADR-019). */
@Injectable()
export class DesignsService {
  constructor(private readonly db: SqlDb) {}

  async create(slug: string, body: CreateDesignDto): Promise<DesignDto> {
    const [p] = SLUG.test(slug)
      ? await this.db.query<{
          id: number;
          slug: string;
          title: string;
          engraving: Engraving | null;
        }>(
          `SELECT p.id, p.slug, p.title, p.engraving FROM products p WHERE p.slug = $1 AND ${VISIBLE}`,
          [slug],
        )
      : [];
    if (!p) throw new NotFoundException('Product', slug);

    const [b] = await this.db.query<{
      id: number;
      product_id: number;
      sku: string;
    }>(
      `SELECT id, product_id, sku FROM variants WHERE sku = $1 AND status = 'active'`,
      [body.sku],
    );
    if (!b) throw new NotFoundException('Build', body.sku);
    if (b.product_id !== p.id)
      throw new InvalidSelectionException([
        { field: 'sku', message: `${body.sku} is not a build of ${p.title}` },
      ]);

    const { accepted, problems } = checkEngravings(
      p.engraving,
      body.engravings ?? [],
    );
    if (problems.length)
      throw new AppException(
        ErrorCode.ENGRAVING_INVALID,
        'The engraving cannot be made as asked',
        HttpStatus.UNPROCESSABLE_ENTITY,
        problems,
      );

    // 32^8 ≈ 10^12 codes: a clash is very unlikely, and retried if it happens.
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newDesignCode();
      const [row] = await this.db.query<{ created_at: Date | string }>(
        `INSERT INTO designs (code, variant_id, engravings) VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (code) DO NOTHING RETURNING created_at`,
        [code, b.id, JSON.stringify(accepted)],
      );
      if (row)
        return {
          code,
          productSlug: p.slug,
          sku: b.sku,
          engravings: accepted,
          available: true,
          createdAt: new Date(row.created_at).toISOString(),
        };
    }
    throw new AppException(
      ErrorCode.SERVICE_UNAVAILABLE,
      'A share link could not be made just now',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  async get(code: string): Promise<DesignDto> {
    const [d] = DESIGN_CODE.test(code)
      ? await this.db.query<DesignRow>(
          `SELECT d.code, p.slug AS product_slug, v.sku, d.engravings, d.created_at, v.status = 'active' AS available
             FROM designs d
             JOIN variants v ON v.id = d.variant_id
             JOIN products p ON p.id = v.product_id
            WHERE d.code = $1 AND ${VISIBLE}`,
          [code],
        )
      : [];
    if (!d) throw new NotFoundException('Design', code);
    return {
      code: d.code,
      productSlug: d.product_slug,
      sku: d.sku,
      engravings: d.engravings,
      available: d.available,
      createdAt: new Date(d.created_at).toISOString(),
    };
  }
}

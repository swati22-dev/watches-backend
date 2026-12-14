import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type {
  Engraving,
  ProductDetails,
  ProductMedia,
  ProductPlp,
  ProductSeo,
  ValueAttributes,
  VariantMedia,
} from '../catalog.types.js';
import type {
  FacetFilter,
  ListingQuery,
  ListingSort,
} from './listing-query.js';

export interface ProductRow {
  id: number;
  slug: string;
  code: string;
  title: string;
  base_price: string;
  from_price: string | null;
  currency: string;
  variant_count: number;
  lead_time_weeks: number;
  engraved_lead_time_weeks: number;
  seo: ProductSeo;
  details: ProductDetails;
  media: ProductMedia;
  plp: ProductPlp;
  engraving: Engraving | null;
}

export interface StepRow {
  part_type: string;
  part_type_name: string;
  label: string;
  group_by: string | null;
  sort_order: number;
}

export interface OptionRow {
  part_type: string;
  key: string;
  label: string;
  display_name: string;
  part_name: string;
  attributes: ValueAttributes;
  swatch_url: string | null;
  sort_order: number;
}

export interface BuildRow {
  id: number;
  product_id: number;
  sku: string;
  is_default: boolean;
  price: string;
  currency: string;
  media: VariantMedia;
  /** part type code → option key, in step order */
  selection: Record<string, string>;
}

export interface BuildPartRow {
  variant_id: number;
  part_type: string;
  part_type_name: string;
  display_name: string;
}

/** Visible on the storefront: active and with at least one active build (a product without one cannot be bought). */
const VISIBLE = `p.status = 'active' AND p.variant_count > 0`;

const ORDER: Record<ListingSort, string> = {
  rank: 'p.plp_sort_rank, p.id',
  price_asc: 'p.from_price, p.plp_sort_rank, p.id',
  price_desc: 'p.from_price DESC, p.plp_sort_rank, p.id',
  newest: 'p.published_at DESC NULLS LAST, p.id DESC',
};

const BUILD_SELECT = `
  SELECT v.id, v.product_id, v.sku, v.is_default, coalesce(v.price, p.base_price) AS price, p.currency, v.media,
         json_object_agg(pt.code, pa.code || '.' || pv.code ORDER BY ps.sort_order) AS selection
    FROM variants v
    JOIN products p       ON p.id = v.product_id
    JOIN variant_parts vp ON vp.variant_id = v.id
    JOIN product_steps ps ON ps.product_id = vp.product_id AND ps.part_type_id = vp.part_type_id
    JOIN part_types pt    ON pt.id = vp.part_type_id
    JOIN part_values pv   ON pv.id = vp.part_value_id
    JOIN parts pa         ON pa.id = pv.part_id`;

/** Builds a WHERE fragment step by step, numbering the $n parameters. */
class Sql {
  readonly params: unknown[] = [];
  readonly where: string[] = [];
  param(value: unknown): string {
    this.params.push(value);
    return `$${this.params.length}`;
  }
  /** One facet set row (= one group of real builds) must satisfy every filter (ADR-013, ADR-014). */
  facets(filters: readonly FacetFilter[], alias = 'fs'): string[] {
    return filters.map(
      (f) =>
        `${alias}.facets ->> ${this.param(f.key)} = ANY(${this.param(f.values)}::text[])`,
    );
  }
  prices(q: Pick<ListingQuery, 'minPrice' | 'maxPrice'>): void {
    if (q.minPrice)
      this.where.push(`p.from_price >= ${this.param(q.minPrice)}::numeric`);
    if (q.maxPrice)
      this.where.push(`p.from_price <= ${this.param(q.maxPrice)}::numeric`);
  }
  get clause(): string {
    return this.where.length ? ` AND ${this.where.join(' AND ')}` : '';
  }
}

/** Read-only SQL for the storefront (S1–S7). Plain SQL: these are reporting-style joins the ORM would only obscure. */
@Injectable()
export class StorefrontRepository {
  constructor(private readonly db: DataSource) {}

  private run<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.db.query(sql, params);
  }

  async listProducts(
    q: ListingQuery,
  ): Promise<{ rows: ProductRow[]; total: number }> {
    const sql = new Sql();
    sql.prices(q);
    if (q.filters.length)
      sql.where.push(
        `EXISTS (SELECT 1 FROM product_facet_sets fs WHERE fs.product_id = p.id AND ${sql.facets(q.filters).join(' AND ')})`,
      );
    const from = `FROM products p WHERE ${VISIBLE}${sql.clause}`;
    const limit = sql.param(q.pageSize);
    const offset = sql.param((q.page - 1) * q.pageSize);
    const [rows, count] = await Promise.all([
      this.run<ProductRow>(
        `SELECT p.* ${from} ORDER BY ${ORDER[q.sort]} LIMIT ${limit} OFFSET ${offset}`,
        sql.params,
      ),
      this.run<{ total: number }>(
        `SELECT count(*)::int AS total ${from}`,
        sql.params.slice(0, -2),
      ),
    ]);
    return { rows, total: count[0].total };
  }

  /** Products per value of one filter, applying the price range and every OTHER filter (standard faceting). */
  async facetCounts(
    key: string,
    others: readonly FacetFilter[],
    q: Pick<ListingQuery, 'minPrice' | 'maxPrice'>,
  ): Promise<{ value: string; count: number }[]> {
    const sql = new Sql();
    const k = sql.param(key);
    sql.prices(q);
    sql.where.push(`fs.facets ? ${k}`, ...sql.facets(others));
    return this.run(
      `SELECT fs.facets ->> ${k} AS value, count(DISTINCT fs.product_id)::int AS count
         FROM product_facet_sets fs JOIN products p ON p.id = fs.product_id
        WHERE ${VISIBLE}${sql.clause}
        GROUP BY 1 ORDER BY 1`,
      sql.params,
    );
  }

  /** Price range of the products the attribute filters match (the price filters themselves are left out). */
  async priceRange(filters: readonly FacetFilter[]): Promise<{
    min: string | null;
    max: string | null;
    currency: string | null;
  }> {
    const sql = new Sql();
    if (filters.length)
      sql.where.push(
        `EXISTS (SELECT 1 FROM product_facet_sets fs WHERE fs.product_id = p.id AND ${sql.facets(filters).join(' AND ')})`,
      );
    const rows = await this.run<{
      min: string | null;
      max: string | null;
      currency: string | null;
    }>(
      `SELECT min(p.from_price) AS min, max(p.from_price) AS max, min(p.currency) AS currency FROM products p WHERE ${VISIBLE}${sql.clause}`,
      sql.params,
    );
    return rows[0];
  }

  async findProduct(slug: string): Promise<ProductRow | undefined> {
    const rows = await this.run<ProductRow>(
      `SELECT p.* FROM products p WHERE p.slug = $1 AND ${VISIBLE}`,
      [slug],
    );
    return rows[0];
  }

  async findSteps(productId: number): Promise<StepRow[]> {
    return this.run(
      `SELECT pt.code AS part_type, pt.name AS part_type_name, ps.label, ps.group_by, ps.sort_order
         FROM product_steps ps JOIN part_types pt ON pt.id = ps.part_type_id
        WHERE ps.product_id = $1 ORDER BY ps.sort_order`,
      [productId],
    );
  }

  /** Options used by the product's active builds, per step, in display order. */
  async findOptions(productId: number): Promise<OptionRow[]> {
    return this.run(
      `SELECT DISTINCT pt.code AS part_type, pa.code || '.' || pv.code AS key, pv.label, pv.display_name, pa.name AS part_name,
              pv.attributes, pv.swatch_url, pv.sort_order, pa.sort_order AS part_sort
         FROM variant_parts vp
         JOIN variants v     ON v.id = vp.variant_id AND v.status = 'active'
         JOIN part_types pt  ON pt.id = vp.part_type_id
         JOIN part_values pv ON pv.id = vp.part_value_id
         JOIN parts pa       ON pa.id = pv.part_id
        WHERE vp.product_id = $1
        ORDER BY part_sort, pv.sort_order, key`,
      [productId],
    );
  }

  /** Every active build of a product with its selection (≈90 rows; the configurator works on all of them). */
  async findBuilds(productId: number): Promise<BuildRow[]> {
    return this.run(
      `${BUILD_SELECT} WHERE v.product_id = $1 AND v.status = 'active' GROUP BY v.id, p.id ORDER BY v.sku`,
      [productId],
    );
  }

  async findBuildBySku(
    sku: string,
  ): Promise<
    (BuildRow & { slug: string; lead_time_weeks: number }) | undefined
  > {
    const rows = await this.run<
      BuildRow & { slug: string; lead_time_weeks: number }
    >(
      `${BUILD_SELECT.replace('SELECT v.id,', 'SELECT p.slug, p.lead_time_weeks, v.id,')}
        WHERE v.sku = $1 AND v.status = 'active' AND ${VISIBLE} GROUP BY v.id, p.id`,
      [sku],
    );
    return rows[0];
  }

  /** The build a card shows per product: the default if active, else the cheapest active build. */
  async findShowcaseBuilds(productIds: number[]): Promise<BuildRow[]> {
    if (!productIds.length) return [];
    return this.run(
      `SELECT DISTINCT ON (b.product_id) b.* FROM (${BUILD_SELECT}
          WHERE v.product_id = ANY($1::int[]) AND v.status = 'active' GROUP BY v.id, p.id) b
        ORDER BY b.product_id, b.is_default DESC, b.price, b.sku`,
      [productIds],
    );
  }

  async findFeatured(
    limit: number,
  ): Promise<
    (BuildRow & { slug: string; title: string; card_title: string | null })[]
  > {
    return this.run(
      `${BUILD_SELECT.replace('SELECT v.id,', 'SELECT p.slug, p.title, v.card_title, v.plp_rank, v.id,')}
        WHERE v.is_featured AND v.status = 'active' AND ${VISIBLE}
        GROUP BY v.id, p.id ORDER BY v.plp_rank, v.id LIMIT $1`,
      [limit],
    );
  }

  /** Part type name and option display name per build, for card specs and summaries. */
  async findBuildParts(variantIds: number[]): Promise<BuildPartRow[]> {
    if (!variantIds.length) return [];
    return this.run(
      `SELECT vp.variant_id, pt.code AS part_type, pt.name AS part_type_name, pv.display_name
         FROM variant_parts vp
         JOIN part_types pt  ON pt.id = vp.part_type_id
         JOIN part_values pv ON pv.id = vp.part_value_id
        WHERE vp.variant_id = ANY($1::int[])
        ORDER BY vp.variant_id, pt.sort_order`,
      [variantIds],
    );
  }
}

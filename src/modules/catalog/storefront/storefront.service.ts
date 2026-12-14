import { HttpStatus, Injectable } from '@nestjs/common';
import {
  AppException,
  NotFoundException,
} from '../../../common/errors/app.exception.js';
import { ErrorCode } from '../../../common/errors/error-codes.js';
import { PaginatedResult } from '../../../common/http/pagination.js';
import { FACET_FILTERS, facetValueLabel } from '../catalog.constants.js';
import { configure } from './configurator.js';
import type { QuoteRequestDto } from './dto/quote-request.dto.js';
import type {
  CardSpecDto,
  ConfiguratorDto,
  FeaturedVariantDto,
  ListingFiltersDto,
  ProductCardDto,
  ProductDetailDto,
  QuoteDto,
  VariantDetailDto,
  VariantDto,
} from './dto/storefront-responses.dto.js';
import { checkEngravings } from './engraving.js';
import type { ListingQuery } from './listing-query.js';
import { addAmounts, amount, money } from './money.js';
import {
  type BuildPartRow,
  type BuildRow,
  type ProductRow,
  StorefrontRepository,
} from './storefront.repository.js';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SKU = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

export class InvalidSelectionException extends AppException {
  constructor(details: { field: string; message: string }[]) {
    super(
      ErrorCode.INVALID_SELECTION,
      'The selection does not fit this product',
      HttpStatus.UNPROCESSABLE_ENTITY,
      details,
    );
  }
}

/** Storefront reads S1–S7 (api-design.md §2). Only active products with active builds are visible; anything else is 404. */
@Injectable()
export class StorefrontService {
  constructor(private readonly repo: StorefrontRepository) {}

  /** S1 */
  async listProducts(
    q: ListingQuery,
  ): Promise<PaginatedResult<ProductCardDto>> {
    const { rows, total } = await this.repo.listProducts(q);
    const showcase = await this.repo.findShowcaseBuilds(rows.map((p) => p.id));
    const parts = groupParts(
      await this.repo.findBuildParts(showcase.map((b) => b.id)),
    );
    const byProduct = new Map(showcase.map((b) => [b.product_id, b]));
    const cards = rows.map((p): ProductCardDto => {
      const build = byProduct.get(p.id);
      return {
        slug: p.slug,
        code: p.code,
        title: p.title,
        fromPrice:
          p.from_price === null ? null : money(p.from_price, p.currency),
        showFromPrice: p.plp.showFromPrice ?? true,
        variantCount: p.variant_count,
        badge: p.plp.badge ?? null,
        cardImage: p.media.plpCard ?? build?.media.front ?? null,
        cardSpecs: cardSpecs(p, build ? (parts.get(build.id) ?? []) : []),
        defaultSku: build?.sku ?? null,
      };
    });
    return new PaginatedResult(cards, total, q);
  }

  /** S2: per filter, counts apply the price range and every other filter. Selected values stay listed even at 0. */
  async listFilters(q: ListingQuery): Promise<ListingFiltersDto> {
    const [counts, range] = await Promise.all([
      Promise.all(
        FACET_FILTERS.map((f) =>
          this.repo.facetCounts(
            f.key,
            q.filters.filter((o) => o.key !== f.key),
            q,
          ),
        ),
      ),
      this.repo.priceRange(q.filters),
    ]);
    return {
      filters: FACET_FILTERS.map((f, i) => {
        const found = new Map(counts[i].map((c) => [c.value, c.count]));
        for (const v of q.filters.find((o) => o.key === f.key)?.values ?? [])
          if (!found.has(v)) found.set(v, 0);
        return {
          key: f.key,
          label: f.label,
          values: Array.from(found)
            .map(([value, count]) => ({
              value,
              label: facetValueLabel(value),
              count,
            }))
            .sort((a, b) => a.label.localeCompare(b.label)),
        };
      }),
      price: {
        min: range.min === null ? null : money(range.min, range.currency!),
        max: range.max === null ? null : money(range.max, range.currency!),
      },
    };
  }

  /** S3 */
  async listFeatured(limit: number): Promise<FeaturedVariantDto[]> {
    const builds = await this.repo.findFeatured(limit);
    const parts = groupParts(
      await this.repo.findBuildParts(builds.map((b) => b.id)),
    );
    return builds.map((b) => ({
      sku: b.sku,
      title: b.card_title ?? `${b.title} ${b.sku}`,
      productSlug: b.slug,
      price: money(b.price, b.currency),
      image: b.media.front ?? null,
      summary: Object.fromEntries(
        (parts.get(b.id) ?? []).map((p) => [p.part_type, p.display_name]),
      ),
    }));
  }

  /** S4 */
  async getProduct(slug: string): Promise<ProductDetailDto> {
    const p = await this.product(slug);
    const [steps, options, builds] = await Promise.all([
      this.repo.findSteps(p.id),
      this.repo.findOptions(p.id),
      this.repo.findBuilds(p.id),
    ]);
    const showcase =
      builds.find((b) => b.is_default) ??
      [...builds].sort((a, b) => Number(a.price) - Number(b.price))[0];
    return {
      slug: p.slug,
      code: p.code,
      title: p.title,
      price: money(p.base_price, p.currency),
      fromPrice: p.from_price === null ? null : money(p.from_price, p.currency),
      seo: { ...p.seo },
      details: { ...p.details },
      media: {
        gallery: p.media.gallery ?? [],
        lifestyle: p.media.lifestyle ?? [],
      },
      leadTimes: {
        standardWeeks: p.lead_time_weeks,
        engravedWeeks: p.engraved_lead_time_weeks,
      },
      steps: steps.map((s) => ({
        partType: s.part_type,
        label: s.label,
        groupBy: s.group_by,
        sortOrder: s.sort_order,
        options: options
          .filter((o) => o.part_type === s.part_type)
          .map((o) => ({
            key: o.key,
            label: o.label,
            displayName: o.display_name,
            partName: o.part_name,
            attributes: o.attributes,
            swatchUrl: o.swatch_url,
            sortOrder: o.sort_order,
          })),
      })),
      engraving: p.engraving && {
        surcharge: money(p.engraving.surcharge, p.currency),
        fonts: p.engraving.fonts,
        locations: p.engraving.locations.map(
          ({ code, label, maxChars, fonts, defaultFont }) => ({
            code,
            label,
            maxChars,
            fonts,
            defaultFont,
          }),
        ),
      },
      defaultVariant: variant(showcase, p.lead_time_weeks),
    };
  }

  /** S5: `picks` is the raw query, one parameter per step (`?dial=apex-dial.blue-steel`). */
  async configure(
    slug: string,
    picks: Record<string, unknown>,
  ): Promise<ConfiguratorDto> {
    const p = await this.product(slug);
    const [steps, options, builds] = await Promise.all([
      this.repo.findSteps(p.id),
      this.repo.findOptions(p.id),
      this.repo.findBuilds(p.id),
    ]);
    const optionOrder = new Map(
      steps.map((s) => [
        s.part_type,
        options.filter((o) => o.part_type === s.part_type).map((o) => o.key),
      ]),
    );

    const problems: { field: string; message: string }[] = [];
    const valid: Record<string, string> = {};
    for (const [step, key] of Object.entries(picks)) {
      if (!optionOrder.has(step))
        problems.push({
          field: step,
          message: `${p.title} has no ${step} step; steps are ${steps.map((s) => s.part_type).join(', ')}`,
        });
      else if (typeof key !== 'string')
        problems.push({ field: step, message: `${step} must be given once` });
      else if (key === '') continue;
      else if (!optionOrder.get(step)!.includes(key))
        problems.push({
          field: step,
          message: `${key} is not a ${step} option of ${p.title}`,
        });
      else valid[step] = key;
    }
    if (problems.length) throw new InvalidSelectionException(problems);

    const state = configure(
      steps.map((s) => s.part_type),
      optionOrder,
      builds,
      valid,
    );
    return {
      steps: state.steps,
      complete: state.complete,
      matchingBuilds: state.matching.length,
      variant: state.variant && variant(state.variant, p.lead_time_weeks),
    };
  }

  /** S6 */
  async getVariant(sku: string): Promise<VariantDetailDto> {
    const b = SKU.test(sku) ? await this.repo.findBuildBySku(sku) : undefined;
    if (!b) throw new NotFoundException('Build', sku);
    return Object.assign(variant(b, b.lead_time_weeks), {
      productSlug: b.slug,
    });
  }

  /** S7: computed, never stored (no cart yet). */
  async quote(slug: string, body: QuoteRequestDto): Promise<QuoteDto> {
    const p = await this.product(slug);
    const b = await this.repo.findBuildBySku(body.sku);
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

    const lines = [{ label: 'Watch', amount: amount(b.price) }];
    if (accepted.length)
      lines.push({
        label: 'Engraving',
        amount: amount(p.engraving!.surcharge),
      });
    return {
      sku: b.sku,
      lines,
      total: money(addAmounts(...lines.map((l) => l.amount)), p.currency),
      leadTimeWeeks: accepted.length
        ? p.engraved_lead_time_weeks
        : p.lead_time_weeks,
      engravings: accepted,
    };
  }

  private async product(slug: string): Promise<ProductRow> {
    const p = SLUG.test(slug) ? await this.repo.findProduct(slug) : undefined;
    if (!p) throw new NotFoundException('Product', slug);
    return p;
  }
}

function variant(b: BuildRow, leadTimeWeeks: number): VariantDto {
  return {
    sku: b.sku,
    selection: b.selection,
    price: money(b.price, b.currency),
    media: { ...b.media },
    leadTimeWeeks,
  };
}

function groupParts(rows: BuildPartRow[]): Map<number, BuildPartRow[]> {
  const map = new Map<number, BuildPartRow[]>();
  for (const r of rows)
    map.set(r.variant_id, [...(map.get(r.variant_id) ?? []), r]);
  return map;
}

/** Card specs: a label names a part type (value from the showcase build) or a details.specs key (Movement → movement). */
export function cardSpecs(
  p: Pick<ProductRow, 'plp' | 'details'>,
  parts: BuildPartRow[],
): CardSpecDto[] {
  const labels = p.plp.cardSpecs ?? parts.map((x) => x.part_type_name);
  return labels.map((label) => {
    const part = parts.find(
      (x) => x.part_type_name.toLowerCase() === label.toLowerCase(),
    );
    if (part) return { label, value: part.display_name };
    const spec =
      p.details.specs?.[
        label.charAt(0).toLowerCase() + label.slice(1).replace(/\s+/g, '')
      ];
    return {
      label,
      value: spec === null || spec === undefined ? null : String(spec),
    };
  });
}

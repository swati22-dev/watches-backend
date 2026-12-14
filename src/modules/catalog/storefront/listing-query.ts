import {
  type ErrorDetail,
  ValidationException,
} from '../../../common/errors/app.exception.js';
import { FACET_FILTERS } from '../catalog.constants.js';
import { isAmount } from './money.js';

export const LISTING_SORTS = [
  'rank',
  'price_asc',
  'price_desc',
  'newest',
] as const;
export type ListingSort = (typeof LISTING_SORTS)[number];

export interface FacetFilter {
  /** "<partType>.<attribute>", one of FACET_FILTERS */
  key: string;
  /** OR within one filter */
  values: string[];
}

export interface ListingQuery {
  page: number;
  pageSize: number;
  sort: ListingSort;
  minPrice?: string;
  maxPrice?: string;
  /** AND across filters, all on one build (ADR-013) */
  filters: FacetFilter[];
}

const MAX_PAGE_SIZE = 60;
const MAX_VALUES = 20;
const VALUE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ATTR_KEY = /^attr\[([^\]]+)\]$/;
const FACET_KEYS = new Set<string>(FACET_FILTERS.map((f) => f.key));

/**
 * Reads the S1/S2 query string. Filters come as `attr[dial.colour]=blue,black`: Express 5's simple parser keeps
 * that as a literal key, an extended (qs) parser makes it `attr: { 'dial.colour': … }`; both are accepted.
 * Repeating a filter (`attr[x]=a&attr[x]=b`) is the same as `attr[x]=a,b`. Throws VALIDATION_FAILED listing every problem.
 */
export function parseListingQuery(raw: Record<string, unknown>): ListingQuery {
  const errors: ErrorDetail[] = [];
  const query: ListingQuery = {
    page: 1,
    pageSize: 24,
    sort: 'rank',
    filters: [],
  };
  const filterValues = new Map<string, unknown[]>();
  const addFilter = (key: string, value: unknown) => {
    filterValues.set(key, [
      ...(filterValues.get(key) ?? []),
      ...(Array.isArray(value) ? value : [value]),
    ]);
  };

  for (const [name, value] of Object.entries(raw)) {
    const attrKey = ATTR_KEY.exec(name)?.[1];
    if (attrKey) {
      addFilter(attrKey, value);
      continue;
    }
    if (
      name === 'attr' &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      for (const [k, v] of Object.entries(value)) addFilter(k, v);
      continue;
    }
    if (typeof value !== 'string') {
      errors.push({ field: name, message: `${name} must be given once` });
      continue;
    }
    switch (name) {
      case 'page':
      case 'pageSize': {
        const n = /^\d{1,6}$/.test(value) ? Number(value) : NaN;
        const max = name === 'pageSize' ? MAX_PAGE_SIZE : Infinity;
        if (!Number.isInteger(n) || n < 1 || n > max)
          errors.push({
            field: name,
            message:
              name === 'page'
                ? 'page must be a whole number from 1'
                : `pageSize must be a whole number from 1 to ${MAX_PAGE_SIZE}`,
          });
        else query[name] = n;
        break;
      }
      case 'sort':
        if ((LISTING_SORTS as readonly string[]).includes(value))
          query.sort = value as ListingSort;
        else
          errors.push({
            field: 'sort',
            message: `sort must be one of ${LISTING_SORTS.join(', ')}`,
          });
        break;
      case 'minPrice':
      case 'maxPrice':
        if (isAmount(value)) query[name] = value;
        else
          errors.push({
            field: name,
            message: `${name} must be an amount such as 1500 or 1500.00`,
          });
        break;
      default:
        errors.push({
          field: name,
          message: `${name} is not a known parameter`,
        });
    }
  }
  if (
    query.minPrice &&
    query.maxPrice &&
    Number(query.minPrice) > Number(query.maxPrice)
  )
    errors.push({
      field: 'minPrice',
      message: 'minPrice must not be above maxPrice',
    });

  for (const [key, rawValues] of filterValues) {
    const field = `attr[${key}]`;
    if (!FACET_KEYS.has(key)) {
      errors.push({
        field,
        message: `${key} is not a filter; use one of ${[...FACET_KEYS].join(', ')}`,
      });
      continue;
    }
    const values = [
      ...new Set(
        rawValues
          .flatMap((v) => (typeof v === 'string' ? v.split(',') : [null]))
          .map((v) => (v === null ? v : v.trim()))
          .filter((v) => v !== ''),
      ),
    ];
    if (values.some((v) => v === null || !VALUE.test(v)))
      errors.push({
        field,
        message:
          'filter values are lower-case codes separated by commas, e.g. blue,off-white',
      });
    else if (values.length > MAX_VALUES)
      errors.push({
        field,
        message: `at most ${MAX_VALUES} values per filter`,
      });
    else if (values.length)
      query.filters.push({ key, values: values as string[] });
  }

  if (errors.length) throw new ValidationException(errors);
  query.filters.sort((a, b) => a.key.localeCompare(b.key));
  return query;
}

import { ValidationException } from '../../../common/errors/app.exception.js';
import { parseListingQuery } from './listing-query.js';

const errorsOf = (raw: Record<string, unknown>) => {
  try {
    parseListingQuery(raw);
  } catch (e) {
    expect(e).toBeInstanceOf(ValidationException);
    return (e as ValidationException).details!.map((d) => d.field ?? '');
  }
  throw new Error('expected a validation error');
};

describe('parseListingQuery', () => {
  it('applies defaults', () => {
    expect(parseListingQuery({})).toEqual({
      page: 1,
      pageSize: 24,
      sort: 'rank',
      filters: [],
    });
  });

  it('reads page, sort, prices and literal attr[...] keys (Express simple parser)', () => {
    expect(
      parseListingQuery({
        page: '2',
        pageSize: '60',
        sort: 'price_desc',
        minPrice: '1500',
        maxPrice: '2000.50',
        'attr[dial.colour]': 'blue, off-white,blue',
        'attr[case.metal]': 'steel',
      }),
    ).toEqual({
      page: 2,
      pageSize: 60,
      sort: 'price_desc',
      minPrice: '1500',
      maxPrice: '2000.50',
      filters: [
        { key: 'case.metal', values: ['steel'] },
        { key: 'dial.colour', values: ['blue', 'off-white'] },
      ],
    });
  });

  it('reads qs-style nested attr and repeated values', () => {
    expect(
      parseListingQuery({ attr: { 'strap.material': ['leather', 'steel'] } })
        .filters,
    ).toEqual([{ key: 'strap.material', values: ['leather', 'steel'] }]);
  });

  it('ignores an empty filter', () => {
    expect(parseListingQuery({ 'attr[dial.colour]': '' }).filters).toEqual([]);
  });

  it('reports every bad parameter at once', () => {
    expect(
      errorsOf({
        page: '0',
        pageSize: '61',
        sort: 'cheap',
        minPrice: 'x',
        'attr[case.colour]': 'red',
        'attr[dial.colour]': 'Blue',
        colour: 'blue',
      }).sort((a, b) => a.localeCompare(b)),
    ).toEqual([
      'attr[case.colour]',
      'attr[dial.colour]',
      'colour',
      'minPrice',
      'page',
      'pageSize',
      'sort',
    ]);
  });

  it('rejects min above max and repeated scalar parameters', () => {
    expect(errorsOf({ minPrice: '2000', maxPrice: '1500' })).toEqual([
      'minPrice',
    ]);
    expect(errorsOf({ page: ['1', '2'] })).toEqual(['page']);
  });
});

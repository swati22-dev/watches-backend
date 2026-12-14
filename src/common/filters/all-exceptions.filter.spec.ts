import { HttpStatus, NotFoundException as NestNotFound } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import {
  BusinessRuleException,
  NotFoundException,
} from '../errors/app.exception.js';
import { ErrorCode } from '../errors/error-codes.js';
import { mapException } from './all-exceptions.filter.js';

const pgError = (code: string, detail = '', constraint = 'variants_sku_uq') =>
  new QueryFailedError(
    'INSERT ...',
    [],
    Object.assign(new Error('db'), { code, detail, constraint }),
  );

describe('mapException', () => {
  it('keeps the code and status of an AppException', () => {
    const m = mapException(
      new BusinessRuleException(
        'apex-dial.blue-steel is not an option of the bezel step',
        ErrorCode.INVALID_SELECTION,
      ),
    );
    expect(m).toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: ErrorCode.INVALID_SELECTION,
    });
  });

  it('maps our NotFoundException to 404 NOT_FOUND', () => {
    expect(
      mapException(new NotFoundException('Product', 'amatus')),
    ).toMatchObject({
      status: 404,
      code: ErrorCode.NOT_FOUND,
      message: "Product 'amatus' was not found",
    });
  });

  it('maps Nest HttpExceptions by status', () => {
    expect(mapException(new NestNotFound())).toMatchObject({
      status: 404,
      code: ErrorCode.NOT_FOUND,
    });
  });

  it('maps a unique violation to 409 DUPLICATE_VALUE with the constraint name', () => {
    const m = mapException(
      pgError('23505', 'Key (sku)=(AMT-MS-FS-BLS-BAR) already exists.'),
    );
    expect(m).toMatchObject({ status: 409, code: ErrorCode.DUPLICATE_VALUE });
    expect(m.details?.[0]).toMatchObject({ constraint: 'variants_sku_uq' });
  });

  it('tells a missing reference apart from a delete of a row in use', () => {
    expect(
      mapException(
        pgError(
          '23503',
          'Key (part_type_id)=(9) is not present in table "part_types".',
        ),
      ).code,
    ).toBe(ErrorCode.REFERENCE_NOT_FOUND);
    expect(
      mapException(
        pgError(
          '23503',
          'Key (id, part_type_id)=(13, 3) is still referenced from table "variant_parts".',
        ),
      ).code,
    ).toBe(ErrorCode.REFERENCE_IN_USE);
  });

  it('uses the readable message of a known constraint and keeps the code and the constraint name', () => {
    const messages = {
      variants_featured_ck: 'A featured build needs a listing rank',
    };
    const m = mapException(
      pgError('23514', 'Failing row contains (…).', 'variants_featured_ck'),
      messages,
    );
    expect(m).toMatchObject({
      status: 422,
      code: ErrorCode.CONSTRAINT_VIOLATION,
      message: 'A featured build needs a listing rank',
    });
    expect(m.details?.[0]).toMatchObject({
      constraint: 'variants_featured_ck',
      message: 'A featured build needs a listing rank',
      detail: 'Failing row contains (…).',
    });
  });

  it('falls back to the generic message for a constraint that is not listed', () => {
    expect(
      mapException(pgError('23514', '', 'ck_unknown'), { other: 'x' }),
    ).toMatchObject({
      code: ErrorCode.CONSTRAINT_VIOLATION,
      message: 'The data breaks a database rule',
    });
  });

  it('hides unknown errors behind 500 INTERNAL_ERROR', () => {
    expect(mapException(new Error('secret stack detail'))).toMatchObject({
      status: 500,
      code: ErrorCode.INTERNAL_ERROR,
      message: 'Something went wrong on our side',
    });
  });
});

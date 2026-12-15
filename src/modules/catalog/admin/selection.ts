import type { SqlRunner } from '../../../database/sql-db.js';

export interface Pick {
  partTypeId: number;
  partValueId: number;
}

export type SelectionProblem = {
  field: string;
  reason:
    | 'MISSING_STEP'
    | 'UNKNOWN_STEP'
    | 'UNKNOWN_OPTION'
    | 'WRONG_PART_TYPE'
    | 'INACTIVE_OPTION';
  message: string;
};

/**
 * Turns `{ "<partType>": "<partCode>.<valueCode>" }` into part value ids for one product. Every step must be picked
 * once, with an active option of that step's part type (api-design.md §3, "Variant selection").
 */
export class SelectionResolver {
  private constructor(
    private readonly steps: Map<string, number>,
    private readonly options: Map<
      string,
      { id: number; partTypeId: number; active: boolean }
    >,
  ) {}

  /** Loads the product's steps and every option named in `selections` in two queries (bulk create sends up to 500). */
  static async load(
    run: SqlRunner,
    productId: number,
    selections: Record<string, string>[],
  ): Promise<SelectionResolver> {
    const keys = [...new Set(selections.flatMap((s) => Object.values(s)))];
    const [steps, options] = await Promise.all([
      run(
        'SELECT t.code, s.part_type_id FROM product_steps s JOIN part_types t ON t.id = s.part_type_id WHERE s.product_id = $1',
        [productId],
      ),
      run(
        `SELECT pa.code || '.' || pv.code AS key, pv.id, pv.part_type_id, pv.is_active AND pa.is_active AS active
           FROM part_values pv JOIN parts pa ON pa.id = pv.part_id WHERE pa.code || '.' || pv.code = ANY($1::text[])`,
        [keys],
      ),
    ]);
    return new SelectionResolver(
      new Map(
        steps.rows.map((r) => [r.code as string, r.part_type_id as number]),
      ),
      new Map(
        options.rows.map((r) => [
          r.key as string,
          {
            id: r.id as number,
            partTypeId: r.part_type_id as number,
            active: r.active as boolean,
          },
        ]),
      ),
    );
  }

  get stepCount(): number {
    return this.steps.size;
  }

  resolve(selection: Record<string, string>): {
    picks: Pick[];
    problems: SelectionProblem[];
  } {
    const picks: Pick[] = [];
    const problems: SelectionProblem[] = [];
    if (!this.steps.size)
      return {
        picks,
        problems: [
          {
            field: 'selection',
            reason: 'MISSING_STEP',
            message: 'the product has no steps yet; set its steps first',
          },
        ],
      };
    for (const step of this.steps.keys())
      if (!(step in selection))
        problems.push({
          field: `selection.${step}`,
          reason: 'MISSING_STEP',
          message: `pick an option for ${step}`,
        });
    for (const [step, key] of Object.entries(selection)) {
      const field = `selection.${step}`;
      const partTypeId = this.steps.get(step);
      const option = this.options.get(key);
      if (partTypeId === undefined)
        problems.push({
          field,
          reason: 'UNKNOWN_STEP',
          message: `the product has no ${step} step`,
        });
      else if (!option)
        problems.push({
          field,
          reason: 'UNKNOWN_OPTION',
          message: `${key} is not an option`,
        });
      else if (option.partTypeId !== partTypeId)
        problems.push({
          field,
          reason: 'WRONG_PART_TYPE',
          message: `${key} is not a ${step} option`,
        });
      else if (!option.active)
        problems.push({
          field,
          reason: 'INACTIVE_OPTION',
          message: `${key} is inactive`,
        });
      else picks.push({ partTypeId, partValueId: option.id });
    }
    return { picks, problems };
  }
}

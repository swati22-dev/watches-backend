/** One active build of a product: its SKU and the option key chosen for each step (part type code → option key). */
export interface BuildChoice {
  sku: string;
  selection: Record<string, string>;
}

export interface StepState {
  partType: string;
  selected: string | null;
  /** options of builds that match every pick in the OTHER steps, in display order */
  available: string[];
}

export interface ConfiguratorState<B extends BuildChoice> {
  steps: StepState[];
  complete: boolean;
  /** builds that match all picks */
  matching: B[];
  /** the build when every step is picked and that combination exists */
  variant: B | null;
}

/**
 * S5 logic (ADR-012). `steps` are part type codes in step order; `optionOrder` gives each step's options in display
 * order; `picks` are already validated. Leaving a step's own pick out of its `available` list lets the customer
 * always switch that pick.
 */
export function configure<B extends BuildChoice>(
  steps: readonly string[],
  optionOrder: ReadonlyMap<string, readonly string[]>,
  builds: readonly B[],
  picks: Readonly<Record<string, string>>,
): ConfiguratorState<B> {
  const pickList = Object.entries(picks);
  const matchesExcept = (b: B, skip?: string) =>
    pickList.every(([type, key]) => type === skip || b.selection[type] === key);

  const state = steps.map((partType): StepState => {
    const possible = new Set(
      builds
        .filter((b) => matchesExcept(b, partType))
        .map((b) => b.selection[partType]),
    );
    return {
      partType,
      selected: picks[partType] ?? null,
      available: (optionOrder.get(partType) ?? []).filter((key) =>
        possible.has(key),
      ),
    };
  });
  const matching = builds.filter((b) => matchesExcept(b));
  const complete = steps.length > 0 && steps.every((t) => t in picks);
  return {
    steps: state,
    complete,
    matching,
    variant: complete && matching.length === 1 ? matching[0] : null,
  };
}

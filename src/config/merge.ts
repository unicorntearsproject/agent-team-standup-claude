/**
 * Merging and reading raw TOML tables. `deepMerge` lays a team's tables over the framework
 * defaults (tables merge key by key; arrays and scalars replace). `Reader` pulls typed values
 * out of a raw table and collects every problem instead of stopping at the first, so a person
 * fixing team.toml sees the whole list at once.
 */

export type Table = Record<string, unknown>;

export function isTable(value: unknown): value is Table {
  return (
    value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)
  );
}

/** Returns `base` with `over` laid on top. Neither input is changed. */
export function deepMerge(base: Table, over: Table): Table {
  const result: Table = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const current = result[key];
    result[key] = isTable(current) && isTable(value) ? deepMerge(current, value) : value;
  }
  return result;
}

export class Reader {
  readonly problems: string[] = [];

  table(raw: unknown, path: string): Table {
    if (raw === undefined) return {};
    if (isTable(raw)) return raw;
    this.problems.push(`${path} must be a table`);
    return {};
  }

  string(raw: Table, key: string, path: string, fallback?: string): string {
    const value = raw[key];
    if (typeof value === 'string' && value.trim() !== '') return value;
    if (value === undefined && fallback !== undefined) return fallback;
    this.problems.push(`${path}.${key} must be a non-empty string`);
    return fallback ?? '';
  }

  optionalString(raw: Table, key: string, path: string): string | undefined {
    const value = raw[key];
    if (value === undefined) return undefined;
    if (typeof value === 'string') return value;
    this.problems.push(`${path}.${key} must be a string`);
    return undefined;
  }

  boolean(raw: Table, key: string, path: string, fallback: boolean): boolean {
    const value = raw[key];
    if (value === undefined) return fallback;
    if (typeof value === 'boolean') return value;
    this.problems.push(`${path}.${key} must be true or false`);
    return fallback;
  }

  integer(raw: Table, key: string, path: string, fallback: number): number {
    const value = raw[key];
    if (value === undefined) return fallback;
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
    this.problems.push(`${path}.${key} must be a whole number`);
    return fallback;
  }

  strings(raw: Table, key: string, path: string, fallback: string[] = []): string[] {
    const value = raw[key];
    if (value === undefined) return fallback;
    if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return value;
    this.problems.push(`${path}.${key} must be a list of strings`);
    return fallback;
  }

  oneOf<T extends string>(
    raw: Table,
    key: string,
    path: string,
    allowed: readonly T[],
    fallback: T,
  ): T {
    const value = raw[key] ?? fallback;
    if (typeof value === 'string' && (allowed as readonly string[]).includes(value))
      return value as T;
    this.problems.push(`${path}.${key} must be one of: ${allowed.join(', ')}`);
    return fallback;
  }

  /** Reports keys of `raw` that aren't in `known` (catches typos like `prefx`). */
  known(raw: Table, path: string, known: string[]): void {
    for (const key of Object.keys(raw)) {
      if (!known.includes(key)) this.problems.push(`${path}.${key} is not a known setting`);
    }
  }
}

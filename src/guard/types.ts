/**
 * Shapes shared by the guard: the team's `[guard]` section, the compiled policy that
 * `ats prepare` writes to a JSON file, and the result of checking one command.
 *
 * The compiled policy is plain JSON on purpose: the hook reads it before every shell
 * command, so loading it must be cheap and must not need the TOML parser.
 */

export type RuleKind = 'ask' | 'block';

/** A rule a team adds in `team.toml` under `[[guard.rules]]`. */
export interface TeamRule {
  id: string;
  kind: RuleKind;
  /** JavaScript regular expression, matched case-insensitively against the command text. */
  pattern: string;
  /** Claude Code permission patterns for the settings `ask` list. */
  settings?: string[];
  reason: string;
  /** `ask` rules only, default true: the command needs a plain-English description. */
  prompted?: boolean;
  /** `ask` rules only: the expression that triggers the description check (default `pattern`). */
  prompt?: string;
}

/** The `[guard]` section of `team.toml`. Every field is optional. */
export interface TeamGuardConfig {
  /** Packs to turn on. Replaces the defaults, and must include `core`. */
  packs?: string[];
  /** Places a description may name. Replaces the defaults. */
  where?: string[];
  rules?: TeamRule[];
  /** Absolute folders where folder deletes are allowed, besides temp folders. Default none. */
  delete_roots?: string[];
}

/** One rule in a compiled policy. */
export interface CompiledRule {
  id: string;
  /** The pack it came from, or `team` for a team's own rule. */
  pack: string;
  kind: RuleKind;
  pattern: string;
  /** For prompted `ask` rules, the expression that triggers the description check; else null. */
  prompt: string | null;
  settings: string[];
  reason: string;
}

/**
 * Bumped whenever the compiled JSON changes shape; the hook refuses any other value.
 * Optional additions that older files may lack (`delete_roots`) don't bump it, so an
 * upgrade never locks a team out before it runs `ats prepare` again.
 */
export const COMPILED_FORMAT = 1;

/** What the generator writes and the hook reads. */
export interface CompiledPolicy {
  format: typeof COMPILED_FORMAT;
  packs: string[];
  where: string[];
  undo: string;
  deny: string[];
  /** The team's delete roots, normalized; empty when none (and in older files). */
  delete_roots: string[];
  /** Block rules first, then ask rules, each in policy order with team rules last. */
  rules: CompiledRule[];
}

/** The hook's input, as Claude Code sends it on stdin (only the fields the guard reads). */
export interface GuardInput {
  tool_name?: string;
  tool_input?: { command?: string; description?: string };
  /** The session's working folder, which Claude Code sends to every hook. */
  cwd?: string;
}

export interface GuardResult {
  decision: 'ok' | 'ask' | 'block';
  /** The full message for the agent (block) or the person (ask); empty when ok. */
  reason: string;
}

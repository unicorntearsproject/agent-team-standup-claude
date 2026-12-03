/**
 * The guard's public API for the rest of the CLI: the generator compiles a team's policy
 * and writes it, plus the settings permission lists, into each role folder. The hook
 * entry (`run`) lives in `command.ts` and is loaded lazily by the command table.
 */
export { compilePolicy, settingsPermissions } from './compile.ts';
export { checkCompiledPolicy, loadCompiledPolicy } from './compiled.ts';
export { evaluate, hookResponse } from './evaluate.ts';
export { FRAMEWORK_POLICY, loadFrameworkPolicy } from './framework.ts';
export type {
  CompiledPolicy,
  CompiledRule,
  GuardInput,
  GuardResult,
  TeamGuardConfig,
  TeamRule,
} from './types.ts';
export { COMPILED_FORMAT } from './types.ts';

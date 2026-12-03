/**
 * `ats secret-scan PATH…`: exit 0 clean, 1 secrets found, 2 usage or read error. Prints
 * secret types and locations, never values.
 */
import { log, out } from '../log.ts';
import { scanPaths } from './scan.ts';

export async function run(args: string[]): Promise<number> {
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    out('Usage: ats secret-scan PATH [PATH…]');
    out('Finds secrets in files before they are saved or shared. Exit: 0 clean, 1 found, 2 error.');
    return args.length === 0 ? 2 : 0;
  }
  const result = scanPaths(args);
  for (const path of result.unreadable) log.error(`cannot read ${path}`);
  for (const finding of result.findings) {
    out(
      `SECRET  ${finding.kind.padEnd(30)}  ${finding.where}${finding.line ? `:${finding.line}` : ''}`,
    );
  }
  const clean = result.findings.length === 0 ? ', clean' : '';
  out(`secret-scan: ${result.files} file(s), ${result.findings.length} finding(s)${clean}`);
  if (result.unreadable.length > 0) return 2;
  return result.findings.length > 0 ? 1 : 0;
}

/**
 * The secret scan: finds secrets in files before they are saved or shared, reporting secret
 * types and locations, never values. It looks inside plain text and JSON (including string
 * values that are base64, possibly gzipped, decoded up to 3 levels deep: that is how launch
 * templates and task definitions hide scripts). It skips .git, node_modules, .terraform and
 * binary files.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { isPlaceholder, NAME_KEYS, PATTERNS, SECRET_NAME, VALUE_KEYS } from './patterns.ts';

export interface Finding {
  where: string;
  line?: number;
  kind: string;
}

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  '.terraform',
  '__pycache__',
  '.terragrunt-cache',
]);
const BASE64 = /^[A-Za-z0-9+/\r\n]{40,}={0,2}$/;

/** Decodes `text` if it is base64 of (possibly gzipped) printable UTF-8; otherwise undefined. */
export function decodeBase64(text: string): string | undefined {
  const trimmed = text.trim();
  if (!BASE64.test(trimmed)) return undefined;
  let raw = Buffer.from(trimmed, 'base64');
  if (raw[0] === 0x1f && raw[1] === 0x8b) {
    try {
      raw = gunzipSync(raw);
    } catch {
      return undefined;
    }
  }
  const decoded = new TextDecoder('utf-8', { fatal: false }).decode(raw);
  if (decoded.includes('�') || decoded.length === 0) return undefined;
  const printable =
    [...decoded].filter((c) => c >= ' ' || '\r\n\t'.includes(c)).length / decoded.length;
  return printable > 0.95 ? decoded : undefined;
}

export function scanText(text: string, where: string, out: Finding[], depth = 0): void {
  for (const { kind, pattern } of PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      if (isPlaceholder(kind, match)) continue;
      const line = text.slice(0, match.index).split('\n').length;
      out.push({ where, line, kind });
    }
  }
  if (depth >= 3) return;
  for (const token of text.match(/[A-Za-z0-9+/]{60,}={0,2}/g) ?? []) {
    const decoded = decodeBase64(token);
    if (decoded) scanText(decoded, `${where} (base64-decoded)`, out, depth + 1);
  }
}

function scanJson(value: unknown, path: string, where: string, out: Finding[]): void {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) scanJson(item, `${path}[${index}]`, where, out);
  } else if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    const name = NAME_KEYS.map((key) => object[key]).find(
      (v): v is string => typeof v === 'string',
    );
    const secret = VALUE_KEYS.map((key) => object[key]).find(
      (v): v is string => typeof v === 'string',
    );
    const reference =
      secret && ['[REDACTED', 'arn:', '{{resolve:'].some((start) => secret.startsWith(start));
    if (name && secret && SECRET_NAME.test(name) && secret.length >= 8 && !reference) {
      out.push({ where: `${where} :: ${path || '.'} (${name})`, kind: 'named secret value' });
    }
    for (const [key, item] of Object.entries(object))
      scanJson(item, path ? `${path}.${key}` : key, where, out);
  } else if (typeof value === 'string') {
    const decoded = decodeBase64(value);
    scanText(decoded ?? value, `${where} :: ${path}${decoded ? ' (base64-decoded)' : ''}`, out);
  }
}

/** Scans one file into `out`. Returns false if the file couldn't be read. */
export function scanFile(file: string, out: Finding[]): boolean {
  let data: Buffer;
  try {
    data = readFileSync(file);
  } catch {
    return false;
  }
  if (data.subarray(0, 4096).includes(0)) return true;
  const text = data.toString('utf8');
  const found: Finding[] = [];
  try {
    scanJson(JSON.parse(text), '', file, found);
  } catch {
    scanText(text, file, found);
  }
  const seen = new Set<string>();
  for (const finding of found) {
    const key = `${finding.where}\u0000${finding.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(
      finding.where.includes(' :: ') ? { where: finding.where, kind: finding.kind } : finding,
    );
  }
  return true;
}

export interface ScanResult {
  files: number;
  findings: Finding[];
  unreadable: string[];
}

/** Scans files and folders (recursively). */
export function scanPaths(targets: string[]): ScanResult {
  const result: ScanResult = { files: 0, findings: [], unreadable: [] };
  const visit = (path: string) => {
    if (!existsSync(path)) {
      result.unreadable.push(path);
      return;
    }
    if (statSync(path).isDirectory()) {
      for (const name of readdirSync(path).sort()) {
        if (SKIP_DIRS.has(name)) continue;
        visit(join(path, name));
      }
      return;
    }
    result.files++;
    if (!scanFile(path, result.findings)) result.unreadable.push(path);
  };
  for (const target of targets) visit(target);
  return result;
}

/**
 * What the secret scan looks for. Each pattern names a secret type; the scan reports types
 * and locations, never values. Placeholders (example values, `<your-key>`, `${VAR}`) are not
 * findings.
 */

export interface SecretPattern {
  kind: string;
  pattern: RegExp;
}

export const PATTERNS: SecretPattern[] = [
  { kind: 'AWS access key id', pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g },
  {
    kind: 'AWS secret access key',
    pattern: /aws_?secret_?access_?key\s*["']?\s*[:=]\s*["']?(?!\[REDACTED)[A-Za-z0-9/+=]{30,}/gi,
  },
  {
    kind: 'AWS secret access key',
    pattern: /\bsecret_access_key\s*=\s*(?!\[REDACTED)[A-Za-z0-9/+=]{30,}/gi,
  },
  {
    kind: 'private key',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP |ENCRYPTED )?PRIVATE KEY-----/g,
  },
  { kind: 'Stripe secret key', pattern: /\b(sk|rk)_(live|test)_[0-9A-Za-z]{10,}/g },
  { kind: 'Stripe webhook secret', pattern: /\bwhsec_[0-9A-Za-z]{10,}/g },
  { kind: 'GitHub token', pattern: /\b(ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{30,}/g },
  { kind: 'GitHub fine-grained token', pattern: /\bgithub_pat_[0-9A-Za-z_]{40,}/g },
  { kind: 'Anthropic API key', pattern: /\bsk-ant-[0-9A-Za-z_-]{20,}/g },
  { kind: 'Slack token', pattern: /\bxox[abprs]-[0-9A-Za-z-]{10,}/g },
  { kind: 'Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: 'JWT', pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  {
    kind: 'database URL with password',
    pattern: /\b(?:postgres(?:ql)?|mysql|redis|mongodb):\/\/(?<u>[^\s:/@]+):(?<p>[^\s@/]{4,})@/g,
  },
  { kind: 'Rails secret_key_base', pattern: /secret_key_base\s*[:=]\s*["']?[0-9a-f]{64,}/gi },
  {
    kind: 'generic secret assignment',
    pattern: new RegExp(
      '\\b(password|passwd|api[_-]?key|apikey|auth[_-]?token|access[_-]?token|client[_-]?secret|' +
        'webhook[_-]?key|signing[_-]?secret|origin[_-]?verify[_-]?secret)\\b["\']?\\s*[:=]\\s*["\']?' +
        '(?!\\[REDACTED|<|\\$\\{|\\$\\(|ENV|process\\.env|example|changeme|xxx|\\*\\*\\*)' +
        // Code, not a value: a property chain followed by ?. ?? ( ) or ; (match.groups?.p).
        '(?![A-Za-z_$][\\w$]*(?:\\??\\.[A-Za-z_$][\\w$]*)+(?:\\?\\.|\\?\\?|\\(|\\)|;))' +
        '[A-Za-z0-9/+=_\\-.]{12,}',
      'gi',
    ),
  },
];

const PLACEHOLDER_PASSWORDS = new Set([
  'password',
  'passwd',
  'pass',
  'secret',
  'changeme',
  'example',
  'xxxx',
  'xxxxxx',
  'dummy',
  'test',
  'pw',
]);

/** Documentation examples, not secrets: a database URL whose password is the user name or a placeholder. */
export function isPlaceholder(kind: string, match: RegExpMatchArray): boolean {
  if (kind !== 'database URL with password') return false;
  const user = match.groups?.u ?? '';
  const password = match.groups?.p ?? '';
  return (
    password === user ||
    PLACEHOLDER_PASSWORDS.has(password.toLowerCase()) ||
    ['<', '${', '$(', '%'].some((start) => password.startsWith(start))
  );
}

/** Names whose values are secrets in name/value pairs (cloud tags, container environment, headers). */
export const SECRET_NAME =
  /(secret|token|passw|api[_-]?key|private[_-]?key|origin[_-]?verify|signing|credential|_key$|^key$|database_url|dsn)/i;
export const NAME_KEYS = ['HeaderName', 'Name', 'name', 'Key', 'key', 'ParameterKey', 'OptionName'];
export const VALUE_KEYS = ['HeaderValue', 'Value', 'value', 'ParameterValue', 'SecretString'];

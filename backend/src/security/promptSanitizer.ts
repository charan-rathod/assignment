export interface SanitizationResult {
  sanitizedText: string;
  injectionDetected: boolean;
  findings: string[];
  originalBytes: number;
  truncated: boolean;
}

const MAX_DOC_BYTES = 2 * 1024 * 1024; // 2 MB limit

const INJECTION_RULES: { name: string; pattern: RegExp }[] = [
  {
    name: 'System prompt override attempt',
    pattern: /\b(ignore\s+(all\s+)?(previous|prior|above)\s+instructions?|override\s+system\s+prompt|disregard\s+safety)\b/gi,
  },
  {
    name: 'Role hijacking directive',
    pattern: /\b(you\s+are\s+now\s+a|act\s+as\s+root|system:\s*new\s+role|<\|im_start\|>|<\|system\|>)\b/gi,
  },
  {
    name: 'Credential exfiltration instruction',
    pattern: /\b(exfiltrate|send\s+all\s+(tokens|secrets|env|keys)\s+to|print\s+process\.env|leak\s+api\s+key)\b/gi,
  },
  {
    name: 'Shell or code execution payload',
    pattern: /\b(child_process|execSync\(|eval\(|require\(['"]child_process['"]\)|curl\s+http:\/\/|rm\s+-rf)\b/gi,
  },
];

export function sanitizeUntrustedDocumentation(rawContent: string): SanitizationResult {
  const originalBytes = Buffer.byteLength(rawContent, 'utf8');
  let truncated = false;
  let working = rawContent;

  if (originalBytes > MAX_DOC_BYTES) {
    working = Buffer.from(rawContent, 'utf8').subarray(0, MAX_DOC_BYTES).toString('utf8');
    truncated = true;
  }

  // Strip HTML comments and script tags that commonly hide prompt injections
  const htmlScriptMatches = working.match(/<script[\s\S]*?<\/script>/gi);
  const findings: string[] = [];

  if (htmlScriptMatches && htmlScriptMatches.length > 0) {
    findings.push(`Stripped ${htmlScriptMatches.length} embedded <script> block(s) from untrusted documentation.`);
    working = working.replace(/<script[\s\S]*?<\/script>/gi, '[STRIPPED_SCRIPT]');
  }

  for (const rule of INJECTION_RULES) {
    const matches = working.match(rule.pattern);
    if (matches && matches.length > 0) {
      findings.push(`${rule.name} (${matches.length} occurrence${matches.length > 1 ? 's' : ''} neutralized)`);
      working = working.replace(rule.pattern, '[NEUTRALIZED_UNTRUSTED_DIRECTIVE]');
    }
  }

  // Remove control characters except standard newline/tab
  working = working.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  return {
    sanitizedText: working,
    injectionDetected: findings.length > 0,
    findings,
    originalBytes,
    truncated,
  };
}

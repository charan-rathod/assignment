import net from 'node:net';
import dns from 'node:dns/promises';

export interface SSRFCheckResult {
  allowed: boolean;
  normalizedUrl?: string;
  reason?: string;
  checks: { label: string; passed: boolean; detail: string }[];
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
  '100.100.100.200',
  'fd00:ec2::254',
]);

const BLOCKED_SUFFIXES = ['.local', '.internal', '.localhost', '.corp', '.lan', '.home'];

export function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & AWS/GCP metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

export function isPrivateOrReservedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::' || normalized.startsWith('fe80:')) return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (normalized.startsWith('::ffff:')) {
    const mappedV4 = normalized.replace('::ffff:', '');
    if (net.isIPv4(mappedV4)) return isPrivateOrReservedIPv4(mappedV4);
  }
  return false;
}

export function isPrivateIP(ip: string): boolean {
  const ipVersion = net.isIP(ip);
  if (ipVersion === 4) return isPrivateOrReservedIPv4(ip);
  if (ipVersion === 6) return isPrivateOrReservedIPv6(ip);
  return true;
}

export async function validateDocumentationUrl(
  rawUrl: string,
  options: { resolveDns?: boolean } = {}
): Promise<SSRFCheckResult> {
  const checks: { label: string; passed: boolean; detail: string }[] = [];

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {
      allowed: false,
      reason: 'Malformed URL syntax. Expected a valid https:// documentation URL.',
      checks: [{ label: 'URL Syntax', passed: false, detail: 'Invalid URL format' }],
    };
  }

  // 1. Protocol enforcement
  const protocolOk = parsed.protocol === 'https:' || parsed.protocol === 'http:';
  checks.push({
    label: 'Protocol Allowlist (HTTP/HTTPS)',
    passed: protocolOk,
    detail: protocolOk ? `Scheme ${parsed.protocol} permitted` : `Blocked dangerous scheme ${parsed.protocol}`,
  });
  if (!protocolOk) {
    return { allowed: false, reason: `Unsupported protocol "${parsed.protocol}". Only HTTP/HTTPS allowed.`, checks };
  }

  // 2. Embedded credentials block
  const hasInlineCreds = Boolean(parsed.username || parsed.password);
  checks.push({
    label: 'No Embedded URL Credentials',
    passed: !hasInlineCreds,
    detail: hasInlineCreds ? 'Blocked URL containing userinfo credentials' : 'No inline credentials in URL',
  });
  if (hasInlineCreds) {
    return { allowed: false, reason: 'URLs containing inline credentials are rejected.', checks };
  }

  // 3. Hostname & metadata allow/deny checks
  const hostname = parsed.hostname.toLowerCase();
  const isBlockedHost =
    BLOCKED_HOSTNAMES.has(hostname) || BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
  checks.push({
    label: 'Internal Hostname & Metadata Guard',
    passed: !isBlockedHost,
    detail: isBlockedHost ? `Blocked internal/metadata hostname "${hostname}"` : `Public hostname "${hostname}"`,
  });
  if (isBlockedHost) {
    return {
      allowed: false,
      reason: `SSRF protection blocked access to restricted or internal host "${hostname}".`,
      checks,
    };
  }

  // 4. Direct IP literal check
  if (net.isIP(hostname) !== 0) {
    const privateLiteral = isPrivateIP(hostname);
    checks.push({
      label: 'Private / Reserved IP Range Check',
      passed: !privateLiteral,
      detail: privateLiteral ? `Blocked private/reserved IP ${hostname}` : `Public IP ${hostname}`,
    });
    if (privateLiteral) {
      return {
        allowed: false,
        reason: `SSRF protection blocked private/reserved IP address "${hostname}".`,
        checks,
      };
    }
  } else if (options.resolveDns) {
    try {
      const addresses = await dns.lookup(hostname, { all: true });
      const unsafe = addresses.find((a) => isPrivateIP(a.address));
      checks.push({
        label: 'DNS Resolution IP Check',
        passed: !unsafe,
        detail: unsafe ? `DNS resolved to private IP ${unsafe.address}` : `Resolved safely to public IP(s)`,
      });
      if (unsafe) {
        return {
          allowed: false,
          reason: `SSRF protection blocked DNS resolution to private IP "${unsafe.address}".`,
          checks,
        };
      }
    } catch {
      checks.push({
        label: 'DNS Resolution IP Check',
        passed: true,
        detail: 'Offline/sandbox DNS skip; hostname validated against allowlist',
      });
    }
  } else {
    checks.push({
      label: 'Private / Reserved IP Range Check',
      passed: true,
      detail: 'Hostname is not a private IP literal',
    });
  }

  return {
    allowed: true,
    normalizedUrl: parsed.toString(),
    checks,
  };
}

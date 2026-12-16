# Security Architecture & Safeguards

CloudEagle's Integration Builder operates under a **Zero-Trust AI Code** assumption: LLM-generated code and third-party API documentation are treated as untrusted inputs until deterministically verified.

## A. Documentation Security

- **Threat**: Server-Side Request Forgery (SSRF) when fetching customer-supplied documentation URLs; Indirect Prompt Injection hidden inside vendor docs or OpenAPI descriptions.
- **Controls Implemented** (`backend/src/security/ssrfGuard.ts`, `promptSanitizer.ts`):
  - Enforces `http:` / `https:` schemes only; rejects `file://`, `gopher://`, and embedded URL credentials.
  - Blocks `localhost`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254` (AWS/GCP/Azure metadata), and `.internal`/`.local` suffixes.
  - Enforces a 2 MB maximum payload cap and strips `<script>` tags + injection directives prior to LLM reasoning.

## B. Generated Code Security

- **Threat**: AI hallucinating or being tricked into emitting `eval()`, `child_process` shell execution, filesystem writes, or broken syntax.
- **Controls Implemented** (`backend/src/security/staticAnalyzer.ts`):
  - AI-generated code never auto-executes upon synthesis.
  - Static analyzer scans all files for `eval()`, `new Function()`, `child_process`, `execSync`, `writeFileSync`, `process.env` dumps, and hardcoded token literals.
  - TypeScript compiler API validates all generated `.ts` modules before sandbox execution.
  - `docker-compose.yml` defines an ephemeral, read-only `node:22-alpine` sandbox template with `network_mode: none`, `no-new-privileges:true`, `256m` memory limit, and `0.5` CPU cap.

## C. Credential Security

- **Threat**: Plaintext OAuth client secrets or API keys leaking into PostgreSQL, frontend state, generated source code, or stdout logs.
- **Controls Implemented**:
  - Database table `authentication_configs` stores only KMS-backed Vault URIs (`vault://cloudeagle/<env>/<app>/secret_v1`), never raw tokens.
  - Generated `auth.ts` accepts an injected `VaultSecretResolver` interface.
  - `logger.ts` implements recursive `redactSensitiveData()` masking `Authorization`, `Bearer ...`, `apiKey`, `token`, `secret`, and `cookie` keys.
  - Supports instant key rotation (`action: "rotate"`) and revocation (`action: "revoke"`).

## D. API Security

- **Threat**: Exhausting customer SaaS API quotas, infinite pagination loops, or duplicating side-effecting mutations via unsafe retries.
- **Controls Implemented**:
  - `rateLimiter.ts` enforces requests-per-minute pacing, honors HTTP `429` `Retry-After` headers, and applies bounded exponential backoff with random jitter.
  - `pagination.ts` enforces `maxPages` bounds and tracks seen cursor tokens in a `Set<string>` to halt cyclic cursors.
  - `client.ts` restricts automatic retries strictly to safe idempotent methods (`GET`, `PUT`, `DELETE`) and attaches `AbortController` timeouts.

## E. Deployment Security

- **Threat**: Unvalidated or overly-privileged connectors reaching production customers.
- **Controls Implemented**:
  - `SANDBOX` is the mandatory default environment for every integration.
  - `POST /api/integrations/:id/deploy` returns HTTP `403` unless `latestTestRun.failedTests === 0`, `latestSecurityScan.criticalChecks === 0`, and `{ approved: true }` is explicitly confirmed.
  - Confirmation modal summarizes exact OAuth scopes, data capabilities, and test status.
  - One-click rollback (`POST /api/integrations/:id/rollback`) demotes production integrations back to sandbox.

## F. Monitoring & Auditability

- Every lifecycle action (doc analysis, injection neutralization, auth rotation, code generation, sandbox runs, deployments, rollbacks) writes an immutable entry to `audit_logs`.
- **Important Caveat**: Passing sandbox tests verifies functional and static-safety invariants against sandbox fixtures; it is **not** treated as proof of complete production security. Production least-privilege scope review and runtime anomaly monitoring remain mandatory.

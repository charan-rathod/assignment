# Backend API Documentation

Base URL: `http://localhost:4000/api` (proxied at `/api` in Vite dev server).
All endpoints enforce Zod input validation, structured error responses, and correlation/audit logging.

## Endpoints

### 1. Health & Integrations
- `GET /api/health` — Returns service health, PostgreSQL connection status, and demo mode flag.
- `GET /api/integrations` — Lists all integrations along with dashboard summary counts (`total`, `active`, `testing`, `failed`).
- `POST /api/integrations` — Creates a new integration record (defaults to `environment: "sandbox"`). If `sourceUrl` or `rawContent` is supplied, runs SSRF-guarded documentation analysis automatically.
- `GET /api/integrations/:id` — Returns full integration detail including `documentation`, `authConfig`, `files`, `latestTestRun`, `latestSecurityScan`, and `deployments`.

### 2. Documentation Analysis
- `POST /api/documentation/analyze`
  - **Body**: `{ integrationId?, appName, sourceType: "url"|"openapi_json"|"openapi_yaml"|"preset", sourceUrl?, rawContent? }`
  - **Security**: Runs `validateDocumentationUrl` (SSRF guard) and `sanitizeUntrustedDocumentation` (prompt injection filter).
  - **Returns**: `{ documentation, ssrfChecks }`. Returns HTTP `400` if SSRF guard blocks a private/metadata target.

### 3. Authentication & Capabilities
- `PUT /api/integrations/:id/auth`
  - **Body**: `{ authType: "oauth2"|"api_key"|"bearer"|"basic", vaultSecretRef?, oauthRedirectUrl?, scopes, action?: "save"|"rotate"|"revoke" }`
  - **Security**: Never persists plaintext secrets; stores KMS-backed `vault://` references.
- `PUT /api/integrations/:id/capabilities`
  - **Body**: `{ selectedCapabilities: string[] }`

### 4. AI Code Generation & Workspace
- `POST /api/integrations/:id/generate`
  - Enqueues generation via BullMQ (with in-process queue fallback), synthesizes 12 modular TypeScript files, and runs static AST + TypeScript compiler checks.
- `GET /api/integrations/:id/files` — Lists generated TypeScript files with SHA-256 hashes and doc traceability.
- `PUT /api/integrations/:id/files` — Saves Monaco editor changes and re-runs static security & TypeScript verification.
- `POST /api/integrations/:id/files/ai-assist`
  - **Body**: `{ mode: "modify"|"explain", filePath, instruction, selectedSnippet? }`
  - Uses the configured `AIProviderAdapter` with Zod structured output validation.
- `GET /api/integrations/:id/download` — Streams a downloadable `.zip` bundle containing `src/*.ts` and `package.json`.

### 5. Sandbox Testing & Execution
- `POST /api/integrations/:id/tests`
  - **Body**: `{ environment: "sandbox"|"production" }` (Rejects `"production"` with HTTP `403` if sandbox tests have not passed).
  - Executes the 10-point test suite and returns `{ testRun, securityScan, logs }`.
- `GET /api/integrations/:id/tests` — Returns test run history and latest results.
- `POST /api/integrations/:id/sandbox` — Simulates isolated sandbox execution (`node:22-alpine`) and returns normalized sample payloads + logs.

### 6. Deployment, Rollback & Logs
- `POST /api/integrations/:id/deploy`
  - **Body**: `{ approved: true, approvalNote? }`
  - **Mandatory Gates**: Returns HTTP `403` unless `latestTestRun.failedTests === 0` AND `latestSecurityScan.criticalChecks === 0` AND `approved === true`.
- `POST /api/integrations/:id/rollback` — Demotes active production integration back to `SANDBOX` and records an audit event.
- `GET /api/integrations/:id/logs` — Returns `{ runtimeLogs, auditLogs }` with sensitive headers/tokens redacted.

### 7. Security Center & Settings
- `GET /api/security/checks` — Returns 6-domain Green/Yellow/Red checklist and scan history.
- `POST /api/security/ssrf-test` — Interactive SSRF URL validator.
- `POST /api/security/prompt-test` — Interactive prompt-injection sanitizer test.
- `GET /api/audit-logs` — Returns global control-plane audit logs.
- `GET /api/settings` & `PUT /api/settings` — Read/update AI provider, model, SSRF guard, and sandbox timeout settings.

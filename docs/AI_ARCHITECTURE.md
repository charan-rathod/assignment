# AI Architecture — Documentation-to-Production Pipeline

## 14-Stage Workflow

```
USER INPUT
    |
    v
DOCUMENTATION INGESTION (SSRF Guard + Size/MIME Limits)
    |
    v
DOCUMENTATION PARSER (Sanitization + Prompt Injection Neutralization)
    |
    v
API SPECIFICATION EXTRACTION (Deterministic OpenAPI / RAG Profile)
    |
    v
STRUCTURED API REPRESENTATION (Intermediate Representation - IR)
    |
    v
LLM REASONING AND CODE GENERATION (Provider-Independent Adapter + Zod)
    |
    v
GENERATED CODE (12 Modular TypeScript Files + Vitest Suite)
    |
    v
STATIC ANALYSIS AND SECURITY SCANNING (AST Rules + Secret Leak Check)
    |
    v
TYPE CHECKING AND UNIT TESTING (TypeScript Compiler Program + Vitest)
    |
    v
ISOLATED SANDBOX EXECUTION (10-Point Suite + Ephemeral Container)
    |
    v
VALIDATION RESULTS (Pass / Warning / Fail + Suggested Fixes)
    |
    v
USER APPROVAL (Permission Review + Explicit Confirmation Modal)
    |
    v
PRODUCTION DEPLOYMENT (Controlled Promotion + Deployment ID)
    |
    v
MONITORING (Redacted Correlation Logs + Audit Trail + Rollback)
```

## Stage-by-Stage Explanation

1. **User Input**: Customers enter a documentation URL (e.g., Calendly Developer Docs), upload an OpenAPI JSON/YAML spec, or select a curated SaaS preset.
2. **Documentation Ingestion**: `ssrfGuard.ts` validates protocol (`http`/`https`), blocks embedded URL credentials, rejects `localhost`, RFC1918 private subnets (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local/cloud metadata (`169.254.169.254`), and internal DNS targets. Payload size is capped at 2 MB.
3. **Documentation Parser**: `promptSanitizer.ts` treats all imported documentation as untrusted data—stripping `<script>` tags, control bytes, and neutralizing prompt-injection directives (`ignore previous instructions`, `print process.env`, `child_process`).
4. **API Specification Extraction**:
   - **Deterministic Path**: When OpenAPI JSON or YAML is uploaded, `js-yaml` / `JSON.parse` deterministically extracts `servers`, `paths`, `components.securitySchemes`, parameters, and `200` response schemas.
   - **RAG / Profile Path**: When HTML/portal docs are referenced (such as Calendly API v2), curated retrieval profiles extract verified endpoints (`/users/me`, `/organizations/{uuid}`, `/organization_memberships`, `/scheduled_events`, `/scheduled_events/{event_uuid}/invitees`, `/activity_log_entries`) without hallucinating unsupported endpoints.
5. **Structured API Representation (IR)**: All extracted data is normalized into `ApiDocumentationRecord`, capturing `baseUrl`, `authTypes`, `paginationStyle`, `rateLimitPolicy`, `extractedEndpoints`, `capabilities`, and `contentHash` (SHA-256).
6. **LLM Reasoning & Code Generation**: The `AIProviderAdapter` (`backend/src/ai/provider.ts`) uses structured JSON outputs validated via Zod (`StructuredAIResponseSchema`) and feeds the IR + selected capabilities into deterministic TypeScript synthesis (`codeGenerator.ts`).
7. **Generated Code**: Produces 12 readable TypeScript files: `config.ts`, `types.ts`, `errors.ts`, `logger.ts`, `rateLimiter.ts`, `pagination.ts`, `auth.ts`, `client.ts`, `users.ts`, `events.ts`, `index.ts`, and `tests/integration.test.ts`.
8. **Static Analysis & Security Scanning**: `staticAnalyzer.ts` runs regex/AST rules blocking `eval`, `new Function`, `child_process`, `fs.writeFileSync`, hardcoded secrets, plaintext `http://`, and `process.env` dumps.
9. **Type Checking & Unit Testing**: TypeScript's compiler API (`ts.createProgram`) verifies syntactic validity across all generated `.ts` modules before sandbox execution.
10. **Isolated Sandbox Execution**: `sandboxRunner.ts` executes 10 structured verification checks using sandbox Vault references and mocked non-production fixtures (mirroring `docker-compose.yml`'s `node:22-alpine`, `network_mode: none`, `256m` memory cap).
11. **Validation Results**: Returns per-test pass/fail/warning status, timing, assertions, error details, and actionable suggested fixes.
12. **User Approval**: Deployment UI displays exact OAuth scopes, data capabilities, test summary, and requires an explicit checkbox confirmation.
13. **Production Deployment**: Generates an immutable `DeploymentRecord` with a unique `dep-*` ID, timestamps, and promotes environment state.
14. **Monitoring & Rollback**: Streams redacted correlation-ID logs (`[REDACTED]` tokens) and supports instant rollback to `SANDBOX`.

## Traceability

Every `GeneratedFileRecord` persists a `docTraceability` array linking each generated TypeScript module directly back to the exact API endpoints and IR policies from which it was synthesized.

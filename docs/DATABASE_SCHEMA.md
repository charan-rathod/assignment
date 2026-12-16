# Database Schema & ER Diagram

The PostgreSQL 16 schema is defined in [schema.sql](../backend/src/db/schema.sql) with 11 relational tables, foreign key cascades, check constraints, and indexes. Plaintext credentials are **never** stored; `authentication_configs` persists KMS-backed Vault secret references (`vault_secret_ref`).

## Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ integrations : owns
    users ||--o{ test_runs : triggers
    users ||--o{ deployments : approves
    users ||--o{ audit_logs : performs

    integrations ||--o| api_documentation : has
    integrations ||--o| authentication_configs : configures
    integrations ||--o{ generated_files : contains
    integrations ||--o{ test_runs : executes
    integrations ||--o{ security_scans : undergoes
    integrations ||--o{ deployments : promotes
    integrations ||--o{ integration_logs : emits
    integrations ||--o{ audit_logs : tracks

    test_runs ||--o{ test_results : records
    test_runs ||--o{ deployments : gates
```

## Core Tables Summary

| Table | Purpose | Key Constraints / Security |
| :--- | :--- | :--- |
| `users` | Workspace engineers, admins, and security reviewers | Unique `email`, role `CHECK` constraint |
| `integrations` | Top-level SaaS connector lifecycle & environment | `environment` defaults to `'sandbox'`; indexed on `status`, `app_name` |
| `api_documentation` | Extracted endpoints, schemas, rate limits, & IR | `raw_size_bytes <= 5MB`, `ssrf_verified`, `prompt_injection_flagged` |
| `authentication_configs` | OAuth2 / API Key / Bearer / Basic configuration | Stores `vault_secret_ref` & `kms_key_id` only; zero plaintext secrets |
| `generated_files` | Versioned TypeScript modules & unit tests | Unique `(integration_id, file_path)`, SHA-256 hash, `doc_traceability` |
| `test_runs` | Execution headers for 10-point validation suites | Tracks `environment`, pass/fail/warning counts, duration |
| `test_results` | Individual test case outcomes, errors, & fixes | Status `CHECK` (`passed`, `failed`, `warning`, `not_executed`) |
| `security_scans` | Static AST, SSRF, typecheck, & secret-leak scans | `overall_status` (`green`, `yellow`, `red`) |
| `deployments` | Production promotion history & rollback records | Links to `test_run_id` and `approved_by` |
| `audit_logs` | Immutable control-plane audit trail | Indexed by `created_at DESC` and `integration_id` |
| `integration_logs` | Redacted runtime HTTP telemetry | Stores `correlation_id` and `redacted_context` JSONB |

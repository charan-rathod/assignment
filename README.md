# CloudEagle AI-Generated Integration Builder

> **"Turn API documentation into production-ready integrations with AI."**

- **Live Application**: https://assignment-lbt0.onrender.com/
- **Backend Health Check**: https://assignment-lbt0.onrender.com/api/health
- **GitHub Repository**: https://github.com/charan-rathod/assignment

An enterprise-grade full-stack interactive prototype that ingests SaaS API documentation (URLs or OpenAPI JSON/YAML), analyzes endpoints and auth requirements, generates modular production-style TypeScript integrations, validates them via static AST analysis and an isolated 10-point sandbox suite, and enforces gated human-approved production deployment with audit trails and rollback.

---

## Key Features

- **Main Integration Dashboard**: Live KPI summary cards, recent integrations across **Calendly, Slack, Salesforce, Jira, and Notion**, status badges, sync timestamps, and real-time audit activity feed.
- **5-Step AI Integration Wizard**:
  1. **Application Details**: URL input (preconfigured with Calendly Developer Docs), OpenAPI JSON/YAML upload, or curated SaaS presets.
  2. **AI Documentation Analysis**: Extracts authentic endpoints, methods, auth mechanisms, pagination style, rate limits, and response schemas with click-to-inspect endpoint modal.
  3. **Vault-Backed Authentication**: Supports OAuth 2.0, API Key, Bearer Token, and Basic Auth using KMS-backed `vault://` secret references—zero plaintext credentials.
  4. **Capability Selection**: Granular cards (e.g., Calendly Current User, Organization Info, Scheduled Events, Event Invitees, and Enterprise Activity Logs where supported).
  5. **10-Stage AI Code Generation**: Synthesizes 12 modular TypeScript files + Vitest unit tests with real-time stage progression.
- **Generated Code Workspace (Monaco Editor)**: File explorer (`client.ts`, `auth.ts`, `users.ts`, `events.ts`, `pagination.ts`, `rateLimiter.ts`, `errors.ts`, `logger.ts`, `types.ts`, `config.ts`, `index.ts`, `tests/integration.test.ts`), documentation traceability, copy, `.zip` export, TypeScript validation, and AI Modify/Explain assistant.
- **Sandbox Testing Center**: Defaults strictly to `SANDBOX`, executes 10 comprehensive validation checks (auth, connectivity, user retrieval, data mapping, pagination, rate limiting, error handling, log redaction, security, health), and displays runtime redacted logs.
- **Zero-Trust Security Center**: SSRF guard (blocks `localhost`, RFC1918, cloud metadata `169.254.169.254`), prompt-injection sanitization, static AST analysis, 6-domain Green/Yellow/Red security checklist, Vault rotation, and interactive SSRF & Prompt Injection live testers.
- **Controlled Production Deployment**: 6-stage pipeline locked behind mandatory sandbox + security gates, explicit confirmation modal, unique deployment IDs, health monitoring, and one-click rollback.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, React Router v7, `@monaco-editor/react`
- **Backend**: Node.js, Express.js, TypeScript, Zod, `js-yaml`, `jszip`, TypeScript Compiler API
- **Data & Async**: PostgreSQL 16 (`backend/src/db/schema.sql`), Redis + BullMQ (`jobQueue.ts`), Docker Compose (`docker-compose.yml`) with automatic zero-config local demo store fallback
- **Testing**: Vitest + Supertest

---

## Documentation Deliverables

- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [AI Architecture (14-Stage Pipeline)](docs/AI_ARCHITECTURE.md)
- [Security Architecture & Safeguards](docs/SECURITY_ARCHITECTURE.md)
- [AI Model Selection & Abstraction](docs/MODEL_SELECTION.md)
- [Backend API Documentation](docs/API_DOCUMENTATION.md)
- [Database Schema & ER Diagram](docs/DATABASE_SCHEMA.md) & [PostgreSQL DDL](backend/src/db/schema.sql)
- [Figma-Ready Design System](docs/FIGMA_DESIGN_SYSTEM.md)

---

## Quick Start (Demo Mode)

Demo mode works **out of the box** without requiring external AI API keys, PostgreSQL, or Redis—while supporting all of them when configured via `.env`.

### 1. Install Dependencies
```bash
npm install
```

### 2. Optional Environment Setup
```bash
cp .env.example .env
```
By default `AI_PROVIDER=mock` and `USE_IN_MEMORY_DB=true` are enabled so the full interactive demo runs immediately. To use live PostgreSQL + Redis + Sandbox container template:
```bash
docker compose up -d postgres redis
```
And set `USE_IN_MEMORY_DB=false` in `.env`.

### 3. Run Backend & Frontend Concurrently
```bash
npm run dev
```
- **Frontend UI**: http://localhost:5173
- **Backend API**: http://localhost:4000/api/health

### 4. Run Tests & Typechecks
```bash
npm run typecheck
npm run test --workspace=backend
npm run build
```

---

## Recommended Demo Walkthrough (Calendly)

1. Open **Overview** (`http://localhost:5173`) to inspect pre-seeded Calendly, Slack, Salesforce, Jira, and Notion integrations.
2. Click **Create Integration**, select **Calendly** (URL: `https://developer.calendly.com/api-docs/4b402d5ab3edd-calendly-developer`), and click **Analyze API Documentation**.
3. Inspect extracted Calendly endpoints (`/users/me`, `/organizations/{uuid}`, `/organization_memberships`, `/scheduled_events`, `/scheduled_events/{event_uuid}/invitees`, `/activity_log_entries`), configure OAuth 2.0 Vault reference, select capabilities, and run **AI Code Generation**.
4. Open the **Code Workspace** to browse generated TypeScript files in Monaco Editor, ask AI to modify/explain code, or download the `.zip` project.
5. Open **Test Center**, keep `SANDBOX` selected, and click **Run All Tests** to verify all 10 checks pass.
6. Visit **Security** to test the live **SSRF Guard** (`http://169.254.169.254/latest/meta-data`) and **Prompt Injection Sanitizer**.
7. Open **Deployment**, review requested permissions, confirm the modal, deploy to simulated production, and verify **Activity Logs** or test **Rollback**.

---

## Known Limitations

- Simulated production deployments and sandbox SaaS API calls use deterministic mock responses rather than calling live third-party Calendly/Slack production tenants.
- When `AI_PROVIDER=mock` is active, code modifications use deterministic rule-based synthesis; set `OPENAI_API_KEY` (and `AI_PROVIDER=openai`) for live LLM synthesis.
- Full OS-level container execution of generated code requires Docker Desktop running (`docker-compose.yml` includes the isolated `node:22-alpine` sandbox definition).

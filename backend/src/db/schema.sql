-- CloudEagle AI-Generated Integration Builder
-- PostgreSQL 16 Schema (11 core tables with constraints, indexes, and secret-reference isolation)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'engineer' CHECK (role IN ('admin', 'engineer', 'security_reviewer', 'viewer')),
  organization VARCHAR(255) NOT NULL DEFAULT 'CloudEagle Demo Org',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Integrations
CREATE TABLE IF NOT EXISTS integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  app_name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status VARCHAR(40) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'analyzing', 'generated', 'testing', 'validated', 'active', 'failed', 'rolled_back')),
  environment VARCHAR(20) NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  selected_capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_provider VARCHAR(40) NOT NULL DEFAULT 'mock',
  ai_model VARCHAR(80) NOT NULL DEFAULT 'gpt-5.2-codex',
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integrations_status ON integrations(status);
CREATE INDEX IF NOT EXISTS idx_integrations_app_name ON integrations(app_name);
CREATE INDEX IF NOT EXISTS idx_integrations_updated_at ON integrations(updated_at DESC);

-- 3. API Documentation (Ingested + Intermediate Representation)
CREATE TABLE IF NOT EXISTS api_documentation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  source_type VARCHAR(30) NOT NULL CHECK (source_type IN ('url', 'openapi_json', 'openapi_yaml', 'preset')),
  source_url TEXT,
  content_hash VARCHAR(64) NOT NULL,
  raw_size_bytes INTEGER NOT NULL DEFAULT 0 CHECK (raw_size_bytes <= 5242880),
  ssrf_verified BOOLEAN NOT NULL DEFAULT TRUE,
  prompt_injection_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  base_url TEXT NOT NULL,
  auth_types JSONB NOT NULL DEFAULT '[]'::jsonb,
  pagination_style VARCHAR(40) NOT NULL DEFAULT 'cursor',
  rate_limit_policy JSONB NOT NULL DEFAULT '{}'::jsonb,
  extracted_endpoints JSONB NOT NULL DEFAULT '[]'::jsonb,
  extracted_resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_summary TEXT NOT NULL DEFAULT '',
  ir_schema JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (integration_id)
);

-- 4. Authentication Configs (Strictly stores Vault/KMS secret references, NEVER plaintext credentials)
CREATE TABLE IF NOT EXISTS authentication_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  auth_type VARCHAR(30) NOT NULL CHECK (auth_type IN ('oauth2', 'api_key', 'bearer', 'basic')),
  vault_secret_ref VARCHAR(255) NOT NULL,
  kms_key_id VARCHAR(120) NOT NULL DEFAULT 'ce-kms-demo-key-v1',
  oauth_client_id_ref VARCHAR(255),
  oauth_redirect_url TEXT,
  oauth_authorize_url TEXT,
  oauth_token_url TEXT,
  scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  connection_status VARCHAR(30) NOT NULL DEFAULT 'configured_sandbox' CHECK (connection_status IN ('unconfigured', 'configured_sandbox', 'verified_sandbox', 'verified_prod', 'revoked')),
  last_rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  token_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (integration_id)
);

-- 5. Generated Files
CREATE TABLE IF NOT EXISTS generated_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  file_path VARCHAR(255) NOT NULL,
  language VARCHAR(30) NOT NULL DEFAULT 'typescript',
  content TEXT NOT NULL,
  sha256_hash VARCHAR(64) NOT NULL,
  doc_traceability JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (integration_id, file_path)
);

CREATE INDEX IF NOT EXISTS idx_generated_files_integration ON generated_files(integration_id);

-- 6. Test Runs
CREATE TABLE IF NOT EXISTS test_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  environment VARCHAR(20) NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  status VARCHAR(30) NOT NULL DEFAULT 'running' CHECK (status IN ('queued', 'running', 'passed', 'failed', 'warning')),
  total_tests INTEGER NOT NULL DEFAULT 0,
  passed_tests INTEGER NOT NULL DEFAULT 0,
  failed_tests INTEGER NOT NULL DEFAULT 0,
  warning_tests INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  triggered_by UUID REFERENCES users(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_test_runs_integration ON test_runs(integration_id, started_at DESC);

-- 7. Test Results
CREATE TABLE IF NOT EXISTS test_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_run_id UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
  integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  test_key VARCHAR(80) NOT NULL,
  test_name VARCHAR(160) NOT NULL,
  category VARCHAR(60) NOT NULL,
  status VARCHAR(30) NOT NULL CHECK (status IN ('passed', 'failed', 'warning', 'not_executed')),
  execution_time_ms INTEGER NOT NULL DEFAULT 0,
  error_details TEXT,
  suggested_fix TEXT,
  assertions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_test_results_run ON test_results(test_run_id);

-- 8. Security Scans
CREATE TABLE IF NOT EXISTS security_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID REFERENCES integrations(id) ON DELETE CASCADE,
  scan_type VARCHAR(40) NOT NULL CHECK (scan_type IN ('static_ast', 'dependency_cve', 'ssrf_check', 'prompt_injection', 'typecheck', 'secret_leak')),
  overall_status VARCHAR(20) NOT NULL CHECK (overall_status IN ('green', 'yellow', 'red')),
  findings JSONB NOT NULL DEFAULT '[]'::jsonb,
  passed_checks INTEGER NOT NULL DEFAULT 0,
  warning_checks INTEGER NOT NULL DEFAULT 0,
  critical_checks INTEGER NOT NULL DEFAULT 0,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_scans_integration ON security_scans(integration_id, scanned_at DESC);

-- 9. Deployments
CREATE TABLE IF NOT EXISTS deployments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  environment VARCHAR(20) NOT NULL CHECK (environment IN ('sandbox', 'production')),
  status VARCHAR(30) NOT NULL CHECK (status IN ('pending_approval', 'deployed', 'rolled_back', 'failed')),
  requested_permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_accessed JSONB NOT NULL DEFAULT '[]'::jsonb,
  security_status VARCHAR(20) NOT NULL,
  test_run_id UUID REFERENCES test_runs(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approval_note TEXT,
  deployed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rolled_back_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_deployments_integration ON deployments(integration_id, deployed_at DESC);

-- 10. Audit Logs (Immutable control-plane trail)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_email VARCHAR(255) NOT NULL DEFAULT 'system@cloudeagle.ai',
  integration_id UUID REFERENCES integrations(id) ON DELETE SET NULL,
  action VARCHAR(120) NOT NULL,
  resource_type VARCHAR(80) NOT NULL,
  resource_id VARCHAR(120),
  severity VARCHAR(20) NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_integration ON audit_logs(integration_id);

-- 11. Integration Logs (Runtime execution telemetry, strictly redacted)
CREATE TABLE IF NOT EXISTS integration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  environment VARCHAR(20) NOT NULL CHECK (environment IN ('sandbox', 'production')),
  correlation_id VARCHAR(80) NOT NULL,
  level VARCHAR(20) NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error')),
  http_method VARCHAR(10),
  endpoint TEXT,
  status_code INTEGER,
  duration_ms INTEGER,
  message TEXT NOT NULL,
  redacted_context JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integration_logs_integration ON integration_logs(integration_id, created_at DESC);

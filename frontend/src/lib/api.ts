import {
  AIProviderName,
  ApiDocumentationRecord,
  AuditLogRecord,
  AuthConfigRecord,
  AuthType,
  DeploymentRecord,
  EnvironmentType,
  GeneratedFileRecord,
  IntegrationLogRecord,
  IntegrationRecord,
  SecurityScanRecord,
  TestRunRecord,
} from '@/types';

const API_BASE = '/api';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const resp = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data.message || `API request failed (${resp.status})`) as Error & {
      ssrfChecks?: { label: string; passed: boolean; detail: string }[];
      statusCode?: number;
    };
    err.ssrfChecks = data.ssrfChecks;
    err.statusCode = resp.status;
    throw err;
  }
  return data as T;
}

export const api = {
  getIntegrations: () =>
    request<{
      summary: { total: number; active: number; testing: number; failed: number };
      integrations: IntegrationRecord[];
    }>('/integrations'),

  getIntegration: (id: string) => request<{ integration: IntegrationRecord }>(`/integrations/${id}`),

  createIntegration: (payload: {
    name: string;
    appName: string;
    description?: string;
    sourceType?: 'url' | 'openapi_json' | 'openapi_yaml' | 'preset';
    sourceUrl?: string;
    rawContent?: string;
  }) =>
    request<{ integration: IntegrationRecord }>('/integrations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  analyzeDocumentation: (payload: {
    integrationId?: string;
    appName: string;
    sourceType: 'url' | 'openapi_json' | 'openapi_yaml' | 'preset';
    sourceUrl?: string;
    rawContent?: string;
  }) =>
    request<{
      documentation: ApiDocumentationRecord;
      ssrfChecks: { label: string; passed: boolean; detail: string }[];
    }>('/documentation/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveAuthConfig: (
    id: string,
    payload: {
      authType: AuthType;
      vaultSecretRef?: string;
      oauthRedirectUrl?: string;
      oauthAuthorizeUrl?: string;
      oauthTokenUrl?: string;
      scopes: string[];
      action?: 'save' | 'rotate' | 'revoke';
    }
  ) =>
    request<{ authConfig: AuthConfigRecord }>(`/integrations/${id}/auth`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  saveCapabilities: (id: string, selectedCapabilities: string[]) =>
    request<{ integration: IntegrationRecord }>(`/integrations/${id}/capabilities`, {
      method: 'PUT',
      body: JSON.stringify({ selectedCapabilities }),
    }),

  generateIntegration: (
    id: string,
    payload?: { selectedCapabilities?: string[]; aiProvider?: AIProviderName; aiModel?: string }
  ) =>
    request<{
      message: string;
      integration: IntegrationRecord;
      files: GeneratedFileRecord[];
      securityScan: SecurityScanRecord;
    }>(`/integrations/${id}/generate`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  getFiles: (id: string) => request<{ files: GeneratedFileRecord[] }>(`/integrations/${id}/files`),

  saveFile: (id: string, filePath: string, content: string) =>
    request<{ file: GeneratedFileRecord; securityScan: SecurityScanRecord }>(`/integrations/${id}/files`, {
      method: 'PUT',
      body: JSON.stringify({ filePath, content }),
    }),

  aiAssistFile: (
    id: string,
    payload: { mode: 'modify' | 'explain'; filePath: string; instruction: string; selectedSnippet?: string }
  ) =>
    request<{
      provider: string;
      model: string;
      response: { summary: string; rationale: string; modifiedContent?: string; explanation?: string };
      updatedFile?: GeneratedFileRecord;
      securityScan?: SecurityScanRecord;
    }>(`/integrations/${id}/files/ai-assist`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runTests: (id: string, environment: EnvironmentType = 'sandbox') =>
    request<{ testRun: TestRunRecord; securityScan: SecurityScanRecord; logs: IntegrationLogRecord[] }>(
      `/integrations/${id}/tests`,
      {
        method: 'POST',
        body: JSON.stringify({ environment }),
      }
    ),

  runSandbox: (id: string) =>
    request<{ testRun: TestRunRecord; sampleData: Record<string, unknown>; logs: IntegrationLogRecord[] }>(
      `/integrations/${id}/sandbox`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  deploy: (id: string, approvalNote?: string) =>
    request<{ message: string; deployment: DeploymentRecord; integration: IntegrationRecord }>(
      `/integrations/${id}/deploy`,
      {
        method: 'POST',
        body: JSON.stringify({ approved: true, approvalNote }),
      }
    ),

  rollback: (id: string) =>
    request<{ message: string; integration: IntegrationRecord }>(`/integrations/${id}/rollback`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  getIntegrationLogs: (id: string) =>
    request<{ runtimeLogs: IntegrationLogRecord[]; auditLogs: AuditLogRecord[] }>(`/integrations/${id}/logs`),

  getSecurityChecks: (integrationId?: string) =>
    request<{
      scans: SecurityScanRecord[];
      checklist: { domain: string; items: { label: string; status: 'green' | 'yellow' | 'red' }[] }[];
    }>(`/security/checks${integrationId ? `?integrationId=${encodeURIComponent(integrationId)}` : ''}`),

  testSsrf: (url: string) =>
    request<{ allowed: boolean; reason?: string; checks: { label: string; passed: boolean; detail: string }[] }>(
      '/security/ssrf-test',
      { method: 'POST', body: JSON.stringify({ url }) }
    ),

  testPromptSanitizer: (content: string) =>
    request<{ sanitizedText: string; injectionDetected: boolean; findings: string[] }>('/security/prompt-test', {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  getAuditLogs: () => request<{ logs: AuditLogRecord[] }>('/audit-logs'),

  getSettings: () =>
    request<{
      settings: {
        aiProvider: AIProviderName;
        aiModel: string;
        enforceSsrfGuard: boolean;
        defaultEnvironment: 'sandbox';
        sandboxTimeoutMs: number;
        maxPagesLimit: number;
        vaultMasterKeyId: string;
      };
      availableModels: {
        provider: AIProviderName;
        model: string;
        label: string;
        contextWindow: string;
        strengths: string[];
        recommended?: boolean;
      }[];
    }>('/settings'),

  updateSettings: (patch: Record<string, unknown>) =>
    request<{ settings: Record<string, unknown> }>('/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
};

export function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Never';
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

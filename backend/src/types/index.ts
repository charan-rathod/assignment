export type IntegrationStatus =
  | 'draft'
  | 'analyzing'
  | 'generated'
  | 'testing'
  | 'validated'
  | 'active'
  | 'failed'
  | 'rolled_back';

export type EnvironmentType = 'sandbox' | 'production';

export type AuthType = 'oauth2' | 'api_key' | 'bearer' | 'basic';

export type AIProviderName = 'mock' | 'openai' | 'anthropic' | 'gemini';

export type SecurityLight = 'green' | 'yellow' | 'red';

export type TestStatus = 'passed' | 'failed' | 'warning' | 'not_executed';

export interface ApiEndpointSpec {
  id: string;
  path: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  summary: string;
  description: string;
  resource: string;
  status: 'supported' | 'beta' | 'restricted' | 'deprecated';
  requiredScopes: string[];
  queryParams?: { name: string; type: string; required: boolean; description: string }[];
  responseSchema: Record<string, unknown>;
  paginationSupported: boolean;
  rateLimitWeight?: number;
  docAnchor?: string;
}

export interface ApiCapability {
  id: string;
  name: string;
  description: string;
  requiredPermissions: string[];
  relatedEndpoints: string[];
  dataCategory: 'identity' | 'organization' | 'events' | 'activity' | 'billing';
  supported: boolean;
  supportNote?: string;
}

export interface RateLimitPolicy {
  requestsPerMinute: number;
  burstLimit?: number;
  strategy: 'token_bucket' | 'sliding_window' | 'fixed_window';
  retryAfterHeader: string;
  remainingHeader?: string;
  resetHeader?: string;
}

export interface ApiDocumentationRecord {
  id: string;
  integrationId: string;
  sourceType: 'url' | 'openapi_json' | 'openapi_yaml' | 'preset';
  sourceUrl?: string;
  contentHash: string;
  rawSizeBytes: number;
  ssrfVerified: boolean;
  promptInjectionFlagged: boolean;
  promptInjectionFindings: string[];
  baseUrl: string;
  authTypes: AuthType[];
  paginationStyle: 'cursor' | 'page_token' | 'offset' | 'link_header';
  rateLimitPolicy: RateLimitPolicy;
  extractedEndpoints: ApiEndpointSpec[];
  extractedResources: string[];
  capabilities: ApiCapability[];
  aiSummary: string;
  irSchema: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface AuthConfigRecord {
  id: string;
  integrationId: string;
  authType: AuthType;
  vaultSecretRef: string;
  kmsKeyId: string;
  oauthClientIdRef?: string;
  oauthRedirectUrl?: string;
  oauthAuthorizeUrl?: string;
  oauthTokenUrl?: string;
  scopes: string[];
  connectionStatus: 'unconfigured' | 'configured_sandbox' | 'verified_sandbox' | 'verified_prod' | 'revoked';
  lastRotatedAt: string;
  tokenExpiresAt?: string;
  updatedAt: string;
}

export interface GeneratedFileRecord {
  id: string;
  integrationId: string;
  filePath: string;
  language: 'typescript' | 'json' | 'markdown';
  content: string;
  sha256Hash: string;
  docTraceability: string[];
  version: number;
  updatedAt: string;
}

export interface TestCaseResult {
  id: string;
  testKey: string;
  testName: string;
  category: string;
  status: TestStatus;
  executionTimeMs: number;
  errorDetails?: string;
  suggestedFix?: string;
  assertions: { label: string; passed: boolean; detail?: string }[];
}

export interface TestRunRecord {
  id: string;
  integrationId: string;
  environment: EnvironmentType;
  status: 'queued' | 'running' | 'passed' | 'failed' | 'warning';
  totalTests: number;
  passedTests: number;
  failedTests: number;
  warningTests: number;
  durationMs: number;
  startedAt: string;
  completedAt?: string;
  results: TestCaseResult[];
}

export interface SecurityFinding {
  id: string;
  domain: 'documentation' | 'generated_code' | 'credentials' | 'api' | 'deployment' | 'monitoring';
  title: string;
  status: SecurityLight;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  filePath?: string;
  lineNumber?: number;
  remediation: string;
}

export interface SecurityScanRecord {
  id: string;
  integrationId?: string;
  overallStatus: SecurityLight;
  passedChecks: number;
  warningChecks: number;
  criticalChecks: number;
  typecheckPassed: boolean;
  typecheckErrors: string[];
  findings: SecurityFinding[];
  scannedAt: string;
}

export interface DeploymentRecord {
  id: string;
  integrationId: string;
  environment: EnvironmentType;
  status: 'pending_approval' | 'deployed' | 'rolled_back' | 'failed';
  requestedPermissions: string[];
  dataAccessed: string[];
  securityStatus: SecurityLight;
  testRunId?: string;
  approvedBy: string;
  approvalNote?: string;
  deployedAt: string;
  rolledBackAt?: string;
}

export interface AuditLogRecord {
  id: string;
  actorEmail: string;
  integrationId?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  severity: 'info' | 'warning' | 'critical';
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface IntegrationLogRecord {
  id: string;
  integrationId: string;
  environment: EnvironmentType;
  correlationId: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  httpMethod?: string;
  endpoint?: string;
  statusCode?: number;
  durationMs?: number;
  message: string;
  redactedContext: Record<string, unknown>;
  createdAt: string;
}

export interface IntegrationRecord {
  id: string;
  name: string;
  appName: string;
  description: string;
  status: IntegrationStatus;
  environment: EnvironmentType;
  selectedCapabilities: string[];
  aiProvider: AIProviderName;
  aiModel: string;
  lastSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
  documentation?: ApiDocumentationRecord;
  authConfig?: AuthConfigRecord;
  files?: GeneratedFileRecord[];
  latestTestRun?: TestRunRecord;
  latestSecurityScan?: SecurityScanRecord;
  deployments?: DeploymentRecord[];
}

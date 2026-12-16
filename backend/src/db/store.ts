import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import {
  AIProviderName,
  AuditLogRecord,
  AuthConfigRecord,
  DeploymentRecord,
  GeneratedFileRecord,
  IntegrationLogRecord,
  IntegrationRecord,
  SecurityScanRecord,
  TestRunRecord,
} from '../types/index.js';
import { analyzeApiDocumentation } from '../services/docAnalyzer.js';
import { generateIntegrationFiles } from '../ai/codeGenerator.js';
import { runStaticSecurityAnalysis } from '../security/staticAnalyzer.js';
import { executeSandboxTestSuite } from '../services/sandboxRunner.js';

export interface PlatformSettings {
  aiProvider: AIProviderName;
  aiModel: string;
  enforceSsrfGuard: boolean;
  defaultEnvironment: 'sandbox';
  sandboxTimeoutMs: number;
  maxPagesLimit: number;
  vaultMasterKeyId: string;
}

class IntegrationStore {
  private integrations = new Map<string, IntegrationRecord>();
  private auditLogs: AuditLogRecord[] = [];
  private integrationLogs = new Map<string, IntegrationLogRecord[]>();
  private testRuns = new Map<string, TestRunRecord[]>();
  private securityScans = new Map<string, SecurityScanRecord[]>();
  private pgPool: Pool | null = null;
  public pgConnected = false;

  public settings: PlatformSettings = {
    aiProvider: (process.env.AI_PROVIDER as AIProviderName) || 'mock',
    aiModel: process.env.AI_MODEL || 'gpt-5.2-codex',
    enforceSsrfGuard: true,
    defaultEnvironment: 'sandbox',
    sandboxTimeoutMs: 10000,
    maxPagesLimit: 50,
    vaultMasterKeyId: process.env.VAULT_MASTER_KEY_ID || 'ce-kms-demo-key-v1',
  };

  async init(): Promise<void> {
    if (process.env.DATABASE_URL && process.env.USE_IN_MEMORY_DB !== 'true') {
      try {
        this.pgPool = new Pool({
          connectionString: process.env.DATABASE_URL,
          connectionTimeoutMillis: 1500,
        });
        await this.pgPool.query('SELECT 1');
        const schemaPath = path.resolve(process.cwd(), 'src/db/schema.sql');
        if (fs.existsSync(schemaPath)) {
          const ddl = fs.readFileSync(schemaPath, 'utf8');
          await this.pgPool.query(ddl);
        }
        this.pgConnected = true;
      } catch {
        this.pgPool = null;
        this.pgConnected = false;
      }
    }

    if (this.integrations.size === 0) {
      await this.seedDemoData();
    }
  }

  private async seedDemoData(): Promise<void> {
    const now = Date.now();

    // 1. Calendly (Primary Demo — pre-configured in 'validated' sandbox-ready state so every page works immediately, plus user can create a fresh one in the wizard!)
    const calendlyId = '11111111-1111-4111-8111-111111111101';
    const calDoc = (
      await analyzeApiDocumentation({
        integrationId: calendlyId,
        appName: 'Calendly',
        sourceType: 'url',
        sourceUrl: 'https://developer.calendly.com/api-docs/4b402d5ab3edd-calendly-developer',
      })
    ).documentation;

    const calAuth: AuthConfigRecord = {
      id: uuidv4(),
      integrationId: calendlyId,
      authType: 'oauth2',
      vaultSecretRef: 'vault://cloudeagle/sandbox/calendly/oauth_secret_v1',
      kmsKeyId: this.settings.vaultMasterKeyId,
      oauthClientIdRef: 'vault://cloudeagle/sandbox/calendly/client_id',
      oauthRedirectUrl: 'https://app.cloudeagle.ai/oauth/callback/calendly',
      oauthAuthorizeUrl: 'https://auth.calendly.com/oauth/authorize',
      oauthTokenUrl: 'https://auth.calendly.com/oauth/token',
      scopes: ['default'],
      connectionStatus: 'verified_sandbox',
      lastRotatedAt: new Date(now - 86400_000 * 3).toISOString(),
      tokenExpiresAt: new Date(now + 3600_000 * 24).toISOString(),
      updatedAt: new Date(now - 600_000).toISOString(),
    };

    const calCaps = ['cap-current-user', 'cap-organization-info', 'cap-scheduled-events', 'cap-event-invitees', 'cap-activity-usage'];
    const calFiles = generateIntegrationFiles({
      integrationId: calendlyId,
      appName: 'Calendly',
      documentation: calDoc,
      authConfig: calAuth,
      selectedCapabilities: calCaps,
    });

    const calRecord: IntegrationRecord = {
      id: calendlyId,
      name: 'Calendly Scheduling & Usage Sync',
      appName: 'Calendly',
      description: 'Automated Calendly API v2 integration syncing users, organization memberships, scheduled events, invitees, and Enterprise activity logs.',
      status: 'validated',
      environment: 'sandbox',
      selectedCapabilities: calCaps,
      aiProvider: 'mock',
      aiModel: 'gpt-5.2-codex',
      lastSyncedAt: new Date(now - 180_000).toISOString(),
      createdAt: new Date(now - 86400_000 * 2).toISOString(),
      updatedAt: new Date(now - 180_000).toISOString(),
      documentation: calDoc,
      authConfig: calAuth,
      files: calFiles,
      deployments: [],
    };

    const calScan = runStaticSecurityAnalysis(calFiles, {
      integrationId: calendlyId,
      ssrfVerified: true,
      promptInjectionFlagged: false,
      hasVaultRef: true,
      sandboxPassed: true,
    });
    const calRun = executeSandboxTestSuite(calRecord, 'sandbox');
    calRecord.latestSecurityScan = calScan;
    calRecord.latestTestRun = calRun.testRun;
    this.integrations.set(calendlyId, calRecord);
    this.securityScans.set(calendlyId, [calScan]);
    this.testRuns.set(calendlyId, [calRun.testRun]);
    this.integrationLogs.set(calendlyId, calRun.logs);

    // 2. Slack (Active in Production)
    await this.seedApp({
      id: '11111111-1111-4111-8111-111111111102',
      name: 'Slack Workspace License & Access Sync',
      appName: 'Slack',
      description: 'Syncs Slack workspace users, roles, and access logs for SaaS spend optimization.',
      docUrl: 'https://api.slack.com/web',
      status: 'active',
      environment: 'production',
      authType: 'oauth2',
      scopes: ['users:read', 'users:read.email', 'team:read'],
      minutesAgo: 12,
      deployed: true,
    });

    // 3. Salesforce (Active in Production)
    await this.seedApp({
      id: '11111111-1111-4111-8111-111111111103',
      name: 'Salesforce CRM Seat Governance',
      appName: 'Salesforce',
      description: 'Monitors Salesforce user licenses, permission sets, and daily API limits.',
      docUrl: 'https://developer.salesforce.com/docs/atlas.en-us.api_rest.meta/api_rest',
      status: 'active',
      environment: 'production',
      authType: 'oauth2',
      scopes: ['api', 'refresh_token'],
      minutesAgo: 38,
      deployed: true,
    });

    // 4. Jira (In Testing)
    await this.seedApp({
      id: '11111111-1111-4111-8111-111111111104',
      name: 'Jira Cloud User & Audit Connector',
      appName: 'Jira',
      description: 'Atlassian Jira Cloud REST v3 integration for license reclamation and audit records.',
      docUrl: 'https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/',
      status: 'testing',
      environment: 'sandbox',
      authType: 'oauth2',
      scopes: ['read:jira-user', 'read:audit-log:jira'],
      minutesAgo: 95,
      deployed: false,
    });

    // 5. Notion (Failed Sandbox Test — demonstrates troubleshooting & suggested fixes)
    await this.seedApp({
      id: '11111111-1111-4111-8111-111111111105',
      name: 'Notion Workspace Member Discovery',
      appName: 'Notion',
      description: 'Discovers Notion workspace members and guest seats via Notion API v1.',
      docUrl: 'https://developers.notion.com/reference/intro',
      status: 'failed',
      environment: 'sandbox',
      authType: 'bearer',
      scopes: ['read_user_info'],
      minutesAgo: 185,
      deployed: false,
      revokeVault: true,
    });

    this.addAuditLog({
      actorEmail: 'charan.rathod@cloudeagle.ai',
      integrationId: calendlyId,
      action: 'SANDBOX_VALIDATION_PASSED',
      resourceType: 'test_run',
      resourceId: calRun.testRun.id,
      severity: 'info',
      metadata: { appName: 'Calendly', passedTests: calRun.testRun.passedTests, totalTests: calRun.testRun.totalTests },
    });
  }

  private async seedApp(opts: {
    id: string;
    name: string;
    appName: string;
    description: string;
    docUrl: string;
    status: IntegrationRecord['status'];
    environment: IntegrationRecord['environment'];
    authType: AuthConfigRecord['authType'];
    scopes: string[];
    minutesAgo: number;
    deployed: boolean;
    revokeVault?: boolean;
  }): Promise<void> {
    const now = Date.now();
    const doc = (
      await analyzeApiDocumentation({
        integrationId: opts.id,
        appName: opts.appName,
        sourceType: 'url',
        sourceUrl: opts.docUrl,
      })
    ).documentation;

    const auth: AuthConfigRecord = {
      id: uuidv4(),
      integrationId: opts.id,
      authType: opts.authType,
      vaultSecretRef: opts.revokeVault
        ? 'revoked://missing-token'
        : `vault://cloudeagle/${opts.environment}/${opts.appName.toLowerCase()}/token_v1`,
      kmsKeyId: this.settings.vaultMasterKeyId,
      oauthRedirectUrl: `https://app.cloudeagle.ai/oauth/callback/${opts.appName.toLowerCase()}`,
      scopes: opts.scopes,
      connectionStatus: opts.revokeVault
        ? 'revoked'
        : opts.deployed
          ? 'verified_prod'
          : 'verified_sandbox',
      lastRotatedAt: new Date(now - 86400_000 * 5).toISOString(),
      updatedAt: new Date(now - opts.minutesAgo * 60_000).toISOString(),
    };

    const caps = doc.capabilities.map((c) => c.id);
    const files = generateIntegrationFiles({
      integrationId: opts.id,
      appName: opts.appName,
      documentation: doc,
      authConfig: auth,
      selectedCapabilities: caps,
    });

    const record: IntegrationRecord = {
      id: opts.id,
      name: opts.name,
      appName: opts.appName,
      description: opts.description,
      status: opts.status,
      environment: opts.environment,
      selectedCapabilities: caps,
      aiProvider: 'mock',
      aiModel: 'gpt-5.2-codex',
      lastSyncedAt: new Date(now - opts.minutesAgo * 60_000).toISOString(),
      createdAt: new Date(now - 86400_000 * 7).toISOString(),
      updatedAt: new Date(now - opts.minutesAgo * 60_000).toISOString(),
      documentation: doc,
      authConfig: auth,
      files,
      deployments: [],
    };

    const run = executeSandboxTestSuite(record, 'sandbox');
    const scan = runStaticSecurityAnalysis(files, {
      integrationId: opts.id,
      ssrfVerified: true,
      promptInjectionFlagged: false,
      hasVaultRef: !opts.revokeVault,
      sandboxPassed: run.testRun.failedTests === 0,
    });

    record.latestTestRun = run.testRun;
    record.latestSecurityScan = scan;

    if (opts.deployed) {
      record.deployments = [
        {
          id: `dep-${uuidv4().slice(0, 8)}`,
          integrationId: opts.id,
          environment: 'production',
          status: 'deployed',
          requestedPermissions: opts.scopes,
          dataAccessed: doc.capabilities.map((c) => c.name),
          securityStatus: scan.overallStatus,
          testRunId: run.testRun.id,
          approvedBy: 'charan.rathod@cloudeagle.ai',
          approvalNote: 'Verified sandbox tests and least-privilege scopes.',
          deployedAt: new Date(now - opts.minutesAgo * 60_000).toISOString(),
        },
      ];
    }

    this.integrations.set(opts.id, record);
    this.testRuns.set(opts.id, [run.testRun]);
    this.securityScans.set(opts.id, [scan]);
    this.integrationLogs.set(opts.id, run.logs);

    this.addAuditLog({
      actorEmail: opts.deployed ? 'charan.rathod@cloudeagle.ai' : 'system@cloudeagle.ai',
      integrationId: opts.id,
      action: opts.deployed
        ? 'PRODUCTION_DEPLOYED'
        : opts.revokeVault
          ? 'SANDBOX_TEST_FAILED'
          : 'INTEGRATION_TESTED',
      resourceType: 'integration',
      resourceId: opts.id,
      severity: opts.revokeVault ? 'warning' : 'info',
      metadata: { appName: opts.appName, environment: opts.environment },
    });
  }

  listIntegrations(): IntegrationRecord[] {
    return Array.from(this.integrations.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  getIntegration(id: string): IntegrationRecord | undefined {
    return this.integrations.get(id);
  }

  upsertIntegration(record: IntegrationRecord): IntegrationRecord {
    record.updatedAt = new Date().toISOString();
    this.integrations.set(record.id, record);
    return record;
  }

  getFiles(id: string): GeneratedFileRecord[] {
    return this.integrations.get(id)?.files ?? [];
  }

  saveTestRun(id: string, run: TestRunRecord, logs: IntegrationLogRecord[]): void {
    const existingRuns = this.testRuns.get(id) ?? [];
    this.testRuns.set(id, [run, ...existingRuns]);

    const existingLogs = this.integrationLogs.get(id) ?? [];
    this.integrationLogs.set(id, [...logs, ...existingLogs].slice(0, 200));

    const integ = this.integrations.get(id);
    if (integ) {
      integ.latestTestRun = run;
      integ.status = run.failedTests === 0 ? (integ.status === 'active' ? 'active' : 'validated') : 'failed';
      integ.lastSyncedAt = new Date().toISOString();
      this.upsertIntegration(integ);
    }
  }

  getTestRuns(id: string): TestRunRecord[] {
    return this.testRuns.get(id) ?? [];
  }

  saveSecurityScan(id: string, scan: SecurityScanRecord): void {
    const existing = this.securityScans.get(id) ?? [];
    this.securityScans.set(id, [scan, ...existing]);
    const integ = this.integrations.get(id);
    if (integ) {
      integ.latestSecurityScan = scan;
      this.upsertIntegration(integ);
    }
  }

  getSecurityChecks(integrationId?: string): SecurityScanRecord[] {
    if (integrationId) {
      return this.securityScans.get(integrationId) ?? [];
    }
    return Array.from(this.securityScans.values()).flat();
  }

  getIntegrationLogs(id: string): IntegrationLogRecord[] {
    return this.integrationLogs.get(id) ?? [];
  }

  appendIntegrationLog(id: string, log: IntegrationLogRecord): void {
    const existing = this.integrationLogs.get(id) ?? [];
    this.integrationLogs.set(id, [log, ...existing].slice(0, 200));
  }

  addAuditLog(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): AuditLogRecord {
    const full: AuditLogRecord = {
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      ...entry,
    };
    this.auditLogs.unshift(full);
    if (this.auditLogs.length > 300) this.auditLogs.length = 300;
    return full;
  }

  getAuditLogs(integrationId?: string): AuditLogRecord[] {
    if (integrationId) {
      return this.auditLogs.filter((l) => l.integrationId === integrationId);
    }
    return this.auditLogs;
  }
}

export const store = new IntegrationStore();

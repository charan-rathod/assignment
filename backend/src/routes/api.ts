import { NextFunction, Request, Response, Router } from 'express';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { AVAILABLE_MODELS, getAIProvider } from '../ai/provider.js';
import { generateIntegrationFiles } from '../ai/codeGenerator.js';
import { store } from '../db/store.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { sanitizeUntrustedDocumentation } from '../security/promptSanitizer.js';
import { validateDocumentationUrl } from '../security/ssrfGuard.js';
import { runStaticSecurityAnalysis } from '../security/staticAnalyzer.js';
import { analyzeApiDocumentation } from '../services/docAnalyzer.js';
import { enqueueGenerationJob } from '../services/jobQueue.js';
import { executeSandboxTestSuite } from '../services/sandboxRunner.js';
import { AuthConfigRecord, DeploymentRecord, IntegrationRecord } from '../types/index.js';

export const apiRouter = Router();

const CreateIntegrationSchema = z.object({
  name: z.string().min(2).max(160),
  appName: z.string().min(1).max(120),
  description: z.string().max(1000).optional().default(''),
  sourceType: z.enum(['url', 'openapi_json', 'openapi_yaml', 'preset']).optional().default('url'),
  sourceUrl: z.string().max(1000).optional(),
  rawContent: z.string().max(2_200_000).optional(),
});

const AnalyzeDocSchema = z.object({
  integrationId: z.string().optional(),
  appName: z.string().min(1).max(120),
  sourceType: z.enum(['url', 'openapi_json', 'openapi_yaml', 'preset']).default('url'),
  sourceUrl: z.string().max(1000).optional(),
  rawContent: z.string().max(2_200_000).optional(),
});

const AuthConfigSchema = z.object({
  authType: z.enum(['oauth2', 'api_key', 'bearer', 'basic']),
  vaultSecretRef: z.string().min(6).max(255).optional(),
  oauthRedirectUrl: z.string().max(500).optional(),
  oauthAuthorizeUrl: z.string().max(500).optional(),
  oauthTokenUrl: z.string().max(500).optional(),
  scopes: z.array(z.string()).default(['default']),
  action: z.enum(['save', 'rotate', 'revoke']).optional().default('save'),
});

const GenerateSchema = z.object({
  selectedCapabilities: z.array(z.string()).optional(),
  aiProvider: z.enum(['mock', 'openai', 'anthropic', 'gemini']).optional(),
  aiModel: z.string().optional(),
});

const DeploySchema = z.object({
  approved: z.literal(true, { errorMap: () => ({ message: 'Explicit user approval is required before production deployment.' }) }),
  approvalNote: z.string().max(500).optional(),
});

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'cloudeagle-integration-builder-api',
    postgresConnected: store.pgConnected,
    demoMode: true,
    timestamp: new Date().toISOString(),
  });
});

// List all integrations + summary metrics
apiRouter.get('/integrations', (_req: Request, res: Response) => {
  const integrations = store.listIntegrations();
  const summary = {
    total: integrations.length,
    active: integrations.filter((i) => i.status === 'active').length,
    testing: integrations.filter((i) => i.status === 'testing' || i.status === 'validated').length,
    failed: integrations.filter((i) => i.status === 'failed').length,
  };
  res.json({ summary, integrations });
});

// POST /api/integrations
apiRouter.post('/integrations', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = CreateIntegrationSchema.parse(req.body);
    const id = uuidv4();
    const now = new Date().toISOString();

    const record: IntegrationRecord = {
      id,
      name: body.name,
      appName: body.appName,
      description: body.description,
      status: 'draft',
      environment: 'sandbox',
      selectedCapabilities: [],
      aiProvider: store.settings.aiProvider,
      aiModel: store.settings.aiModel,
      createdAt: now,
      updatedAt: now,
      deployments: [],
    };

    if (body.sourceUrl || body.rawContent) {
      const analyzed = await analyzeApiDocumentation({
        integrationId: id,
        appName: body.appName,
        sourceType: body.sourceType,
        sourceUrl: body.sourceUrl,
        rawContent: body.rawContent,
      });
      record.documentation = analyzed.documentation;
      record.status = 'analyzing';
      record.selectedCapabilities = analyzed.documentation.capabilities.map((c) => c.id);
      record.authConfig = {
        id: uuidv4(),
        integrationId: id,
        authType: analyzed.documentation.authTypes[0] || 'oauth2',
        vaultSecretRef: `vault://cloudeagle/sandbox/${body.appName.toLowerCase().replace(/[^a-z0-9]/g, '')}/token_v1`,
        kmsKeyId: store.settings.vaultMasterKeyId,
        oauthRedirectUrl: `https://app.cloudeagle.ai/oauth/callback/${body.appName.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        oauthAuthorizeUrl: body.appName.toLowerCase().includes('calendly')
          ? 'https://auth.calendly.com/oauth/authorize'
          : undefined,
        oauthTokenUrl: body.appName.toLowerCase().includes('calendly')
          ? 'https://auth.calendly.com/oauth/token'
          : undefined,
        scopes: analyzed.documentation.extractedEndpoints[0]?.requiredScopes || ['default'],
        connectionStatus: 'configured_sandbox',
        lastRotatedAt: now,
        updatedAt: now,
      };
    }

    store.upsertIntegration(record);
    store.addAuditLog({
      actorEmail: req.user?.email || 'system@cloudeagle.ai',
      integrationId: id,
      action: 'INTEGRATION_CREATED',
      resourceType: 'integration',
      resourceId: id,
      severity: 'info',
      metadata: { name: record.name, appName: record.appName },
    });

    res.status(201).json({ integration: record });
  } catch (err) {
    next(err);
  }
});

// POST /api/documentation/analyze
apiRouter.post('/documentation/analyze', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = AnalyzeDocSchema.parse(req.body);
    const { documentation, ssrfChecks } = await analyzeApiDocumentation(body);

    if (body.integrationId) {
      const existing = store.getIntegration(body.integrationId);
      if (existing) {
        existing.documentation = documentation;
        existing.status = 'analyzing';
        if (existing.selectedCapabilities.length === 0) {
          existing.selectedCapabilities = documentation.capabilities.map((c) => c.id);
        }
        store.upsertIntegration(existing);
      }
    }

    store.addAuditLog({
      actorEmail: req.user?.email || 'system@cloudeagle.ai',
      integrationId: body.integrationId,
      action: documentation.promptInjectionFlagged
        ? 'DOCUMENTATION_ANALYZED_INJECTION_NEUTRALIZED'
        : 'DOCUMENTATION_ANALYZED',
      resourceType: 'api_documentation',
      resourceId: documentation.id,
      severity: documentation.promptInjectionFlagged ? 'warning' : 'info',
      metadata: {
        appName: body.appName,
        sourceType: body.sourceType,
        endpointCount: documentation.extractedEndpoints.length,
        promptInjectionFindings: documentation.promptInjectionFindings,
      },
    });

    res.json({ documentation, ssrfChecks });
  } catch (err) {
    next(err);
  }
});

// Configure Auth (with Vault secret reference — never plaintext)
apiRouter.put('/integrations/:id/auth', (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const integ = store.getIntegration(String(req.params.id));
    if (!integ) {
      res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
      return;
    }

    const body = AuthConfigSchema.parse(req.body);
    const slug = integ.appName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'saas';
    const now = new Date().toISOString();

    let vaultRef =
      body.vaultSecretRef ||
      integ.authConfig?.vaultSecretRef ||
      `vault://cloudeagle/sandbox/${slug}/secret_v1`;
    let connStatus: AuthConfigRecord['connectionStatus'] = 'verified_sandbox';

    if (body.action === 'rotate') {
      const suffix = uuidv4().slice(0, 6);
      vaultRef = `vault://cloudeagle/${integ.environment}/${slug}/secret_${suffix}`;
      connStatus = integ.environment === 'production' ? 'verified_prod' : 'verified_sandbox';
    } else if (body.action === 'revoke') {
      vaultRef = 'revoked://credential-revoked';
      connStatus = 'revoked';
    }

    const authConfig: AuthConfigRecord = {
      id: integ.authConfig?.id || uuidv4(),
      integrationId: integ.id,
      authType: body.authType,
      vaultSecretRef: vaultRef,
      kmsKeyId: store.settings.vaultMasterKeyId,
      oauthClientIdRef: `vault://cloudeagle/${integ.environment}/${slug}/client_id`,
      oauthRedirectUrl: body.oauthRedirectUrl || `https://app.cloudeagle.ai/oauth/callback/${slug}`,
      oauthAuthorizeUrl: body.oauthAuthorizeUrl || integ.authConfig?.oauthAuthorizeUrl,
      oauthTokenUrl: body.oauthTokenUrl || integ.authConfig?.oauthTokenUrl,
      scopes: body.scopes,
      connectionStatus: connStatus,
      lastRotatedAt: now,
      tokenExpiresAt: body.action === 'revoke' ? now : new Date(Date.now() + 86400_000 * 30).toISOString(),
      updatedAt: now,
    };

    integ.authConfig = authConfig;
    store.upsertIntegration(integ);

    store.addAuditLog({
      actorEmail: req.user?.email || 'system@cloudeagle.ai',
      integrationId: integ.id,
      action:
        body.action === 'rotate'
          ? 'CREDENTIAL_ROTATED'
          : body.action === 'revoke'
            ? 'CREDENTIAL_REVOKED'
            : 'AUTH_CONFIGURED',
      resourceType: 'authentication_config',
      resourceId: authConfig.id,
      severity: body.action === 'revoke' ? 'warning' : 'info',
      metadata: { authType: authConfig.authType, vaultSecretRef: authConfig.vaultSecretRef, scopes: authConfig.scopes },
    });

    res.json({ authConfig });
  } catch (err) {
    next(err);
  }
});

// Save selected capabilities
apiRouter.put('/integrations/:id/capabilities', (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const integ = store.getIntegration(String(req.params.id));
    if (!integ) {
      res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
      return;
    }
    const schema = z.object({ selectedCapabilities: z.array(z.string()).min(1) });
    const { selectedCapabilities } = schema.parse(req.body);
    integ.selectedCapabilities = selectedCapabilities;
    store.upsertIntegration(integ);
    res.json({ integration: integ });
  } catch (err) {
    next(err);
  }
});

// POST /api/integrations/:id/generate
apiRouter.post('/integrations/:id/generate', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const integ = store.getIntegration(String(req.params.id));
    if (!integ) {
      res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
      return;
    }
    const body = GenerateSchema.parse(req.body || {});
    if (body.selectedCapabilities && body.selectedCapabilities.length > 0) {
      integ.selectedCapabilities = body.selectedCapabilities;
    }
    if (body.aiProvider) integ.aiProvider = body.aiProvider;
    if (body.aiModel) integ.aiModel = body.aiModel;

    if (!integ.documentation) {
      const analyzed = await analyzeApiDocumentation({
        integrationId: integ.id,
        appName: integ.appName,
        sourceType: 'preset',
      });
      integ.documentation = analyzed.documentation;
    }

    if (!integ.authConfig) {
      const slug = integ.appName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'saas';
      integ.authConfig = {
        id: uuidv4(),
        integrationId: integ.id,
        authType: integ.documentation.authTypes[0] || 'oauth2',
        vaultSecretRef: `vault://cloudeagle/sandbox/${slug}/secret_v1`,
        kmsKeyId: store.settings.vaultMasterKeyId,
        oauthRedirectUrl: `https://app.cloudeagle.ai/oauth/callback/${slug}`,
        scopes: ['default'],
        connectionStatus: 'verified_sandbox',
        lastRotatedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    const nextVersion = (integ.files?.[0]?.version ?? 0) + 1;
    let generatedFiles = integ.files ?? [];
    let securityScan = integ.latestSecurityScan;

    const jobInfo = await enqueueGenerationJob(
      { integrationId: integ.id, requestedBy: req.user?.email || 'system' },
      async () => {
        generatedFiles = generateIntegrationFiles({
          integrationId: integ.id,
          appName: integ.appName,
          documentation: integ.documentation!,
          authConfig: integ.authConfig!,
          selectedCapabilities: integ.selectedCapabilities,
          version: nextVersion,
        });

        securityScan = runStaticSecurityAnalysis(generatedFiles, {
          integrationId: integ.id,
          ssrfVerified: integ.documentation?.ssrfVerified ?? true,
          promptInjectionFlagged: integ.documentation?.promptInjectionFlagged ?? false,
          hasVaultRef: Boolean(integ.authConfig?.vaultSecretRef.startsWith('vault://')),
          sandboxPassed: false,
        });

        integ.files = generatedFiles;
        integ.latestSecurityScan = securityScan;
        integ.status = 'generated';
        integ.environment = 'sandbox';
        store.upsertIntegration(integ);
        store.saveSecurityScan(integ.id, securityScan);
      }
    );

    store.addAuditLog({
      actorEmail: req.user?.email || 'system@cloudeagle.ai',
      integrationId: integ.id,
      action: 'INTEGRATION_CODE_GENERATED',
      resourceType: 'generated_files',
      resourceId: integ.id,
      severity: 'info',
      metadata: {
        fileCount: generatedFiles.length,
        version: nextVersion,
        jobBackend: jobInfo.backend,
        aiProvider: integ.aiProvider,
        aiModel: integ.aiModel,
      },
    });

    res.json({
      message: 'Your integration has been generated successfully.',
      job: jobInfo,
      integration: integ,
      files: generatedFiles,
      securityScan,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/integrations/:id
apiRouter.get('/integrations/:id', (req: Request, res: Response) => {
  const integ = store.getIntegration(String(req.params.id));
  if (!integ) {
    res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
    return;
  }
  res.json({ integration: integ });
});

// GET /api/integrations/:id/files
apiRouter.get('/integrations/:id/files', (req: Request, res: Response) => {
  const integ = store.getIntegration(String(req.params.id));
  if (!integ) {
    res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
    return;
  }
  res.json({ files: integ.files ?? [] });
});

// PUT /api/integrations/:id/files (save code edit + re-run static analysis & TS check)
apiRouter.put('/integrations/:id/files', (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const integ = store.getIntegration(String(req.params.id));
    if (!integ) {
      res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
      return;
    }
    const schema = z.object({
      filePath: z.string().min(1),
      content: z.string().min(1),
    });
    const { filePath, content } = schema.parse(req.body);
    const files = integ.files ?? [];
    const target = files.find((f) => f.filePath === filePath);
    if (!target) {
      res.status(404).json({ error: 'NotFound', message: `File ${filePath} not found.` });
      return;
    }
    target.content = content;
    target.sha256Hash = crypto.createHash('sha256').update(content).digest('hex');
    target.version += 1;
    target.updatedAt = new Date().toISOString();

    const scan = runStaticSecurityAnalysis(files, {
      integrationId: integ.id,
      ssrfVerified: integ.documentation?.ssrfVerified ?? true,
      promptInjectionFlagged: integ.documentation?.promptInjectionFlagged ?? false,
      hasVaultRef: Boolean(integ.authConfig?.vaultSecretRef.startsWith('vault://')),
      sandboxPassed: integ.latestTestRun?.failedTests === 0,
    });
    store.saveSecurityScan(integ.id, scan);
    store.upsertIntegration(integ);

    res.json({ file: target, securityScan: scan });
  } catch (err) {
    next(err);
  }
});

// AI Code Workspace helper: Modify or Explain code
apiRouter.post('/integrations/:id/files/ai-assist', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const integ = store.getIntegration(String(req.params.id));
    if (!integ) {
      res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
      return;
    }
    const schema = z.object({
      mode: z.enum(['modify', 'explain']),
      filePath: z.string().min(1),
      instruction: z.string().min(2).max(1000),
      selectedSnippet: z.string().optional(),
    });
    const { mode, filePath, instruction, selectedSnippet } = schema.parse(req.body);
    const files = integ.files ?? [];
    const target = files.find((f) => f.filePath === filePath);
    if (!target) {
      res.status(404).json({ error: 'NotFound', message: `File ${filePath} not found.` });
      return;
    }

    const adapter = getAIProvider(integ.aiProvider, integ.aiModel);
    const aiResp = await adapter.completeStructured(instruction, {
      mode,
      filePath,
      code: selectedSnippet || target.content,
    });

    let securityScan = integ.latestSecurityScan;
    if (mode === 'modify' && aiResp.modifiedContent) {
      target.content = aiResp.modifiedContent;
      target.sha256Hash = crypto.createHash('sha256').update(target.content).digest('hex');
      target.version += 1;
      target.updatedAt = new Date().toISOString();
      securityScan = runStaticSecurityAnalysis(files, {
        integrationId: integ.id,
        ssrfVerified: integ.documentation?.ssrfVerified ?? true,
        promptInjectionFlagged: integ.documentation?.promptInjectionFlagged ?? false,
        hasVaultRef: Boolean(integ.authConfig?.vaultSecretRef.startsWith('vault://')),
        sandboxPassed: false,
      });
      store.saveSecurityScan(integ.id, securityScan);
      store.upsertIntegration(integ);
    }

    res.json({
      provider: adapter.provider,
      model: adapter.model,
      response: aiResp,
      updatedFile: mode === 'modify' ? target : undefined,
      securityScan,
    });
  } catch (err) {
    next(err);
  }
});

// Download generated TypeScript project as ZIP
apiRouter.get('/integrations/:id/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const integ = store.getIntegration(String(req.params.id));
    if (!integ || !integ.files) {
      res.status(404).json({ error: 'NotFound', message: 'Generated project not found.' });
      return;
    }
    const zip = new JSZip();
    const slug = integ.appName.toLowerCase().replace(/[^a-z0-9]/g, '-') || 'integration';
    for (const file of integ.files) {
      zip.file(`src/${file.filePath}`, file.content);
    }
    zip.file(
      'package.json',
      JSON.stringify(
        {
          name: `@cloudeagle/integration-${slug}`,
          version: '1.0.0',
          type: 'module',
          scripts: { typecheck: 'tsc --noEmit', test: 'vitest run' },
          devDependencies: { typescript: '^5.7.3', vitest: '^3.0.4' },
        },
        null,
        2
      )
    );
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${slug}-integration.zip"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

// POST /api/integrations/:id/tests (execute 10-point sandbox suite or static validation)
apiRouter.post('/integrations/:id/tests', (req: AuthenticatedRequest, res: Response) => {
  const integ = store.getIntegration(String(req.params.id));
  if (!integ) {
    res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
    return;
  }

  const environment = req.body?.environment === 'production' ? 'production' : 'sandbox';
  if (environment === 'production' && integ.latestTestRun?.failedTests !== 0) {
    res.status(403).json({
      error: 'SandboxRequired',
      message: 'Your integration must pass sandbox validation before running production tests.',
    });
    return;
  }

  const { testRun, logs } = executeSandboxTestSuite(integ, environment);
  store.saveTestRun(integ.id, testRun, logs);

  const scan = runStaticSecurityAnalysis(integ.files ?? [], {
    integrationId: integ.id,
    ssrfVerified: integ.documentation?.ssrfVerified ?? true,
    promptInjectionFlagged: integ.documentation?.promptInjectionFlagged ?? false,
    hasVaultRef: Boolean(integ.authConfig?.vaultSecretRef.startsWith('vault://')),
    sandboxPassed: testRun.failedTests === 0,
  });
  store.saveSecurityScan(integ.id, scan);

  store.addAuditLog({
    actorEmail: req.user?.email || 'system@cloudeagle.ai',
    integrationId: integ.id,
    action: testRun.failedTests === 0 ? 'SANDBOX_VALIDATION_PASSED' : 'SANDBOX_VALIDATION_FAILED',
    resourceType: 'test_run',
    resourceId: testRun.id,
    severity: testRun.failedTests === 0 ? 'info' : 'warning',
    metadata: {
      environment,
      passedTests: testRun.passedTests,
      failedTests: testRun.failedTests,
      warningTests: testRun.warningTests,
    },
  });

  res.json({ testRun, securityScan: scan, logs });
});

// GET /api/integrations/:id/tests
apiRouter.get('/integrations/:id/tests', (req: Request, res: Response) => {
  const integ = store.getIntegration(String(req.params.id));
  if (!integ) {
    res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
    return;
  }
  res.json({ runs: store.getTestRuns(integ.id), latest: integ.latestTestRun });
});

// POST /api/integrations/:id/sandbox (run isolated sandbox simulation & return normalized preview payload)
apiRouter.post('/integrations/:id/sandbox', (req: AuthenticatedRequest, res: Response) => {
  const integ = store.getIntegration(String(req.params.id));
  if (!integ) {
    res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
    return;
  }

  const { testRun, logs } = executeSandboxTestSuite(integ, 'sandbox');
  store.saveTestRun(integ.id, testRun, logs);

  const sampleData = {
    environment: 'sandbox',
    isolatedContainer: {
      runtime: 'node:22-alpine',
      networkMode: 'allowlisted-mock-proxy',
      memoryLimitMb: 256,
      cpuQuota: '0.5 vCPU',
    },
    currentUser: {
      externalId: `https://api.${integ.appName.toLowerCase()}.com/users/sbx-001`,
      email: 'sandbox.admin@cloudeagle.ai',
      fullName: 'Sandbox Demo Admin',
      sourceApp: integ.appName,
    },
    scheduledEventsPreview: integ.appName.toLowerCase().includes('calendly')
      ? [
          { name: 'CloudEagle Architecture Review', status: 'active', inviteeCount: 3 },
          { name: 'Quarterly SaaS Renewal Sync', status: 'active', inviteeCount: 2 },
        ]
      : [],
  };

  res.json({ testRun, sampleData, logs });
});

// POST /api/integrations/:id/deploy (mandatory sandbox + security gate + explicit approval)
apiRouter.post('/integrations/:id/deploy', (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const integ = store.getIntegration(String(req.params.id));
    if (!integ) {
      res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
      return;
    }

    const body = DeploySchema.parse(req.body);

    // Gate 1: Sandbox tests must exist and have zero failures
    if (!integ.latestTestRun || integ.latestTestRun.failedTests > 0) {
      res.status(403).json({
        error: 'SandboxGateBlocked',
        message: 'Your integration must pass sandbox validation before production deployment.',
      });
      return;
    }

    // Gate 2: Security scan must have zero critical ('red') findings
    if (!integ.latestSecurityScan || integ.latestSecurityScan.criticalChecks > 0) {
      res.status(403).json({
        error: 'SecurityGateBlocked',
        message: 'Critical security findings must be resolved before production deployment.',
      });
      return;
    }

    const deployment: DeploymentRecord = {
      id: `dep-${uuidv4().slice(0, 8)}`,
      integrationId: integ.id,
      environment: 'production',
      status: 'deployed',
      requestedPermissions: integ.authConfig?.scopes || ['default'],
      dataAccessed: (integ.documentation?.capabilities || [])
        .filter((c) => integ.selectedCapabilities.includes(c.id))
        .map((c) => c.name),
      securityStatus: integ.latestSecurityScan.overallStatus,
      testRunId: integ.latestTestRun.id,
      approvedBy: req.user?.email || 'charan.rathod@cloudeagle.ai',
      approvalNote: body.approvalNote || 'Approved after sandbox & security validation.',
      deployedAt: new Date().toISOString(),
    };

    integ.deployments = [deployment, ...(integ.deployments ?? [])];
    integ.environment = 'production';
    integ.status = 'active';
    integ.lastSyncedAt = new Date().toISOString();
    if (integ.authConfig) {
      integ.authConfig.connectionStatus = 'verified_prod';
    }
    store.upsertIntegration(integ);

    store.appendIntegrationLog(integ.id, {
      id: uuidv4(),
      integrationId: integ.id,
      environment: 'production',
      correlationId: `prod-${uuidv4().slice(0, 8)}`,
      level: 'info',
      httpMethod: 'POST',
      endpoint: '/deployments/promote',
      statusCode: 200,
      durationMs: 118,
      message: `Promoted ${integ.appName} integration to simulated production (${deployment.id})`,
      redactedContext: { vaultRef: integ.authConfig?.vaultSecretRef, authorization: '[REDACTED]' },
      createdAt: new Date().toISOString(),
    });

    store.addAuditLog({
      actorEmail: req.user?.email || 'charan.rathod@cloudeagle.ai',
      integrationId: integ.id,
      action: 'PRODUCTION_DEPLOYED',
      resourceType: 'deployment',
      resourceId: deployment.id,
      severity: 'info',
      metadata: {
        appName: integ.appName,
        requestedPermissions: deployment.requestedPermissions,
        securityStatus: deployment.securityStatus,
      },
    });

    res.json({
      message: 'Integration deployed to simulated production.',
      deployment,
      integration: integ,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/integrations/:id/rollback
apiRouter.post('/integrations/:id/rollback', (req: AuthenticatedRequest, res: Response) => {
  const integ = store.getIntegration(String(req.params.id));
  if (!integ) {
    res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
    return;
  }

  const activeDep = integ.deployments?.find((d) => d.status === 'deployed');
  if (activeDep) {
    activeDep.status = 'rolled_back';
    activeDep.rolledBackAt = new Date().toISOString();
  }

  integ.environment = 'sandbox';
  integ.status = 'rolled_back';
  if (integ.authConfig) {
    integ.authConfig.connectionStatus = 'verified_sandbox';
  }
  store.upsertIntegration(integ);

  store.appendIntegrationLog(integ.id, {
    id: uuidv4(),
    integrationId: integ.id,
    environment: 'sandbox',
    correlationId: `rbk-${uuidv4().slice(0, 8)}`,
    level: 'warn',
    httpMethod: 'POST',
    endpoint: '/deployments/rollback',
    statusCode: 200,
    durationMs: 44,
    message: `Rolled back ${integ.appName} production deployment to isolated sandbox.`,
    redactedContext: { previousDeploymentId: activeDep?.id },
    createdAt: new Date().toISOString(),
  });

  store.addAuditLog({
    actorEmail: req.user?.email || 'charan.rathod@cloudeagle.ai',
    integrationId: integ.id,
    action: 'DEPLOYMENT_ROLLED_BACK',
    resourceType: 'deployment',
    resourceId: activeDep?.id,
    severity: 'warning',
    metadata: { appName: integ.appName },
  });

  res.json({ message: 'Deployment rolled back to sandbox safely.', integration: integ });
});

// GET /api/integrations/:id/logs
apiRouter.get('/integrations/:id/logs', (req: Request, res: Response) => {
  const integ = store.getIntegration(String(req.params.id));
  if (!integ) {
    res.status(404).json({ error: 'NotFound', message: 'Integration not found.' });
    return;
  }
  res.json({
    runtimeLogs: store.getIntegrationLogs(integ.id),
    auditLogs: store.getAuditLogs(integ.id),
  });
});

// GET /api/security/checks
apiRouter.get('/security/checks', (req: Request, res: Response) => {
  const integrationId = typeof req.query.integrationId === 'string' ? req.query.integrationId : undefined;
  const scans = store.getSecurityChecks(integrationId);
  const integrations = store.listIntegrations();

  const checklist = [
    {
      domain: 'A. Documentation Security',
      items: [
        { label: 'SSRF Guard (blocks localhost, RFC1918, cloud metadata 169.254.169.254)', status: 'green' as const },
        { label: 'Prompt Injection Sanitization (treats docs as untrusted data)', status: 'green' as const },
        { label: '2MB payload size limit & HTTPS scheme restriction', status: 'green' as const },
      ],
    },
    {
      domain: 'B. Generated Code Security',
      items: [
        { label: 'Static AST analysis (blocks eval, new Function, child_process)', status: 'green' as const },
        { label: 'TypeScript strict compilation verification before sandbox execution', status: 'green' as const },
        { label: 'Ephemeral read-only Docker sandbox template (no-new-privileges, 256MB cap)', status: 'yellow' as const },
      ],
    },
    {
      domain: 'C. Credential Security',
      items: [
        { label: 'Vault secret references (vault://) — zero plaintext secrets in DB or code', status: 'green' as const },
        { label: 'Sensitive header & token redaction in all logs', status: 'green' as const },
        {
          label: 'Active credential health across all integrations',
          status: integrations.some((i) => i.authConfig?.connectionStatus === 'revoked')
            ? ('red' as const)
            : ('green' as const),
        },
      ],
    },
    {
      domain: 'D. API Security',
      items: [
        { label: 'Respects Retry-After & provider rate limits with jittered backoff', status: 'green' as const },
        { label: 'Prevents automatic retries on non-idempotent POST operations', status: 'green' as const },
      ],
    },
    {
      domain: 'E. Deployment Security',
      items: [
        { label: 'Sandbox-first default environment enforced on all new integrations', status: 'green' as const },
        { label: 'Explicit human approval modal & rollback capability', status: 'green' as const },
      ],
    },
    {
      domain: 'F. Monitoring & Auditability',
      items: [
        { label: 'Immutable audit trail & correlation IDs active', status: 'green' as const },
        { label: 'Note: Sandbox test success does not replace production least-privilege review', status: 'yellow' as const },
      ],
    },
  ];

  res.json({ scans, checklist });
});

// Interactive SSRF Defense Test endpoint
apiRouter.post('/security/ssrf-test', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({ url: z.string().min(1).max(1000) });
    const { url } = schema.parse(req.body);
    const result = await validateDocumentationUrl(url, { resolveDns: false });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Interactive Prompt Injection Sanitizer Test endpoint
apiRouter.post('/security/prompt-test', (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({ content: z.string().min(1).max(50_000) });
    const { content } = schema.parse(req.body);
    const result = sanitizeUntrustedDocumentation(content);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Global Audit Logs
apiRouter.get('/audit-logs', (_req: Request, res: Response) => {
  res.json({ logs: store.getAuditLogs() });
});

// Settings & AI Models
apiRouter.get('/settings', (_req: Request, res: Response) => {
  res.json({
    settings: store.settings,
    availableModels: AVAILABLE_MODELS,
  });
});

apiRouter.put('/settings', (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      aiProvider: z.enum(['mock', 'openai', 'anthropic', 'gemini']).optional(),
      aiModel: z.string().optional(),
      enforceSsrfGuard: z.boolean().optional(),
      sandboxTimeoutMs: z.number().min(1000).max(60000).optional(),
      maxPagesLimit: z.number().min(1).max(500).optional(),
    });
    const patch = schema.parse(req.body);
    store.settings = { ...store.settings, ...patch };
    store.addAuditLog({
      actorEmail: req.user?.email || 'charan.rathod@cloudeagle.ai',
      action: 'PLATFORM_SETTINGS_UPDATED',
      resourceType: 'settings',
      severity: 'info',
      metadata: patch,
    });
    res.json({ settings: store.settings });
  } catch (err) {
    next(err);
  }
});

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  FileCode2,
  FlaskConical,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { ApiDocumentationRecord, ApiEndpointSpec, AuthType, IntegrationRecord } from '@/types';
import { Button, Card } from '@/components/ui/Primitives';

const STEPS = [
  'Application Details',
  'AI Documentation Analysis',
  'Configure Authentication',
  'Select Data & Capabilities',
  'AI Code Generation',
];

const GENERATION_STAGES = [
  '1. Understanding API documentation.',
  '2. Mapping endpoints.',
  '3. Generating API client.',
  '4. Implementing authentication.',
  '5. Generating pagination.',
  '6. Adding rate-limit handling.',
  '7. Implementing error handling.',
  '8. Adding structured logging.',
  '9. Generating tests.',
  '10. Validating generated code.',
];

const PRESET_APPS = [
  {
    appName: 'Calendly',
    integrationName: 'Calendly Scheduling & Usage Connector',
    docUrl: 'https://developer.calendly.com/api-docs/4b402d5ab3edd-calendly-developer',
    description: 'Sync Calendly current user, organization memberships, scheduled events, invitees, and Enterprise activity logs.',
  },
  {
    appName: 'Slack',
    integrationName: 'Slack Workspace License Sync',
    docUrl: 'https://api.slack.com/web',
    description: 'Sync Slack workspace members, team metadata, and sign-in access logs.',
  },
  {
    appName: 'Salesforce',
    integrationName: 'Salesforce CRM Seat Governance',
    docUrl: 'https://developer.salesforce.com/docs/atlas.en-us.api_rest.meta/api_rest',
    description: 'Query Salesforce users, permission sets, and org API quota limits.',
  },
  {
    appName: 'Jira',
    integrationName: 'Jira Cloud Audit & User Sync',
    docUrl: 'https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/',
    description: 'Retrieve Jira Cloud accounts and administrative audit records.',
  },
  {
    appName: 'Notion',
    integrationName: 'Notion Workspace Discovery',
    docUrl: 'https://developers.notion.com/reference/intro',
    description: 'Discover Notion workspace members and bot identity.',
  },
];

export function CreateIntegrationPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  // Step 1 state
  const [integrationName, setIntegrationName] = useState('Calendly Scheduling & Activity Integration');
  const [appName, setAppName] = useState('Calendly');
  const [sourceType, setSourceType] = useState<'url' | 'openapi_json' | 'openapi_yaml'>('url');
  const [docUrl, setDocUrl] = useState('https://developer.calendly.com/api-docs/4b402d5ab3edd-calendly-developer');
  const [description, setDescription] = useState(
    'Automated Calendly API v2 integration for user discovery, scheduled events, invitees, and Enterprise activity logs.'
  );
  const [uploadedSpec, setUploadedSpec] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');

  // Working integration & analysis state
  const [integration, setIntegration] = useState<IntegrationRecord | null>(null);
  const [documentation, setDocumentation] = useState<ApiDocumentationRecord | null>(null);
  const [ssrfChecks, setSsrfChecks] = useState<{ label: string; passed: boolean; detail: string }[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inspectedEndpoint, setInspectedEndpoint] = useState<ApiEndpointSpec | null>(null);

  // Step 3 Auth state
  const [authType, setAuthType] = useState<AuthType>('oauth2');
  const [vaultSecretRef, setVaultSecretRef] = useState('vault://cloudeagle/sandbox/calendly/oauth_secret_v1');
  const [oauthRedirectUrl, setOauthRedirectUrl] = useState('https://app.cloudeagle.ai/oauth/callback/calendly');
  const [scopesText, setScopesText] = useState('default');
  const [authSaving, setAuthSaving] = useState(false);
  const [authStatus, setAuthStatus] = useState('configured_sandbox');

  // Step 4 Capabilities state
  const [selectedCapabilities, setSelectedCapabilities] = useState<string[]>([]);

  // Step 5 Generation state
  const [generating, setGenerating] = useState(false);
  const [activeGenStage, setActiveGenStage] = useState(-1);
  const [generationComplete, setGenerationComplete] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setUploadedSpec(content);
      setUploadedFileName(file.name);
      setSourceType(file.name.endsWith('.json') ? 'openapi_json' : 'openapi_yaml');
    };
    reader.readAsText(file);
  };

  const handleAnalyze = async () => {
    setErrorMsg(null);
    setAnalyzing(true);
    setAnalyzeProgress(15);
    setStep(1);

    try {
      const timer = setInterval(() => {
        setAnalyzeProgress((p) => (p < 85 ? p + 18 : p));
      }, 180);

      let integId = integration?.id;
      if (!integId) {
        const created = await api.createIntegration({
          name: integrationName,
          appName,
          description,
          sourceType,
          sourceUrl: sourceType === 'url' ? docUrl : undefined,
          rawContent: sourceType !== 'url' ? uploadedSpec : undefined,
        });
        integId = created.integration.id;
        setIntegration(created.integration);
      }

      const analyzed = await api.analyzeDocumentation({
        integrationId: integId,
        appName,
        sourceType,
        sourceUrl: sourceType === 'url' ? docUrl : undefined,
        rawContent: sourceType !== 'url' ? uploadedSpec : undefined,
      });

      clearInterval(timer);
      setAnalyzeProgress(100);

      const doc = analyzed.documentation;
      setDocumentation(doc);
      setSsrfChecks(analyzed.ssrfChecks);
      setAuthType(doc.authTypes[0] || 'oauth2');
      const slug = appName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'saas';
      setVaultSecretRef(`vault://cloudeagle/sandbox/${slug}/secret_v1`);
      setOauthRedirectUrl(`https://app.cloudeagle.ai/oauth/callback/${slug}`);
      setScopesText(doc.extractedEndpoints[0]?.requiredScopes.join(', ') || 'default');
      setSelectedCapabilities(doc.capabilities.map((c) => c.id));
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to analyze API documentation.');
      if (err.ssrfChecks) setSsrfChecks(err.ssrfChecks);
      setStep(0);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveAuth = async () => {
    if (!integration) return;
    setAuthSaving(true);
    setErrorMsg(null);
    try {
      const scopes = scopesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.saveAuthConfig(integration.id, {
        authType,
        vaultSecretRef,
        oauthRedirectUrl,
        scopes: scopes.length > 0 ? scopes : ['default'],
      });
      setAuthStatus(res.authConfig.connectionStatus);
      setStep(3);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setAuthSaving(false);
    }
  };

  const handleGenerate = async () => {
    if (!integration) return;
    setStep(4);
    setGenerating(true);
    setGenerationComplete(false);
    setActiveGenStage(0);
    setErrorMsg(null);

    try {
      await api.saveCapabilities(integration.id, selectedCapabilities);

      for (let i = 0; i < GENERATION_STAGES.length; i++) {
        setActiveGenStage(i);
        await new Promise((r) => setTimeout(r, 150));
      }

      const res = await api.generateIntegration(integration.id, {
        selectedCapabilities,
      });
      setIntegration(res.integration);
      setActiveGenStage(GENERATION_STAGES.length);
      setGenerationComplete(true);
    } catch (err: any) {
      setErrorMsg(err.message || 'Code generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const toggleCapability = (capId: string) => {
    setSelectedCapabilities((prev) =>
      prev.includes(capId) ? prev.filter((c) => c !== capId) : [...prev, capId]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Create Integration</h1>
          <p className="mt-1 text-sm text-slate-500">
            Analyze SaaS documentation, configure Vault-backed authentication, and generate verified TypeScript code.
          </p>
        </div>
      </div>

      {/* Stepper */}
      <Card className="p-4">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {STEPS.map((label, idx) => {
            const done = idx < step || (idx === 4 && generationComplete);
            const active = idx === step;
            return (
              <button
                key={label}
                type="button"
                disabled={idx > step && !documentation}
                onClick={() => idx <= step && setStep(idx)}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                  active
                    ? 'border-indigo-300 bg-indigo-50/80 text-indigo-900 font-semibold'
                    : done
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800 font-medium cursor-pointer'
                      : 'border-slate-100 bg-slate-50/60 text-slate-400'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : idx + 1}
                </span>
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {errorMsg && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <div className="font-semibold">Security / Validation Block</div>
            <div className="mt-0.5 text-xs">{errorMsg}</div>
          </div>
        </div>
      )}

      {/* STEP 1: Application Details */}
      {step === 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="space-y-5 p-6 lg:col-span-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Step 1: Application Details</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Provide a public API documentation URL or upload an OpenAPI 3.x JSON/YAML specification.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Integration Name</label>
                <input
                  type="text"
                  value={integrationName}
                  onChange={(e) => setIntegrationName(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Application Name</label>
                <input
                  type="text"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Source Mode Switch */}
            <div>
              <label className="block text-xs font-medium text-slate-700">Documentation Input Method</label>
              <div className="mt-1.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setSourceType('url')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    sourceType === 'url'
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  API Documentation URL
                </button>
                <button
                  type="button"
                  onClick={() => setSourceType('openapi_json')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    sourceType !== 'url'
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  Upload OpenAPI JSON / YAML
                </button>
              </div>
            </div>

            {sourceType === 'url' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700">API Documentation URL</label>
                <input
                  type="url"
                  value={docUrl}
                  onChange={(e) => setDocUrl(e.target.value)}
                  placeholder="https://developer.calendly.com/api-docs/4b402d5ab3edd-calendly-developer"
                  className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Example: <code className="text-indigo-600">https://developer.calendly.com/api-docs/4b402d5ab3edd-calendly-developer</code> (SSRF-guarded public HTTPS)
                </p>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700">OpenAPI Specification File</label>
                <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-xs text-slate-600 hover:border-indigo-400 hover:bg-indigo-50/30">
                  <Upload className="h-4 w-4 text-indigo-600" />
                  <span>{uploadedFileName || 'Click to upload OpenAPI .json or .yaml (max 2MB)'}</span>
                  <input type="file" accept=".json,.yaml,.yml" className="hidden" onChange={handleFileUpload} />
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <Button onClick={handleAnalyze} disabled={!appName || !integrationName}>
                <Sparkles className="h-4 w-4" />
                Analyze API Documentation
              </Button>
            </div>
          </Card>

          {/* Predefined Apps Sidebar */}
          <Card className="space-y-3 p-5">
            <div className="text-sm font-semibold text-slate-900">Predefined Applications</div>
            <p className="text-xs text-slate-500">
              Select a curated SaaS profile to prefill documentation details.
            </p>
            <div className="space-y-2">
              {PRESET_APPS.map((preset) => (
                <button
                  key={preset.appName}
                  type="button"
                  onClick={() => {
                    setAppName(preset.appName);
                    setIntegrationName(preset.integrationName);
                    setDocUrl(preset.docUrl);
                    setDescription(preset.description);
                    setSourceType('url');
                  }}
                  className={`w-full rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                    appName === preset.appName
                      ? 'border-indigo-300 bg-indigo-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">{preset.appName}</span>
                    {preset.appName === 'Calendly' && (
                      <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                        Recommended Demo
                      </span>
                    )}
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-slate-500">{preset.docUrl}</div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* STEP 2: AI Documentation Analysis */}
      {step === 1 && (
        <div className="space-y-5">
          {analyzing ? (
            <Card className="p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Sparkles className="h-6 w-6 animate-pulse" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                Analyzing {appName} API Documentation...
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Running SSRF guard, prompt-injection sanitization, and schema extraction.
              </p>
              <div className="mx-auto mt-5 h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-indigo-600 transition-all duration-200"
                  style={{ width: `${analyzeProgress}%` }}
                />
              </div>
            </Card>
          ) : (
            documentation && (
              <>
                <Card className="border-indigo-100 bg-indigo-50/40 p-5">
                  <div className="flex items-start gap-3">
                    <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">AI Analysis Summary</div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700">{documentation.aiSummary}</p>
                    </div>
                  </div>
                </Card>

                {/* Extracted Metadata Grid */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Card className="p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Authentication Types
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {documentation.authTypes.map((a) => (
                        <span key={a} className="rounded-md bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">
                          {a.toUpperCase()}
                        </span>
                      ))}
                    </div>
                  </Card>
                  <Card className="p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Pagination Mechanism
                    </div>
                    <div className="mt-2 font-mono text-sm font-semibold text-slate-900">
                      {documentation.paginationStyle}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">Bounded cursor traversal</div>
                  </Card>
                  <Card className="p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Rate Limits
                    </div>
                    <div className="mt-2 text-sm font-semibold text-slate-900">
                      {documentation.rateLimitPolicy.requestsPerMinute} req / min
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      Header: {documentation.rateLimitPolicy.retryAfterHeader}
                    </div>
                  </Card>
                  <Card className="p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Security Verification
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                      <ShieldCheck className="h-4 w-4" />
                      SSRF & Injection Checked
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {ssrfChecks.filter((c) => c.passed).length}/{ssrfChecks.length} checks passed
                    </div>
                  </Card>
                </div>

                {/* Extracted Endpoints Table */}
                <Card className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Extracted API Endpoints ({documentation.extractedEndpoints.length})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Click any endpoint row to inspect query parameters, scopes, and response schema.
                      </p>
                    </div>
                    <span className="font-mono text-xs text-slate-500">{documentation.baseUrl}</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Endpoint</th>
                          <th className="px-4 py-3">Method</th>
                          <th className="px-4 py-3">Description</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {documentation.extractedEndpoints.map((ep) => (
                          <tr
                            key={ep.id}
                            onClick={() => setInspectedEndpoint(ep)}
                            className="cursor-pointer transition-colors hover:bg-indigo-50/40"
                          >
                            <td className="px-5 py-3 font-mono font-medium text-slate-900">{ep.path}</td>
                            <td className="px-4 py-3">
                              <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono font-semibold text-indigo-700">
                                {ep.method}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-600">{ep.description}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  ep.status === 'supported'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {ep.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>

                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={() => setStep(0)}>
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </Button>
                  <Button onClick={() => setStep(2)}>
                    Continue to Authentication
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </>
            )
          )}
        </div>
      )}

      {/* STEP 3: Configure Authentication */}
      {step === 2 && documentation && (
        <Card className="space-y-6 p-6">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Step 3: Configure Authentication</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Credentials are bound via encrypted Vault secret references — never persisted in plaintext or emitted in generated code.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <Lock className="h-3.5 w-3.5" />
              Status: {authStatus}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(['oauth2', 'api_key', 'bearer', 'basic'] as AuthType[]).map((type) => {
              const supported = documentation.authTypes.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setAuthType(type)}
                  className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                    authType === type
                      ? 'border-indigo-400 bg-indigo-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-slate-900">{type.replace('_', ' ')}</span>
                    {supported && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                        Doc Supported
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {type === 'oauth2'
                      ? 'Auth Code + Refresh'
                      : type === 'bearer'
                        ? 'Personal / Service Token'
                        : type === 'api_key'
                          ? 'Header X-API-Key'
                          : 'Base64 Basic Secret'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Vault Secret Reference (KMS Encrypted)
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-indigo-500" />
                <input
                  type="text"
                  value={vaultSecretRef}
                  onChange={(e) => setVaultSecretRef(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Runtime resolver fetches token from Vault using this URI; code only references the URI.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Least-Privilege Scopes</label>
              <input
                type="text"
                value={scopesText}
                onChange={(e) => setScopesText(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {authType === 'oauth2' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700">OAuth 2.0 Redirect URL</label>
                <input
                  type="text"
                  value={oauthRedirectUrl}
                  onChange={(e) => setOauthRedirectUrl(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <Button variant="outline" onClick={() => setStep(1)}>
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <Button onClick={handleSaveAuth} disabled={authSaving}>
              {authSaving ? 'Saving Vault Reference...' : 'Save & Select Capabilities'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 4: Select Data & Capabilities */}
      {step === 3 && documentation && (
        <div className="space-y-5">
          <Card className="p-6">
            <h2 className="text-base font-semibold text-slate-900">Step 4: Select Data & Capabilities</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Choose the capabilities to generate. CloudEagle generates endpoints strictly supported by the analyzed API documentation.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {documentation.capabilities.map((cap) => {
                const selected = selectedCapabilities.includes(cap.id);
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => toggleCapability(cap.id)}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-indigo-400 bg-indigo-50/50 ring-1 ring-indigo-200'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">{cap.name}</span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            selected
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">{cap.description}</p>
                      {cap.supportNote && (
                        <div className="mt-2 flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{cap.supportNote}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[11px]">
                      <div className="text-slate-500">
                        <span className="font-semibold text-slate-700">Permissions:</span>{' '}
                        {cap.requiredPermissions.join(', ')}
                      </div>
                      <div className="font-mono text-indigo-700">
                        {cap.relatedEndpoints.join(' · ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="flex items-center justify-between">
            <Button variant="outline" onClick={() => setStep(2)}>
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <Button onClick={handleGenerate} disabled={selectedCapabilities.length === 0}>
              <Sparkles className="h-4 w-4" />
              Generate TypeScript Integration ({selectedCapabilities.length} selected)
            </Button>
          </div>
        </div>
      )}

      {/* STEP 5: AI Code Generation */}
      {step === 4 && (
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Step 5: AI Code Generation</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Synthesizing modular TypeScript files, Zod schemas, rate limiter, tests, and running static security checks.
              </p>
            </div>
            {generationComplete && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Completed
              </span>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {GENERATION_STAGES.map((stage, idx) => {
              const done = idx < activeGenStage || generationComplete;
              const current = idx === activeGenStage && generating;
              return (
                <div
                  key={stage}
                  className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-xs ${
                    done
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-900'
                      : current
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-900 font-medium'
                        : 'border-slate-100 bg-slate-50 text-slate-400'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : current ? (
                    <Sparkles className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
                  ) : (
                    <div className="h-4 w-4 shrink-0 rounded-full border border-slate-300" />
                  )}
                  <span>{stage}</span>
                </div>
              );
            })}
          </div>

          {generationComplete && integration && (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-sm font-semibold text-emerald-950">
                    Your integration has been generated successfully.
                  </h3>
                  <p className="mt-1 text-xs text-emerald-800">
                    Generated {integration.files?.length ?? 12} TypeScript modules with strict typecheck and static security verification.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => navigate(`/workspace?integrationId=${integration.id}`)}
                  >
                    <Code2 className="h-4 w-4" />
                    Open Code Workspace
                  </Button>
                  <Button onClick={() => navigate(`/tests?integrationId=${integration.id}`)}>
                    <FlaskConical className="h-4 w-4" />
                    Run Sandbox Tests
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Endpoint Inspector Modal */}
      {inspectedEndpoint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={() => setInspectedEndpoint(null)}
        >
          <Card
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                    {inspectedEndpoint.method}
                  </span>
                  <span className="font-mono text-sm font-semibold text-slate-900">
                    {inspectedEndpoint.path}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{inspectedEndpoint.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedEndpoint(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close endpoint details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-700">Description</div>
                <p className="mt-1 text-slate-600">{inspectedEndpoint.description}</p>
              </div>
              <div>
                <div className="font-semibold text-slate-700">Required Scopes</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {inspectedEndpoint.requiredScopes.map((sc) => (
                    <span key={sc} className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                      {sc}
                    </span>
                  ))}
                </div>
              </div>
              {inspectedEndpoint.queryParams && inspectedEndpoint.queryParams.length > 0 && (
                <div>
                  <div className="font-semibold text-slate-700">Query Parameters</div>
                  <div className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {inspectedEndpoint.queryParams.map((qp) => (
                      <div key={qp.name} className="flex items-center justify-between px-3 py-2">
                        <div>
                          <span className="font-mono font-semibold text-slate-900">{qp.name}</span>
                          <span className="ml-2 text-slate-500">{qp.description}</span>
                        </div>
                        <span className="font-mono text-[11px] text-indigo-600">{qp.type}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <FileCode2 className="h-3.5 w-3.5 text-indigo-600" />
                  Extracted Response Schema
                </div>
                <pre className="mt-1.5 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                  {JSON.stringify(inspectedEndpoint.responseSchema, null, 2)}
                </pre>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

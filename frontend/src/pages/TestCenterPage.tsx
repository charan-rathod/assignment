import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Clock,
  FlaskConical,
  Lock,
  Play,
  Rocket,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { api } from '@/lib/api';
import { EnvironmentType, IntegrationLogRecord, IntegrationRecord, TestRunRecord } from '@/types';
import { Button, Card, TestStatusBadge } from '@/components/ui/Primitives';

export function TestCenterPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [integrations, setIntegrations] = useState<IntegrationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('integrationId') || '');
  const [integration, setIntegration] = useState<IntegrationRecord | null>(null);
  const [environment, setEnvironment] = useState<EnvironmentType>('sandbox');
  const [testRun, setTestRun] = useState<TestRunRecord | null>(null);
  const [logs, setLogs] = useState<IntegrationLogRecord[]>([]);
  const [sampleData, setSampleData] = useState<Record<string, unknown> | null>(null);
  const [running, setRunning] = useState(false);
  const [envError, setEnvError] = useState<string | null>(null);

  useEffect(() => {
    api.getIntegrations().then((res) => {
      setIntegrations(res.integrations);
      if (!selectedId && res.integrations[0]) {
        const def = res.integrations[0].id;
        setSelectedId(def);
        setSearchParams({ integrationId: def }, { replace: true });
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setEnvironment('sandbox'); // Always reset default environment to SANDBOX
    setEnvError(null);
    setSampleData(null);
    Promise.all([api.getIntegration(selectedId), api.getIntegrationLogs(selectedId)]).then(
      ([integRes, logRes]) => {
        setIntegration(integRes.integration);
        setTestRun(integRes.integration.latestTestRun || null);
        setLogs(logRes.runtimeLogs);
      }
    );
  }, [selectedId]);

  const handleRunAllTests = async () => {
    if (!selectedId) return;
    setRunning(true);
    setEnvError(null);
    try {
      const res = await api.runTests(selectedId, environment);
      setTestRun(res.testRun);
      setLogs((prev) => [...res.logs, ...prev]);
      const refreshed = await api.getIntegration(selectedId);
      setIntegration(refreshed.integration);
    } catch (err: any) {
      setEnvError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const handleSimulateSandbox = async () => {
    if (!selectedId) return;
    setRunning(true);
    setEnvError(null);
    try {
      const res = await api.runSandbox(selectedId);
      setTestRun(res.testRun);
      setSampleData(res.sampleData);
      setLogs((prev) => [...res.logs, ...prev]);
    } finally {
      setRunning(false);
    }
  };

  const sandboxPassed = Boolean(testRun && testRun.failedTests === 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sandbox Testing Center</h1>
          <p className="mt-1 text-sm text-slate-500">
            Execute isolated 10-point validation suites with mock/test credentials before production access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setSearchParams({ integrationId: e.target.value });
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
          >
            {integrations.map((i) => (
              <option key={i.id} value={i.id}>
                {i.appName} — {i.name}
              </option>
            ))}
          </select>

          <Button variant="outline" onClick={handleSimulateSandbox} disabled={running}>
            <Box className="h-4 w-4 text-indigo-600" />
            Simulate Sandbox Data
          </Button>
          <Button onClick={handleRunAllTests} disabled={running}>
            <Play className="h-4 w-4" />
            {running ? 'Running 10 Tests...' : 'Run All Tests'}
          </Button>
        </div>
      </div>

      {/* Prominent Sandbox Gate Banner */}
      <Card className="border-indigo-200 bg-indigo-50/70 p-4">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div>
              <div className="text-sm font-semibold text-indigo-950">
                Your integration must pass sandbox validation before production deployment.
              </div>
              <div className="mt-0.5 text-xs text-indigo-800">
                Sandbox uses isolated ephemeral containers (<code className="font-mono">node:22-alpine</code>, no production credentials, safe mock APIs).
              </div>
            </div>
          </div>

          {/* Environment Selector */}
          <div className="flex items-center gap-1 rounded-lg border border-indigo-200 bg-white p-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEnvironment('sandbox');
                setEnvError(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                environment === 'sandbox'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              SANDBOX (Default)
            </button>
            <button
              type="button"
              onClick={() => {
                if (!sandboxPassed) {
                  setEnvError('Production environment is locked until all sandbox tests pass.');
                  return;
                }
                setEnvironment('production');
                setEnvError(null);
              }}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                environment === 'production'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              {!sandboxPassed && <Lock className="h-3 w-3" />}
              PRODUCTION
            </button>
          </div>
        </div>
      </Card>

      {envError && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>{envError}</span>
        </div>
      )}

      {/* Summary Strip */}
      {testRun && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <Card className="p-4">
            <div className="text-xs text-slate-500">Environment</div>
            <div className="mt-1 font-mono text-sm font-semibold uppercase text-indigo-700">
              {testRun.environment}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Passed</div>
            <div className="mt-1 text-xl font-semibold text-emerald-600">
              {testRun.passedTests} / {testRun.totalTests}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Warnings</div>
            <div className="mt-1 text-xl font-semibold text-amber-600">{testRun.warningTests}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Failed</div>
            <div className="mt-1 text-xl font-semibold text-rose-600">{testRun.failedTests}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Total Duration</div>
            <div className="mt-1 flex items-center gap-1.5 text-xl font-semibold text-slate-900">
              <Clock className="h-4 w-4 text-slate-400" />
              {testRun.durationMs}ms
            </div>
          </Card>
        </div>
      )}

      {/* 10 Test Cases Table */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">Validation Test Suite (10 Checks)</h2>
          </div>
          {sandboxPassed && integration && (
            <Button size="sm" onClick={() => navigate(`/deploy?integrationId=${integration.id}`)}>
              <Rocket className="h-3.5 w-3.5" />
              Proceed to Production Deployment
            </Button>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {(testRun?.results || []).map((tc) => (
            <div key={tc.id} className="p-4 hover:bg-slate-50/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <TestStatusBadge status={tc.status} />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{tc.testName}</div>
                    <div className="text-xs text-slate-500">{tc.category}</div>
                  </div>
                </div>
                <div className="font-mono text-xs text-slate-500">{tc.executionTimeMs} ms</div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {tc.assertions.map((a) => (
                  <span
                    key={a.label}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] ${
                      a.passed ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {a.label}
                  </span>
                ))}
              </div>

              {(tc.errorDetails || tc.suggestedFix) && (
                <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900">
                  {tc.errorDetails && (
                    <div>
                      <span className="font-semibold">Error Details:</span> {tc.errorDetails}
                    </div>
                  )}
                  {tc.suggestedFix && (
                    <div className="mt-1 text-slate-700">
                      <span className="font-semibold">Suggested Fix:</span> {tc.suggestedFix}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Isolated Sandbox Sample Output & Runtime Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {sampleData && (
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900">Isolated Sandbox Response Preview</h3>
            <p className="mt-0.5 text-xs text-slate-500">Mocked non-production data mapped to CloudEagle IR</p>
            <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-slate-900 p-3.5 font-mono text-[11px] text-slate-100">
              {JSON.stringify(sampleData, null, 2)}
            </pre>
          </Card>
        )}

        <Card className={`p-5 ${sampleData ? '' : 'lg:col-span-2'}`}>
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900">Sandbox Execution Logs (Sensitive Data Redacted)</h3>
          </div>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
            {logs.slice(0, 12).map((l) => (
              <div key={l.id} className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 font-mono text-[11px]">
                <div className="flex items-center justify-between text-slate-500">
                  <span>
                    [{l.environment.toUpperCase()}] {l.httpMethod || 'SYS'} {l.endpoint || ''}{' '}
                    {l.statusCode ? `→ ${l.statusCode}` : ''}
                  </span>
                  <span>{l.correlationId}</span>
                </div>
                <div className="mt-0.5 text-slate-800">{l.message}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

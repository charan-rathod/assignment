import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Lock,
  Rocket,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api, formatRelativeTime } from '@/lib/api';
import { DeploymentRecord, IntegrationRecord } from '@/types';
import { Button, Card, SecurityLightBadge, StatusBadge } from '@/components/ui/Primitives';

export function DeploymentPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [integrations, setIntegrations] = useState<IntegrationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('integrationId') || '');
  const [integration, setIntegration] = useState<IntegrationRecord | null>(null);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [approvalChecked, setApprovalChecked] = useState(false);
  const [approvalNote, setApprovalNote] = useState('Approved after verifying sandbox tests and least-privilege scopes.');
  const [deploying, setDeploying] = useState(false);
  const [latestDeployment, setLatestDeployment] = useState<DeploymentRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const refreshIntegration = async (id: string) => {
    const res = await api.getIntegration(id);
    setIntegration(res.integration);
    setLatestDeployment(res.integration.deployments?.[0] || null);
  };

  useEffect(() => {
    if (!selectedId) return;
    setErrorMsg(null);
    refreshIntegration(selectedId);
  }, [selectedId]);

  const sandboxPassed = Boolean(
    integration?.latestTestRun && integration.latestTestRun.failedTests === 0
  );
  const securityPassed = Boolean(
    integration?.latestSecurityScan && integration.latestSecurityScan.criticalChecks === 0
  );
  const canDeploy = sandboxPassed && securityPassed;
  const isProdActive = integration?.status === 'active' && integration?.environment === 'production';

  const stages = [
    { name: 'Stage 1: Sandbox Validation', done: sandboxPassed },
    { name: 'Stage 2: Security Checks', done: securityPassed },
    { name: 'Stage 3: Permission Review', done: Boolean(integration?.authConfig) },
    { name: 'Stage 4: User Approval', done: isProdActive },
    { name: 'Stage 5: Production Deployment', done: isProdActive },
    { name: 'Stage 6: Health Monitoring', done: isProdActive },
  ];

  const handleConfirmDeploy = async () => {
    if (!integration) return;
    setDeploying(true);
    setErrorMsg(null);
    try {
      const res = await api.deploy(integration.id, approvalNote);
      setIntegration(res.integration);
      setLatestDeployment(res.deployment);
      setShowConfirmModal(false);
      setApprovalChecked(false);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setDeploying(false);
    }
  };

  const handleRollback = async () => {
    if (!integration) return;
    setDeploying(true);
    try {
      const res = await api.rollback(integration.id);
      setIntegration(res.integration);
      setLatestDeployment(res.integration.deployments?.[0] || null);
    } finally {
      setDeploying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Production Deployment</h1>
          <p className="mt-1 text-sm text-slate-500">
            Controlled promotion from isolated sandbox to simulated production with mandatory gates and rollback.
          </p>
        </div>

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
      </div>

      {/* 6-Stage Pipeline */}
      <Card className="p-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {stages.map((st) => (
            <div
              key={st.name}
              className={`rounded-lg border p-3 text-xs ${
                st.done
                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              <div className="flex items-center justify-between">
                {st.done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                )}
              </div>
              <div className="mt-2 font-medium leading-snug">{st.name}</div>
            </div>
          ))}
        </div>
      </Card>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertTriangle className="h-4 w-4 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {integration && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Gate Checks & Permissions Summary */}
          <Card className="space-y-5 p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{integration.name}</h2>
                <p className="text-xs text-slate-500">
                  Current Environment: <span className="font-mono font-semibold uppercase">{integration.environment}</span>
                </p>
              </div>
              <StatusBadge status={integration.status} />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-4">
                <div className="text-xs font-semibold text-slate-700">Requested Permissions (Least-Privilege)</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(integration.authConfig?.scopes || ['default']).map((sc) => (
                    <span key={sc} className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs text-indigo-700">
                      {sc}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-4">
                <div className="text-xs font-semibold text-slate-700">Security & Test Readiness</div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {integration.latestSecurityScan && (
                    <SecurityLightBadge light={integration.latestSecurityScan.overallStatus} />
                  )}
                  <span className="text-xs text-slate-600">
                    {integration.latestTestRun
                      ? `${integration.latestTestRun.passedTests}/${integration.latestTestRun.totalTests} tests passed`
                      : 'Not tested'}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700">Data Capabilities Accessed</div>
              <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(integration.documentation?.capabilities || [])
                  .filter((c) => integration.selectedCapabilities.includes(c.id))
                  .map((c) => (
                    <li key={c.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      <span>{c.name}</span>
                    </li>
                  ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              {!canDeploy ? (
                <div className="flex items-center gap-2 text-xs font-medium text-amber-700">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span>Production deployment disabled until sandbox tests & security checks pass.</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>All mandatory gates passed. Ready for explicit human approval.</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                {!canDeploy && (
                  <Button variant="outline" onClick={() => navigate(`/tests?integrationId=${integration.id}`)}>
                    <FlaskConical className="h-4 w-4" />
                    Go to Sandbox Tests
                  </Button>
                )}
                {isProdActive && (
                  <Button variant="outline" onClick={handleRollback} disabled={deploying}>
                    <RotateCcw className="h-4 w-4 text-orange-600" />
                    Rollback to Sandbox
                  </Button>
                )}
                <Button
                  onClick={() => setShowConfirmModal(true)}
                  disabled={!canDeploy || deploying || isProdActive}
                >
                  <Rocket className="h-4 w-4" />
                  {isProdActive ? 'Deployed in Production' : 'Deploy to Production'}
                </Button>
              </div>
            </div>
          </Card>

          {/* Deployment Status & Monitoring Card */}
          <Card className="space-y-4 p-6">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">Deployment & Health Status</h3>
            </div>

            {latestDeployment ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
                  <div className="font-semibold text-emerald-900">
                    {latestDeployment.status === 'deployed'
                      ? 'Simulated Production Active'
                      : `Deployment ${latestDeployment.status}`}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-emerald-800">
                    ID: {latestDeployment.id}
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Timestamp</span>
                    <span className="font-medium text-slate-800">{formatRelativeTime(latestDeployment.deployedAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Integration Status</span>
                    <span className="font-medium text-slate-800">{integration.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Monitoring Status</span>
                    <span className="font-medium text-emerald-700">
                      {isProdActive ? 'Healthy · Telemetry Active' : 'Standby (Sandbox)'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Approved By</span>
                    <span className="font-medium text-slate-800">{latestDeployment.approvedBy}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No production deployments yet. Integration is safely isolated in SANDBOX.
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Explicit Confirmation Modal */}
      {showConfirmModal && integration && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
          <Card className="w-full max-w-lg p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  You are about to deploy this integration to production.
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Review requested permissions, data scope, and security status before confirming.
                </p>
              </div>
              <button
                onClick={() => setShowConfirmModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3.5">
                <div>
                  <div className="text-slate-400">Application</div>
                  <div className="font-semibold text-slate-900">{integration.appName}</div>
                </div>
                <div>
                  <div className="text-slate-400">Target Environment</div>
                  <div className="font-mono font-semibold text-emerald-700">PRODUCTION (Simulated)</div>
                </div>
                <div>
                  <div className="text-slate-400">Requested Permissions</div>
                  <div className="font-mono text-slate-800">
                    {(integration.authConfig?.scopes || ['default']).join(', ')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Test Results</div>
                  <div className="font-semibold text-emerald-700">
                    {integration.latestTestRun?.passedTests}/{integration.latestTestRun?.totalTests} Passed
                  </div>
                </div>
              </div>

              <div>
                <div className="font-semibold text-slate-700">Approval Note</div>
                <input
                  type="text"
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-indigo-100 bg-indigo-50/50 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={approvalChecked}
                  onChange={(e) => setApprovalChecked(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span className="text-xs text-slate-700">
                  I explicitly approve promoting <strong>{integration.name}</strong> to simulated production with least-privilege scopes and acknowledge audit logging.
                </span>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="outline" onClick={() => setShowConfirmModal(false)}>
                Cancel
              </Button>
              <Button onClick={handleConfirmDeploy} disabled={!approvalChecked || deploying}>
                <Rocket className="h-4 w-4" />
                {deploying ? 'Deploying...' : 'Confirm & Deploy'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

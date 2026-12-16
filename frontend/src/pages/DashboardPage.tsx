import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  FlaskConical,
  Layers,
  Plus,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { api, formatRelativeTime } from '@/lib/api';
import { AuditLogRecord, IntegrationRecord } from '@/types';
import { AppLogoMark, Button, Card, StatusBadge } from '@/components/ui/Primitives';

export function DashboardPage() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState({ total: 0, active: 0, testing: 0, failed: 0 });
  const [integrations, setIntegrations] = useState<IntegrationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([api.getIntegrations(), api.getAuditLogs()])
      .then(([intRes, logRes]) => {
        if (!active) return;
        setSummary(intRes.summary);
        setIntegrations(intRes.integrations);
        setAuditLogs(logRes.logs.slice(0, 6));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const cards = [
    {
      label: 'Total Integrations',
      value: summary.total,
      icon: Layers,
      accent: 'text-indigo-600 bg-indigo-50 border-indigo-100',
      sub: 'Across sandbox & production',
    },
    {
      label: 'Active Integrations',
      value: summary.active,
      icon: CheckCircle2,
      accent: 'text-emerald-600 bg-emerald-50 border-emerald-100',
      sub: 'Healthy in production',
    },
    {
      label: 'Integrations in Testing',
      value: summary.testing,
      icon: FlaskConical,
      accent: 'text-amber-600 bg-amber-50 border-amber-100',
      sub: 'Validating in isolated sandbox',
    },
    {
      label: 'Failed Integrations',
      value: summary.failed,
      icon: AlertTriangle,
      accent: 'text-rose-600 bg-rose-50 border-rose-100',
      sub: 'Require credential or test fix',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Integration Builder</h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, test, and manage SaaS integrations using AI.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => navigate('/tests')}>
            <FlaskConical className="h-4 w-4 text-indigo-600" />
            Sandbox Center
          </Button>
          <Button onClick={() => navigate('/create')}>
            <Plus className="h-4 w-4" />
            Create New Integration
          </Button>
        </div>
      </div>

      {/* Hero Callout Banner */}
      <Card className="border-indigo-100 bg-gradient-to-r from-white via-indigo-50/40 to-violet-50/50 p-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Calendly API v2 Demo Ready
                </h2>
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                  Primary Demo
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Inspect the pre-generated Calendly integration in the Monaco Code Workspace, run the 10-point sandbox suite, or launch the AI wizard from scratch using the Calendly developer docs URL.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/workspace?integrationId=11111111-1111-4111-8111-111111111101')}
            >
              <Code2 className="h-3.5 w-3.5" />
              Inspect Calendly Code
            </Button>
            <Button size="sm" onClick={() => navigate('/create')}>
              Launch AI Wizard
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="p-5 transition-shadow hover:shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <div className={`flex h-8 w-8 items-center justify-center rounded-lg border ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                {loading ? '—' : card.value}
              </div>
              <div className="mt-1 text-xs text-slate-400">{card.sub}</div>
            </Card>
          );
        })}
      </div>

      {/* Main Content Split: Recent Integrations + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Recent Integrations Table */}
        <Card className="overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recent Integrations</h2>
              <p className="text-xs text-slate-500">
                AI-generated connectors across Calendly, Slack, Salesforce, Jira, and Notion
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/integrations')}>
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Application</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Env</th>
                  <th className="px-3 py-3">Synced</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {integrations.map((integ) => (
                  <tr key={integ.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-3">
                        <AppLogoMark appName={integ.appName} />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-900">{integ.name}</div>
                          <div className="text-xs text-slate-500">
                            {integ.appName} · {integ.files?.length ?? 0} TS modules
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <StatusBadge status={integ.status} />
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium uppercase tracking-wide ${
                          integ.environment === 'production'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {integ.environment === 'production' ? 'PROD' : 'SANDBOX'}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap text-xs text-slate-500">
                      {formatRelativeTime(integ.lastSyncedAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/workspace?integrationId=${integ.id}`)}
                          title="Open Code Workspace"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/tests?integrationId=${integ.id}`)}
                          title="Open Sandbox Tests"
                        >
                          <FlaskConical className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/deploy?integrationId=${integ.id}`)}
                          title="Deployment Workflow"
                        >
                          <Rocket className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Recent Activity Feed */}
        <Card className="flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/logs')}>
              Audit trail
            </Button>
          </div>
          <div className="divide-y divide-slate-100 p-2">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex items-start gap-3 rounded-lg p-3 hover:bg-slate-50">
                <div
                  className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                    log.severity === 'critical'
                      ? 'bg-rose-500'
                      : log.severity === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-indigo-500'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-800">{log.action}</div>
                  <div className="mt-0.5 truncate text-xs text-slate-500">
                    {String(log.metadata?.appName || log.resourceType)} · {log.actorEmail}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">{formatRelativeTime(log.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

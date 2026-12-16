import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Code2, FlaskConical, Plus, Rocket, Search, ShieldCheck } from 'lucide-react';
import { api, formatRelativeTime } from '@/lib/api';
import { IntegrationRecord } from '@/types';
import { AppLogoMark, Button, Card, SecurityLightBadge, StatusBadge } from '@/components/ui/Primitives';

export function IntegrationsPage() {
  const navigate = useNavigate();
  const [integrations, setIntegrations] = useState<IntegrationRecord[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    api.getIntegrations().then((res) => setIntegrations(res.integrations));
  }, []);

  const filtered = integrations.filter((i) => {
    const matchesQuery =
      i.name.toLowerCase().includes(query.toLowerCase()) ||
      i.appName.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === 'all' || i.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Integrations</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage generated SaaS connectors, inspect TypeScript source, and promote validated builds.
          </p>
        </div>
        <Button onClick={() => navigate('/create')}>
          <Plus className="h-4 w-4" />
          Create Integration
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by app or integration name..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'active', 'validated', 'testing', 'failed'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((integ) => (
          <Card key={integ.id} className="flex flex-col justify-between p-5">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <AppLogoMark appName={integ.appName} />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{integ.name}</h3>
                    <p className="text-xs text-slate-500">
                      {integ.appName} · {integ.environment.toUpperCase()}
                    </p>
                  </div>
                </div>
                <StatusBadge status={integ.status} />
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-600">{integ.description}</p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {integ.latestSecurityScan && (
                  <SecurityLightBadge light={integ.latestSecurityScan.overallStatus} />
                )}
                {integ.latestTestRun && (
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-600">
                    Tests: {integ.latestTestRun.passedTests}/{integ.latestTestRun.totalTests} passed
                  </span>
                )}
                <span className="text-xs text-slate-400">
                  Synced {formatRelativeTime(integ.lastSyncedAt)}
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/workspace?integrationId=${integ.id}`)}
              >
                <Code2 className="h-3.5 w-3.5" />
                Code
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/tests?integrationId=${integ.id}`)}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Sandbox Tests
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/security?integrationId=${integ.id}`)}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Security
              </Button>
              <Button
                size="sm"
                className="ml-auto"
                onClick={() => navigate(`/deploy?integrationId=${integ.id}`)}
              >
                <Rocket className="h-3.5 w-3.5" />
                Deploy
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Activity, ShieldCheck } from 'lucide-react';
import { api, formatRelativeTime } from '@/lib/api';
import { AuditLogRecord, IntegrationLogRecord, IntegrationRecord } from '@/types';
import { Card } from '@/components/ui/Primitives';

export function ActivityLogsPage() {
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationRecord[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [runtimeLogs, setRuntimeLogs] = useState<IntegrationLogRecord[]>([]);

  useEffect(() => {
    api.getAuditLogs().then((res) => setAuditLogs(res.logs));
    api.getIntegrations().then((res) => {
      setIntegrations(res.integrations);
      if (res.integrations[0]) setSelectedId(res.integrations[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    api.getIntegrationLogs(selectedId).then((res) => setRuntimeLogs(res.runtimeLogs));
  }, [selectedId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Activity & Audit Logs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Immutable control-plane audit trail and redacted runtime execution telemetry with correlation IDs.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Control Plane Audit Logs */}
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">Control-Plane Audit Trail</h2>
          </div>
          <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-4 hover:bg-slate-50">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">{log.action}</span>
                  <span className="text-[11px] text-slate-400">{formatRelativeTime(log.createdAt)}</span>
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  Actor: {log.actorEmail} · Resource: {log.resourceType}
                </div>
                <pre className="mt-2 overflow-x-auto rounded bg-slate-50 p-2 font-mono text-[10px] text-slate-600">
                  {JSON.stringify(log.metadata)}
                </pre>
              </div>
            ))}
          </div>
        </Card>

        {/* Runtime Redacted Logs */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Runtime Execution Logs</h2>
            </div>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            >
              {integrations.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.appName}
                </option>
              ))}
            </select>
          </div>
          <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
            {runtimeLogs.map((rl) => (
              <div key={rl.id} className="p-4 font-mono text-xs hover:bg-slate-50">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    [{rl.environment.toUpperCase()}] {rl.httpMethod || 'SYS'} {rl.endpoint || ''} ·{' '}
                    {rl.statusCode || 200} ({rl.durationMs || 0}ms)
                  </span>
                  <span>{rl.correlationId}</span>
                </div>
                <div className="mt-1 font-sans text-xs text-slate-800">{rl.message}</div>
                <div className="mt-1.5 text-[10px] text-emerald-700">
                  Context: {JSON.stringify(rl.redactedContext)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

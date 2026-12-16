import { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, Lock, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { IntegrationRecord } from '@/types';
import { AppLogoMark, Card } from '@/components/ui/Primitives';

export function ApiDocsPage() {
  const [integrations, setIntegrations] = useState<IntegrationRecord[]>([]);
  const [selectedId, setSelectedId] = useState('');

  useEffect(() => {
    api.getIntegrations().then((res) => {
      setIntegrations(res.integrations);
      if (res.integrations[0]) setSelectedId(res.integrations[0].id);
    });
  }, []);

  const current = integrations.find((i) => i.id === selectedId);
  const doc = current?.documentation;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">API Documentation Explorer</h1>
          <p className="mt-1 text-sm text-slate-500">
            Inspect extracted Intermediate Representations (IR), endpoints, schemas, and SSRF verification metadata.
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
        >
          {integrations.map((i) => (
            <option key={i.id} value={i.id}>
              {i.appName} — {i.name}
            </option>
          ))}
        </select>
      </div>

      {current && doc && (
        <>
          <Card className="p-5">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="flex items-center gap-3">
                <AppLogoMark appName={current.appName} />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{current.appName} API Specification</h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                      <ShieldCheck className="h-3 w-3" /> SSRF Verified
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-slate-500">
                    Base URL: {doc.baseUrl} · SHA-256: {doc.contentHash.slice(0, 16)}...
                  </div>
                </div>
              </div>
              {doc.sourceUrl && (
                <a
                  href={doc.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Vendor Docs
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <p className="mt-4 rounded-lg bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
              {doc.aiSummary}
            </p>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="p-4">
              <div className="text-xs font-semibold text-slate-500">Authentication Mechanisms</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {doc.authTypes.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">
                    <Lock className="h-3 w-3" /> {t.toUpperCase()}
                  </span>
                ))}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-semibold text-slate-500">Pagination Style</div>
              <div className="mt-2 font-mono text-sm font-semibold text-slate-900">{doc.paginationStyle}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-semibold text-slate-500">Rate Limit Policy</div>
              <div className="mt-2 text-sm font-semibold text-slate-900">
                {doc.rateLimitPolicy.requestsPerMinute} req/min ({doc.rateLimitPolicy.strategy})
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Documented Endpoints ({doc.extractedEndpoints.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {doc.extractedEndpoints.map((ep) => (
                <div key={ep.id} className="p-4 hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                        {ep.method}
                      </span>
                      <span className="font-mono text-sm font-medium text-slate-900">{ep.path}</span>
                      <span className="text-xs font-medium text-slate-500">· {ep.summary}</span>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {ep.resource}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{ep.description}</p>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

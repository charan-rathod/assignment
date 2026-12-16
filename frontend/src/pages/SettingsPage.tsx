import { useEffect, useState } from 'react';
import { Check, Cpu, Lock, Save } from 'lucide-react';
import { api } from '@/lib/api';
import { AIProviderName } from '@/types';
import { Button, Card } from '@/components/ui/Primitives';

export function SettingsPage() {
  const [aiProvider, setAiProvider] = useState<AIProviderName>('mock');
  const [aiModel, setAiModel] = useState('cloudeagle-deterministic-synthesizer-v2');
  const [enforceSsrfGuard, setEnforceSsrfGuard] = useState(true);
  const [sandboxTimeoutMs, setSandboxTimeoutMs] = useState(10000);
  const [maxPagesLimit, setMaxPagesLimit] = useState(50);
  const [vaultKeyId, setVaultKeyId] = useState('ce-kms-demo-key-v1');
  const [models, setModels] = useState<
    {
      provider: AIProviderName;
      model: string;
      label: string;
      contextWindow: string;
      strengths: string[];
      recommended?: boolean;
    }[]
  >([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.getSettings().then((res) => {
      setAiProvider(res.settings.aiProvider);
      setAiModel(res.settings.aiModel);
      setEnforceSsrfGuard(res.settings.enforceSsrfGuard);
      setSandboxTimeoutMs(res.settings.sandboxTimeoutMs);
      setMaxPagesLimit(res.settings.maxPagesLimit);
      setVaultKeyId(res.settings.vaultMasterKeyId);
      setModels(res.availableModels);
    });
  }, []);

  const handleSave = async () => {
    await api.updateSettings({
      aiProvider,
      aiModel,
      enforceSsrfGuard,
      sandboxTimeoutMs,
      maxPagesLimit,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Platform Settings</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure the provider-independent LLM adapter, KMS vault reference, and sandbox safety thresholds.
          </p>
        </div>
        <Button onClick={handleSave}>
          {saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          {saved ? 'Settings Saved' : 'Save Configuration'}
        </Button>
      </div>

      {/* Model Provider Selection */}
      <Card className="p-6">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">AI Model Provider Abstraction</h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Switch between GPT, Claude, Gemini, or local Mock Synthesizer without modifying the integration generation pipeline. External providers fall back safely to Mock mode if API keys are absent.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {models.map((m) => {
            const active = aiProvider === m.provider && aiModel === m.model;
            return (
              <button
                key={`${m.provider}-${m.model}`}
                type="button"
                onClick={() => {
                  setAiProvider(m.provider);
                  setAiModel(m.model);
                }}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  active ? 'border-indigo-400 bg-indigo-50/50 ring-1 ring-indigo-200' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{m.label}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                    {m.contextWindow}
                  </span>
                </div>
                <div className="mt-1 font-mono text-xs text-indigo-700">
                  {m.provider} / {m.model}
                </div>
                <ul className="mt-2.5 space-y-1 text-xs text-slate-600">
                  {m.strengths.map((s) => (
                    <li key={s}>• {s}</li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Security & Sandbox Thresholds */}
      <Card className="grid grid-cols-1 gap-5 p-6 md:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Sandbox Execution Timeout (ms)</label>
          <input
            type="number"
            value={sandboxTimeoutMs}
            onChange={(e) => setSandboxTimeoutMs(Number(e.target.value))}
            className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Max Pagination Pages Cap</label>
          <input
            type="number"
            value={maxPagesLimit}
            onChange={(e) => setMaxPagesLimit(Number(e.target.value))}
            className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">KMS Vault Master Key ID</label>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              readOnly
              value={vaultKeyId}
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 font-mono text-xs text-slate-600"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 md:col-span-3 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={enforceSsrfGuard}
            onChange={(e) => setEnforceSsrfGuard(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>Enforce SSRF Guard & private IP blocking on all API documentation URL imports</span>
        </label>
      </Card>
    </div>
  );
}

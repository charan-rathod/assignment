import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  FlaskConical,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { GeneratedFileRecord, IntegrationRecord } from '@/types';
import { Button, Card, SecurityLightBadge } from '@/components/ui/Primitives';

export function CodeWorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [integrations, setIntegrations] = useState<IntegrationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('integrationId') || '');
  const [integration, setIntegration] = useState<IntegrationRecord | null>(null);
  const [files, setFiles] = useState<GeneratedFileRecord[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string>('client.ts');
  const [editorValue, setEditorValue] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  // AI Assistant panel state
  const [aiInstruction, setAiInstruction] = useState('Increase timeout to 15000ms and document retry policy');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOutput, setAiOutput] = useState<{ title: string; body: string } | null>(null);

  useEffect(() => {
    api.getIntegrations().then((res) => {
      setIntegrations(res.integrations);
      if (!selectedId && res.integrations.length > 0) {
        const defaultId = res.integrations[0].id;
        setSelectedId(defaultId);
        setSearchParams({ integrationId: defaultId }, { replace: true });
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    api.getIntegration(selectedId).then((res) => {
      setIntegration(res.integration);
      const list = res.integration.files || [];
      setFiles(list);
      const initial = list.find((f) => f.filePath === activeFilePath) || list[0];
      if (initial) {
        setActiveFilePath(initial.filePath);
        setEditorValue(initial.content);
      }
    });
  }, [selectedId]);

  const activeFile = files.find((f) => f.filePath === activeFilePath);

  const handleSelectFile = (file: GeneratedFileRecord) => {
    setActiveFilePath(file.filePath);
    setEditorValue(file.content);
    setAiOutput(null);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(editorValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveAndValidate = async () => {
    if (!selectedId || !activeFile) return;
    setSaving(true);
    try {
      const res = await api.saveFile(selectedId, activeFile.filePath, editorValue);
      setFiles((prev) => prev.map((f) => (f.filePath === res.file.filePath ? res.file : f)));
      setIntegration((prev) => (prev ? { ...prev, latestSecurityScan: res.securityScan } : prev));
      setAiOutput({
        title: `Validated & Saved ${activeFile.filePath}`,
        body: `TypeScript AST check: ${res.securityScan.typecheckPassed ? 'PASSED' : 'FAILED'}. Security status: ${res.securityScan.overallStatus.toUpperCase()}.`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    if (!selectedId) return;
    setRegenerating(true);
    try {
      const res = await api.generateIntegration(selectedId);
      setIntegration(res.integration);
      setFiles(res.files);
      const updated = res.files.find((f) => f.filePath === activeFilePath) || res.files[0];
      if (updated) {
        setActiveFilePath(updated.filePath);
        setEditorValue(updated.content);
      }
      setAiOutput({
        title: 'Regenerated Integration Bundle',
        body: `Regenerated ${res.files.length} TypeScript modules and re-ran static security analysis.`,
      });
    } finally {
      setRegenerating(false);
    }
  };

  const handleAiAssist = async (mode: 'modify' | 'explain') => {
    if (!selectedId || !activeFile) return;
    setAiLoading(true);
    try {
      const instruction =
        mode === 'explain'
          ? `Explain ${activeFile.filePath} architecture, error handling, and security safeguards.`
          : aiInstruction;
      const res = await api.aiAssistFile(selectedId, {
        mode,
        filePath: activeFile.filePath,
        instruction,
        selectedSnippet: editorValue,
      });
      if (mode === 'modify' && res.updatedFile) {
        setEditorValue(res.updatedFile.content);
        setFiles((prev) => prev.map((f) => (f.filePath === res.updatedFile!.filePath ? res.updatedFile! : f)));
        if (res.securityScan) {
          setIntegration((prev) => (prev ? { ...prev, latestSecurityScan: res.securityScan } : prev));
        }
      }
      setAiOutput({
        title: `${res.response.summary} (${res.model})`,
        body: res.response.explanation || res.response.rationale,
      });
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Generated Code Workspace</h1>
          <p className="mt-1 text-sm text-slate-500">
            Review AI-generated TypeScript modules, inspect generated unit tests, and run static validation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setSearchParams({ integrationId: e.target.value });
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            {integrations.map((i) => (
              <option key={i.id} value={i.id}>
                {i.appName} — {i.name}
              </option>
            ))}
          </select>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const testFile = files.find((f) => f.filePath.startsWith('tests/'));
              if (testFile) handleSelectFile(testFile);
            }}
          >
            <FlaskConical className="h-3.5 w-3.5 text-indigo-600" />
            Show Generated Tests
          </Button>

          <Button variant="outline" size="sm" onClick={handleRegenerate} disabled={regenerating}>
            <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
            Regenerate Code
          </Button>

          <a
            href={`/api/integrations/${selectedId}/download`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download Project (.zip)
          </a>

          <Button size="sm" onClick={() => navigate(`/tests?integrationId=${selectedId}`)}>
            Run Sandbox Tests
          </Button>
        </div>
      </div>

      {/* Main IDE Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* File Explorer */}
        <Card className="flex flex-col overflow-hidden lg:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Explorer ({files.length})
            </span>
            {integration?.latestSecurityScan && (
              <SecurityLightBadge light={integration.latestSecurityScan.overallStatus} />
            )}
          </div>
          <div className="flex-1 divide-y divide-slate-50 overflow-y-auto p-2">
            {files.map((file) => {
              const active = file.filePath === activeFilePath;
              return (
                <button
                  key={file.filePath}
                  type="button"
                  onClick={() => handleSelectFile(file)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-indigo-50 font-semibold text-indigo-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FileCode2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      file.filePath.startsWith('tests/') ? 'text-emerald-600' : 'text-indigo-500'
                    }`}
                  />
                  <span className="truncate font-mono">{file.filePath}</span>
                </button>
              );
            })}
          </div>
          {activeFile && (
            <div className="border-t border-slate-100 bg-slate-50/70 p-3 text-[11px] text-slate-500">
              <div className="font-semibold text-slate-700">Doc Traceability</div>
              <div className="mt-1 space-y-0.5">
                {activeFile.docTraceability.map((t) => (
                  <div key={t} className="truncate font-mono text-[10px] text-indigo-700">
                    • {t}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Monaco Editor + AI Controls */}
        <div className="space-y-4 lg:col-span-9">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-indigo-600" />
                <span className="font-mono text-xs font-semibold text-slate-800">{activeFilePath}</span>
                {activeFile && (
                  <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    v{activeFile.version}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleCopy}>
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy Code'}
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleAiAssist('explain')} disabled={aiLoading}>
                  <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                  Explain Selected Code
                </Button>
                <Button size="sm" onClick={handleSaveAndValidate} disabled={saving}>
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Validating...' : 'Save & Validate TS'}
                </Button>
              </div>
            </div>

            <div className="h-[460px] w-full">
              <Editor
                height="460px"
                language="typescript"
                theme="vs-light"
                path={`file:///src/${activeFilePath}`}
                value={editorValue}
                onChange={(val) => setEditorValue(val ?? '')}
                onMount={(_editor, monaco) => {
                  monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
                    target: monaco.languages.typescript.ScriptTarget.ESNext,
                    module: monaco.languages.typescript.ModuleKind.ESNext,
                    moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
                    allowNonTsExtensions: true,
                  });
                  monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
                    noSemanticValidation: true,
                    noSyntaxValidation: false,
                  });
                }}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: "'JetBrains Mono', monospace",
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                  automaticLayout: true,
                  padding: { top: 14 },
                }}
              />
            </div>
          </Card>

          {/* Ask AI to Modify Code Bar */}
          <Card className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 shrink-0">
                <Wand2 className="h-4 w-4 text-indigo-600" />
                Ask AI to modify code:
              </div>
              <input
                type="text"
                value={aiInstruction}
                onChange={(e) => setAiInstruction(e.target.value)}
                placeholder="e.g., Increase timeout to 15000ms or add JSDoc comments..."
                className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <Button size="sm" onClick={() => handleAiAssist('modify')} disabled={aiLoading}>
                <Sparkles className="h-3.5 w-3.5" />
                {aiLoading ? 'Applying...' : 'Apply AI Modification'}
              </Button>
            </div>

            {aiOutput && (
              <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-3 text-xs text-slate-700">
                <div className="flex items-center gap-1.5 font-semibold text-indigo-900">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  {aiOutput.title}
                </div>
                <div className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-700">{aiOutput.body}</div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

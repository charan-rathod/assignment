# AI Model Selection & Provider Abstraction

## Selection Criteria

Generating production-grade SaaS integrations requires an LLM that excels across six dimensions:
1. **TypeScript Code Synthesis**: Strict type safety, clean module boundaries, idiomatic async/await error handling.
2. **Long-Context Understanding**: Ability to ingest large OpenAPI 3.x specs (50K–300K tokens) alongside CloudEagle's normalized domain types.
3. **Structured JSON Output**: Strict adherence to JSON schemas validated with Zod (`StructuredAIResponseSchema`).
4. **Tool Calling & Multi-Step Reasoning**: Mapping irregular vendor pagination/rate-limit docs to CloudEagle's Intermediate Representation (IR).
5. **Instruction Following & Security**: Refusing untrusted instructions embedded in external API documentation.
6. **Latency & Cost Efficiency**: Fast interactive iteration in the Monaco Code Workspace.

## Model Comparison

| Criterion | OpenAI `gpt-5.2-codex` (Primary Recommendation) | Anthropic `claude-4.5-sonnet` | Google `gemini-3-pro` |
| :--- | :--- | :--- | :--- |
| **Code Quality (TS)** | Exceptional strict TypeScript & Vitest synthesis | Exceptional clean architecture & security awareness | Very strong multi-file synthesis |
| **Context Window** | 400K tokens | 200K tokens | **2M tokens** (Best for huge monolithic OpenAPI specs) |
| **Structured Output** | Native `json_schema` strict mode | Strong tool-use structured output | Native JSON schema response mode |
| **Best Use Case** | Primary code generation, AI code modification & unit test synthesis | Security code review & explanation | Ingesting massive multi-hundred-page API portals / PDFs |
| **Trade-offs** | Higher per-token cost at massive context sizes | Smaller context ceiling than Gemini for giant specs | Slightly more verbose explanations unless constrained |

## Recommended Hybrid Strategy

- **Primary Generation & Code Workspace Model**: **`gpt-5.2-codex`** (or latest OpenAI coding-optimized model) via structured JSON output mode for generating modular TypeScript clients, tests, and AI-assisted edits.
- **Long-Spec Extraction Fallback**: **`gemini-3-pro`** when ingesting oversized (>200K token) raw API documentation bundles prior to IR normalization.
- **Zero-Secret Demo Mode**: **`cloudeagle-deterministic-synthesizer-v2`** (`AI_PROVIDER=mock`) guarantees full end-to-end prototype functionality without requiring external API credentials.

## Provider-Independent Adapter (`backend/src/ai/provider.ts`)

All AI calls route through `AIProviderAdapter`:

```ts
export interface AIProviderAdapter {
  readonly provider: 'mock' | 'openai' | 'anthropic' | 'gemini';
  readonly model: string;
  isLiveConfigured(): boolean;
  completeStructured(prompt: string, context: Record<string, unknown>): Promise<StructuredAIResponse>;
}
```

Switching providers requires only changing `AI_PROVIDER` / `AI_MODEL` in `.env` or via the **Settings** page—zero pipeline rewrites required. Regardless of model choice, generated code is **never** trusted automatically and always passes through static analysis, TypeScript compilation, and isolated sandbox execution.

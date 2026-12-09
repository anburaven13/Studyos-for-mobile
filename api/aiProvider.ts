import { GoogleGenAI } from '@google/genai';
import type { ToolDeclaration } from './tutorTools.js';

export const GOOGLE_MODELS_TO_TRY: readonly string[] = [
  // Verified fastest & highest-quota Gemini Flash-Lite / Flash models first
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
  'gemini-2.5-flash',
  'gemini-3.1-flash-lite-preview',
  'gemini-flash-lite-latest',
  // Additional active Gemini Flash variants
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-3.8-flash',
  'gemini-flash-latest',
  // Verified existing Gemma 4 open-weight models on Gemini API
  'gemma-4-26b-a4b-it',
  'gemma-4-31b-it',
  // High-tier / quota-gated Gemini models (tried if quota allows; fail-fast otherwise)
  'gemini-3.1-pro-preview',
  'gemini-4-argon',
  'gemini-4-carbon',
  'gemini-4-neon',
];

export const GEMMA_MODELS: readonly string[] = [
  'gemma-4-26b-a4b-it',
  'gemma-4-31b-it',
];

export const GROQ_MODELS_TO_TRY: readonly string[] = [
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
  'allam-2-7b',
];

const GROQ_NO_TOOL_MODELS = new Set<string>(['allam-2-7b']);

const DEPRECATED_MODEL_ALIASES: Record<string, string> = {
  'gemma-4-4b-it': 'gemma-4-26b-a4b-it',
  'gemini-2.5-pro': 'gemini-2.5-flash',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
};

// Warm serverless instance cooldown map so 429/503 models are skipped immediately on subsequent requests.
const modelCooldownUntil = new Map<string, number>();

export function clearModelCooldowns(): void {
  modelCooldownUntil.clear();
}

function recordModelFailureCooldown(model: string, err: any): void {
  const status = err?.status;
  const msg = String(err?.message || err || '');
  if (status === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    modelCooldownUntil.set(model, Date.now() + 5 * 60_000);
  } else if (status === 503 || msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('Timeout:')) {
    modelCooldownUntil.set(model, Date.now() + 20_000);
  }
}

/** Normalizes legacy/sunset model IDs saved in browser storage to active equivalents. */
export function normalizeModelId(model?: string): string | undefined {
  if (!model || model === 'auto') return model;
  return DEPRECATED_MODEL_ALIASES[model] ?? model;
}

/**
 * Determines whether to attach the 24 StudyOS database CRUD tool declarations.
 * Text-only chat always receives full tools; image uploads only attach workspace CRUD tools
 * when the prompt mentions StudyOS data modules or tracker actions, avoiding slow spurious DB calls.
 */
export function shouldAttachWorkspaceTools(userPromptText: string, hasImages: boolean): boolean {
  if (!hasImages) return true;
  return /\b(exams?|datesheet|syllabus|homework|hw|assignments?|tasks?|todo|planner|schedule|timetable|routines?|tuitions?|ttn|classes|events?|notes?|dna|weak\s*topics?|mastery|study\s*sessions?|logged|profile|board|class\s*level|add|create|save|update|edit|change|reschedule|split|rebalance|delete|remove|mark|clear)\b/i.test(
    userPromptText
  );
}

/** Resolves the configured Groq API key from request override or environment variables. */
export function resolveGroqApiKey(overrideKey?: string): string | undefined {
  const key = overrideKey?.trim() || process.env.GROQ_API_KEY?.trim() || process.env.VITE_GROQ_API_KEY?.trim();
  return key || undefined;
}

function getPerModelTimeoutMs(model: string, isExplicitSelection: boolean, index: number, speedFirst?: boolean): number {
  if (isExplicitSelection && index === 0) return 24000;
  if (speedFirst && index < 3) return 14000;
  if (model === 'gemini-2.5-flash') return speedFirst ? 12000 : 20000;
  if (model.startsWith('gemma-')) return 14000;
  if (
    model === 'gemini-3.5-flash-lite' ||
    model === 'gemini-3-flash-preview' ||
    model === 'gemini-3.1-flash-lite' ||
    model === 'gemini-4-hydrogen'
  ) {
    return 12000;
  }
  return 6500;
}

function injectSystemPromptIntoContents(contents: any[], systemInstruction: string): any[] {
  const cloned = contents.map((msg) => ({
    ...msg,
    parts: Array.isArray(msg.parts) ? [...msg.parts] : msg.parts,
  }));
  cloned.unshift({ role: 'model', parts: [{ text: 'Understood.' }] });
  cloned.unshift({ role: 'user', parts: [{ text: `[System Instruction: ${systemInstruction}]` }] });
  return cloned;
}

export interface GeminiFallbackOptions {
  systemInstruction?: string;
  contents: any[];
  tools?: any[];
  responseMimeType?: string;
  specificModel?: string;
  temperature?: number;
  totalBudgetMs?: number;
  speedFirst?: boolean;
}

/**
 * Generates content across all active Google Gemini and Gemma 4 models with
 * per-model timeouts, Gemma instruction compatibility handling, cooldown skipping, and global deadline protection.
 */
export async function generateWithGoogleFallback(
  geminiAi: GoogleGenAI,
  options: GeminiFallbackOptions
): Promise<any> {
  const requested = normalizeModelId(options.specificModel);
  const isExplicitSelection = Boolean(requested && requested !== 'auto' && !GROQ_MODELS_TO_TRY.includes(requested));

  const baseOrder = options.speedFirst
    ? [
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
        'gemini-3-flash-preview',
        'gemini-3.1-flash-lite-preview',
        'gemini-flash-lite-latest',
        ...GOOGLE_MODELS_TO_TRY.filter(
          (m) =>
            m !== 'gemini-3.5-flash-lite' &&
            m !== 'gemini-3.1-flash-lite' &&
            m !== 'gemini-3-flash-preview' &&
            m !== 'gemini-3.1-flash-lite-preview' &&
            m !== 'gemini-flash-lite-latest'
        ),
      ]
    : [...GOOGLE_MODELS_TO_TRY];

  const hasPdfInlineData = options.contents.some(
    (c) =>
      Array.isArray(c?.parts) &&
      c.parts.some((p: any) => p?.inlineData?.mimeType === 'application/pdf')
  );

  const ordered = isExplicitSelection
    ? [requested!, ...baseOrder.filter((m) => m !== requested)]
    : baseOrder;

  const compatibleModels = hasPdfInlineData
    ? ordered.filter((m) => !m.toLowerCase().startsWith('gemma-'))
    : ordered;
  const candidatePool = compatibleModels.length > 0 ? compatibleModels : ordered;

  // Prefer models not currently in cooldown; keep cooled models at the tail as a last-ditch rescue.
  const now = Date.now();
  const readyModels = candidatePool.filter(
    (m, idx) => (isExplicitSelection && idx === 0) || (modelCooldownUntil.get(m) ?? 0) <= now
  );
  const cooledModels = candidatePool.filter((m) => !readyModels.includes(m));
  const models = readyModels.length > 0 ? [...readyModels, ...cooledModels] : candidatePool;

  const totalBudgetMs = options.totalBudgetMs ?? 38000;
  const deadline = Date.now() + totalBudgetMs;
  let lastError: any;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const remainingMs = deadline - Date.now();
    if (remainingMs < 1500) {
      console.warn(`Google model loop reached time budget (${totalBudgetMs}ms); stopping Google attempts.`);
      break;
    }

    const baseTimeoutMs = getPerModelTimeoutMs(model, isExplicitSelection, i, options.speedFirst);
    const timeoutMs = Math.min(baseTimeoutMs, remainingMs);
    const isGemma = model.toLowerCase().includes('gemma');

    try {
      console.log(`Trying Google model: ${model} (timeout ${Math.round(timeoutMs / 1000)}s)...`);

      const config: any = {
        temperature: options.temperature ?? 0.3,
      };
      if (options.systemInstruction) config.systemInstruction = options.systemInstruction;
      if (options.tools) config.tools = options.tools;
      if (options.responseMimeType) config.responseMimeType = options.responseMimeType;
      if (options.speedFirst && model === 'gemini-2.5-flash') {
        config.thinkingConfig = { thinkingBudget: 0 };
      }

      const invokeWithTimeout = (m: string, c: any[], cfg: any, ms: number) =>
        Promise.race([
          geminiAi.models.generateContent({ model: m, contents: c, config: cfg }),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`Timeout: Model ${m} took longer than ${(ms / 1000).toFixed(1)}s`)), ms)
          ),
        ]);

      try {
        const response: any = await invokeWithTimeout(model, options.contents, config, timeoutMs);
        modelCooldownUntil.delete(model);
        console.log(`Success with ${model}`);
        return response;
      } catch (innerErr: any) {
        const msg = String(innerErr?.message || innerErr);
        const isSchemaArgErr = innerErr?.status === 400 || msg.includes('INVALID_ARGUMENT') || msg.includes('400');
        if (config.thinkingConfig && isSchemaArgErr) {
          delete config.thinkingConfig;
          const retryMs = Math.min(timeoutMs, deadline - Date.now());
          if (retryMs > 1500) {
            const response: any = await invokeWithTimeout(model, options.contents, config, retryMs);
            modelCooldownUntil.delete(model);
            return response;
          }
        }
        if (isGemma && isSchemaArgErr && (options.systemInstruction || options.responseMimeType)) {
          const fallbackCfg: any = { temperature: options.temperature ?? 0.3 };
          if (options.tools) fallbackCfg.tools = options.tools;
          const fallbackContents = options.systemInstruction
            ? injectSystemPromptIntoContents(options.contents, options.systemInstruction)
            : [...options.contents];
          const retryMs = Math.min(timeoutMs, deadline - Date.now());
          if (retryMs > 1500) {
            const response: any = await invokeWithTimeout(model, fallbackContents, fallbackCfg, retryMs);
            modelCooldownUntil.delete(model);
            console.log(`Success with ${model} (injected prompt mode)`);
            return response;
          }
        }
        throw innerErr;
      }
    } catch (err: any) {
      console.warn(`Model ${model} failed:`, err?.message || err);
      recordModelFailureCooldown(model, err);
      lastError = err;
    }
  }

  throw lastError || new Error('All Google Gemini/Gemma fallback models failed.');
}

function normalizeSchemaTypes(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(normalizeSchemaTypes);
  }
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      if (key === 'type' && typeof val === 'string') {
        out[key] = val.toLowerCase();
      } else {
        out[key] = normalizeSchemaTypes(val);
      }
    }
    return out;
  }
  return node;
}

/** Converts Gemini-style uppercase tool declarations to OpenAI/Groq JSON Schema tool definitions. */
export function toOpenAiTools(
  geminiTools: Array<{ functionDeclarations: ToolDeclaration[] }>
): Array<{ type: 'function'; function: { name: string; description: string; parameters: unknown } }> {
  const result: Array<{ type: 'function'; function: { name: string; description: string; parameters: unknown } }> = [];
  for (const group of geminiTools) {
    for (const decl of group.functionDeclarations || []) {
      result.push({
        type: 'function',
        function: {
          name: decl.name,
          description: decl.description,
          parameters: normalizeSchemaTypes(decl.parameters),
        },
      });
    }
  }
  return result;
}

export interface GroqChatOptions {
  apiKey: string;
  systemInstruction: string;
  apiMessages: Array<{ role: string; parts: Array<{ text?: string }> }>;
  specificModel?: string;
  geminiToolDeclarations: Array<{ functionDeclarations: ToolDeclaration[] }>;
  executeTool: (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

function stripThinkTags(text: string): string {
  return text.replace(/^\s*<think>[\s\S]*?<\/think>\s*/i, '').trim();
}

/**
 * Executes a full multi-turn StudyOS Tutor conversation using Groq's OpenAI-compatible
 * endpoint with automatic fallback across verified Groq models and full StudyOS tool execution.
 */
export async function runGroqTutorChat(options: GroqChatOptions): Promise<{ result: string; modelUsed: string }> {
  const requested = normalizeModelId(options.specificModel);
  const isGroqModel = Boolean(requested && GROQ_MODELS_TO_TRY.includes(requested));
  const models = isGroqModel
    ? [requested!, ...GROQ_MODELS_TO_TRY.filter((m) => m !== requested)]
    : [...GROQ_MODELS_TO_TRY];

  const openAiTools = toOpenAiTools(options.geminiToolDeclarations);
  let lastError: any;

  for (const model of models) {
    try {
      console.log(`Trying Groq model: ${model}...`);
      const supportsTools = !GROQ_NO_TOOL_MODELS.has(model);

      const chatMessages: any[] = [
        { role: 'system', content: options.systemInstruction },
        ...options.apiMessages.map((m) => ({
          role: m.role === 'model' ? 'assistant' : 'user',
          content: (m.parts || []).map((p) => p.text || '').join('\n'),
        })),
      ];

      const maxToolTurns = 6;
      const executedTools: string[] = [];

      for (let turn = 0; turn <= maxToolTurns; turn++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 14000);

        let resp: Response;
        try {
          resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${options.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model,
              messages: chatMessages,
              temperature: 0.3,
              max_tokens: 4096,
              ...(supportsTools ? { tools: openAiTools, tool_choice: 'auto' } : {}),
            }),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }

        const data: any = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data?.error?.message || `Groq HTTP ${resp.status}`);
        }

        const choiceMsg = data?.choices?.[0]?.message;
        if (!choiceMsg) {
          throw new Error(`Empty response from Groq model ${model}`);
        }

        const toolCalls = Array.isArray(choiceMsg.tool_calls) ? choiceMsg.tool_calls : [];
        if (toolCalls.length === 0 || !supportsTools) {
          const text = stripThinkTags(String(choiceMsg.content || ''));
          if (text) {
            console.log(`Success with Groq ${model}`);
            return { result: text, modelUsed: model };
          }
          if (executedTools.length > 0) {
            return {
              result: `I have completed your request (${executedTools.join(', ')}). Your StudyOS data has been updated in your account.`,
              modelUsed: model,
            };
          }
          throw new Error(`Groq model ${model} returned blank text`);
        }

        chatMessages.push({
          role: 'assistant',
          content: choiceMsg.content || null,
          tool_calls: toolCalls,
        });

        for (const tc of toolCalls) {
          const fnName = tc?.function?.name;
          executedTools.push(fnName);
          let parsedArgs: Record<string, unknown> = {};
          try {
            parsedArgs = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch {
            parsedArgs = {};
          }

          let toolResult: Record<string, unknown>;
          try {
            toolResult = await options.executeTool(fnName, parsedArgs);
          } catch (toolErr: any) {
            console.error(`Groq tool execution error (${fnName}):`, toolErr);
            toolResult = { error: 'Tool execution failed.' };
          }

          chatMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(toolResult),
          });
        }
      }

      if (executedTools.length > 0) {
        return {
          result: `I have completed your request (${executedTools.join(', ')}). Your StudyOS data has been updated in your account.`,
          modelUsed: model,
        };
      }
    } catch (err: any) {
      console.warn(`Groq model ${model} failed:`, err?.message || err);
      lastError = err;
    }
  }

  throw lastError || new Error('All Groq models failed.');
}

/** Strips optional Markdown code fences from LLM JSON output before parsing. */
export function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  return trimmed;
}

/** Safely parses JSON output from an LLM, recovering bracketed arrays/objects when wrapped in prose. */
export function parseModelJson<T>(raw: string, fallback: T): T {
  const cleaned = stripJsonFences(raw || '');
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const isArrayFallback = Array.isArray(fallback);
    const openChar = isArrayFallback ? '[' : '{';
    const closeChar = isArrayFallback ? ']' : '}';
    const start = cleaned.indexOf(openChar);
    const end = cleaned.lastIndexOf(closeChar);
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

/** Returns public model catalog availability based on configured server environment keys. */
export function getAvailableModelsCatalog() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasGroq = Boolean(resolveGroqApiKey());
  return {
    providers: {
      google: hasGemini,
      groq: hasGroq,
      nvidia: true,
    },
    googleModels: hasGemini
      ? GOOGLE_MODELS_TO_TRY.map((id) => ({
          id,
          family: id.startsWith('gemma-') ? 'gemma' : 'gemini',
        }))
      : [],
    groqModels: hasGroq ? GROQ_MODELS_TO_TRY.map((id) => ({ id, family: 'groq' })) : [],
  };
}

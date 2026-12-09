import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  GOOGLE_MODELS_TO_TRY,
  GEMMA_MODELS,
  GROQ_MODELS_TO_TRY,
  normalizeModelId,
  toOpenAiTools,
  parseModelJson,
  generateWithGoogleFallback,
  runGroqTutorChat,
  shouldAttachWorkspaceTools,
  clearModelCooldowns,
} from './aiProvider.js';
import { TUTOR_TOOL_DECLARATIONS } from './tutorTools.js';

describe('aiProvider catalog and normalization', () => {
  it('includes real existing Gemini and Gemma 4 models while excluding 404 sunset IDs', () => {
    assert.ok(GOOGLE_MODELS_TO_TRY.includes('gemini-2.5-flash'));
    assert.ok(GOOGLE_MODELS_TO_TRY.includes('gemini-4-hydrogen'));
    assert.ok(GOOGLE_MODELS_TO_TRY.includes('gemma-4-26b-a4b-it'));
    assert.ok(GOOGLE_MODELS_TO_TRY.includes('gemma-4-31b-it'));
    assert.ok(GEMMA_MODELS.includes('gemma-4-26b-a4b-it'));
    assert.ok(GEMMA_MODELS.includes('gemma-4-31b-it'));

    assert.ok(!GOOGLE_MODELS_TO_TRY.includes('gemma-4-4b-it'));
    assert.ok(!GOOGLE_MODELS_TO_TRY.includes('gemini-2.5-pro'));
    assert.ok(!GOOGLE_MODELS_TO_TRY.includes('gemini-2.5-flash-lite'));
  });

  it('includes discovered Groq chat models', () => {
    assert.deepEqual(GROQ_MODELS_TO_TRY, [
      'openai/gpt-oss-120b',
      'qwen/qwen3.8-27b',
      'openai/gpt-oss-20b',
      'allam-2-7b',
    ]);
  });

  it('normalizes legacy/sunset model IDs safely', () => {
    assert.equal(normalizeModelId('gemma-4-4b-it'), 'gemma-4-26b-a4b-it');
    assert.equal(normalizeModelId('gemini-2.5-pro'), 'gemini-2.5-flash');
    assert.equal(normalizeModelId('gemini-2.5-flash-lite'), 'gemini-3.5-flash-lite');
    assert.equal(normalizeModelId('auto'), 'auto');
    assert.equal(normalizeModelId('gemma-4-31b-it'), 'gemma-4-31b-it');
  });
});

describe('toOpenAiTools', () => {
  it('converts all Gemini uppercase types to lowercase JSON Schema types for Groq', () => {
    const converted = toOpenAiTools(TUTOR_TOOL_DECLARATIONS);
    const totalGeminiDecls = TUTOR_TOOL_DECLARATIONS.reduce((sum, g) => sum + g.functionDeclarations.length, 0);
    assert.equal(converted.length, totalGeminiDecls);

    const serialized = JSON.stringify(converted);
    assert.ok(!serialized.includes('"OBJECT"'));
    assert.ok(!serialized.includes('"STRING"'));
    assert.ok(!serialized.includes('"NUMBER"'));
    assert.ok(!serialized.includes('"BOOLEAN"'));
    assert.ok(converted.some((t) => t.function.name === 'create_planner_event'));
    assert.ok(converted.some((t) => t.function.name === 'update_routine'));
  });
});

describe('parseModelJson', () => {
  it('parses fenced markdown JSON and embedded arrays/objects', () => {
    const fenced = '```json\n[{"front":"Q1","back":"A1"}]\n```';
    assert.deepEqual(parseModelJson(fenced, []), [{ front: 'Q1', back: 'A1' }]);

    const proseWrapped = 'Here is the schedule:\n{"Monday": [], "Tuesday": []}\nDone!';
    assert.deepEqual(parseModelJson(proseWrapped, {}), { Monday: [], Tuesday: [] });

    assert.deepEqual(parseModelJson('invalid nonsense', []), []);
  });
});

describe('shouldAttachWorkspaceTools', () => {
  it('always includes workspace tools on text-only messages', () => {
    assert.equal(shouldAttachWorkspaceTools('Explain photosynthesis', false), true);
    assert.equal(shouldAttachWorkspaceTools('Move math after 6pm', false), true);
  });

  it('skips DB tools on image QA prompts unless workspace modules/actions are mentioned', () => {
    assert.equal(
      shouldAttachWorkspaceTools('Solve all 8 geography questions from my textbook photos cleanly.', true),
      false
    );
    assert.equal(
      shouldAttachWorkspaceTools('Extract and save these exam dates into my tracker', true),
      true
    );
    assert.equal(
      shouldAttachWorkspaceTools('Add this tuition on Friday to my planner', true),
      true
    );
  });
});

describe('generateWithGoogleFallback', () => {
  beforeEach(() => {
    clearModelCooldowns();
  });

  it('tries specificModel first, handles Gemma 400 fallback injection, and falls forward cleanly', async () => {
    const calls: Array<{ model: string; hasSysInst: boolean }> = [];
    const mockGeminiAi = {
      models: {
        generateContent: async (req: any) => {
          calls.push({ model: req.model, hasSysInst: Boolean(req.config?.systemInstruction) });
          if (req.model === 'gemma-4-26b-a4b-it' && req.config?.systemInstruction) {
            const err: any = new Error('400 INVALID_ARGUMENT: Developer instruction not supported');
            err.status = 400;
            throw err;
          }
          if (req.model === 'gemma-4-26b-a4b-it') {
            return { text: 'Answered by Gemma 4 26B!' };
          }
          throw new Error('503 overloaded');
        },
      },
    } as any;

    const result = await generateWithGoogleFallback(mockGeminiAi, {
      specificModel: 'gemma-4-26b-a4b-it',
      systemInstruction: 'Be helpful.',
      contents: [{ role: 'user', parts: [{ text: 'Hello' }] }],
    });

    assert.equal(result.text, 'Answered by Gemma 4 26B!');
    assert.deepEqual(calls, [
      { model: 'gemma-4-26b-a4b-it', hasSysInst: true },
      { model: 'gemma-4-26b-a4b-it', hasSysInst: false },
    ]);
  });

  it('falls back through Gemini models down to Gemma and caches 429 cooldowns', async () => {
    const triedRun1: string[] = [];
    const mockGeminiAi = {
      models: {
        generateContent: async (req: any) => {
          triedRun1.push(req.model);
          if (req.model === 'gemini-3.5-flash-lite') {
            const err: any = new Error('429 RESOURCE_EXHAUSTED');
            err.status = 429;
            throw err;
          }
          if (req.model === 'gemini-3-flash-preview') {
            return { text: 'Answered quickly!' };
          }
          if (req.model === 'gemma-4-26b-a4b-it') {
            return { text: 'Rescued by Gemma!' };
          }
          throw new Error('503 high demand');
        },
      },
    } as any;

    const res1 = await generateWithGoogleFallback(mockGeminiAi, {
      contents: [{ role: 'user', parts: [{ text: 'Help me study' }] }],
    });
    assert.equal(res1.text, 'Answered quickly!');
    assert.deepEqual(triedRun1, ['gemini-3.5-flash-lite', 'gemini-3-flash-preview']);

    // Second request in same warm instance should skip cooled-down gemini-3.5-flash-lite immediately
    const triedRun2: string[] = [];
    const mockAi2 = {
      models: {
        generateContent: async (req: any) => {
          triedRun2.push(req.model);
          if (req.model === 'gemini-3-flash-preview') return { text: 'Instant hit!' };
          throw new Error('503');
        },
      },
    } as any;

    const res2 = await generateWithGoogleFallback(mockAi2, {
      contents: [{ role: 'user', parts: [{ text: 'Followup' }] }],
    });
    assert.equal(res2.text, 'Instant hit!');
    assert.deepEqual(triedRun2, ['gemini-3-flash-preview']);
  });

  it('skips Gemma models automatically when contents include raw application/pdf inlineData', async () => {
    const triedPdf: string[] = [];
    const mockAiPdf = {
      models: {
        generateContent: async (req: any) => {
          triedPdf.push(req.model);
          throw new Error('503 busy');
        },
      },
    } as any;

    await assert.rejects(
      generateWithGoogleFallback(mockAiPdf, {
        contents: [
          {
            role: 'user',
            parts: [
              { text: 'Read this PDF' },
              { inlineData: { data: 'JVBERi0=', mimeType: 'application/pdf' } },
            ],
          },
        ],
      })
    );

    assert.ok(triedPdf.includes('gemini-3.5-flash-lite'));
    assert.ok(!triedPdf.some((m) => m.startsWith('gemma-')));
  });
});

describe('runGroqTutorChat', () => {
  it('executes OpenAI-compatible tool call loop and strips reasoning think blocks', async () => {
    const originalFetch = globalThis.fetch;
    let step = 0;
    let toolCalled = '';

    globalThis.fetch = (async (_url: any, init: any) => {
      const body = JSON.parse(init.body);
      step++;
      if (step === 1) {
        assert.equal(body.model, 'qwen/qwen3.8-27b');
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  tool_calls: [
                    {
                      id: 'tc_1',
                      type: 'function',
                      function: { name: 'get_homework', arguments: '{}' },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '<think>checking homework</think>\nYou have 1 Geography worksheet due!',
              },
            },
          ],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    try {
      const res = await runGroqTutorChat({
        apiKey: 'gsk_test',
        specificModel: 'qwen/qwen3.8-27b',
        systemInstruction: 'Tutor',
        apiMessages: [{ role: 'user', parts: [{ text: 'What homework do I have?' }] }],
        geminiToolDeclarations: TUTOR_TOOL_DECLARATIONS,
        executeTool: async (name) => {
          toolCalled = name;
          return { homework: [{ id: 1, title: 'Geography Ch 5' }] };
        },
      });

      assert.equal(toolCalled, 'get_homework');
      assert.equal(res.modelUsed, 'qwen/qwen3.8-27b');
      assert.equal(res.result, 'You have 1 Geography worksheet due!');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

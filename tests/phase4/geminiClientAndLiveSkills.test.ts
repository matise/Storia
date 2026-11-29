import { describe, it, expect, beforeEach } from 'vitest';
import {
  callGeminiGenerateContent,
  createAttachmentContextBlock,
  executeDirectorPlanStep,
  runUnifiedAgentTurn,
} from '../../src/services/geminiAgentService';
import { useStoriaStore } from '../../src/store/useStoriaStore';
import { stripPeaksForStorage } from '../../src/store/projectPersistence';

describe('Resilient Gemini Client, Live Skill Execution & Persistence Hardening', () => {
  beforeEach(() => {
    useStoriaStore.getState().resetToSampleProject();
    useStoriaStore.getState().ensureCompartmentConversations();
  });

  it('sends API key via x-goog-api-key header (never in URL), retries 429, and avoids Grounding + JSON conflict', async () => {
    let calls = 0;
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls++;
      capturedUrl = String(input);
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

      if (calls === 1) {
        return {
          ok: false,
          status: 429,
          headers: new Headers({ 'retry-after': '0.01' }),
          json: async () => ({ error: { message: 'Quota rate limit exceeded' } }),
        } as unknown as Response;
      }

      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ text: '{"reply":"Live grounded reply"}' }] },
              groundingMetadata: {
                groundingChunks: [
                  { web: { uri: 'https://example.org/ragusa', title: 'Ragusa Archive' } },
                ],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 120,
            candidatesTokenCount: 30,
            totalTokenCount: 150,
          },
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const res = await callGeminiGenerateContent({
      modelId: 'gemini-3-flash-preview',
      apiKey: 'AIzaSyTestKey1234567890',
      contents: [{ role: 'user', parts: [{ text: 'Hello' }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
      tools: [{ google_search: {} }],
      retryBaseDelayMs: 5,
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(res.attempts).toBe(2);
    expect(capturedUrl).not.toContain('key=');
    expect(capturedHeaders['x-goog-api-key']).toBe('AIzaSyTestKey1234567890');
    // Grounding tool must automatically remove responseMimeType to prevent HTTP 400
    expect(
      (capturedBody.generationConfig as Record<string, unknown>)?.responseMimeType
    ).toBeUndefined();
    expect(res.sources).toHaveLength(1);
    expect(res.usage?.totalTokens).toBe(150);
  });

  it('executes /slash skill commands and Studio Director plan steps against live Gemini when apiKey is present', async () => {
    const state = useStoriaStore.getState();
    const conv = state.createConversation('studio_director', 'Live Skill Test');
    let fetchCalled = 0;

    const mockFetch = (async () => {
      fetchCalled++;
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      options: [
                        {
                          id: 'opt_live_1',
                          styleLabel: 'Live Gemini Polish',
                          text: 'Ugasi svjetlo — odmah.',
                          directorNotes: 'šapatom',
                          rationale: 'Live Gemini cadence trim',
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      } as unknown as Response;
    }) as typeof fetch;

    // 1. Slash command /doctor must hit live Gemini API (not bypass it!)
    const slashRes = await runUnifiedAgentTurn({
      userMessage: '/doctor tighten this line',
      compartmentId: 'studio_director',
      project: state.project,
      conversation: conv,
      selectedBlockId: state.project.blocks[0].id,
      apiKey: 'AIzaSyLiveKey1234567890',
      fetchImpl: mockFetch,
    });

    expect(fetchCalled).toBe(1);
    expect(slashRes.executionSource).toBe('gemini_live');
    expect(slashRes.operationCards[0]?.data.doctorOptions?.[0]?.text).toBe(
      'Ugasi svjetlo — odmah.'
    );

    // 2. Director plan step must also hit live Gemini API
    const stepRes = await executeDirectorPlanStep({
      step: {
        id: 'step_1',
        title: 'Polish line 1',
        skillId: 'script_doctor',
        instruction: 'Tighten line 1',
        targetBlockIds: [state.project.blocks[0].id],
        status: 'pending',
      },
      project: state.project,
      conversation: conv,
      apiKey: 'AIzaSyLiveKey1234567890',
      fetchImpl: mockFetch,
    });

    expect(fetchCalled).toBe(2);
    expect(stepRes.executionSource).toBe('gemini_live');
  });

  it('hydrates live Gemini executionPlan cards and surfaces fallbackReason when Gemini fails', async () => {
    const state = useStoriaStore.getState();
    const conv = state.createConversation('studio_director', 'Plan Hydration Test');

    const livePlanFetch = (async () =>
      ({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply: 'Created a 2-step Gemini production plan.',
                      invokedSkills: ['script_doctor', 'dubrovnik_dialect'],
                      toolActions: [],
                      executionPlan: {
                        goal: 'Polish and localize',
                        rationale: 'Two-stage live plan',
                        steps: [
                          {
                            id: 's1',
                            title: 'Polish pacing',
                            skillId: 'script_doctor',
                            instruction: 'Tighten lines',
                            targetBlockIds: [state.project.blocks[0].id],
                          },
                        ],
                      },
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }) as unknown as Response) as typeof fetch;

    const liveRes = await runUnifiedAgentTurn({
      userMessage: 'Build a production plan for this scene',
      compartmentId: 'studio_director',
      project: state.project,
      conversation: conv,
      apiKey: 'AIzaSyLiveKey1234567890',
      fetchImpl: livePlanFetch,
    });

    expect(liveRes.executionSource).toBe('gemini_live');
    expect(liveRes.operationCards.some((c) => c.kind === 'execution_plan')).toBe(true);

    // Now test explicit fallbackReason visibility when API returns 401
    const failFetch = (async () =>
      ({
        ok: false,
        status: 401,
        headers: new Headers(),
        json: async () => ({ error: { message: 'API key not valid' } }),
      }) as unknown as Response) as typeof fetch;

    const fallbackRes = await runUnifiedAgentTurn({
      userMessage: 'Shorten this block',
      compartmentId: 'dialogue_doctor',
      project: state.project,
      conversation: conv,
      apiKey: 'AIzaSyInvalidKey123456',
      fetchImpl: failFetch,
    });

    expect(fallbackRes.executionSource).toBe('local_fallback');
    expect(fallbackRes.fallbackReason).toContain('API key not valid');
  });

  it('strips bulky base64 attachment dataUrl before localStorage persistence', () => {
    const state = useStoriaStore.getState();
    const conv = state.createConversation('cowriter', 'Attachment Test');
    const bigDataUrl = `data:image/png;base64,${'A'.repeat(50000)}`;
    const attBlock = createAttachmentContextBlock({
      id: 'att_big',
      name: 'storyboard.png',
      mimeType: 'image/png',
      sizeBytes: 50000,
      dataUrl: bigDataUrl,
      isImage: true,
    });
    state.addContextBlock(conv.id, attBlock);

    const stripped = stripPeaksForStorage(useStoriaStore.getState().project);
    const savedConv = stripped.agentConversations?.find((c) => c.id === conv.id);
    const savedAtt = savedConv?.contextBlocks[0]?.payload.attachment;
    expect(savedAtt?.name).toBe('storyboard.png');
    expect(savedAtt?.dataUrl).toBeUndefined();
  });
});

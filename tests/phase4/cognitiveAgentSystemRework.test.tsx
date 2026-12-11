import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useStoriaStore } from '../../src/store/useStoriaStore';
import {
  adaptDialogueSequence,
  analyzeDocumentStructure,
  buildAgentContextEnvelope,
  buildNarrativeTree,
  computeToneSpectrum,
  createAgentRunBlackboard,
  designSpeakerProfileWithAi,
  doctorDialogueSequence,
  executeSkillById,
  extractScriptFromDocument,
  findGroundedCallbacks,
  resolvePromptReferences,
  resolveSlashCommand,
  runPersonaResearch,
  runUnifiedAgentTurn,
  SKILL_REGISTRY,
  validateCroatianGenderConcord,
  validateDubrovnikIntegrity,
} from '../../src/services/geminiAgentService';
import { AgentDock } from '../../src/components/layout/AgentDock';
import { AgentPipelineProgress, ScriptBlock } from '../../src/types/storia';

function makeMockGeminiResponse(jsonObj: unknown, totalTokens = 250) {
  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    json: async () => ({
      candidates: [
        {
          finishReason: 'STOP',
          content: {
            parts: [{ text: JSON.stringify(jsonObj) }],
          },
        },
      ],
      usageMetadata: {
        promptTokenCount: Math.floor(totalTokens * 0.6),
        candidatesTokenCount: Math.ceil(totalTokens * 0.4),
        totalTokenCount: totalTokens,
      },
    }),
  } as unknown as Response;
}

describe('Complete Cognitive AI Agent System Rework', () => {
  beforeEach(() => {
    useStoriaStore.getState().resetToSampleProject();
    useStoriaStore.getState().ensureCompartmentConversations();
  });

  it('builds a hierarchical Storytelling Tree, multi-dimensional Tone Spectrum, Voice DNA, and grounded callbacks', () => {
    const store = useStoriaStore.getState();
    // Add blocks spanning multiple scenes with a long-range motif ("zapečaćeni dnevnik")
    const spk1 = store.project.speakers[0];
    const spk2 = store.project.speakers[1] ?? spk1;

    store.updateBlock(store.project.blocks[0].id, {
      text: 'Zapečaćeni dnevnik iz Kupara skriva koordinate starog bunkera.',
      directorNotes: 'tiho, napeto',
    });
    for (let i = 0; i < 8; i++) {
      if (i === 4) {
        store.addBlock('sound_effect', undefined, {
          text: 'Snažan udar bure niz kamene mire i valovi uz mol',
        });
      }
      store.addBlock('dialogue', undefined, {
        speakerId: i % 2 === 0 ? spk1.id : spk2.id,
        text:
          i === 7
            ? 'Ako je taj zapečaćeni dnevnik stvarno iz Kupara, netko nas čeka na mulu.'
            : `Replika broj ${i + 1} u razradi napetosti na obali.`,
        directorNotes: i % 2 === 0 ? 'odlučno' : 'oprezno',
        pauseAfterMs: 420,
      });
    }

    const project = useStoriaStore.getState().project;
    const tree = buildNarrativeTree(project);

    expect(tree.scenes.length).toBeGreaterThanOrEqual(2);
    expect(tree.speakerFingerprints.length).toBe(project.speakers.length);
    expect(tree.speakerFingerprints[0].sampleSignatureLines.length).toBeGreaterThan(0);

    // Multi-dimensional tone spectrum detects hybrid coastal + mystery tone
    const spectrum = computeToneSpectrum(
      'Dubrovnik Stradun bura detektiv istraga misterij tajna',
      'dubrovnik'
    );
    expect(spectrum.primary).toBe('coastal_mediterranean');
    expect(spectrum.secondary).toBe('thriller_mystery');

    // Long-range grounded callback connects last block back to block #1 via "zapečaćeni dnevnik / Kupara"
    const lastBlock = project.blocks[project.blocks.length - 1];
    const callbacks = findGroundedCallbacks({
      project,
      targetBlocks: [lastBlock],
      promptText: 'nastavi priču o dnevniku iz Kupara',
    });
    expect(callbacks.some((b) => b.id === project.blocks[0].id)).toBe(true);

    // @scene:1 prompt reference resolves to Scene 1's blocks
    const refs = resolvePromptReferences('Audit @scene:1 pacing', project);
    expect(refs.labels).toContain('@scene:1');
    expect(refs.blockIds.length).toBe(tree.scenes[0].blockIds.length);
  });

  it('validates Croatian grammatical gender concord and Dubrovnik Ragusan dialect integrity', () => {
    const femaleSpeaker = {
      ...useStoriaStore.getState().project.speakers[0],
      name: 'Ana',
      gender: 'female' as const,
    };
    const genderIssues = validateCroatianGenderConcord(
      'Rekao sam ti da nisam vidio nikoga.',
      femaleSpeaker,
      'blk_1'
    );
    expect(genderIssues.length).toBeGreaterThan(0);
    expect(genderIssues[0].kind).toBe('gender_concord');

    const dubIssues = validateDubrovnikIntegrity(
      'Ča radiš, lipo vrime u Splitu, reci Đuri i Matin brat!',
      'blk_2'
    );
    expect(dubIssues.length).toBeGreaterThanOrEqual(2);
    expect(dubIssues.every((i) => i.kind === 'dubrovnik_integrity')).toBe(true);
  });

  it('automatically Splits and Fuses 14 selected blocks across multiple live Gemini calls with carry-forward state and progress events', async () => {
    const store = useStoriaStore.getState();
    const spk1 = store.project.speakers[0];
    const spk2 = store.project.speakers[1] ?? spk1;

    // Build 14 dialogue blocks
    const blocks: ScriptBlock[] = Array.from({ length: 14 }, (_, idx) => ({
      id: `blk_sf_${idx + 1}`,
      type: 'dialogue',
      speakerId: idx % 2 === 0 ? spk1.id : spk2.id,
      text: `Ovo je replika broj ${idx + 1} o tajnom arhivu u Gradu.`,
      directorNotes: 'prirodno',
      pauseAfterMs: 420,
      order: idx,
    }));

    const project = { ...store.project, blocks };
    const progressLog: AgentPipelineProgress[] = [];
    let callCount = 0;

    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      callCount += 1;
      const bodyStr = String(init?.body ?? '');
      // Parse which block IDs were requested in this chunk
      const matchedIds = Array.from(bodyStr.matchAll(/\(id:(blk_sf_\d+)\)/g)).map(
        (m) => m[1]
      );
      // Extract only target blocks (after "TARGET SEQUENCE" or "SELECTED SEQUENCE")
      const targetPart =
        bodyStr.split('SELECTED SEQUENCE TO REWRITE')[1] ??
        bodyStr.split('TARGET SEQUENCE TO ADAPT')[1] ??
        bodyStr;
      const targetIds = Array.from(
        new Set(
          Array.from(targetPart.matchAll(/\(id:(blk_sf_\d+)\)/g)).map((m) => m[1])
        )
      );
      const idsToReturn = targetIds.length > 0 ? targetIds : matchedIds;

      if (bodyStr.includes('Bilingual Audio Drama Adapter')) {
        return makeMockGeminiResponse(
          {
            summary: `Adapted chunk ${callCount}`,
            glossary: { 'tajni arhiv': 'secret archive' },
            updates: idsToReturn.map((id) => ({
              blockId: id,
              adaptedText: `Adapted English line for ${id} (secret archive).`,
              adaptedDirectorNotes: 'crisp, resonant',
              genderAgreementApplied: 'Preserved',
            })),
          },
          300
        );
      }

      return makeMockGeminiResponse(
        {
          arcSummary: `Polished chunk ${callCount}`,
          emotionalTrajectory: `focused -> heightened (${callCount})`,
          updates: idsToReturn.map((id) => ({
            blockId: id,
            text: `Ispolirana replika za ${id}.`,
            directorNotes: 'napeto, živ dah',
            pauseAfterMs: 260,
            rationale: 'Tighter cadence',
          })),
        },
        280
      );
    }) as unknown as typeof fetch;

    const docRes = await doctorDialogueSequence({
      selectedBlocks: blocks,
      allBlocks: blocks,
      project,
      speakers: project.speakers,
      language: 'hr',
      apiKey: 'AIzaSyTestKey1234567890',
      modelId: 'gemini-3-flash-preview',
      fetchImpl: mockFetch,
      onProgress: (p) => progressLog.push(p),
    });

    expect(docRes.chunksProcessed).toBeGreaterThanOrEqual(2);
    expect(docRes.diffs).toHaveLength(14);
    expect(docRes.executionSource).toBe('gemini_live');
    expect(docRes.tokenUsage?.totalTokens).toBe(callCount * 280);
    expect(progressLog.some((p) => p.phase === 'chunking')).toBe(true);
    expect(progressLog.some((p) => p.phase === 'fusing')).toBe(true);

    // Also test Bilingual Sequence Split-and-Fuse with carry-forward glossary
    const prevCalls = callCount;
    const biRes = await adaptDialogueSequence({
      project,
      selectedBlocks: blocks,
      sourceLang: 'hr',
      targetLang: 'en',
      apiKey: 'AIzaSyTestKey1234567890',
      modelId: 'gemini-3-flash-preview',
      fetchImpl: mockFetch,
    });
    expect(biRes.chunksProcessed).toBeGreaterThanOrEqual(2);
    expect(callCount).toBeGreaterThan(prevCalls + 1);
    expect(biRes.diffs).toHaveLength(14);
    expect(biRes.glossaryTerms['tajni arhiv']).toBe('secret archive');
    expect(biRes.executionSource).toBe('gemini_live');
  });

  it('runs Two-Pass Document Intelligence on a mixed screenplay document with preamble notes and extracts all lines without truncation', async () => {
    const messyDoc = [
      '# Production Notes & Premise',
      'Author memo: This episode explores the Kupari coastal signal mystery.',
      'Please keep the tone tense and atmospheric. Recording scheduled for Friday.',
      'Additional background notes about microphones and studio acoustics for the crew.',
      '',
      'SCENE 1: KUPARI PIER',
      '[SFX: Coastal wind whistling through concrete ruins]',
      'MARA (whispered): Jesi li čuo taj zvuk iz donjeg hodnika?',
      'FOXY: Čuo sam. To nije vjetar, netko je upalio generator.',
      'MARA: Nemoguće, kablovi su presječeni prije deset godina.',
      'FOXY: Onda imamo društvo. Ugasi lampu i drži se zida.',
      'MARA: Pogledaj prema pristaništu — netko signalizira baterijom.',
      'FOXY: Tri kratka, dva duga. To je naš stari kod iz Lazareta.',
      'MARA: Tko još osim nas zna tu šifru?',
      'FOXY: Samo jedna osoba, a mislili smo da je otišla iz Grada.',
      'MARA: Idemo dolje prije nego što okrene bura.',
      'FOXY: Polako, stepenice su mokre od mora.',
      'MARA: Ne brini za mene, samo otvori vrata.',
      'FOXY: Spremna? Krećemo na tri.',
    ].join('\n');

    const speakers = useStoriaStore.getState().project.speakers;
    const recon = await analyzeDocumentStructure({
      rawText: messyDoc,
      documentName: 'kupari-mixed-draft.txt',
      existingSpeakers: speakers,
      languageHint: 'hr',
    });

    expect(recon.structureMap.hasNonScriptPreamble).toBe(true);
    expect(recon.structureMap.discoveredSpeakers.map((s) => s.canonicalName)).toEqual(
      expect.arrayContaining(['MARA', 'FOXY'])
    );

    const extracted = await extractScriptFromDocument({
      rawText: messyDoc,
      documentName: 'kupari-mixed-draft.txt',
      existingSpeakers: speakers,
      languageHint: 'hr',
    });

    const blocks = extracted.analysis.extractedCandidate?.blocks ?? [];
    // Must extract all 12+ dialogue & SFX blocks without any old 10-block cap!
    expect(blocks.length).toBeGreaterThanOrEqual(13);
    expect(blocks.some((b) => b.type === 'sound_effect')).toBe(true);
    expect(blocks.filter((b) => b.type === 'dialogue').length).toBe(12);
  });

  it('executes new atomic tools (merge_blocks, update_sfx_block, reconcile_cast) with 1-click atomic Undo', () => {
    const store = useStoriaStore.getState();
    const initialCount = store.project.blocks.length;
    const b1 = store.project.blocks[0];
    const b2 = store.project.blocks[1];
    const existingSpeaker = store.project.speakers[0];

    store.executeAgentToolActions([
      {
        id: 't_merge',
        tool: 'merge_blocks',
        summary: 'Merged first two blocks',
        payload: { blockIds: [b1.id, b2.id] },
      },
      {
        id: 't_cast',
        tool: 'reconcile_cast',
        summary: 'Reconcile existing + new speaker',
        payload: {
          members: [
            {
              name: existingSpeaker.name,
              matchedExistingSpeakerId: existingSpeaker.id,
              personaPrompt: 'Updated enriched persona prompt',
            },
            {
              name: 'Kapetan Đivo',
              gender: 'male',
              age: '58',
              baseVoice: 'Orus',
              speakingRate: 0.92,
              pitchAdjustment: -2,
              personaPrompt: 'Stari dubrovački pomorac',
              actingNotes: 'Dubok, miran glas',
            },
          ],
        },
      },
    ]);

    const after = useStoriaStore.getState().project;
    expect(after.blocks.length).toBe(initialCount - 1);
    expect(after.blocks[0].text).toContain(b1.text);
    expect(after.blocks[0].text).toContain(b2.text);

    // Reconcile updated existing speaker in place (no duplicate) AND created Kapetan Đivo with exact voice/rate/pitch
    const matchingExisting = after.speakers.filter(
      (s) => s.name === existingSpeaker.name
    );
    expect(matchingExisting).toHaveLength(1);
    expect(matchingExisting[0].personaPrompt).toBe('Updated enriched persona prompt');

    const djivo = after.speakers.find((s) => s.name === 'Kapetan Đivo');
    expect(djivo).toBeDefined();
    expect(djivo?.voice.baseVoice).toBe('Orus');
    expect(djivo?.voice.speakingRate).toBe(0.92);
    expect(djivo?.voice.pitchAdjustment).toBe(-2);

    // Single atomic Undo reverses the entire tool batch!
    useStoriaStore.getState().undo();
    const undone = useStoriaStore.getState().project;
    expect(undone.blocks.length).toBe(initialCount);
  });

  it('registers /import and /audit skills, runs live personaResearch without fake sources, and deduplicates ensemble DSP voices', async () => {
    expect(SKILL_REGISTRY.length).toBe(13);
    expect(resolveSlashCommand('/import script.txt')?.skill.id).toBe('document_ingestor');
    expect(resolveSlashCommand('/audit check pacing')?.skill.id).toBe('story_auditor');

    // Persona Research live call preserves real LLM objectiveSummary & storyDirections and does NOT inject fake museum links
    const store = useStoriaStore.getState();
    const speaker = store.project.speakers[0];
    const mockResearchFetch = vi.fn(async () =>
      makeMockGeminiResponse({
        personaResponse: 'Znam točno kako je radila ta stara radiopostaja na Srđu.',
        objectiveSummary: 'Odašiljač na Srđu pušten je u rad sredinom 20. stoljeća.',
        storyDirections: [
          {
            title: 'Signal sa Srđa',
            pitch: 'Lik prepoznaje staru frekvenciju iz djetinjstva.',
            emotionalShift: 'Ravnodušnost → šok',
            suggestedPromptForCoWriter: '/cowrite Uvedi prepoznavanje frekvencije sa Srđa',
          },
        ],
      })
    ) as unknown as typeof fetch;

    const record = await runPersonaResearch({
      speaker,
      query: 'Povijest radiopostaje na Srđu',
      language: 'hr',
      apiKey: 'AIzaSyTestKey1234567890',
      fetchImpl: mockResearchFetch,
    });
    expect(record.objectiveSummary).toContain('Srđu');
    expect(record.storyDirections?.[0].title).toBe('Signal sa Srđa');
    expect(record.sources).toHaveLength(0);

    // Ensemble DSP Architect avoids assigning an already-taken baseVoice in offline fallback too
    const design = await designSpeakerProfileWithAi({
      prompt: 'Warm broadcast host female',
      speaker: { ...speaker, id: 'spk_new_female', gender: 'female' },
      siblingSpeakers: [
        { ...speaker, id: 'spk_sib', voice: { ...speaker.voice, baseVoice: 'Zephyr' } },
      ],
      language: 'en',
      apiKey: null,
    });
    expect(design.baseVoice).not.toBe('Zephyr');

    // Verify Blackboard carries findings across skill execution
    const conv = store.createConversation('studio_director', 'Audit Thread');
    const blackboard = createAgentRunBlackboard(store.project);
    const ctx = buildAgentContextEnvelope({
      project: store.project,
      compartmentId: 'dialogue_doctor',
      conversation: conv,
    });
    const auditRes = await executeSkillById('story_auditor', ctx, 'check all', {
      blackboard,
    });
    expect(auditRes.operationCards[0]?.kind).toBe('continuity_audit');
    expect(blackboard.findings.length).toBeGreaterThan(0);

    // Verify Director turn produces a pipelineTrace
    const turn = await runUnifiedAgentTurn({
      userMessage: '/audit provjeri epizodu',
      compartmentId: 'studio_director',
      project: store.project,
      conversation: conv,
    });
    expect(turn.pipelineTrace).toBeDefined();
    expect(turn.pipelineTrace?.phasesExecuted).toContain('completed');
  });

  it('renders Story Tree Scene Picker, Split-Fuse badge, @scene autocomplete, and /audit card in AgentDock UI', async () => {
    const store = useStoriaStore.getState();
    // Create 12 blocks so Split-and-Fuse indicator triggers when all selected
    for (let i = 0; i < 10; i++) {
      store.addBlock('dialogue', undefined, {
        speakerId: store.project.speakers[0].id,
        text: `Scenska replika ${i + 1} za testiranje UI toka.`,
      });
    }
    useStoriaStore.getState().selectAllBlocks();

    render(<AgentDock />);

    // Split-and-Fuse badge should be visible for 12+ selected blocks
    expect(screen.getByTestId('context-split-fuse-badge')).toBeInTheDocument();

    // Open + Add Context menu and verify Story Tree Scenes section
    fireEvent.click(screen.getByTestId('add-context-block-btn'));
    expect(screen.getByTestId('context-story-tree-scenes')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('add-ctx-scene-0'));

    // Type "@scene" in composer and verify @scene:1 autocomplete appears
    const input = screen.getByTestId('role-master-chat-input');
    fireEvent.change(input, { target: { value: 'Check @scene' } });
    expect(screen.getByTestId('at-mention-autocomplete')).toBeInTheDocument();
    expect(screen.getByTestId('at-mention-autocomplete').textContent).toContain('Scene 1');

    // Run /audit via chat composer and verify Continuity Audit Card renders
    fireEvent.change(input, { target: { value: '/audit' } });
    fireEvent.click(screen.getByTestId('role-master-chat-send-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('continuity-audit-card')).toBeInTheDocument();
    });
  });
});

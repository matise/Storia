import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useStoriaStore } from '../../src/store/useStoriaStore';
import {
  buildAgentContextEnvelope,
  buildConversationalFlowDirectives,
  doctorDialogueSequence,
  resolvePromptReferences,
  runPersonaResearch,
} from '../../src/services/geminiAgentService';
import { AgentDock } from '../../src/components/layout/AgentDock';

describe('Agentic Writing Enrichment: Neighbors, Sequence Doctor, Emotional Flow, Story Hooks & Live Tasks', () => {
  beforeEach(() => {
    useStoriaStore.getState().resetToSampleProject();
    useStoriaStore.getState().ensureCompartmentConversations();
  });

  it('captures beforeNeighbors & afterNeighbors, parses @#2-4 / @Speaker / @episode references, and shares generalized research', () => {
    const state = useStoriaStore.getState();
    const blocks = state.project.blocks;
    expect(blocks.length).toBeGreaterThanOrEqual(4);

    // Add a research record to project notebook (without manually pinning it)
    state.addResearchRecord({
      id: 'res_shared_1',
      speakerId: state.project.speakers[0].id,
      query: 'Lazareti stone acoustics',
      personaResponse: 'The limestone vaults amplify low bass.',
      objectiveSummary: '17th-century quarantine vaults in Dubrovnik.',
      sources: [],
      timestamp: Date.now(),
    });

    const freshProject = useStoriaStore.getState().project;
    const conv = state.createConversation('dialogue_doctor', 'Neighbor Test');
    const spkName = freshProject.speakers[0].name;

    const refs = resolvePromptReferences(`Check @#2-3 with @${spkName}`, freshProject);
    expect(refs.blockIds).toEqual([blocks[1].id, blocks[2].id]);
    expect(refs.speakerIds).toContain(freshProject.speakers[0].id);

    const env = buildAgentContextEnvelope({
      project: freshProject,
      compartmentId: 'dialogue_doctor',
      conversation: { ...conv, autoSyncSelection: false },
      promptText: `Check @#2-3 with @${spkName}`,
    });

    expect(env.selectedBlocks.map((b) => b.id)).toEqual([blocks[1].id, blocks[2].id]);
    expect(env.beforeNeighbors.map((b) => b.id)).toEqual([blocks[0].id]);
    expect(env.afterNeighbors.length).toBeGreaterThanOrEqual(1);
    expect(env.afterNeighbors[0].id).toBe(blocks[3].id);
    // Generalized research notebook is automatically available to Doctor!
    expect(env.researchNotes.some((r) => r.id === 'res_shared_1')).toBe(true);
    expect(env.formattedContextPrompt).toContain('SURROUNDING SCENE NEIGHBORS');
  });

  it('runs holistic multi-block doctorDialogueSequence with neighbors and tone/dynamic controls', async () => {
    const state = useStoriaStore.getState();
    const blocks = state.project.blocks;

    const seq = await doctorDialogueSequence({
      selectedBlocks: blocks.slice(1, 3),
      beforeNeighbors: blocks.slice(0, 1),
      afterNeighbors: blocks.slice(3, 5),
      speakers: state.project.speakers,
      language: 'en',
      direction: {
        tone: 'tense_urgent',
        dynamic: 'crosstalk_interruptions',
        intensity: 'balanced',
      },
      apiKey: null,
    });

    expect(seq.diffs).toHaveLength(2);
    expect(seq.direction.tone).toBe('tense_urgent');
    expect(seq.diffs[1].afterText.startsWith('—')).toBe(true);
    expect(seq.diffs[0].afterPauseMs).toBe(140);
  });

  it('generates anti-robotic emotional baton-passing directives for Co-Writer and storyDirections for Persona Research', async () => {
    const flowRules = buildConversationalFlowDirectives('en', 'rapid_banter');
    expect(flowRules).toContain('EMOTIONAL BATON-PASSING');
    expect(flowRules).toContain('90-180ms');

    const state = useStoriaStore.getState();
    const research = await runPersonaResearch({
      speaker: state.project.speakers[0],
      query: 'Secret maritime ciphers of Ragusa',
      language: 'en',
      apiKey: null,
    });

    expect(research.storyDirections).toBeDefined();
    expect(research.storyDirections!.length).toBeGreaterThanOrEqual(2);
    expect(research.storyDirections![0].suggestedPromptForCoWriter).toContain('/cowrite');
  });

  it('renders Doctor Tone/Dynamic controls, Sequence Diff card, Research Story Direction handoff, Live Task banner, and Resolved @Reference pills in AgentDock', async () => {
    const state = useStoriaStore.getState();
    const blocks = state.project.blocks;
    state.setSelectedBlockIds([blocks[1].id, blocks[2].id]);

    render(<AgentDock />);

    // 1. Verify live resolved @reference pills in Composer
    const chatInput = screen.getByTestId('role-master-chat-input');
    fireEvent.change(chatInput, { target: { value: 'Polish @#2-3 @episode' } });
    expect(screen.getByTestId('composer-resolved-refs').textContent).toContain('@#2-3');
    expect(screen.getByTestId('composer-resolved-refs').textContent).toContain('@episode');

    // 2. Switch to Doctor, adjust Tone & Dynamic, and run holistic sequence polish
    fireEvent.click(screen.getByTestId('tab-dialogue-doctor'));
    fireEvent.change(screen.getByTestId('doctor-tone-select'), {
      target: { value: 'intimate_whisper' },
    });
    fireEvent.change(screen.getByTestId('doctor-dynamic-select'), {
      target: { value: 'deepen_subtext' },
    });
    fireEvent.click(screen.getByTestId('run-doctor-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('doctor-sequence-diff-card')).toBeTruthy();
    });

    // Apply all sequence diffs atomically
    fireEvent.click(screen.getByTestId('apply-sequence-diff-btn'));

    // 3. Switch to Research, run query, and click Story Direction handoff -> switches to Co-Writer with staged prompt
    fireEvent.click(screen.getByTestId('tab-persona-research'));
    fireEvent.click(screen.getByTestId('run-persona-research-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('research-story-directions')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('research-story-direction-btn-0'));
    await waitFor(() => {
      expect(useStoriaStore.getState().activeCompartmentId).toBe('cowriter');
      expect(screen.getByTestId('cowriter-energy-select')).toBeTruthy();
    });

    // 4. Verify live task banner & inline chat working bubble render when a task is running
    const convId =
      useStoriaStore.getState().activeConversationIdByCompartment['cowriter']!;
    const taskId = useStoriaStore.getState().startAgentTask({
      conversationId: convId,
      compartmentId: 'cowriter',
      label: 'Co-Writer • Drafting emotional beat',
      targetSummary: 'Blocks #2-#3 + 3 neighbors',
    });

    await waitFor(() => {
      expect(screen.getByTestId('agent-live-task-banner')).toBeTruthy();
      expect(screen.getByTestId('chat-live-task-bubble')).toBeTruthy();
    });

    useStoriaStore.getState().finishAgentTask(taskId, 'completed');
  });
});

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { useStoriaStore } from '../../src/store/useStoriaStore';
import {
  buildAgentContextEnvelope,
  buildSkillCatalogPrompt,
  createBlocksContextBlock,
  createCustomNoteContextBlock,
  createFullEpisodeContextBlock,
  executeDirectorPlanStep,
  resolveSlashCommand,
  runUnifiedAgentTurn,
  SKILL_REGISTRY,
} from '../../src/services/geminiAgentService';
import { migrateOrHydrateAgentConversations } from '../../src/store/projectPersistence';
import { AgentDock } from '../../src/components/layout/AgentDock';
import { ScriptWorkbench } from '../../src/components/layout/ScriptWorkbench';

describe('Unified Skill-Based Agent System, Compartments, Context Blocks & Multi-Selection UI', () => {
  beforeEach(() => {
    useStoriaStore.getState().resetToSampleProject();
    useStoriaStore.getState().ensureCompartmentConversations();
  });

  it('registers all studio skills, resolves slash commands, and builds cross-skill awareness prompt', () => {
    expect(SKILL_REGISTRY.length).toBeGreaterThanOrEqual(10);
    const docSlash = resolveSlashCommand('/doctor tighten these 3 lines');
    expect(docSlash?.skill.id).toBe('script_doctor');
    expect(docSlash?.rest).toBe('tighten these 3 lines');

    const dubSlash = resolveSlashCommand('/dubrovnik adapt to Ragusan');
    expect(dubSlash?.skill.id).toBe('dubrovnik_dialect');

    const catalog = buildSkillCatalogPrompt('en');
    expect(catalog).toContain('scene_cowriter');
    expect(catalog).toContain('script_doctor');
    expect(catalog).toContain('dubrovnik_dialect');
    expect(catalog).toContain('speaker_dsp_designer');
  });

  it('manages per-compartment conversation collections and migrates legacy chatHistory', () => {
    const store = useStoriaStore.getState();
    const initialDirectorConvs = (store.project.agentConversations ?? []).filter(
      (c) => c.compartmentId === 'studio_director'
    );
    expect(initialDirectorConvs.length).toBeGreaterThanOrEqual(1);

    const created = store.createConversation('studio_director', 'Act II Pacing Pass');
    expect(created.title).toBe('Act II Pacing Pass');

    store.renameConversation(created.id, 'Act II Final Pass');
    store.togglePinConversation(created.id);

    const updatedConv = (useStoriaStore.getState().project.agentConversations ?? []).find(
      (c) => c.id === created.id
    );
    expect(updatedConv?.title).toBe('Act II Final Pass');
    expect(updatedConv?.pinned).toBe(true);

    // Verify legacy chatHistory migration
    const legacyProject = {
      ...useStoriaStore.getState().project,
      agentConversations: undefined,
      chatHistory: [
        {
          id: 'leg_1',
          role: 'user' as const,
          agentMode: 'dialogue_doctor' as const,
          content: 'Tighten line 1',
          timestamp: Date.now(),
        },
      ],
    };
    const migrated = migrateOrHydrateAgentConversations(legacyProject);
    const doctorConv = migrated.find((c) => c.compartmentId === 'dialogue_doctor');
    expect(doctorConv?.messages.some((m) => m.id === 'leg_1')).toBe(true);
  });

  it('compiles modular ChatContextBlocks into AgentContextEnvelope and respects enable/disable', () => {
    const state = useStoriaStore.getState();
    const conv = state.createConversation('studio_director', 'Context Test');
    const blocks = state.project.blocks.slice(0, 2);

    const blkCtx = createBlocksContextBlock(blocks, { pinned: true });
    const noteCtx = createCustomNoteContextBlock('Tone Rule', 'Keep exchanges under 12 words.');
    const epCtx = createFullEpisodeContextBlock(state.project);

    state.addContextBlock(conv.id, blkCtx);
    state.addContextBlock(conv.id, noteCtx);
    state.addContextBlock(conv.id, epCtx);

    // Disable the custom note and verify it is excluded from the envelope
    state.updateContextBlock(conv.id, noteCtx.id, { enabled: false });

    const freshConv = (useStoriaStore.getState().project.agentConversations ?? []).find(
      (c) => c.id === conv.id
    )!;
    const envelope = buildAgentContextEnvelope({
      project: useStoriaStore.getState().project,
      compartmentId: 'studio_director',
      conversation: freshConv,
    });

    expect(envelope.includeFullEpisode).toBe(true);
    expect(envelope.selectedBlocks.map((b) => b.id)).toEqual(blocks.map((b) => b.id));
    expect(envelope.customNotes).toHaveLength(0);
    expect(envelope.episodeIndexSummary).toContain(state.project.title);
  });

  it('generates a multi-step Studio Director plan and executes batch edits with single-click atomic Undo', async () => {
    const state = useStoriaStore.getState();
    const conv = state.createConversation('studio_director', 'Director Plan');
    const blocks = state.project.blocks.slice(0, 2);
    const originalTexts = blocks.map((b) => b.text);

    const res = await runUnifiedAgentTurn({
      userMessage: 'Plan an audit: polish pacing and apply Dubrovnik dialect across selected blocks',
      compartmentId: 'studio_director',
      project: state.project,
      conversation: conv,
      selectedBlockIds: blocks.map((b) => b.id),
      apiKey: null,
    });

    const planCard = res.operationCards.find((c) => c.kind === 'execution_plan');
    expect(planCard).toBeTruthy();
    expect(planCard!.data.plan!.steps.length).toBeGreaterThanOrEqual(2);

    // Execute the first step (script_doctor batch polish on the 2 blocks)
    const stepRes = await executeDirectorPlanStep({
      step: planCard!.data.plan!.steps[0],
      project: useStoriaStore.getState().project,
      conversation: conv,
    });
    expect(stepRes.toolActions.length).toBeGreaterThanOrEqual(1);

    const applied = useStoriaStore.getState().executeAgentToolActions(stepRes.toolActions);
    expect(applied[0].applied).toBe(true);

    // Single atomic undo restores BOTH blocks at once!
    useStoriaStore.getState().undo();
    const restoredTexts = useStoriaStore
      .getState()
      .project.blocks.slice(0, 2)
      .map((b) => b.text);
    expect(restoredTexts).toEqual(originalTexts);
  });

  it('connects multi-block selection in ScriptWorkbench directly to AgentDock ContextTray and ChatComposer', async () => {
    render(
      <div className="flex">
        <ScriptWorkbench />
        <AgentDock />
      </div>
    );

    const blocks = useStoriaStore.getState().project.blocks;
    expect(blocks.length).toBeGreaterThanOrEqual(2);

    // Multi-select first two blocks via their checkboxes
    fireEvent.click(screen.getByTestId(`select-block-checkbox-${blocks[1].id}`));

    await waitFor(() => {
      expect(screen.getByTestId('workbench-multi-selection-bar')).toBeTruthy();
    });

    // Click "Send to Prompt" -> pins context block & stages prompt text into AgentDock composer
    fireEvent.click(screen.getByTestId('multi-select-send-prompt-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('chat-context-blocks-list')).toBeTruthy();
      const input = screen.getByTestId('role-master-chat-input') as HTMLTextAreaElement;
      expect(input.value).toContain('#1');
      expect(input.value).toContain('#2');
    });

    // Open conversation drawer and create a new thread
    fireEvent.click(screen.getByTestId('new-conversation-btn'));
    const directorConvs = (
      useStoriaStore.getState().project.agentConversations ?? []
    ).filter((c) => c.compartmentId === 'studio_director');
    expect(directorConvs.length).toBeGreaterThanOrEqual(2);
  });

  it('supports conversation search, arbitrary block picking, chip inspection, unpinned pruning, and invoke_skill delegation', async () => {
    const store = useStoriaStore.getState();
    const conv1 = store.createConversation('studio_director', 'Alpha Opening');
    store.createConversation('studio_director', 'Beta Climax');

    // Add one pinned and one unpinned context block, then prune unpinned
    const blocks = store.project.blocks;
    const pinnedBlk = createBlocksContextBlock([blocks[0]], { pinned: true });
    const oneShotBlk = createBlocksContextBlock([blocks[1]], { pinned: false });
    store.addContextBlock(conv1.id, pinnedBlk);
    store.addContextBlock(conv1.id, oneShotBlk);
    store.pruneUnpinnedContextBlocks(conv1.id);

    const afterPrune = (useStoriaStore.getState().project.agentConversations ?? []).find(
      (c) => c.id === conv1.id
    )!;
    expect(afterPrune.contextBlocks.map((b) => b.id)).toEqual([pinnedBlk.id]);

    // Test invoke_skill tool execution
    const skillRes = useStoriaStore.getState().executeAgentToolActions([
      {
        id: 'act_invoke_1',
        tool: 'invoke_skill',
        summary: 'Delegate to Script Doctor',
        payload: {
          skillId: 'script_doctor',
          switchCompartment: true,
          instruction: 'Tighten pacing',
        },
      },
    ]);
    expect(skillRes[0].applied).toBe(true);
    expect(useStoriaStore.getState().activeCompartmentId).toBe('dialogue_doctor');
    expect(useStoriaStore.getState().stagedPromptText).toContain('/doctor Tighten pacing');

    // Switch back to Studio Director and verify drawer search + context inspect preview in UI
    useStoriaStore.getState().selectConversation('studio_director', conv1.id);
    render(<AgentDock />);

    fireEvent.click(screen.getByTestId('toggle-conversation-drawer-btn'));
    const searchInput = screen.getByTestId('conversation-search-input');
    fireEvent.change(searchInput, { target: { value: 'Beta' } });
    const drawerList = screen.getByTestId('conversation-drawer-list');
    expect(within(drawerList).queryByText('Alpha Opening')).toBeNull();
    expect(within(drawerList).getByText('Beta Climax')).toBeTruthy();

    // Inspect pinned context block chip
    fireEvent.click(screen.getByTestId(`inspect-context-block-${pinnedBlk.id}`));
    expect(screen.getByTestId('context-block-preview')).toBeTruthy();
  });
});

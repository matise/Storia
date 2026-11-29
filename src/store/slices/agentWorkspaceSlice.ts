import { Project } from '../../types/storia';
import {
  AGENT_COMPARTMENT_ORDER,
  AgentCompartmentId,
  AgentConversation,
  AgentOperationCard,
  AgentSkillId,
  AgentTaskRun,
  AgentTurnMessage,
  ChatContextBlock,
  createDefaultConversation,
} from '../../types/agent';
import { persistProject } from '../projectPersistence';
import { StoriaStoreState, StoreSliceContext } from '../storeTypes';

export type AgentWorkspaceSlice = Pick<
  StoriaStoreState,
  | 'setActiveCompartment'
  | 'ensureCompartmentConversations'
  | 'createConversation'
  | 'selectConversation'
  | 'renameConversation'
  | 'togglePinConversation'
  | 'deleteConversation'
  | 'clearConversation'
  | 'updateConversationSettings'
  | 'toggleConversationSkill'
  | 'addContextBlock'
  | 'addContextBlockToActiveChat'
  | 'updateContextBlock'
  | 'removeContextBlock'
  | 'pruneUnpinnedContextBlocks'
  | 'setAutoSyncSelection'
  | 'addTurnMessage'
  | 'updateOperationCardStatus'
  | 'stagePromptText'
  | 'clearStagedPrompt'
  | 'startAgentTask'
  | 'updateAgentTask'
  | 'finishAgentTask'
>;

function getActiveConversationId(
  state: StoriaStoreState,
  compartmentId: AgentCompartmentId
): string | undefined {
  const mapped = state.activeConversationIdByCompartment[compartmentId];
  const convs = state.project.agentConversations ?? [];
  if (mapped && convs.some((c) => c.id === mapped && c.compartmentId === compartmentId)) {
    return mapped;
  }
  return convs.find((c) => c.compartmentId === compartmentId)?.id;
}

export function createAgentWorkspaceSlice({
  set,
  get,
}: StoreSliceContext): AgentWorkspaceSlice {
  const commitConversations = (
    nextConversations: AgentConversation[],
    extraState?: Partial<StoriaStoreState>
  ) => {
    const nextProject: Project = {
      ...get().project,
      agentConversations: nextConversations,
      updatedAt: Date.now(),
    };
    const nextProjects = persistProject(nextProject, get().projects);
    set({
      project: nextProject,
      projects: nextProjects,
      ...extraState,
    });
  };

  return {
    setActiveCompartment: (compartmentId: AgentCompartmentId) => {
      get().ensureCompartmentConversations();
      const convId = getActiveConversationId(get(), compartmentId);
      set((state) => ({
        activeCompartmentId: compartmentId,
        activeConversationIdByCompartment: convId
          ? { ...state.activeConversationIdByCompartment, [compartmentId]: convId }
          : state.activeConversationIdByCompartment,
      }));
    },

    ensureCompartmentConversations: () => {
      const state = get();
      if (
        state.projects.length === 0 ||
        state.project.id === 'empty_library_placeholder'
      ) {
        return;
      }
      const existing = state.project.agentConversations ?? [];
      const next = [...existing];
      let mutated = false;
      const nextActiveMap = { ...state.activeConversationIdByCompartment };

      for (const comp of AGENT_COMPARTMENT_ORDER) {
        let compConv = next.find((c) => c.compartmentId === comp);
        if (!compConv) {
          compConv = createDefaultConversation(comp, state.project.defaultLanguage);
          next.push(compConv);
          mutated = true;
        }
        if (
          !nextActiveMap[comp] ||
          !next.some((c) => c.id === nextActiveMap[comp] && c.compartmentId === comp)
        ) {
          nextActiveMap[comp] = compConv.id;
        }
      }

      if (mutated) {
        commitConversations(next, {
          activeConversationIdByCompartment: nextActiveMap,
        });
      } else {
        set({ activeConversationIdByCompartment: nextActiveMap });
      }
    },

    createConversation: (compartmentId: AgentCompartmentId, title?: string) => {
      const state = get();
      const created = createDefaultConversation(
        compartmentId,
        state.project.defaultLanguage,
        title
      );
      const existing = state.project.agentConversations ?? [];
      const next = [created, ...existing];
      commitConversations(next, {
        activeCompartmentId: compartmentId,
        activeConversationIdByCompartment: {
          ...state.activeConversationIdByCompartment,
          [compartmentId]: created.id,
        },
      });
      return created;
    },

    selectConversation: (compartmentId: AgentCompartmentId, conversationId: string) => {
      set((state) => ({
        activeCompartmentId: compartmentId,
        activeConversationIdByCompartment: {
          ...state.activeConversationIdByCompartment,
          [compartmentId]: conversationId,
        },
      }));
    },

    renameConversation: (conversationId: string, title: string) => {
      const cleaned = title.trim();
      if (!cleaned) return;
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) =>
        c.id === conversationId
          ? { ...c, title: cleaned, updatedAt: Date.now() }
          : c
      );
      commitConversations(next);
    },

    togglePinConversation: (conversationId: string) => {
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) =>
        c.id === conversationId
          ? { ...c, pinned: !c.pinned, updatedAt: Date.now() }
          : c
      );
      commitConversations(next);
    },

    deleteConversation: (conversationId: string) => {
      const state = get();
      const existing = state.project.agentConversations ?? [];
      const target = existing.find((c) => c.id === conversationId);
      if (!target) return;

      let remaining = existing.filter((c) => c.id !== conversationId);
      let replacement = remaining.find((c) => c.compartmentId === target.compartmentId);
      if (!replacement) {
        replacement = createDefaultConversation(
          target.compartmentId,
          state.project.defaultLanguage
        );
        remaining = [replacement, ...remaining];
      }

      commitConversations(remaining, {
        activeConversationIdByCompartment: {
          ...state.activeConversationIdByCompartment,
          [target.compartmentId]: replacement.id,
        },
      });
    },

    clearConversation: (conversationId: string) => {
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) =>
        c.id === conversationId
          ? { ...c, messages: [], updatedAt: Date.now() }
          : c
      );
      commitConversations(next);
    },

    updateConversationSettings: (
      conversationId: string,
      patch: Partial<
        Pick<
          AgentConversation,
          | 'autoSyncSelection'
          | 'coWriterWorkflowMode'
          | 'coWriterEnergy'
          | 'doctorDirection'
          | 'deepResearchEnabled'
          | 'targetAdaptationLang'
          | 'activeSkillIds'
        >
      >
    ) => {
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) =>
        c.id === conversationId
          ? { ...c, ...patch, updatedAt: Date.now() }
          : c
      );
      commitConversations(next);
    },

    toggleConversationSkill: (conversationId: string, skillId: AgentSkillId) => {
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) => {
        if (c.id !== conversationId) return c;
        const has = c.activeSkillIds.includes(skillId);
        const nextSkills = has
          ? c.activeSkillIds.filter((s) => s !== skillId)
          : [...c.activeSkillIds, skillId];
        return {
          ...c,
          activeSkillIds: nextSkills,
          updatedAt: Date.now(),
        };
      });
      commitConversations(next);
    },

    addContextBlock: (conversationId: string, block: ChatContextBlock) => {
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) => {
        if (c.id !== conversationId) return c;
        // Deduplicate by identical type+payload signature or id
        const filtered = c.contextBlocks.filter((b) => {
          if (b.id === block.id) return false;
          if (b.type === 'full_episode' && block.type === 'full_episode') return false;
          if (
            b.type === 'script_blocks' &&
            block.type === 'script_blocks' &&
            JSON.stringify(b.payload.blockIds ?? []) ===
              JSON.stringify(block.payload.blockIds ?? [])
          ) {
            return false;
          }
          if (
            b.type === 'speaker_profile' &&
            block.type === 'speaker_profile' &&
            JSON.stringify(b.payload.speakerIds ?? []) ===
              JSON.stringify(block.payload.speakerIds ?? [])
          ) {
            return false;
          }
          return true;
        });
        return {
          ...c,
          contextBlocks: [...filtered, block],
          updatedAt: Date.now(),
        };
      });
      commitConversations(next);
    },

    addContextBlockToActiveChat: (block: ChatContextBlock) => {
      get().ensureCompartmentConversations();
      const state = get();
      const convId = getActiveConversationId(state, state.activeCompartmentId);
      if (!convId) return;
      get().addContextBlock(convId, block);
    },

    updateContextBlock: (
      conversationId: string,
      blockId: string,
      patch: Partial<ChatContextBlock>
    ) => {
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) => {
        if (c.id !== conversationId) return c;
        return {
          ...c,
          contextBlocks: c.contextBlocks.map((b) =>
            b.id === blockId ? { ...b, ...patch } : b
          ),
          updatedAt: Date.now(),
        };
      });
      commitConversations(next);
    },

    removeContextBlock: (conversationId: string, blockId: string) => {
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) => {
        if (c.id !== conversationId) return c;
        return {
          ...c,
          contextBlocks: c.contextBlocks.filter((b) => b.id !== blockId),
          updatedAt: Date.now(),
        };
      });
      commitConversations(next);
    },

    pruneUnpinnedContextBlocks: (conversationId: string) => {
      const existing = get().project.agentConversations ?? [];
      let changed = false;
      const next = existing.map((c) => {
        if (c.id !== conversationId) return c;
        const kept = c.contextBlocks.filter((b) => b.pinned);
        if (kept.length !== c.contextBlocks.length) {
          changed = true;
          return { ...c, contextBlocks: kept, updatedAt: Date.now() };
        }
        return c;
      });
      if (changed) {
        commitConversations(next);
      }
    },

    setAutoSyncSelection: (conversationId: string, enabled: boolean) => {
      get().updateConversationSettings(conversationId, { autoSyncSelection: enabled });
    },

    addTurnMessage: (conversationId: string, message: AgentTurnMessage) => {
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) => {
        if (c.id !== conversationId) return c;
        const nextMessages = [...c.messages, message].slice(-80);
        // Clear non-pinned context blocks only after assistant reply finishes a turn?
        // Keep them until user removes or turn finishes cleanly; user messages snapshot them.
        return {
          ...c,
          messages: nextMessages,
          updatedAt: Date.now(),
        };
      });
      commitConversations(next);
    },

    updateOperationCardStatus: (
      conversationId: string,
      messageId: string,
      cardId: string,
      status: AgentOperationCard['status'],
      updatedData?: AgentOperationCard['data']
    ) => {
      const existing = get().project.agentConversations ?? [];
      const next = existing.map((c) => {
        if (c.id !== conversationId) return c;
        return {
          ...c,
          messages: c.messages.map((m) => {
            if (m.id !== messageId || !m.operationCards) return m;
            return {
              ...m,
              operationCards: m.operationCards.map((card) =>
                card.id === cardId
                  ? {
                      ...card,
                      status,
                      data: updatedData ? { ...card.data, ...updatedData } : card.data,
                    }
                  : card
              ),
            };
          }),
          updatedAt: Date.now(),
        };
      });
      commitConversations(next);
    },

    stagePromptText: (text: string, mode: 'append' | 'replace' = 'append') => {
      set((state) => {
        const current = state.stagedPromptText;
        const nextText =
          mode === 'replace' || !current.trim()
            ? text
            : `${current.trimEnd()} ${text}`;
        return {
          stagedPromptText: nextText,
          stagedPromptNonce: state.stagedPromptNonce + 1,
        };
      });
    },

    clearStagedPrompt: () => {
      set({ stagedPromptText: '' });
    },

    startAgentTask: (task) => {
      const id = `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const entry: AgentTaskRun = {
        ...task,
        id,
        status: 'running',
        startedAt: Date.now(),
      };
      set((state) => ({
        activeTasks: [...state.activeTasks.filter((t) => t.status === 'running'), entry],
      }));
      return id;
    },

    updateAgentTask: (taskId, patch) => {
      set((state) => ({
        activeTasks: state.activeTasks.map((t) =>
          t.id === taskId ? { ...t, ...patch } : t
        ),
      }));
    },

    finishAgentTask: (taskId, status) => {
      set((state) => ({
        activeTasks: state.activeTasks
          .map((t) =>
            t.id === taskId ? { ...t, status, completedAt: Date.now() } : t
          )
          .filter((t) => t.status === 'running'),
      }));
    },
  };
}

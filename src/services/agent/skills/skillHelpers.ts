import {
  AgentContextEnvelope,
  AgentSkillDefinition,
  SkillExecutionResult,
  SkillRuntimeOptions,
} from '../../../types/agent';
import { AgentToolAction } from '../../../types/storia';

export function hasLiveKey(runtime?: SkillRuntimeOptions): boolean {
  return Boolean(runtime?.apiKey && runtime.apiKey.trim().length >= 10);
}

export function makeCardId(prefix: string): string {
  return `card_${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function makeTool(
  tool: AgentToolAction['tool'],
  summary: string,
  payload: Record<string, unknown>,
  targetBlockId?: string,
  targetSpeakerId?: string
): AgentToolAction {
  return {
    id: `tool_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tool,
    summary,
    targetBlockId,
    targetSpeakerId,
    payload,
  };
}

/**
 * Helper to construct an AgentSkillDefinition where `execute` and backward-compatible
 * `runLocalFallback` point to the exact same unified live + Split-and-Fuse + verified fallback runner.
 */
export function defineSkill(
  spec: Omit<AgentSkillDefinition, 'runLocalFallback' | 'execute'> & {
    execute: (
      ctx: AgentContextEnvelope,
      instruction: string,
      runtime?: SkillRuntimeOptions
    ) => Promise<SkillExecutionResult>;
  }
): AgentSkillDefinition {
  return {
    ...spec,
    execute: spec.execute,
    runLocalFallback: spec.execute,
  };
}

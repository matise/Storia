import {
  AgentCompartmentId,
  AgentContextEnvelope,
  AgentSkillDefinition,
  AgentSkillId,
  SkillExecutionResult,
  SkillRuntimeOptions,
} from '../../../types/agent';
import { SupportedLanguage } from '../../../types/storia';
import { COWRITER_SKILLS } from './cowriterSkills';
import { EDITING_SKILLS } from './editingSkills';
import { ARCHITECT_SKILLS } from './architectSkills';

/**
 * Modular Unified Skill Registry — aggregates all specialized Storia skills
 * across Co-Writer, Script Doctor, Bilingual/Dubrovnik Adaptation, Research,
 * Document Intelligence, Story Continuity Audit, SFX Direction, and Cast/DSP Architecture.
 */
export const SKILL_REGISTRY: readonly AgentSkillDefinition[] = [
  ...COWRITER_SKILLS,
  ...EDITING_SKILLS,
  ...ARCHITECT_SKILLS,
];

export function getSkillById(id: AgentSkillId): AgentSkillDefinition | undefined {
  return SKILL_REGISTRY.find((s) => s.id === id);
}

export function getSkillsForCompartment(
  compartment: AgentCompartmentId
): AgentSkillDefinition[] {
  if (compartment === 'studio_director') {
    return [...SKILL_REGISTRY];
  }
  return SKILL_REGISTRY.filter((s) => s.compartment === compartment);
}

export function resolveSlashCommand(
  input: string
): { skill: AgentSkillDefinition; rest: string } | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) return null;
  const match = trimmed.match(/^(\/[a-z_-]+)(?:\s+([\s\S]*))?$/i);
  if (!match) return null;
  const cmd = match[1].toLowerCase();
  const rest = (match[2] ?? '').trim();
  const found = SKILL_REGISTRY.find((s) => s.slashCommand.toLowerCase() === cmd);
  if (!found) return null;
  return { skill: found, rest };
}

export async function executeSkillById(
  skillId: AgentSkillId,
  ctx: AgentContextEnvelope,
  instruction: string,
  runtime?: SkillRuntimeOptions
): Promise<SkillExecutionResult> {
  const skill = getSkillById(skillId);
  if (!skill) {
    return {
      reply: `Skill "${skillId}" is not registered.`,
      invokedSkills: [],
      toolActions: [],
      operationCards: [],
      suggestedFollowUps: [],
      executionSource: 'local_fallback',
    };
  }
  const runner = skill.execute ?? skill.runLocalFallback;
  return runner(ctx, instruction, runtime);
}

export function buildSkillCatalogPrompt(language: SupportedLanguage): string {
  const isHr = language === 'hr';
  const header = isHr
    ? 'REGISTRIRANE VJEŠTINE SUSTAVA (dostupne za delegiranje ili kombiniranje):'
    : 'REGISTERED STUDIO SKILLS (available for orchestration or cross-skill delegation):';
  const lines = SKILL_REGISTRY.map(
    (s) =>
      `- ${s.id} (${s.slashCommand}): ${isHr ? s.descriptionHr : s.descriptionEn} [Scopes: ${s.supportedScopes.join(', ')}${s.capabilities?.supportsChunking ? ', Auto-Split-Fuse' : ''}]`
  );
  return [header, ...lines].join('\n');
}

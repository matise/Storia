import { PersonaResearchRecord, Project } from '../../types/storia';
import {
  AgentPipelinePhase,
  AgentRunBlackboard,
  DocumentStructureMap,
} from '../../types/agent';
import { buildNarrativeTree } from './narrativeTreeEngine';

/**
 * Creates a fresh run-scoped AgentRunBlackboard shared across Director plans,
 * Split-and-Fuse chunks, and delegated skills so discoveries flow forward cleanly.
 */
export function createAgentRunBlackboard(project: Project): AgentRunBlackboard {
  return {
    runId: `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    narrativeTree: buildNarrativeTree(project),
    documentMaps: {},
    findings: [],
    glossary: {},
    modifiedBlockIds: [],
    createdSpeakerIds: [],
    researchRecords: [...(project.researchNotebook ?? []).slice(0, 5)],
    trace: {
      phasesExecuted: [],
      groundedCallbackBlockOrders: [],
      documentsAnalyzed: [],
      chunksProcessed: 0,
      verificationNotes: [],
      durationMs: 0,
    },
  };
}

export function refreshBlackboardNarrativeTree(
  blackboard: AgentRunBlackboard,
  project: Project
): void {
  blackboard.narrativeTree = buildNarrativeTree(project);
}

export function recordBlackboardPhase(
  blackboard: AgentRunBlackboard | undefined,
  phase: AgentPipelinePhase
): void {
  if (!blackboard) return;
  if (!blackboard.trace.phasesExecuted.includes(phase)) {
    blackboard.trace.phasesExecuted.push(phase);
  }
}

export function recordBlackboardDocumentMap(
  blackboard: AgentRunBlackboard | undefined,
  docKey: string,
  map: DocumentStructureMap
): void {
  if (!blackboard) return;
  blackboard.documentMaps[docKey] = map;
  if (!blackboard.trace.documentsAnalyzed.includes(map.documentName)) {
    blackboard.trace.documentsAnalyzed.push(map.documentName);
  }
}

export function recordBlackboardFinding(
  blackboard: AgentRunBlackboard | undefined,
  finding: string
): void {
  if (!blackboard || !finding.trim()) return;
  const cleaned = finding.trim();
  if (!blackboard.findings.includes(cleaned)) {
    blackboard.findings.push(cleaned);
  }
}

export function mergeBlackboardGlossary(
  blackboard: AgentRunBlackboard | undefined,
  terms: Record<string, string> | undefined
): void {
  if (!blackboard || !terms) return;
  for (const [k, v] of Object.entries(terms)) {
    if (k.trim() && v.trim()) {
      blackboard.glossary[k.trim()] = v.trim();
    }
  }
}

export function recordBlackboardResearch(
  blackboard: AgentRunBlackboard | undefined,
  record: PersonaResearchRecord
): void {
  if (!blackboard) return;
  if (!blackboard.researchRecords.some((r) => r.id === record.id)) {
    blackboard.researchRecords.unshift(record);
  }
}

export function formatBlackboardForPrompt(
  blackboard: AgentRunBlackboard | undefined
): string {
  if (!blackboard) return '';
  const parts: string[] = [];

  if (blackboard.findings.length > 0) {
    parts.push(
      `SHARED AGENT BLACKBOARD FINDINGS (from prior steps):\n` +
        blackboard.findings.slice(-8).map((f) => `- ${f}`).join('\n')
    );
  }

  const glossaryEntries = Object.entries(blackboard.glossary);
  if (glossaryEntries.length > 0) {
    parts.push(
      `ESTABLISHED TERMINOLOGY / TRANSLATION GLOSSARY (keep consistent):\n` +
        glossaryEntries
          .slice(0, 20)
          .map(([src, dst]) => `- "${src}" → "${dst}"`)
          .join('\n')
    );
  }

  const docMaps = Object.values(blackboard.documentMaps);
  if (docMaps.length > 0) {
    parts.push(
      `PRE-ANALYZED DOCUMENT MAPS:\n` +
        docMaps
          .map(
            (d) =>
              `- "${d.documentName}" (${d.documentKind}, ${d.detectedLanguage.toUpperCase()}, ${d.discoveredSpeakers.length} speakers: ${d.discoveredSpeakers.map((s) => s.canonicalName).join(', ')}, ${d.sections.length} section(s))`
          )
          .join('\n')
    );
  }

  return parts.join('\n\n');
}

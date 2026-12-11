import {
  GeminiTextModelId,
  Project,
} from '../../types/storia';
import {
  StoryAuditFinding,
  StoryAuditResult,
} from '../../types/agent';
import {
  callGeminiGenerateContent,
  extractJsonFromGeminiText,
} from '../geminiClient';
import {
  buildNarrativeTree,
  formatNarrativeTreeForPrompt,
} from './narrativeTreeEngine';
import { buildCastVoiceDnaBlock } from './languageCraftEngine';

/**
 * Deterministic baseline Story Tree & Craft Audit (always runs fast, zero tokens).
 */
export function buildDeterministicStoryAudit(project: Project): StoryAuditResult {
  const tree = buildNarrativeTree(project);
  const isHr = project.defaultLanguage === 'hr';
  const findings: StoryAuditFinding[] = [];

  tree.hotspots.forEach((h, idx) => {
    const category: StoryAuditFinding['category'] =
      h.kind === 'long_monologue' || h.kind === 'flat_pacing'
        ? 'pacing'
        : h.kind === 'duplicate_base_voice'
          ? 'acoustic_staging'
          : h.kind === 'gender_concord_suspect'
            ? 'gender_concord'
            : h.kind === 'dubrovnik_dialect_slip'
              ? 'dialect_integrity'
              : 'continuity';

    const blockNums = h.blockIds
      .map((id) => {
        const b = project.blocks.find((blk) => blk.id === id);
        return b ? `#${b.order + 1}` : null;
      })
      .filter(Boolean);

    findings.push({
      id: `audit_det_${idx + 1}`,
      category,
      severity: h.severity === 'warning' ? 'warning' : 'info',
      title:
        h.kind === 'long_monologue'
          ? isHr ? 'Dugi monolog' : 'Long monologue block'
          : h.kind === 'flat_pacing'
            ? isHr ? 'Ujednačene pauze' : 'Uniform pause rhythm'
            : h.kind === 'duplicate_base_voice'
              ? isHr ? 'Duplicirani osnovni glas' : 'Duplicate base voice'
              : h.kind === 'gender_concord_suspect'
                ? isHr ? 'Provjera gramatičkog roda' : 'Croatian gender concord check'
                : h.kind === 'dubrovnik_dialect_slip'
                  ? isHr ? 'Odstupanje od dubrovačkog govora' : 'Dubrovnik dialect slip'
                  : isHr ? 'Kontinuitet' : 'Continuity note',
      detail: h.message,
      blockIds: h.blockIds,
      speakerIds: h.speakerIds,
      suggestedFixPrompt:
        h.kind === 'dubrovnik_dialect_slip'
          ? `/dubrovnik ${blockNums.map((n) => `@${n}`).join(' ')}`
          : blockNums.length > 0
            ? `/doctor ${blockNums.map((n) => `@${n}`).join(' ')} ${isHr ? 'ispravi ritam i izražajnost' : 'fix pacing and expressiveness'}`
            : undefined,
    });
  });

  // Check if episode has zero SFX blocks
  const hasSfx = project.blocks.some((b) => b.type === 'sound_effect');
  if (!hasSfx && project.blocks.length >= 4) {
    findings.push({
      id: 'audit_det_no_sfx',
      category: 'acoustic_staging',
      severity: 'info',
      title: isHr ? 'Nedostaju zvučni efekti (SFX)' : 'No acoustic SFX transitions yet',
      detail: isHr
        ? 'Epizoda nema nijedan sound_effect blok — dodavanje atmosferskih prijelaza pojačava imerziju.'
        : 'The episode has no sound_effect blocks — adding Foley or room-tone transitions heightens immersion.',
      blockIds: project.blocks[0] ? [project.blocks[0].id] : [],
      suggestedFixPrompt: isHr
        ? '/sfx Dodaj uvodnu atmosferu prostora prije bloka @#1'
        : '/sfx Add opening atmospheric room tone before @#1',
    });
  }

  const penalty = findings.reduce(
    (acc, f) => acc + (f.severity === 'critical' ? 18 : f.severity === 'warning' ? 10 : 4),
    0
  );
  const overallHealthScore = Math.max(25, Math.min(100, 100 - penalty));

  return {
    summary: isHr
      ? `Revizija stabla priče: ${tree.scenes.length} scena, ${tree.totalBlocks} blokova (~${tree.totalEstimatedDurationSec}s). Pronađeno ${findings.length} zapažanja (ocjena: ${overallHealthScore}/100).`
      : `Story Tree audit: ${tree.scenes.length} scene(s), ${tree.totalBlocks} block(s) (~${tree.totalEstimatedDurationSec}s). Found ${findings.length} observation(s) (health: ${overallHealthScore}/100).`,
    overallHealthScore,
    sceneCount: tree.scenes.length,
    findings,
    executionSource: 'local_fallback',
  };
}

/**
 * Hybrid Narrative, Pacing, Voice Consistency & Continuity Auditor.
 * Combines deterministic Story Tree diagnostics with live Gemini dramaturgical analysis.
 */
export async function runStoryAuditWithAi(options: {
  project: Project;
  focusInstruction?: string;
  apiKey?: string | null;
  modelId?: GeminiTextModelId;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
}): Promise<StoryAuditResult> {
  const {
    project,
    focusInstruction = '',
    apiKey,
    modelId = project.aiSettings.textModel,
    fetchImpl = typeof fetch !== 'undefined' ? fetch : undefined,
    abortSignal,
  } = options;

  const baseAudit = buildDeterministicStoryAudit(project);
  if (!apiKey || apiKey.trim().length < 10 || !fetchImpl) {
    return {
      ...baseAudit,
      fallbackReason: 'No Gemini API key configured',
    };
  }

  const tree = buildNarrativeTree(project);
  const isHr = project.defaultLanguage === 'hr';

  const scriptLines = project.blocks
    .slice(0, 60)
    .map((b) => {
      const spk = project.speakers.find((s) => s.id === b.speakerId)?.name ?? b.type.toUpperCase();
      return `#${b.order + 1} (id:${b.id}) [${b.type}] ${spk} (${b.directorNotes || 'none'}, ${b.pauseAfterMs ?? 450}ms): "${b.text.slice(0, 220)}"`;
    })
    .join('\n');

  const prompt = [
    `You are an elite Audio Drama Showrunner & Dramaturg auditing the storytelling craft, voice consistency, emotional trajectory, working-language naturalness, and acoustic staging of this episode.`,
    `Respond in ${isHr ? 'Croatian (Hrvatski)' : 'English'}.`,
    formatNarrativeTreeForPrompt(tree),
    buildCastVoiceDnaBlock(project.speakers, tree.speakerFingerprints),
    `SCRIPT:\n${scriptLines}`,
    focusInstruction.trim() ? `SPECIFIC AUDIT FOCUS: ${focusInstruction.trim()}` : '',
    `Return ONLY valid JSON with up to 5 high-impact, specific, actionable findings:`,
    `{`,
    `  "summary": "2-sentence dramaturgical assessment of strengths & top priority improvement",`,
    `  "overallHealthScore": 0..100,`,
    `  "findings": [`,
    `    {`,
    `      "category": "pacing"|"voice_consistency"|"gender_concord"|"dialect_integrity"|"continuity"|"acoustic_staging",`,
    `      "severity": "info"|"warning"|"critical",`,
    `      "title": "Short title",`,
    `      "detail": "Specific diagnosis referencing exact block numbers and character names",`,
    `      "blockIds": ["blk_id_1"],`,
    `      "suggestedFixPrompt": "/doctor @#3 ... or /cowrite ... or /sfx ..."`,
    `    }`,
    `  ]`,
    `}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const apiRes = await callGeminiGenerateContent({
    modelId,
    apiKey,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.35,
      responseMimeType: 'application/json',
    },
    fetchImpl,
    abortSignal,
  });

  if (!apiRes.ok || !apiRes.rawText) {
    return {
      ...baseAudit,
      fallbackReason: apiRes.errorMessage || `Gemini API failed (${apiRes.errorCode})`,
    };
  }

  const parsed = extractJsonFromGeminiText<{
    summary?: string;
    overallHealthScore?: number;
    findings?: Array<{
      category?: StoryAuditFinding['category'];
      severity?: StoryAuditFinding['severity'];
      title?: string;
      detail?: string;
      blockIds?: string[];
      suggestedFixPrompt?: string;
    }>;
  }>(apiRes.rawText);

  if (!parsed || !Array.isArray(parsed.findings)) {
    return {
      ...baseAudit,
      fallbackReason: 'Could not parse story audit JSON',
    };
  }

  const validBlockIds = new Set(project.blocks.map((b) => b.id));
  const aiFindings: StoryAuditFinding[] = parsed.findings
    .filter((f) => f && typeof f.detail === 'string' && f.detail.trim())
    .slice(0, 6)
    .map((f, idx) => ({
      id: `audit_ai_${idx + 1}`,
      category: f.category || 'continuity',
      severity: f.severity === 'critical' || f.severity === 'warning' ? f.severity : 'info',
      title: f.title?.trim() || `Observation ${idx + 1}`,
      detail: f.detail!.trim(),
      blockIds: Array.isArray(f.blockIds)
        ? f.blockIds.filter((id) => validBlockIds.has(id))
        : [],
      suggestedFixPrompt: f.suggestedFixPrompt?.trim() || undefined,
    }));

  // Merge deterministic high-signal issues (gender concord / dialect slips / duplicate voice) with AI dramaturgical insights
  const combinedFindings = [
    ...aiFindings,
    ...baseAudit.findings.filter(
      (bf) =>
        bf.category === 'gender_concord' ||
        bf.category === 'dialect_integrity' ||
        bf.category === 'acoustic_staging'
    ),
  ].slice(0, 10);

  return {
    summary: parsed.summary?.trim() || baseAudit.summary,
    overallHealthScore: Math.max(
      0,
      Math.min(100, Math.round(Number(parsed.overallHealthScore) || baseAudit.overallHealthScore))
    ),
    sceneCount: tree.scenes.length,
    findings: combinedFindings,
    executionSource: 'hybrid',
    modelUsed: modelId,
  };
}

import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ExternalLink,
  FileSearch,
  ListChecks,
  Loader2,
  MessageSquarePlus,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import {
  AgentOperationCard,
  BilingualSequenceResult,
  DirectorPlanStep,
  DocumentAnalysisCardData,
  SequenceDoctorResult,
} from '../../types/agent';
import {
  BilingualAdaptationResult,
  CoWriterBeatCandidate,
  PersonaResearchRecord,
  Project,
  ScriptDoctorOption,
  SpeakerAiDesignResult,
  StoryDirectionSuggestion,
} from '../../types/storia';
import { formatDurationReadout } from '../../core/pacing/pacingCalculator';

export interface OperationCardRendererProps {
  card: AgentOperationCard;
  project: Project;
  onRunPlanStep?: (step: DirectorPlanStep) => void;
  onRunAllPlanSteps?: (steps: DirectorPlanStep[]) => void;
  onInsertBeat?: (beat: CoWriterBeatCandidate) => void;
  onLoadBeatAsEpisode?: (beat: CoWriterBeatCandidate) => void;
  onApplyDoctorOption?: (opt: ScriptDoctorOption, targetBlockId?: string) => void;
  onApplySequenceDiff?: (seq: SequenceDoctorResult, selectedBlockIds?: string[]) => void;
  onApplyBilingualResult?: (res: BilingualAdaptationResult, targetBlockId?: string) => void;
  onApplyBilingualSequence?: (
    seq: BilingualSequenceResult,
    selectedBlockIds?: string[]
  ) => void;
  onInsertResearchRecord?: (rec: PersonaResearchRecord) => void;
  onSendStoryDirectionToCoWriter?: (
    rec: PersonaResearchRecord,
    dir: StoryDirectionSuggestion
  ) => void;
  onApplySpeakerDsp?: (design: SpeakerAiDesignResult, targetSpeakerId?: string) => void;
  onAddExtractedCast?: (
    members: NonNullable<AgentOperationCard['data']['castExtraction']>['members']
  ) => void;
  onImportDocumentAnalysis?: (
    analysis: DocumentAnalysisCardData,
    mode: 'load_episode' | 'insert_blocks' | 'reconcile_cast'
  ) => void;
  onJumpToBlock?: (blockId: string) => void;
  onStageFixPrompt?: (prompt: string) => void;
}

export const OperationCardRenderer: React.FC<OperationCardRendererProps> = ({
  card,
  project,
  onRunPlanStep,
  onRunAllPlanSteps,
  onInsertBeat,
  onLoadBeatAsEpisode,
  onApplyDoctorOption,
  onApplySequenceDiff,
  onApplyBilingualResult,
  onApplyBilingualSequence,
  onInsertResearchRecord,
  onSendStoryDirectionToCoWriter,
  onApplySpeakerDsp,
  onAddExtractedCast,
  onImportDocumentAnalysis,
  onJumpToBlock,
  onStageFixPrompt,
}) => {
  const isHr = project.defaultLanguage === 'hr';
  const [deselectedDiffIds, setDeselectedDiffIds] = React.useState<Set<string>>(
    () => new Set()
  );

  const toggleDiffSelection = (blockId: string) => {
    setDeselectedDiffIds((prev) => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId);
      else next.add(blockId);
      return next;
    });
  };

  // 1. Studio Director Multi-Step Execution Plan Card
  if (card.kind === 'execution_plan' && card.data.plan) {
    const plan = card.data.plan;
    const hasPending = plan.steps.some((s) => s.status === 'pending');
    return (
      <div
        data-testid={`operation-card-execution-plan-${card.id}`}
        className="rounded-lg bg-violet-950/35 border border-violet-700/50 p-2.5 space-y-2 text-[11px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-violet-200 flex items-center gap-1.5">
            <ListChecks className="w-3.5 h-3.5 text-violet-400" />
            <span>{card.title || (isHr ? 'Plan Redatelja' : 'Director Plan')}</span>
          </span>
          {hasPending && onRunAllPlanSteps && (
            <button
              type="button"
              data-testid="director-run-all-steps-btn"
              onClick={() => onRunAllPlanSteps(plan.steps)}
              className="px-2 py-0.5 rounded bg-violet-600 hover:bg-violet-500 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-2.5 h-2.5 fill-current" />
              <span>{isHr ? 'Pokreni sve' : 'Run All'}</span>
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          {plan.steps.map((step, idx) => (
            <div
              key={step.id}
              data-testid={`director-plan-step-${idx}`}
              className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-slate-950/80 border border-slate-800/90"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[9px] px-1 rounded bg-violet-950 border border-violet-700/50 text-violet-300">
                    {step.skillId}
                  </span>
                  <span className="text-slate-200 font-medium truncate">
                    {idx + 1}. {step.title}
                  </span>
                </div>
                {step.resultSummary && (
                  <p className="text-[10px] text-emerald-300 mt-0.5 truncate">
                    {step.resultSummary}
                  </p>
                )}
              </div>
              {step.status === 'done' ? (
                <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-0.5 shrink-0">
                  <Check className="w-3 h-3" />
                  <span>{isHr ? 'Gotovo' : 'Done'}</span>
                </span>
              ) : step.status === 'running' ? (
                <span className="text-[10px] font-mono text-indigo-300 flex items-center gap-1 shrink-0">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{isHr ? 'Radi...' : 'Running'}</span>
                </span>
              ) : (
                onRunPlanStep && (
                  <button
                    type="button"
                    data-testid={`director-run-step-btn-${idx}`}
                    onClick={() => onRunPlanStep(step)}
                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-violet-700 text-slate-200 text-[10px] font-medium cursor-pointer shrink-0"
                  >
                    {isHr ? 'Izvrši' : 'Run'}
                  </button>
                )
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 2. Co-Writer Beat Candidates Card
  if (card.kind === 'beat_candidates' && card.data.beats) {
    return (
      <div className="space-y-2">
        {card.data.beats.map((beat, bIdx) => (
          <div
            key={beat.id}
            data-testid={`cowriter-beat-card-${bIdx}`}
            className="rounded-lg bg-slate-900/90 border border-slate-800 p-2 space-y-1.5 text-[11px]"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-semibold text-indigo-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-indigo-400 shrink-0" />
                <span>{beat.title}</span>
              </span>
              {beat.isParsedTranscript && (
                <span
                  data-testid={`cowriter-transcript-badge-${bIdx}`}
                  className="px-1.5 py-0 rounded bg-emerald-950 border border-emerald-700/60 text-[9px] font-mono text-emerald-300 uppercase shrink-0"
                >
                  {isHr ? 'Transkript' : 'Transcript'}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-400">{beat.rationale}</p>
            {beat.speakerMappingSummary && beat.speakerMappingSummary.length > 0 && (
              <div
                data-testid={`cowriter-speaker-mapping-${bIdx}`}
                className="flex flex-wrap gap-1"
              >
                {beat.speakerMappingSummary.map((mapItem, mIdx) => (
                  <span
                    key={mIdx}
                    className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[9px] font-mono text-indigo-200"
                  >
                    {mapItem}
                  </span>
                ))}
              </div>
            )}
            <div className="space-y-1 bg-slate-950/80 rounded p-1.5 border border-slate-800/80 max-h-40 overflow-y-auto">
              {beat.blocks.map((blk, i) => {
                const spk = project.speakers.find((s) => s.id === blk.speakerId);
                return (
                  <div key={i} className="text-[10px] text-slate-200 leading-snug">
                    <span className="font-mono text-emerald-400">
                      [{blk.type === 'sound_effect' ? 'SFX' : (spk?.name ?? blk.type)}]:
                    </span>{' '}
                    {blk.text}
                  </div>
                );
              })}
            </div>
            <div className="flex flex-col gap-1">
              {onInsertBeat && (
                <button
                  type="button"
                  data-testid={`insert-beat-btn-${bIdx}`}
                  onClick={() => onInsertBeat(beat)}
                  className="w-full py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3 h-3 text-emerald-400" />
                  <span>
                    {isHr ? 'Umetni u scenarij' : 'Insert into Script'} ({beat.blocks.length})
                  </span>
                </button>
              )}
              {beat.isParsedTranscript && onLoadBeatAsEpisode && (
                <button
                  type="button"
                  data-testid={`load-podcast-episode-btn-${bIdx}`}
                  onClick={() => onLoadBeatAsEpisode(beat)}
                  className="w-full py-1 px-2 rounded bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-700/60 text-emerald-200 text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span>
                    {isHr
                      ? `Postavi kao cijelu epizodu (${beat.blocks.length})`
                      : `Load as Full Podcast Episode (${beat.blocks.length})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 3. Script Doctor Polish Options Card
  if (card.kind === 'doctor_options' && card.data.doctorOptions) {
    return (
      <div className="space-y-1.5">
        {card.data.doctorOptions.map((opt, idx) => (
          <div
            key={opt.id}
            data-testid={`doctor-option-card-${idx}`}
            className="rounded-lg bg-slate-900/90 border border-slate-800 p-2 space-y-1 text-[11px]"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-emerald-300 text-[10px]">
                {opt.styleLabel}
              </span>
              <span className="font-mono text-[9px] text-slate-400">
                {formatDurationReadout(opt.estimatedDurationSec, true)}
              </span>
            </div>
            <p className="text-[11px] text-slate-100 bg-slate-950/80 p-1.5 rounded border border-slate-800/80">
              "{opt.text}"
            </p>
            <div className="text-[10px] font-mono text-indigo-300">
              [{opt.directorNotes}]
            </div>
            {onApplyDoctorOption && (
              <button
                type="button"
                data-testid={`apply-doctor-option-${idx}`}
                onClick={() => onApplyDoctorOption(opt, card.targetBlockId)}
                className="w-full py-1 px-2 rounded bg-slate-800 hover:bg-emerald-800/70 border border-slate-700 text-slate-100 text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3 text-emerald-400" />
                <span>{isHr ? 'Primijeni poliranje' : 'Apply Polish'}</span>
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  // 3b. Holistic Multi-Block Sequence Doctor Diff Card (with selective per-block checkboxes)
  if (card.kind === 'doctor_sequence_diff' && card.data.sequenceDiff) {
    const seq = card.data.sequenceDiff;
    const activeIds = seq.diffs
      .filter((d) => !deselectedDiffIds.has(d.blockId))
      .map((d) => d.blockId);
    return (
      <div
        data-testid="doctor-sequence-diff-card"
        className="rounded-lg bg-emerald-950/25 border border-emerald-700/50 p-2.5 space-y-2 text-[11px]"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-semibold text-emerald-300">
            {card.title || (isHr ? 'Dinamika niza' : 'Sequence Dynamic')}
          </span>
          <span className="text-[9px] font-mono px-1.5 py-0 rounded bg-slate-950 border border-emerald-800/60 text-emerald-200">
            {seq.direction.tone} • {seq.direction.dynamic}
          </span>
        </div>
        {seq.emotionalTrajectory && (
          <p className="text-[10px] text-emerald-200/80 italic">{seq.emotionalTrajectory}</p>
        )}
        <div className="space-y-1.5 max-h-48 overflow-y-auto">
          {seq.diffs.map((d) => {
            const checked = !deselectedDiffIds.has(d.blockId);
            return (
              <div
                key={d.blockId}
                className={`rounded bg-slate-950/85 border p-1.5 space-y-0.5 text-[10px] ${
                  checked ? 'border-slate-800' : 'border-slate-900 opacity-55'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[9px] text-slate-400">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDiffSelection(d.blockId)}
                      className="accent-emerald-500"
                    />
                    <span className="text-indigo-300 font-semibold">
                      #{d.blockOrder + 1} {d.speakerName}
                    </span>
                  </label>
                  <span>
                    {d.afterDirectorNotes ? `[${d.afterDirectorNotes}] ` : ''}
                    {d.afterPauseMs ? `${d.afterPauseMs}ms` : ''}
                  </span>
                </div>
                <p className="text-slate-500 line-through truncate">{d.beforeText}</p>
                <p className="text-slate-100">{d.afterText}</p>
              </div>
            );
          })}
        </div>
        {onApplySequenceDiff && (
          <button
            type="button"
            data-testid="apply-sequence-diff-btn"
            disabled={activeIds.length === 0}
            onClick={() => onApplySequenceDiff(seq, activeIds)}
            className="w-full py-1 px-2 rounded bg-emerald-700/85 hover:bg-emerald-600 disabled:opacity-40 text-white text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>
              {isHr
                ? `Primijeni ${activeIds.length}/${seq.diffs.length} blokova (1 Undo)`
                : `Apply ${activeIds.length}/${seq.diffs.length} Blocks (1 Undo)`}
            </span>
          </button>
        )}
      </div>
    );
  }

  // 3c. Split-and-Fuse Bilingual / Dubrovnik Sequence Diff Card
  if (card.kind === 'bilingual_sequence_diff' && card.data.bilingualSequenceDiff) {
    const seq = card.data.bilingualSequenceDiff;
    const activeIds = seq.diffs
      .filter((d) => !deselectedDiffIds.has(d.blockId))
      .map((d) => d.blockId);
    const glossaryPairs = Object.entries(seq.glossaryTerms ?? {}).slice(0, 6);
    return (
      <div
        data-testid="bilingual-sequence-diff-card"
        className="rounded-lg bg-amber-950/25 border border-amber-700/50 p-2.5 space-y-2 text-[11px]"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-semibold text-amber-300">
            {card.title || `${seq.sourceLang.toUpperCase()} → ${seq.targetLang.toUpperCase()}`}
          </span>
          {seq.chunksProcessed && seq.chunksProcessed > 1 && (
            <span className="text-[9px] font-mono px-1.5 py-0 rounded bg-slate-950 border border-amber-700/50 text-amber-200">
              {seq.chunksProcessed} chunks
            </span>
          )}
        </div>
        {glossaryPairs.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {glossaryPairs.map(([src, dst]) => (
              <span
                key={src}
                className="px-1.5 py-0 rounded bg-slate-950 border border-slate-800 text-[9px] font-mono text-amber-200"
              >
                {src}→{dst}
              </span>
            ))}
          </div>
        )}
        <div className="space-y-1.5 max-h-48 overflow-y-auto">
          {seq.diffs.map((d) => {
            const checked = !deselectedDiffIds.has(d.blockId);
            return (
              <div
                key={d.blockId}
                className={`rounded bg-slate-950/85 border p-1.5 space-y-0.5 text-[10px] ${
                  checked ? 'border-slate-800' : 'border-slate-900 opacity-55'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[9px] text-slate-400">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDiffSelection(d.blockId)}
                      className="accent-amber-500"
                    />
                    <span className="text-amber-200 font-semibold">
                      #{d.blockOrder + 1} {d.speakerName}
                    </span>
                  </label>
                  <span className="text-emerald-400 truncate max-w-[120px]">
                    {d.genderAgreementApplied}
                  </span>
                </div>
                <p className="text-slate-500 line-through truncate">{d.beforeText}</p>
                <p className="text-slate-100">{d.afterText}</p>
              </div>
            );
          })}
        </div>
        {onApplyBilingualSequence && (
          <button
            type="button"
            data-testid="apply-bilingual-sequence-btn"
            disabled={activeIds.length === 0}
            onClick={() => onApplyBilingualSequence(seq, activeIds)}
            className="w-full py-1 px-2 rounded bg-amber-700/85 hover:bg-amber-600 disabled:opacity-40 text-white text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>
              {isHr
                ? `Primijeni ${activeIds.length}/${seq.diffs.length} blokova (1 Undo)`
                : `Apply ${activeIds.length}/${seq.diffs.length} Blocks (1 Undo)`}
            </span>
          </button>
        )}
      </div>
    );
  }

  // 4. Bilingual / Dialect Adaptation Diff Card
  if (card.kind === 'bilingual_diff' && card.data.bilingualResult) {
    const res = card.data.bilingualResult;
    return (
      <div
        data-testid="adapter-result-card"
        className="rounded-lg bg-slate-900/90 border border-amber-700/40 p-2 space-y-1.5 text-[11px]"
      >
        <div className="text-[9px] font-mono text-emerald-400">
          {res.genderAgreementApplied}
        </div>
        <p
          data-testid="adapter-result-text"
          className="text-[11px] text-slate-100 bg-slate-950/80 p-2 rounded border border-slate-800/80"
        >
          "{res.adaptedText}"
        </p>
        <p className="text-[10px] text-slate-400">{res.culturalNotes}</p>
        {onApplyBilingualResult && (
          <button
            type="button"
            data-testid="apply-adapter-btn"
            onClick={() => onApplyBilingualResult(res, card.targetBlockId)}
            className="w-full py-1 px-2 rounded bg-slate-800 hover:bg-amber-800/60 border border-slate-700 text-slate-100 text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer"
          >
            <Check className="w-3 h-3 text-emerald-400" />
            <span>{isHr ? 'Primijeni adaptaciju' : 'Apply Adaptation'}</span>
          </button>
        )}
      </div>
    );
  }

  // 5. Persona Research Card
  if (card.kind === 'research_card' && card.data.researchRecord) {
    const rec = card.data.researchRecord;
    return (
      <div className="rounded-lg bg-slate-900/90 border border-cyan-700/40 p-2 space-y-1.5 text-[11px]">
        <div className="text-[10px] font-semibold text-cyan-300 flex items-center gap-1">
          <BookOpen className="w-3 h-3" />
          <span>{card.title || 'Persona POV'}</span>
        </div>
        <p
          data-testid="persona-research-response-text"
          className="italic text-slate-200 bg-slate-950/80 p-2 rounded border border-slate-800/80"
        >
          "{rec.personaResponse}"
        </p>
        {rec.sources.length > 0 && (
          <ul className="space-y-0.5">
            {rec.sources.map((src, i) => (
              <li key={i}>
                <a
                  href={src.uri}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] text-emerald-400 hover:underline flex items-center gap-1 truncate"
                >
                  <span>[{i + 1}] {src.title}</span>
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        )}
        {rec.storyDirections && rec.storyDirections.length > 0 && (
          <div
            data-testid="research-story-directions"
            className="space-y-1 pt-1 border-t border-cyan-800/40"
          >
            <div className="text-[9px] font-mono uppercase tracking-wider text-cyan-300">
              {isHr ? 'Prijedlozi smjera priče' : 'Suggested Story Directions'}
            </div>
            {rec.storyDirections.map((dir, dIdx) => (
              <div
                key={dir.id}
                className="rounded bg-slate-950/85 border border-slate-800 p-1.5 space-y-1 text-[10px]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-indigo-200">{dir.title}</span>
                  <span className="text-[9px] font-mono text-amber-300/90 truncate">
                    {dir.emotionalShift}
                  </span>
                </div>
                <p className="text-slate-400 leading-snug">{dir.pitch}</p>
                {onSendStoryDirectionToCoWriter && (
                  <button
                    type="button"
                    data-testid={`research-story-direction-btn-${dIdx}`}
                    onClick={() => onSendStoryDirectionToCoWriter(rec, dir)}
                    className="w-full py-0.5 px-1.5 rounded bg-indigo-950/80 hover:bg-indigo-800/80 border border-indigo-700/60 text-indigo-200 text-[9px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-2.5 h-2.5 text-indigo-400" />
                    <span>
                      {isHr ? 'Pošalji u Co-Writer' : 'Draft in Co-Writer'}
                    </span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {onInsertResearchRecord && (
          <button
            type="button"
            data-testid="insert-research-dialogue-btn"
            onClick={() => onInsertResearchRecord(rec)}
            className="w-full py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer"
          >
            <MessageSquarePlus className="w-3 h-3 text-emerald-400" />
            <span>{isHr ? 'Umetni kao dijalog' : 'Insert as Dialogue'}</span>
          </button>
        )}
      </div>
    );
  }

  // 6. Speaker Voice & DSP Design Card
  if (card.kind === 'speaker_dsp_card' && card.data.speakerDspDesign) {
    const design = card.data.speakerDspDesign;
    return (
      <div className="rounded-lg bg-slate-900/90 border border-fuchsia-700/40 p-2 space-y-1.5 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-fuchsia-300 flex items-center gap-1">
            <Sliders className="w-3 h-3" />
            <span>{design.baseVoice} ({design.speakingRate}x)</span>
          </span>
          <span className="text-[9px] font-mono text-slate-400">
            {design.effectStack.length} DSP FX
          </span>
        </div>
        <p className="text-[10px] text-slate-300">{design.acousticRationale}</p>
        <div className="flex flex-wrap gap-1">
          {design.effectStack.map((fx) => (
            <span
              key={fx.id}
              className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[9px] font-mono text-emerald-300"
            >
              {fx.name}
            </span>
          ))}
        </div>
        {onApplySpeakerDsp && (
          <button
            type="button"
            data-testid="apply-speaker-dsp-card-btn"
            onClick={() => onApplySpeakerDsp(design, card.targetSpeakerId)}
            className="w-full py-1 px-2 rounded bg-fuchsia-700/80 hover:bg-fuchsia-600 text-white text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>{isHr ? 'Primijeni glas i DSP' : 'Apply Voice & DSP'}</span>
          </button>
        )}
      </div>
    );
  }

  // 7. Cast Extraction Card
  if (card.kind === 'cast_extraction' && card.data.castExtraction) {
    const { summary, members } = card.data.castExtraction;
    return (
      <div className="rounded-lg bg-slate-900/90 border border-amber-700/40 p-2 space-y-1.5 text-[11px]">
        <p className="text-[10px] text-slate-300">{summary}</p>
        <div className="space-y-1">
          {members.map((m, idx) => (
            <div
              key={idx}
              className="px-2 py-1 rounded bg-slate-950/80 border border-slate-800 text-[10px]"
            >
              <div className="flex items-center justify-between gap-1">
                <span>
                  <span className="font-semibold text-amber-200">{m.name}</span>{' '}
                  <span className="text-slate-400">({m.gender}, {m.age})</span>
                </span>
                {m.reconciliationAction && (
                  <span
                    className={`px-1 py-0 rounded text-[8px] font-mono ${
                      m.reconciliationAction === 'enrich_existing'
                        ? 'bg-emerald-950 border border-emerald-700/60 text-emerald-300'
                        : 'bg-indigo-950 border border-indigo-700/60 text-indigo-300'
                    }`}
                  >
                    {m.reconciliationAction === 'enrich_existing'
                      ? isHr ? 'Uskladi' : 'Enrich'
                      : isHr ? 'Novi' : 'New'}
                  </span>
                )}
              </div>
              <p className="text-slate-400 truncate">{m.personaPrompt}</p>
            </div>
          ))}
        </div>
        {onAddExtractedCast && members.length > 0 && (
          <button
            type="button"
            data-testid="apply-extracted-cast-btn"
            onClick={() => onAddExtractedCast(members)}
            className="w-full py-1 px-2 rounded bg-amber-700/80 hover:bg-amber-600 text-white text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <UserPlus className="w-3 h-3" />
            <span>
              {isHr ? `Uskladi/Dodaj ${members.length} uloga` : `Reconcile/Add ${members.length} Cast Members`}
            </span>
          </button>
        )}
      </div>
    );
  }

  // 8. Two-Pass Document Intelligence Analysis Card
  if (card.kind === 'document_analysis' && card.data.documentAnalysis) {
    const analysis = card.data.documentAnalysis;
    const map = analysis.structureMap;
    const blockCount = analysis.extractedCandidate?.blocks.length ?? 0;
    return (
      <div
        data-testid="document-analysis-card"
        className="rounded-lg bg-cyan-950/25 border border-cyan-700/50 p-2.5 space-y-2 text-[11px]"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-semibold text-cyan-200 flex items-center gap-1.5 truncate">
            <FileSearch className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">{map.inferredTitle || map.documentName}</span>
          </span>
          <span className="text-[9px] font-mono px-1.5 py-0 rounded bg-slate-950 border border-cyan-800/60 text-cyan-300 shrink-0">
            {map.documentKind} • {map.detectedLanguage.toUpperCase()}
          </span>
        </div>

        <p className="text-[10px] text-slate-300 leading-snug">
          {map.formulationPattern}
        </p>

        {map.discoveredSpeakers.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {map.discoveredSpeakers.map((sp, i) => (
              <span
                key={i}
                className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[9px] font-mono text-indigo-200"
              >
                {sp.canonicalName} ({sp.inferredGender}) →{' '}
                {sp.matchedExistingSpeakerName ?? (isHr ? 'Novi' : 'New')}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-1">
          {onImportDocumentAnalysis && blockCount > 0 && (
            <>
              <button
                type="button"
                data-testid="doc-analysis-load-episode-btn"
                onClick={() => onImportDocumentAnalysis(analysis, 'load_episode')}
                className="w-full py-1 px-2 rounded bg-cyan-700/85 hover:bg-cyan-600 text-white text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3" />
                <span>
                  {isHr
                    ? `Učitaj kao cijelu epizodu (${blockCount} blokova)`
                    : `Load as Full Episode (${blockCount} blocks)`}
                </span>
              </button>
              <button
                type="button"
                data-testid="doc-analysis-insert-blocks-btn"
                onClick={() => onImportDocumentAnalysis(analysis, 'insert_blocks')}
                className="w-full py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer"
              >
                <MessageSquarePlus className="w-3 h-3 text-emerald-400" />
                <span>
                  {isHr
                    ? `Umetni blokove u scenarij (${blockCount})`
                    : `Insert Blocks into Script (${blockCount})`}
                </span>
              </button>
            </>
          )}
          {onImportDocumentAnalysis && (analysis.extractedCast?.length ?? 0) > 0 && (
            <button
              type="button"
              data-testid="doc-analysis-sync-cast-btn"
              onClick={() => onImportDocumentAnalysis(analysis, 'reconcile_cast')}
              className="w-full py-1 px-2 rounded bg-amber-950/70 hover:bg-amber-900/70 border border-amber-700/60 text-amber-200 text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer"
            >
              <UserPlus className="w-3 h-3" />
              <span>
                {isHr
                  ? `Uskladi postavu (${analysis.extractedCast!.length} likova)`
                  : `Sync Cast (${analysis.extractedCast!.length} speakers)`}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 9. Story Continuity & Craft Audit Card
  if (card.kind === 'continuity_audit' && card.data.continuityAudit) {
    const audit = card.data.continuityAudit;
    return (
      <div
        data-testid="continuity-audit-card"
        className="rounded-lg bg-indigo-950/25 border border-indigo-700/50 p-2.5 space-y-2 text-[11px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-indigo-200 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>{card.title || (isHr ? 'Revizija priče' : 'Story Audit')}</span>
          </span>
          <span className="px-1.5 py-0 rounded bg-slate-950 border border-emerald-700/50 font-mono text-[10px] text-emerald-300">
            {audit.overallHealthScore}/100
          </span>
        </div>

        <div className="space-y-1.5 max-h-52 overflow-y-auto">
          {audit.findings.length === 0 ? (
            <p className="text-[10px] text-emerald-300">
              {isHr
                ? 'Nisu pronađeni problemi ritma, roda ili kontinuiteta!'
                : 'No pacing, concord, or continuity issues detected!'}
            </p>
          ) : (
            audit.findings.map((f) => (
              <div
                key={f.id}
                className="rounded bg-slate-950/85 border border-slate-800 p-1.5 space-y-1 text-[10px]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-slate-200 flex items-center gap-1">
                    <AlertTriangle
                      className={`w-3 h-3 shrink-0 ${
                        f.severity === 'critical'
                          ? 'text-rose-400'
                          : f.severity === 'warning'
                            ? 'text-amber-400'
                            : 'text-sky-400'
                      }`}
                    />
                    <span>{f.title}</span>
                  </span>
                  <span className="text-[8px] font-mono uppercase text-slate-500">
                    {f.category}
                  </span>
                </div>
                <p className="text-slate-400 leading-snug">{f.detail}</p>
                <div className="flex items-center gap-1 flex-wrap">
                  {f.blockIds.slice(0, 3).map((bid) => {
                    const blk = project.blocks.find((b) => b.id === bid);
                    if (!blk || !onJumpToBlock) return null;
                    return (
                      <button
                        key={bid}
                        type="button"
                        onClick={() => onJumpToBlock(bid)}
                        className="px-1.5 py-0.2 rounded bg-slate-900 hover:bg-indigo-950 border border-slate-700 text-[9px] font-mono text-indigo-300 cursor-pointer"
                      >
                        #{blk.order + 1}
                      </button>
                    );
                  })}
                  {f.suggestedFixPrompt && onStageFixPrompt && (
                    <button
                      type="button"
                      data-testid={`audit-fix-btn-${f.id}`}
                      onClick={() => onStageFixPrompt(f.suggestedFixPrompt!)}
                      className="ml-auto px-1.5 py-0.2 rounded bg-emerald-950/80 hover:bg-emerald-800/80 border border-emerald-700/60 text-[9px] text-emerald-200 cursor-pointer"
                    >
                      {isHr ? 'Pripremi popravak' : 'Stage Fix'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return null;
};

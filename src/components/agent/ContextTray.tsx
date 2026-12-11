import React from 'react';
import {
  ArrowDownToLine,
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Paperclip,
  Pin,
  Plus,
  Scissors,
  StickyNote,
  User,
  X,
} from 'lucide-react';
import {
  AgentConversation,
  ChatContextBlock,
  NarrativeTree,
} from '../../types/agent';
import { Project, ScriptBlock, ScriptTextSelection } from '../../types/storia';
import {
  createBlocksContextBlock,
  createCustomNoteContextBlock,
  createFullEpisodeContextBlock,
  createResearchNoteContextBlock,
  createSceneContextBlock,
  createSpeakerContextBlock,
} from '../../services/agent/agentContextBuilder';
import { useTranslation } from '../../i18n/useTranslation';

export interface ContextTrayProps {
  project: Project;
  conversation: AgentConversation;
  activeBlock?: ScriptBlock;
  selectedBlockIds: string[];
  selectedTextRange: ScriptTextSelection | null;
  totalContextTokens: number;
  detectedTone: string;
  narrativeTree?: NarrativeTree;
  recommendedChunks?: number;
  onToggleAutoSync: (enabled: boolean) => void;
  onAddContextBlock: (block: ChatContextBlock) => void;
  onUpdateContextBlock: (blockId: string, patch: Partial<ChatContextBlock>) => void;
  onRemoveContextBlock: (blockId: string) => void;
  onClearTextSelection: () => void;
  onInsertIntoPrompt: (text: string) => void;
  onTriggerFileUpload: () => void;
}

export const ContextTray: React.FC<ContextTrayProps> = ({
  project,
  conversation,
  activeBlock,
  selectedBlockIds,
  selectedTextRange,
  totalContextTokens,
  detectedTone,
  narrativeTree,
  recommendedChunks = 1,
  onToggleAutoSync,
  onAddContextBlock,
  onUpdateContextBlock,
  onRemoveContextBlock,
  onClearTextSelection,
  onInsertIntoPrompt,
  onTriggerFileUpload,
}) => {
  const { t, uiLanguage } = useTranslation();
  const isHr = uiLanguage === 'hr';
  const [showAddMenu, setShowAddMenu] = React.useState(false);
  const [showBlockPicker, setShowBlockPicker] = React.useState(false);
  const [pickedBlockIds, setPickedBlockIds] = React.useState<string[]>([]);
  const [inspectedBlockId, setInspectedBlockId] = React.useState<string | null>(null);
  const [showNoteForm, setShowNoteForm] = React.useState(false);
  const [noteLabel, setNoteLabel] = React.useState('');
  const [noteBody, setNoteBody] = React.useState('');

  const inspectedBlock = React.useMemo(
    () => conversation.contextBlocks.find((b) => b.id === inspectedBlockId) ?? null,
    [conversation.contextBlocks, inspectedBlockId]
  );

  const renderPreviewText = (blk: ChatContextBlock): string => {
    switch (blk.type) {
      case 'full_episode':
        return `${project.title} — ${project.blocks.length} blocks, ${project.speakers.length} speakers.`;
      case 'script_blocks': {
        const matched = project.blocks.filter((b) =>
          (blk.payload.blockIds ?? []).includes(b.id)
        );
        return matched
          .map((b) => `#${b.order + 1}: "${b.text.slice(0, 90)}"`)
          .join('\n');
      }
      case 'text_selection':
        return `"${blk.payload.selection?.selectedText ?? ''}"`;
      case 'speaker_profile': {
        const spks = project.speakers.filter((s) =>
          (blk.payload.speakerIds ?? []).includes(s.id)
        );
        return spks
          .map(
            (s) =>
              `${s.name} (${s.voice.baseVoice}, ${s.voice.speakingRate}x): ${s.personaPrompt}`
          )
          .join('\n');
      }
      case 'attachment':
        return (
          blk.payload.attachment?.textContent?.slice(0, 240) ||
          `${blk.payload.attachment?.name} (${blk.payload.attachment?.mimeType})`
        );
      case 'research_note': {
        const rec = (project.researchNotebook ?? []).find(
          (r) => r.id === blk.payload.researchRecordId
        );
        return rec ? `${rec.query}\n"${rec.personaResponse}"` : blk.label;
      }
      case 'custom_note':
      default:
        return blk.payload.noteText ?? '';
    }
  };

  const activeBlockSpeaker = project.speakers.find(
    (s) => s.id === activeBlock?.speakerId
  );
  const activeSelectedSpan = selectedTextRange?.selectedText?.trim() || null;

  const selectedBlocks = React.useMemo(
    () => project.blocks.filter((b) => selectedBlockIds.includes(b.id)),
    [project.blocks, selectedBlockIds]
  );

  const getIcon = (type: ChatContextBlock['type']) => {
    switch (type) {
      case 'full_episode':
        return Layers;
      case 'script_blocks':
        return FileText;
      case 'text_selection':
        return Scissors;
      case 'speaker_profile':
        return User;
      case 'attachment':
        return Paperclip;
      case 'research_note':
        return BookOpen;
      case 'custom_note':
      default:
        return StickyNote;
    }
  };

  const handleAddNote = () => {
    if (!noteBody.trim()) return;
    onAddContextBlock(
      createCustomNoteContextBlock(
        noteLabel.trim() || (isHr ? 'Bilješka' : 'Studio Note'),
        noteBody.trim()
      )
    );
    setNoteLabel('');
    setNoteBody('');
    setShowNoteForm(false);
    setShowAddMenu(false);
  };

  return (
    <div
      data-testid="agent-dock-selection-bar"
      className="rounded-lg bg-slate-900/85 border border-slate-800/90 px-2.5 py-2 space-y-1.5 shrink-0"
    >
      {/* Top Row: Live Focus + Auto-Sync Toggle + Token Count + Add Context */}
      <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-indigo-400 font-semibold shrink-0">
            {isHr ? 'Kontekst' : 'Context'}:
          </span>
          <span className="text-slate-300 truncate">
            {selectedBlocks.length > 1
              ? `${selectedBlocks.length} ${isHr ? 'blokova' : 'blocks'}`
              : activeBlock
                ? `#${activeBlock.order + 1} • ${activeBlockSpeaker?.name ?? activeBlock.type}`
                : project.title}
          </span>
          <span className="px-1 py-0 rounded bg-slate-950 border border-slate-800 text-[9px] text-slate-400 shrink-0">
            ~{totalContextTokens} tok
          </span>
          {recommendedChunks > 1 && (
            <span
              data-testid="context-split-fuse-badge"
              title={
                isHr
                  ? `Veliki kontekst automatski se dijeli i spaja kroz ${recommendedChunks} povezana koraka (Split-and-Fuse)`
                  : `Large context auto-splits and fuses across ${recommendedChunks} scene-aligned chunks`
              }
              className="px-1 py-0 rounded bg-violet-950/80 border border-violet-600/50 text-[9px] text-violet-200 shrink-0"
            >
              Split:{recommendedChunks}x
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="context-autosync-toggle"
            onClick={() => onToggleAutoSync(!conversation.autoSyncSelection)}
            title={
              isHr
                ? 'Automatski prati označene blokove i tekst u editoru'
                : 'Auto-sync live UI selection into chat context'
            }
            className={`px-1.5 py-0.5 rounded text-[9px] font-mono border cursor-pointer transition-colors ${
              conversation.autoSyncSelection
                ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-300'
                : 'bg-slate-950 border-slate-800 text-slate-500'
            }`}
          >
            Sync:{conversation.autoSyncSelection ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            data-testid="add-context-block-btn"
            onClick={() => setShowAddMenu((prev) => !prev)}
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-700/60 text-[9px] font-semibold text-indigo-200 cursor-pointer"
          >
            <Plus className="w-2.5 h-2.5" />
            <span>{isHr ? 'Dodaj' : 'Add'}</span>
          </button>
        </div>
      </div>

      {/* Highlighted Text Selection Pill (when present) */}
      {activeSelectedSpan && (
        <div
          data-testid="agent-dock-selected-text-pill"
          className="flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-indigo-950/70 border border-indigo-500/50 text-[11px] text-indigo-100"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Scissors className="w-3 h-3 text-indigo-400 shrink-0" />
            <span className="italic truncate" title={activeSelectedSpan}>
              "{activeSelectedSpan}"
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onInsertIntoPrompt(`"${activeSelectedSpan}"`)}
              title={isHr ? 'Umetni u prompt' : 'Insert quote into prompt'}
              className="text-indigo-300 hover:text-emerald-300 cursor-pointer"
            >
              <ArrowDownToLine className="w-3 h-3" />
            </button>
            <button
              type="button"
              data-testid="clear-selected-text-btn"
              onClick={onClearTextSelection}
              title={isHr ? 'Ukloni odabir' : 'Clear text selection'}
              className="text-indigo-300 hover:text-rose-400 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Modular Chat Context Block Chips */}
      {conversation.contextBlocks.length > 0 && (
        <div
          data-testid="chat-context-blocks-list"
          className="flex flex-wrap gap-1 pt-0.5"
        >
          {conversation.contextBlocks.map((blk) => {
            const Icon = getIcon(blk.type);
            return (
              <div
                key={blk.id}
                data-testid={`context-block-chip-${blk.id}`}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono transition-all max-w-full ${
                  blk.enabled
                    ? 'bg-slate-950 border-indigo-700/50 text-slate-200'
                    : 'bg-slate-950/40 border-slate-800 text-slate-500 line-through opacity-70'
                }`}
              >
                <Icon className="w-2.5 h-2.5 text-indigo-400 shrink-0" />
                <button
                  type="button"
                  data-testid={`inspect-context-block-${blk.id}`}
                  onClick={() =>
                    setInspectedBlockId((prev) => (prev === blk.id ? null : blk.id))
                  }
                  className="truncate max-w-[130px] text-left hover:text-indigo-200 cursor-pointer"
                  title={`${blk.label} (~${blk.tokenEstimate} tok) — click to inspect`}
                >
                  {blk.label}
                </button>
                <button
                  type="button"
                  data-testid={`toggle-context-block-${blk.id}`}
                  onClick={() =>
                    onUpdateContextBlock(blk.id, { enabled: !blk.enabled })
                  }
                  title={blk.enabled ? 'Mute context block' : 'Enable context block'}
                  className="text-slate-400 hover:text-emerald-300 cursor-pointer"
                >
                  {blk.enabled ? (
                    <Eye className="w-2.5 h-2.5" />
                  ) : (
                    <EyeOff className="w-2.5 h-2.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateContextBlock(blk.id, { pinned: !blk.pinned })
                  }
                  title={blk.pinned ? 'Pinned across turns' : 'Pin across turns'}
                  className={`cursor-pointer ${
                    blk.pinned ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'
                  }`}
                >
                  <Pin className="w-2.5 h-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onInsertIntoPrompt(`@${blk.label}`)}
                  title={isHr ? 'Umetni referencu u prompt' : 'Reference in prompt'}
                  className="text-slate-400 hover:text-indigo-300 cursor-pointer"
                >
                  <ArrowDownToLine className="w-2.5 h-2.5" />
                </button>
                <button
                  type="button"
                  data-testid={`remove-context-block-${blk.id}`}
                  onClick={() => onRemoveContextBlock(blk.id)}
                  title={
                    blk.type === 'attachment'
                      ? t('coWriterRemoveFile')
                      : isHr
                        ? 'Ukloni blok konteksta'
                        : 'Remove context block'
                  }
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Inspected Context Block Preview Drawer */}
      {inspectedBlock && (
        <div
          data-testid="context-block-preview"
          className="rounded-md bg-slate-950/90 border border-indigo-700/50 p-2 space-y-1 text-[10px]"
        >
          <div className="flex items-center justify-between text-indigo-300 font-mono">
            <span className="font-semibold truncate">{inspectedBlock.label}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-slate-500">~{inspectedBlock.tokenEstimate} tok</span>
              <button
                type="button"
                onClick={() => setInspectedBlockId(null)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
          <p className="text-slate-300 whitespace-pre-wrap max-h-24 overflow-y-auto leading-snug">
            {renderPreviewText(inspectedBlock)}
          </p>
        </div>
      )}

      {/* + Add Context Popover */}
      {showAddMenu && (
        <div
          data-testid="add-context-menu"
          className="rounded-md bg-slate-950 border border-slate-700/90 p-2 space-y-1.5 text-[11px]"
        >
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <span>{isHr ? 'Dodaj blok konteksta' : 'Add Context Block'}</span>
            <span className="text-[9px] font-mono text-slate-500">{detectedTone}</span>
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              data-testid="add-ctx-full-episode"
              onClick={() => {
                onAddContextBlock(createFullEpisodeContextBlock(project));
                setShowAddMenu(false);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 hover:bg-indigo-950/70 border border-slate-800 text-slate-200 cursor-pointer text-left"
            >
              <Layers className="w-3 h-3 text-violet-400 shrink-0" />
              <span className="truncate">
                {isHr ? 'Cijela epizoda' : 'Full Episode'}
              </span>
            </button>

            <button
              type="button"
              data-testid="add-ctx-selected-blocks"
              disabled={selectedBlocks.length === 0 && !activeBlock}
              onClick={() => {
                const targets =
                  selectedBlocks.length > 0
                    ? selectedBlocks
                    : activeBlock
                      ? [activeBlock]
                      : [];
                if (targets.length > 0) {
                  onAddContextBlock(createBlocksContextBlock(targets, { pinned: true }));
                }
                setShowAddMenu(false);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 hover:bg-indigo-950/70 border border-slate-800 text-slate-200 disabled:opacity-40 cursor-pointer text-left"
            >
              <FileText className="w-3 h-3 text-indigo-400 shrink-0" />
              <span className="truncate">
                {isHr
                  ? `Označeni (${selectedBlocks.length || (activeBlock ? 1 : 0)})`
                  : `Selected (${selectedBlocks.length || (activeBlock ? 1 : 0)})`}
              </span>
            </button>

            <button
              type="button"
              data-testid="add-ctx-attach-file"
              onClick={() => {
                onTriggerFileUpload();
                setShowAddMenu(false);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 hover:bg-indigo-950/70 border border-slate-800 text-slate-200 cursor-pointer text-left"
            >
              <Paperclip className="w-3 h-3 text-cyan-400 shrink-0" />
              <span className="truncate">
                {isHr ? 'Priloži datoteku' : 'Attach File'}
              </span>
            </button>

            <button
              type="button"
              data-testid="add-ctx-custom-note"
              onClick={() => setShowNoteForm((prev) => !prev)}
              className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 hover:bg-indigo-950/70 border border-slate-800 text-slate-200 cursor-pointer text-left"
            >
              <StickyNote className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate">
                {isHr ? 'Vlastita bilješka' : 'Custom Note'}
              </span>
            </button>

            <button
              type="button"
              data-testid="add-ctx-pick-blocks-btn"
              onClick={() => {
                setShowBlockPicker((prev) => !prev);
                setPickedBlockIds([]);
              }}
              className="col-span-2 flex items-center justify-center gap-1 px-2 py-1 rounded bg-slate-900 hover:bg-indigo-950/70 border border-slate-800 text-slate-200 cursor-pointer"
            >
              <FileText className="w-3 h-3 text-emerald-400 shrink-0" />
              <span>
                {isHr ? 'Odaberi pojedinačne blokove...' : 'Pick Specific Blocks...'}
              </span>
            </button>
          </div>

          {/* Arbitrary Block Checklist Picker */}
          {showBlockPicker && (
            <div
              data-testid="context-block-picker-list"
              className="space-y-1 pt-1 border-t border-slate-800/80"
            >
              <div className="max-h-28 overflow-y-auto space-y-0.5">
                {project.blocks.map((b) => {
                  const checked = pickedBlockIds.includes(b.id);
                  return (
                    <label
                      key={b.id}
                      className="flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-slate-900 text-[10px] text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setPickedBlockIds((prev) =>
                            checked ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                          )
                        }
                        className="accent-indigo-500"
                      />
                      <span className="font-mono text-indigo-300">#{b.order + 1}</span>
                      <span className="truncate">{b.text || b.type}</span>
                    </label>
                  );
                })}
              </div>
              <button
                type="button"
                data-testid="confirm-pick-blocks-btn"
                disabled={pickedBlockIds.length === 0}
                onClick={() => {
                  const chosen = project.blocks.filter((b) =>
                    pickedBlockIds.includes(b.id)
                  );
                  if (chosen.length > 0) {
                    onAddContextBlock(createBlocksContextBlock(chosen, { pinned: true }));
                  }
                  setShowBlockPicker(false);
                  setPickedBlockIds([]);
                  setShowAddMenu(false);
                }}
                className="w-full py-1 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white text-[10px] font-semibold cursor-pointer"
              >
                {isHr
                  ? `Dodaj ${pickedBlockIds.length} blok(ova)`
                  : `Add ${pickedBlockIds.length} Block(s)`}
              </button>
            </div>
          )}

          {/* Story Tree Scenes Quick Pin */}
          {narrativeTree && narrativeTree.scenes.length > 0 && (
            <div
              data-testid="context-story-tree-scenes"
              className="space-y-1 pt-1 border-t border-slate-800/80"
            >
              <div className="text-[9px] uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>
                  {isHr ? 'Stablo priče (dodaj scenu)' : 'Story Tree (Pin Scene)'}
                </span>
                <span className="font-mono text-indigo-400">
                  {narrativeTree.scenes.length} {isHr ? 'scena' : 'scene(s)'}
                </span>
              </div>
              <div className="max-h-24 overflow-y-auto space-y-0.5">
                {narrativeTree.scenes.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    data-testid={`add-ctx-scene-${sc.index}`}
                    onClick={() => {
                      onAddContextBlock(
                        createSceneContextBlock(sc, project.blocks, { pinned: true })
                      );
                      setShowAddMenu(false);
                    }}
                    className="w-full flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded bg-slate-900 hover:bg-indigo-950/70 border border-slate-800 text-[10px] text-slate-200 cursor-pointer text-left"
                  >
                    <span className="truncate">{sc.title}</span>
                    <span className="font-mono text-[9px] text-slate-400 shrink-0">
                      #{sc.startOrder + 1}–#{sc.endOrder + 1}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Speaker Pills */}
          {project.speakers.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-slate-800/80">
              <div className="text-[9px] uppercase tracking-wider text-slate-500">
                {isHr ? 'Dodaj profil govornika' : 'Pin Speaker Profile'}
              </div>
              <div className="flex flex-wrap gap-1">
                {project.speakers.map((spk) => (
                  <button
                    key={spk.id}
                    type="button"
                    data-testid={`add-ctx-speaker-${spk.id}`}
                    onClick={() => {
                      onAddContextBlock(createSpeakerContextBlock([spk], { pinned: true }));
                      setShowAddMenu(false);
                    }}
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] text-slate-200 cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: spk.color }}
                    />
                    <span>{spk.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Research Notes Quick Pin */}
          {(project.researchNotebook ?? []).length > 0 && (
            <div className="space-y-1 pt-1 border-t border-slate-800/80">
              <div className="text-[9px] uppercase tracking-wider text-slate-500">
                {isHr ? 'Bilješke istraživanja' : 'Pin Research Note'}
              </div>
              <div className="flex flex-wrap gap-1">
                {(project.researchNotebook ?? []).slice(0, 4).map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      onAddContextBlock(createResearchNoteContextBlock(rec));
                      setShowAddMenu(false);
                    }}
                    className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] text-cyan-200 truncate max-w-[160px] cursor-pointer"
                  >
                    {rec.query}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Custom Note Mini Form */}
          {showNoteForm && (
            <div className="space-y-1 pt-1 border-t border-slate-800/80">
              <input
                type="text"
                placeholder={isHr ? 'Naslov bilješke...' : 'Note label...'}
                value={noteLabel}
                onChange={(e) => setNoteLabel(e.target.value)}
                className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:border-indigo-500"
              />
              <textarea
                rows={2}
                placeholder={
                  isHr
                    ? 'Upute stila, pravila svijeta ili sažetak...'
                    : 'Style rules, story bible facts, or instructions...'
                }
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
              />
              <button
                type="button"
                data-testid="save-custom-context-note-btn"
                onClick={handleAddNote}
                className="w-full py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer"
              >
                {isHr ? 'Dodaj bilješku u kontekst' : 'Add Note to Context'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

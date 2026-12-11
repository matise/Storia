import React from 'react';
import {
  Loader2,
  Paperclip,
  Send,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  AgentCompartmentId,
  AgentConversation,
  AgentSkillId,
} from '../../types/agent';
import { Project } from '../../types/storia';
import {
  getSkillsForCompartment,
  SKILL_REGISTRY,
} from '../../services/agent/skills/skillRegistry';
import { resolvePromptReferences } from '../../services/agent/agentContextBuilder';
import { buildNarrativeTree } from '../../services/agent/narrativeTreeEngine';

export interface ChatComposerProps {
  project: Project;
  compartmentId: AgentCompartmentId;
  conversation: AgentConversation;
  inputValue: string;
  onChangeInput: (val: string) => void;
  onSend: (overrideMessage?: string) => void;
  onAbort: () => void;
  isLoading: boolean;
  quickChips: string[];
  onToggleSkill: (skillId: AgentSkillId) => void;
  onFilesDropped: (files: FileList | File[]) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  project,
  compartmentId,
  conversation,
  inputValue,
  onChangeInput,
  onSend,
  onAbort,
  isLoading,
  quickChips,
  onToggleSkill,
  onFilesDropped,
  fileInputRef,
  inputRef,
}) => {
  const isHr = project.defaultLanguage === 'hr';
  const [isDragging, setIsDragging] = React.useState(false);

  const compartmentSkills = React.useMemo(
    () => getSkillsForCompartment(compartmentId).slice(0, 5),
    [compartmentId]
  );

  // Slash command autocomplete when input starts with "/"
  const slashMatches = React.useMemo(() => {
    const trimmed = inputValue.trimStart();
    if (!trimmed.startsWith('/') || trimmed.includes(' ')) return [];
    const query = trimmed.toLowerCase();
    return SKILL_REGISTRY.filter(
      (s) =>
        s.slashCommand.toLowerCase().startsWith(query) ||
        s.id.toLowerCase().includes(query.slice(1))
    ).slice(0, 6);
  }, [inputValue]);

  const resolvedPromptRefs = React.useMemo(
    () => resolvePromptReferences(inputValue, project),
    [inputValue, project]
  );

  // "@" mention autocomplete for episode, Story Tree scenes, speakers & blocks
  const mentionMatches = React.useMemo(() => {
    const match = inputValue.match(/@([^\s@]*)$/);
    if (!match) return [];
    const q = match[1].toLowerCase();
    const tree = buildNarrativeTree(project);
    const items: Array<{ label: string; insert: string }> = [
      { label: isHr ? 'Cijela epizoda' : 'Full Episode', insert: '@episode ' },
      ...tree.scenes.slice(0, 6).map((sc) => ({
        label: `Scene ${sc.index + 1}: ${sc.title.slice(0, 26)} (#${sc.startOrder + 1}–#${sc.endOrder + 1})`,
        insert: `@scene:${sc.index + 1} `,
      })),
      ...project.speakers.map((s) => ({
        label: `Speaker: ${s.name}`,
        insert: `@${s.name} `,
      })),
      ...project.blocks.slice(0, 8).map((b) => ({
        label: `Block #${b.order + 1}: ${b.text.slice(0, 26)}`,
        insert: `@#${b.order + 1} `,
      })),
    ];
    return items
      .filter((i) => !q || i.label.toLowerCase().includes(q) || i.insert.toLowerCase().includes(q))
      .slice(0, 6);
  }, [inputValue, project, isHr]);

  return (
    <div
      data-testid="agent-chat-composer"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onFilesDropped(e.dataTransfer.files);
        }
      }}
      className={`space-y-1.5 pt-2 border-t border-slate-800/90 shrink-0 ${
        isDragging ? 'ring-1 ring-indigo-400 rounded-lg bg-indigo-950/30 p-1' : ''
      }`}
    >
      {/* Active Skill Pills */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
        <Sparkles className="w-3 h-3 text-indigo-400 shrink-0" />
        {compartmentSkills.map((skill) => {
          const active = conversation.activeSkillIds.includes(skill.id);
          return (
            <button
              key={skill.id}
              type="button"
              data-testid={`skill-pill-${skill.id}`}
              onClick={() => onToggleSkill(skill.id)}
              title={isHr ? skill.descriptionHr : skill.descriptionEn}
              className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-indigo-950/80 border-indigo-500/60 text-indigo-200'
                  : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'
              }`}
            >
              {skill.slashCommand}
            </button>
          );
        })}
      </div>

      {/* Context-Aware Quick Chips */}
      {quickChips.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {quickChips.slice(0, 3).map((chip, idx) => (
            <button
              key={`${chip}-${idx}`}
              type="button"
              data-testid={`role-master-quick-chip-${idx}`}
              onClick={() => onSend(chip)}
              className="px-2 py-0.5 rounded-full bg-slate-900 hover:bg-indigo-950/80 border border-slate-800 hover:border-indigo-600/60 text-[10px] text-slate-300 hover:text-indigo-200 transition-colors cursor-pointer truncate max-w-full"
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* Slash Command Autocomplete Popup */}
      {slashMatches.length > 0 && (
        <div
          data-testid="slash-command-autocomplete"
          className="rounded-md bg-slate-950 border border-indigo-700/60 p-1 space-y-0.5 shadow-lg"
        >
          {slashMatches.map((skill) => (
            <button
              key={skill.id}
              type="button"
              onClick={() => onChangeInput(`${skill.slashCommand} `)}
              className="w-full text-left px-2 py-1 rounded hover:bg-indigo-950/70 flex items-center justify-between gap-2 text-[10px] cursor-pointer"
            >
              <span className="font-mono text-indigo-300 font-semibold">
                {skill.slashCommand}
              </span>
              <span className="text-slate-400 truncate">
                {isHr ? skill.labelHr : skill.labelEn}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* @ Mention Autocomplete Popup */}
      {mentionMatches.length > 0 && (
        <div
          data-testid="at-mention-autocomplete"
          className="rounded-md bg-slate-950 border border-emerald-700/60 p-1 space-y-0.5 shadow-lg"
        >
          {mentionMatches.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() =>
                onChangeInput(inputValue.replace(/@([^\s@]*)$/, item.insert))
              }
              className="w-full text-left px-2 py-1 rounded hover:bg-emerald-950/60 text-[10px] text-slate-200 truncate cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Live Resolved @Reference Pills */}
      {resolvedPromptRefs.labels.length > 0 && (
        <div
          data-testid="composer-resolved-refs"
          className="flex flex-wrap items-center gap-1 text-[9px] font-mono"
        >
          <span className="text-emerald-400 font-semibold">
            {isHr ? 'Povezano:' : 'Linked:'}
          </span>
          {resolvedPromptRefs.labels.map((lbl) => (
            <span
              key={lbl}
              className="px-1.5 py-0.2 rounded bg-emerald-950/70 border border-emerald-700/60 text-emerald-200"
            >
              {lbl}
            </span>
          ))}
        </div>
      )}

      {/* Hidden Unified File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        data-testid="cowriter-file-input"
        accept="image/*,.pdf,.docx,.txt,.md,.fountain,.json"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFilesDropped(e.target.files);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Input Row */}
      <div className="flex items-end gap-1.5">
        <button
          type="button"
          data-testid="composer-attach-file-btn"
          onClick={() => fileInputRef.current?.click()}
          title={isHr ? 'Priloži dokument (PDF, DOCX, slika, TXT)' : 'Attach file (PDF, DOCX, image, TXT)'}
          className="p-2 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-indigo-300 transition-colors cursor-pointer shrink-0"
        >
          <Paperclip className="w-3.5 h-3.5" />
        </button>

        <textarea
          ref={inputRef}
          rows={2}
          data-testid="role-master-chat-input"
          value={inputValue}
          onChange={(e) => onChangeInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={
            isHr
              ? 'Napiši naredbu, /vještinu ili @referencu...'
              : 'Issue command, /skill, or @context mention...'
          }
          className="flex-1 rounded-md bg-slate-900 border border-slate-800 focus:border-indigo-500 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none resize-none leading-snug"
        />

        {isLoading ? (
          <button
            type="button"
            data-testid="abort-agent-turn-btn"
            onClick={onAbort}
            title={isHr ? 'Zaustavi' : 'Stop'}
            className="p-2 rounded-md bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            data-testid="role-master-chat-send-btn"
            disabled={!inputValue.trim()}
            onClick={() => onSend()}
            className="p-2 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors cursor-pointer shrink-0"
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  MessageSquare,
  Pin,
  Plus,
  Trash2,
} from 'lucide-react';
import { AgentCompartmentId, AgentConversation } from '../../types/agent';
import { SupportedLanguage } from '../../types/storia';

export interface ConversationListDrawerProps {
  compartmentId: AgentCompartmentId;
  conversations: AgentConversation[];
  activeConversation: AgentConversation;
  language: SupportedLanguage;
  onSelect: (conversationId: string) => void;
  onCreate: () => void;
  onRename: (conversationId: string, title: string) => void;
  onTogglePin: (conversationId: string) => void;
  onDelete: (conversationId: string) => void;
  onClearActive: () => void;
}

export const ConversationListDrawer: React.FC<ConversationListDrawerProps> = ({
  conversations,
  activeConversation,
  language,
  onSelect,
  onCreate,
  onRename,
  onTogglePin,
  onDelete,
  onClearActive,
}) => {
  const isHr = language === 'hr';
  const [isOpen, setIsOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draftTitle, setDraftTitle] = React.useState('');
  const [searchQuery, setSearchQuery] = React.useState('');

  const sorted = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? conversations.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.messages.some((m) => m.content.toLowerCase().includes(q))
        )
      : conversations;
    return [...filtered].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      return b.updatedAt - a.updatedAt;
    });
  }, [conversations, searchQuery]);

  const startRename = (conv: AgentConversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitRename = (id: string) => {
    if (draftTitle.trim()) {
      onRename(id, draftTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <div
      data-testid="conversation-collection-bar"
      className="rounded-lg bg-slate-900/90 border border-slate-800/90 overflow-hidden shrink-0"
    >
      {/* Top Active Thread Strip */}
      <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px]">
        <button
          type="button"
          data-testid="toggle-conversation-drawer-btn"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-1.5 min-w-0 flex-1 text-left text-slate-200 hover:text-white cursor-pointer"
        >
          <MessageSquare className="w-3 h-3 text-indigo-400 shrink-0" />
          <span className="font-semibold truncate">{activeConversation.title}</span>
          <span className="text-[9px] font-mono text-slate-500 shrink-0">
            ({activeConversation.messages.length})
          </span>
          {isOpen ? (
            <ChevronUp className="w-3 h-3 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
          )}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="new-conversation-btn"
            onClick={() => {
              onCreate();
              setIsOpen(false);
            }}
            title={isHr ? 'Novi razgovor' : 'New Conversation'}
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-700/60 text-[10px] font-semibold text-indigo-200 cursor-pointer"
          >
            <Plus className="w-2.5 h-2.5" />
            <span>{isHr ? 'Novi' : 'New'}</span>
          </button>

          {activeConversation.messages.length > 0 && (
            <button
              type="button"
              data-testid="clear-role-chat-btn"
              onClick={onClearActive}
              title={isHr ? 'Očisti poruke' : 'Clear messages'}
              className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Thread Collection List */}
      {isOpen && (
        <div
          data-testid="conversation-drawer-list"
          className="border-t border-slate-800/90 bg-slate-950/80 p-1.5 space-y-1 max-h-52 overflow-y-auto"
        >
          {conversations.length > 1 && (
            <input
              type="text"
              data-testid="conversation-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isHr ? 'Pretraži razgovore...' : 'Filter conversations...'}
              className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1 text-[10px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 mb-1"
            />
          )}
          {sorted.map((conv) => {
            const isActive = conv.id === activeConversation.id;
            return (
              <div
                key={conv.id}
                data-testid={`conversation-item-${conv.id}`}
                onClick={() => {
                  onSelect(conv.id);
                  setIsOpen(false);
                }}
                className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded text-[11px] cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-indigo-950/80 border border-indigo-700/60 text-indigo-100'
                    : 'bg-slate-900/50 hover:bg-slate-900 border border-transparent text-slate-300'
                }`}
              >
                {editingId === conv.id ? (
                  <div
                    className="flex items-center gap-1 flex-1 min-w-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(conv.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      autoFocus
                      className="flex-1 min-w-0 bg-slate-950 border border-indigo-500 rounded px-1.5 py-0.5 text-[11px] text-slate-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => commitRename(conv.id)}
                      className="p-0.5 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {conv.pinned && (
                      <Pin className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                    )}
                    <span className="truncate font-medium">{conv.title}</span>
                    <span className="text-[9px] font-mono text-slate-500 shrink-0">
                      {conv.messages.length}
                    </span>
                  </div>
                )}

                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onTogglePin(conv.id)}
                    title={isHr ? 'Prikvači' : 'Pin'}
                    className={`p-0.5 rounded hover:bg-slate-800 cursor-pointer ${
                      conv.pinned ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Pin className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => startRename(conv, e)}
                    title={isHr ? 'Preimenuj' : 'Rename'}
                    className="p-0.5 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit3 className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    data-testid={`delete-conversation-${conv.id}`}
                    onClick={() => onDelete(conv.id)}
                    title={isHr ? 'Obriši razgovor' : 'Delete conversation'}
                    className="p-0.5 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

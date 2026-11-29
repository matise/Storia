import React from 'react';
import {
  Compass,
  Languages,
  Search,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AgentCompartmentId } from '../../types/agent';
import { SupportedLanguage } from '../../types/storia';

export interface CompartmentSwitcherProps {
  activeCompartment: AgentCompartmentId;
  onSelect: (compartment: AgentCompartmentId) => void;
  language: SupportedLanguage;
  conversationCounts: Partial<Record<AgentCompartmentId, number>>;
}

interface CompartmentMeta {
  id: AgentCompartmentId;
  testId: string;
  labelEn: string;
  labelHr: string;
  icon: React.FC<{ className?: string }>;
  accentActive: string;
}

const COMPARTMENTS: readonly CompartmentMeta[] = [
  {
    id: 'studio_director',
    testId: 'tab-studio-director',
    labelEn: 'Director',
    labelHr: 'Redatelj',
    icon: Compass,
    accentActive: 'bg-violet-600 text-white shadow-xs',
  },
  {
    id: 'cowriter',
    testId: 'tab-cowriter',
    labelEn: 'Co-Writer',
    labelHr: 'Scenarist',
    icon: Sparkles,
    accentActive: 'bg-indigo-600 text-white shadow-xs',
  },
  {
    id: 'dialogue_doctor',
    testId: 'tab-dialogue-doctor',
    labelEn: 'Doctor',
    labelHr: 'Doktor',
    icon: Wand2,
    accentActive: 'bg-emerald-600 text-white shadow-xs',
  },
  {
    id: 'bilingual_adapter',
    testId: 'tab-bilingual-adapter',
    labelEn: 'Adapter',
    labelHr: 'Adapter',
    icon: Languages,
    accentActive: 'bg-amber-600 text-white shadow-xs',
  },
  {
    id: 'persona_research',
    testId: 'tab-persona-research',
    labelEn: 'Research',
    labelHr: 'Likovi',
    icon: Search,
    accentActive: 'bg-cyan-600 text-white shadow-xs',
  },
  {
    id: 'cast_dsp_architect',
    testId: 'tab-cast-dsp',
    labelEn: 'Cast/DSP',
    labelHr: 'Glas/DSP',
    icon: Sliders,
    accentActive: 'bg-fuchsia-600 text-white shadow-xs',
  },
];

export const CompartmentSwitcher: React.FC<CompartmentSwitcherProps> = ({
  activeCompartment,
  onSelect,
  language,
  conversationCounts,
}) => {
  const isHr = language === 'hr';

  return (
    <div
      data-testid="agent-compartment-switcher"
      className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-medium shrink-0"
    >
      {COMPARTMENTS.map((comp) => {
        const Icon = comp.icon;
        const isActive = activeCompartment === comp.id;
        const count = conversationCounts[comp.id] ?? 0;
        return (
          <button
            key={comp.id}
            type="button"
            data-testid={comp.testId}
            onClick={() => onSelect(comp.id)}
            className={`py-1 px-1.5 rounded flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
              isActive
                ? comp.accentActive
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
            }`}
          >
            <Icon className="w-3 h-3 shrink-0" />
            <span className="truncate">{isHr ? comp.labelHr : comp.labelEn}</span>
            {count > 1 && (
              <span className="text-[9px] font-mono opacity-75">({count})</span>
            )}
          </button>
        );
      })}
    </div>
  );
};

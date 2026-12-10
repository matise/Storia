import React from 'react';
import {
  AlertCircle,
  Cpu,
  KeyRound,
  Monitor,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  RotateCcw,
  Settings2,
  Sparkles,
  Square,
  Undo2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  StoriaAppBrandIcon,
  MasterBroadcastDiskIcon,
  FlagCroatia,
  FlagUk,
} from '../icons/StoriaIcons';
import {
  GEMINI_TEXT_MODELS,
  GeminiTextModelId,
} from '../../types/storia';
import { useStoriaStore } from '../../store/useStoriaStore';
import { useTranslation } from '../../i18n/useTranslation';
import { useUiProfile } from '../../hooks/useUiProfile';
import { UiProfileMode } from '../../core/layout/uiProfiles';

export interface TopBarProps {
  onToggleCastDrawer?: () => void;
  onToggleAgentDrawer?: () => void;
  isCastDrawerOpen?: boolean;
  isAgentDrawerOpen?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  onToggleCastDrawer,
  onToggleAgentDrawer,
  isCastDrawerOpen = false,
  isAgentDrawerOpen = false,
}) => {
  const { t, uiLanguage, toggleLanguage } = useTranslation();
  const uiProfile = useUiProfile();
  const setUiProfile = useStoriaStore((s) => s.setUiProfile);
  const project = useStoriaStore((s) => s.project);
  const projects = useStoriaStore((s) => s.projects);
  const switchProject = useStoriaStore((s) => s.switchProject);
  const createProject = useStoriaStore((s) => s.createProject);
  const setEpisodePropertiesModalOpen = useStoriaStore(
    (s) => s.setEpisodePropertiesModalOpen
  );
  const setExportMasterModalOpen = useStoriaStore(
    (s) => s.setExportMasterModalOpen
  );
  const undoCount = useStoriaStore((s) => s.undoCount);
  const redoCount = useStoriaStore((s) => s.redoCount);
  const undo = useStoriaStore((s) => s.undo);
  const redo = useStoriaStore((s) => s.redo);
  const resetToSampleProject = useStoriaStore((s) => s.resetToSampleProject);
  const loadGeodesicFlameDemo = useStoriaStore((s) => s.loadGeodesicFlameDemo);
  const setApiKeyModalOpen = useStoriaStore((s) => s.setApiKeyModalOpen);
  const hasConfiguredApiKey = useStoriaStore((s) => s.hasConfiguredApiKey);
  const isStableAudioDaemonOnline = useStoriaStore((s) => s.isStableAudioDaemonOnline);
  const stableAudioStatus = useStoriaStore((s) => s.stableAudioStatus);
  const setBackgroundServicesModalOpen = useStoriaStore(
    (s) => s.setBackgroundServicesModalOpen
  );
  const refreshStableAudioStatus = useStoriaStore((s) => s.refreshStableAudioStatus);

  React.useEffect(() => {
    void refreshStableAudioStatus();
    const interval = setInterval(() => {
      void refreshStableAudioStatus();
    }, 10000);
    return () => clearInterval(interval);
  }, [refreshStableAudioStatus]);
  const ttsProvider = useStoriaStore((s) => s.ttsProvider);
  const setActiveTtsProvider = useStoriaStore((s) => s.setActiveTtsProvider);
  const setGeminiTextModel = useStoriaStore((s) => s.setGeminiTextModel);
  const isBatchSynthesizing = useStoriaStore((s) => s.isBatchSynthesizing);
  const abortBatchSynthesis = useStoriaStore((s) => s.abortBatchSynthesis);
  const ttsErrorMessage = useStoriaStore((s) => s.ttsErrorMessage);
  const clearTtsError = useStoriaStore((s) => s.clearTtsError);

  const apiKeyBadgeText = hasConfiguredApiKey
    ? t('apiKeyOk')
    : ttsProvider === 'browser_tts'
      ? t('apiKeySynth')
      : t('apiKeyMissing');

  const isHr = uiLanguage === 'hr';
  const resolvedProfileShortLabel = isHr ? uiProfile.labelHr : uiProfile.labelEn;

  return (
    <div className="w-full shrink-0 select-none">
      <header
        data-testid="studio-topbar"
        className={`w-full ${
          uiProfile.compactTopBar ? 'h-11' : 'h-12'
        } border-b border-slate-800/80 bg-slate-950/95 px-2 sm:px-3 flex items-center justify-between gap-1.5 sm:gap-2 shadow-md shadow-black/25 overflow-hidden select-none min-w-0`}
      >
        {/* Left: Drawer Toggle (Tablet), Brand, Flexible Episode Selector & Language Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          {uiProfile.layoutMode === 'drawers' && onToggleCastDrawer && (
            <button
              type="button"
              data-testid="topbar-toggle-cast-drawer"
              onClick={onToggleCastDrawer}
              title={t('castAndSpeakers')}
              className={`p-1.5 rounded-md border text-xs transition-colors cursor-pointer shrink-0 ${
                isCastDrawerOpen
                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative flex items-center justify-center shrink-0 hover:scale-105 transition-transform cursor-pointer">
              <StoriaAppBrandIcon size={uiProfile.compactTopBar ? 30 : 36} />
            </div>
            <span className="font-bold tracking-tight text-slate-100 text-base hidden xl:inline">
              {t('appTitle')}
            </span>
          </div>

          <div className="h-4 w-px bg-slate-800 shrink-0 hidden sm:block" />

          {/* Multi-Episode Switcher & Episode Properties Controls (Flexible width) */}
          <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-lg px-1.5 sm:px-2 py-0.5 text-xs text-slate-200 font-medium min-w-0 flex-1 max-w-[260px] shadow-xs">
            <span className="px-1 py-0.5 rounded bg-indigo-950/80 border border-indigo-700/50 text-[10px] font-mono text-indigo-300 uppercase shrink-0 font-bold">
              {project.defaultLanguage}
            </span>
            <select
              aria-label={t('episodeLabel')}
              data-testid="episode-switcher-select"
              title={project.title || 'No Episode'}
              value={project.id}
              onChange={(e) => switchProject(e.target.value)}
              className="min-w-0 flex-1 w-full bg-transparent text-xs text-slate-100 font-medium focus:outline-none truncate cursor-pointer py-0.5"
            >
              {projects.length === 0 ? (
                <option value="" className="bg-slate-900 text-slate-400">
                  (No episode)
                </option>
              ) : (
                projects.map((ep) => (
                  <option
                    key={ep.id}
                    value={ep.id}
                    className="bg-slate-900 text-slate-100"
                  >
                    {ep.title}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              data-testid="create-episode-btn"
              onClick={() => createProject()}
              title={t('newEpisodeBtn')}
              className="p-1 rounded hover:bg-slate-800 text-indigo-400 hover:text-indigo-200 transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-testid="open-episode-properties-btn"
              onClick={() => setEpisodePropertiesModalOpen(true)}
              title={t('episodePropertiesBtn')}
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>

            {/* Quick Demo: Trijada Geodetskog Plamena Icon Button */}
            <button
              type="button"
              data-testid="load-geodesic-flame-demo-btn"
              onClick={loadGeodesicFlameDemo}
              title={t('loadGeodesicFlameDemoTooltip')}
              aria-label={t('loadGeodesicFlameDemoTooltip')}
              className={`p-1 rounded transition-colors cursor-pointer shrink-0 ${
                project.id === 'proj_geodesic_flame_demo'
                  ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/50'
                  : 'text-amber-400 hover:text-amber-200 hover:bg-slate-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Compact Bilingual EN / HR Switcher */}
          <button
            type="button"
            onClick={toggleLanguage}
            title="Switch English / Croatian (EN/HR)"
            data-testid="language-toggle-btn"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-indigo-200 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-xs hover:border-indigo-500/50 active:scale-95"
          >
            {uiLanguage === 'en' ? (
              <div className="flex items-center gap-1">
                <FlagUk className="w-4 h-2.5 rounded-[2px] shadow-xs shrink-0" />
                <span className="font-bold text-slate-100 text-[11px]">EN</span>
                <span className="hidden 2xl:inline text-slate-600 text-[10px]">/</span>
                <FlagCroatia className="hidden 2xl:block w-3.5 h-2.5 rounded-[2px] opacity-40" />
                <span className="hidden 2xl:inline text-slate-500 text-[10px]">hr</span>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <FlagCroatia className="w-4 h-2.5 rounded-[2px] shadow-xs shrink-0" />
                <span className="font-bold text-slate-100 text-[11px]">HR</span>
                <span className="hidden 2xl:inline text-slate-600 text-[10px]">/</span>
                <FlagUk className="hidden 2xl:block w-3.5 h-2.5 rounded-[2px] opacity-40" />
                <span className="hidden 2xl:inline text-slate-500 text-[10px]">en</span>
              </div>
            )}
          </button>
        </div>

        {/* Center Command History Stack Controls */}
        <div className="hidden sm:flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={undo}
            disabled={undoCount === 0}
            title={`${t('undo')} (Ctrl+Z)`}
            className="flex items-center gap-1 px-1.5 py-1 rounded-md text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="hidden 2xl:inline">{t('undo')}</span>
            {undoCount > 0 && (
              <span className="px-1 rounded bg-slate-800 text-[10px] text-slate-400 font-mono">
                {undoCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={redo}
            disabled={redoCount === 0}
            title={`${t('redo')} (Ctrl+Y)`}
            className="flex items-center gap-1 px-1.5 py-1 rounded-md text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Redo2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="hidden 2xl:inline">{t('redo')}</span>
            {redoCount > 0 && (
              <span className="px-1 rounded bg-slate-800 text-[10px] text-slate-400 font-mono">
                {redoCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={resetToSampleProject}
            title={t('resetSample')}
            className="flex items-center gap-1 px-1.5 py-1 rounded-md text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Studio Actions: UI Profile, Model Picker, TTS Switcher, API Key, GPU Daemon, Export */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Responsive UI Platform Profile Selector */}
          <div
            className="hidden md:flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-md px-1.5 py-1 shrink-0"
            title={isHr ? 'Profil sučelja i gustoće prikaza' : 'UI Platform Profile & Density'}
          >
            <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              aria-label={isHr ? 'Profil sučelja' : 'UI Profile'}
              data-testid="topbar-ui-profile-select"
              value={uiProfile.mode}
              onChange={(e) => setUiProfile(e.target.value as UiProfileMode)}
              className="bg-transparent text-[11px] font-medium text-slate-200 focus:outline-none cursor-pointer max-w-[96px] xl:max-w-[116px] truncate"
            >
              <option value="auto" className="bg-slate-900 text-slate-100">
                Auto ({resolvedProfileShortLabel})
              </option>
              <option value="ultrawide" className="bg-slate-900 text-slate-100">
                {isHr ? 'Široki Studio' : 'Ultra-Wide'}
              </option>
              <option value="desktop" className="bg-slate-900 text-slate-100">
                Desktop
              </option>
              <option value="laptop_compact" className="bg-slate-900 text-slate-100">
                {isHr ? 'Kompaktni' : 'Compact'}
              </option>
              <option value="tablet" className="bg-slate-900 text-slate-100">
                Tablet
              </option>
              <option value="mobile" className="bg-slate-900 text-slate-100">
                {isHr ? 'Mobilni' : 'Mobile'}
              </option>
            </select>
          </div>

          {/* Quick Gemini Model Picker (visible on xl+ to prevent laptop crowding, always mounted for tests) */}
          <div className="hidden xl:flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-md px-1.5 py-1 shrink-0">
            <Cpu className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <select
              aria-label={t('geminiModelPickerLabel')}
              data-testid="topbar-gemini-model-picker"
              value={project.aiSettings.textModel}
              onChange={(e) =>
                setGeminiTextModel(e.target.value as GeminiTextModelId)
              }
              className="bg-transparent text-[11px] font-mono text-indigo-200 focus:outline-none cursor-pointer max-w-[112px] 2xl:max-w-[155px] truncate"
            >
              {GEMINI_TEXT_MODELS.map((m) => (
                <option
                  key={m.id}
                  value={m.id}
                  className="bg-slate-900 text-slate-100"
                >
                  {m.id}
                </option>
              ))}
            </select>
          </div>

          {/* Quick TTS Engine Switcher: Gemini 2.5 TTS vs Local Browser TTS */}
          <div className="hidden lg:flex items-center rounded-md bg-slate-900 border border-slate-800 p-0.5 text-[11px] font-medium shrink-0">
            <button
              type="button"
              onClick={() => setActiveTtsProvider('gemini_tts')}
              title={t('engineGeminiTts')}
              className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                ttsProvider === 'gemini_tts'
                  ? 'bg-indigo-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span className="hidden 2xl:inline">{t('engineGeminiTts')}</span>
              <span className="2xl:hidden">Gemini</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTtsProvider('browser_tts')}
              title={t('engineBrowserTts')}
              className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                ttsProvider === 'browser_tts'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Volume2 className="w-3 h-3 shrink-0" />
              <span className="hidden 2xl:inline">{t('engineBrowserTts')}</span>
              <span className="2xl:hidden">Local</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setApiKeyModalOpen(true)}
            title={apiKeyBadgeText}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              hasConfiguredApiKey
                ? 'bg-emerald-950/50 hover:bg-emerald-900/60 border-emerald-800/60 text-emerald-300'
                : ttsProvider === 'browser_tts'
                  ? 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                  : 'bg-amber-950/60 hover:bg-amber-900/70 border-amber-700/70 text-amber-300'
            }`}
          >
            {ttsProvider === 'browser_tts' && !hasConfiguredApiKey ? (
              <Cpu className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )}
            <span className="hidden xl:inline">{apiKeyBadgeText}</span>
            <span className="hidden sm:inline xl:hidden">
              {hasConfiguredApiKey ? 'API' : 'Key'}
            </span>
          </button>

          {/* Background AI Services & Hardware Telemetry Pill */}
          <button
            type="button"
            data-testid="topbar-bg-services-btn"
            onClick={() => setBackgroundServicesModalOpen(true)}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isStableAudioDaemonOnline
                ? stableAudioStatus?.is_hibernating
                  ? 'bg-amber-950/50 hover:bg-amber-900/60 border-amber-800/60 text-amber-300'
                  : 'bg-violet-950/50 hover:bg-violet-900/60 border-violet-800/60 text-violet-300'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-400'
            }`}
            title="Manage Background AI Services & Stable Audio 3 Daemon"
          >
            <Zap
              className={`w-3.5 h-3.5 shrink-0 ${
                isStableAudioDaemonOnline
                  ? stableAudioStatus?.is_hibernating
                    ? 'text-amber-400'
                    : 'text-violet-400'
                  : 'text-slate-500'
              }`}
            />
            <span className="hidden xl:inline">
              {isStableAudioDaemonOnline
                ? stableAudioStatus?.is_hibernating
                  ? 'GPU: Hibernated'
                  : `GPU: ${stableAudioStatus?.vram_allocated_mb ?? 0} MB`
                : 'Daemon: Offline'}
            </span>
            <span className="hidden md:inline xl:hidden">
              {isStableAudioDaemonOnline ? 'GPU' : 'Off'}
            </span>
          </button>

          {isBatchSynthesizing && (
            <button
              type="button"
              data-testid="topbar-stop-synthesis-btn"
              onClick={() => abortBatchSynthesis()}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold bg-rose-600/95 hover:bg-rose-500 text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 animate-pulse"
              title={t('stopGeneration')}
            >
              <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              <span className="hidden sm:inline">{t('stopGeneration')}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="topbar-export-master-btn"
            onClick={() => setExportMasterModalOpen(true)}
            title={t('exportMaster')}
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <MasterBroadcastDiskIcon size={15} />
            <span className="hidden sm:inline">{t('exportMaster')}</span>
          </button>

          {uiProfile.layoutMode === 'drawers' && onToggleAgentDrawer && (
            <button
              type="button"
              data-testid="topbar-toggle-agent-drawer"
              onClick={onToggleAgentDrawer}
              title="AI Agent"
              className={`p-1.5 rounded-md border text-xs transition-colors cursor-pointer shrink-0 ${
                isAgentDrawerOpen
                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Dismissible TTS Error Notification Banner */}
      {ttsErrorMessage && (
        <div className="bg-rose-950/90 border-b border-rose-800 px-4 py-1.5 flex items-center justify-between text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{ttsErrorMessage}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTtsProvider('browser_tts')}
              className="px-2 py-0.5 rounded bg-rose-900 hover:bg-rose-800 text-rose-100 font-medium cursor-pointer"
            >
              Switch to {t('engineBrowserTts')}
            </button>
            <button
              type="button"
              onClick={clearTtsError}
              className="p-0.5 rounded hover:bg-rose-900 text-rose-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

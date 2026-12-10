export type UiProfileMode =
  | 'auto'
  | 'ultrawide'
  | 'desktop'
  | 'laptop_compact'
  | 'tablet'
  | 'mobile';

export type ResolvedUiProfileId = Exclude<UiProfileMode, 'auto'>;

export type UiDensity = 'comfortable' | 'default' | 'compact';

export type UiLayoutMode = 'three_pane' | 'drawers' | 'single_pane';

export interface ResolvedUiProfile {
  id: ResolvedUiProfileId;
  mode: UiProfileMode;
  labelEn: string;
  labelHr: string;
  density: UiDensity;
  layoutMode: UiLayoutMode;
  defaultLeftWidth: number;
  defaultRightWidth: number;
  compactTopBar: boolean;
  autoCollapseEpisodeBanner: boolean;
  waveformHeightRendered: number;
  waveformHeightUnrendered: number;
  isTouchFriendly: boolean;
}

export const UI_PROFILE_DEFINITIONS: Record<
  ResolvedUiProfileId,
  Omit<ResolvedUiProfile, 'mode'>
> = {
  ultrawide: {
    id: 'ultrawide',
    labelEn: 'Ultra-Wide Studio',
    labelHr: 'Široki Studio',
    density: 'comfortable',
    layoutMode: 'three_pane',
    defaultLeftWidth: 280,
    defaultRightWidth: 400,
    compactTopBar: false,
    autoCollapseEpisodeBanner: false,
    waveformHeightRendered: 44,
    waveformHeightUnrendered: 28,
    isTouchFriendly: false,
  },
  desktop: {
    id: 'desktop',
    labelEn: 'Desktop Studio',
    labelHr: 'Desktop Studio',
    density: 'default',
    layoutMode: 'three_pane',
    defaultLeftWidth: 256,
    defaultRightWidth: 350,
    compactTopBar: false,
    autoCollapseEpisodeBanner: false,
    waveformHeightRendered: 40,
    waveformHeightUnrendered: 26,
    isTouchFriendly: false,
  },
  laptop_compact: {
    id: 'laptop_compact',
    labelEn: 'Laptop Compact',
    labelHr: 'Kompaktni Laptop',
    density: 'compact',
    layoutMode: 'three_pane',
    defaultLeftWidth: 224,
    defaultRightWidth: 310,
    compactTopBar: true,
    autoCollapseEpisodeBanner: true,
    waveformHeightRendered: 34,
    waveformHeightUnrendered: 24,
    isTouchFriendly: false,
  },
  tablet: {
    id: 'tablet',
    labelEn: 'Tablet Drawers',
    labelHr: 'Tablet Ladice',
    density: 'compact',
    layoutMode: 'drawers',
    defaultLeftWidth: 270,
    defaultRightWidth: 340,
    compactTopBar: true,
    autoCollapseEpisodeBanner: true,
    waveformHeightRendered: 36,
    waveformHeightUnrendered: 26,
    isTouchFriendly: true,
  },
  mobile: {
    id: 'mobile',
    labelEn: 'Mobile Single-Pane',
    labelHr: 'Mobilni Prikaz',
    density: 'compact',
    layoutMode: 'single_pane',
    defaultLeftWidth: 320,
    defaultRightWidth: 320,
    compactTopBar: true,
    autoCollapseEpisodeBanner: true,
    waveformHeightRendered: 34,
    waveformHeightUnrendered: 24,
    isTouchFriendly: true,
  },
};

/**
 * Automatically detects the optimal UI profile from viewport width and pointer coarse-ness.
 * Note: In jsdom tests where window.innerWidth defaults to 1024, 1024 resolves cleanly
 * to `laptop_compact` (still 3-pane so all 3 panes remain mounted for desktop tests!).
 */
export function detectUiProfile(
  viewportWidth: number,
  isCoarsePointer = false
): ResolvedUiProfileId {
  if (viewportWidth < 768) return 'mobile';
  if (viewportWidth < 1024 || (isCoarsePointer && viewportWidth < 1180)) {
    return 'tablet';
  }
  if (viewportWidth < 1360) return 'laptop_compact';
  if (viewportWidth < 1920) return 'desktop';
  return 'ultrawide';
}

export function resolveUiProfile(
  mode: UiProfileMode | undefined,
  viewportWidth: number,
  isCoarsePointer = false
): ResolvedUiProfile {
  const effectiveMode: UiProfileMode = mode ?? 'auto';
  const resolvedId: ResolvedUiProfileId =
    effectiveMode === 'auto'
      ? detectUiProfile(viewportWidth, isCoarsePointer)
      : effectiveMode;

  return {
    ...UI_PROFILE_DEFINITIONS[resolvedId],
    mode: effectiveMode,
  };
}

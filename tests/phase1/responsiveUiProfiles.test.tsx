import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  detectUiProfile,
  resolveUiProfile,
} from '../../src/core/layout/uiProfiles';
import { WaveformCanvas } from '../../src/components/workbench/WaveformCanvas';
import { App } from '../../src/App';
import { useStoriaStore } from '../../src/store/useStoriaStore';

describe('Responsive UI Profiles & Zero-Overflow Layout', () => {
  beforeEach(() => {
    localStorage.clear();
    useStoriaStore.getState().resetToSampleProject();
    useStoriaStore.getState().setUiProfile('auto');
  });

  it('detects the right UI profile across all viewport breakpoints and pointer types', () => {
    expect(detectUiProfile(390, true)).toBe('mobile');
    expect(detectUiProfile(820, false)).toBe('tablet');
    expect(detectUiProfile(1100, true)).toBe('tablet');
    expect(detectUiProfile(1024, false)).toBe('laptop_compact');
    expect(detectUiProfile(1280, false)).toBe('laptop_compact');
    expect(detectUiProfile(1500, false)).toBe('desktop');
    expect(detectUiProfile(2560, false)).toBe('ultrawide');
  });

  it('resolves manual overrides over automatic viewport detection', () => {
    const mobileOverride = resolveUiProfile('mobile', 1920, false);
    expect(mobileOverride.id).toBe('mobile');
    expect(mobileOverride.mode).toBe('mobile');
    expect(mobileOverride.layoutMode).toBe('single_pane');

    const tabletOverride = resolveUiProfile('tablet', 1440, false);
    expect(tabletOverride.id).toBe('tablet');
    expect(tabletOverride.layoutMode).toBe('drawers');
  });

  it('renders WaveformCanvas transport with min-w-0 and overflow-hidden to prevent overlap when unrendered', () => {
    const { container } = render(
      <WaveformCanvas
        peaks={undefined}
        fallbackSeed="test-seed"
        playheadProgress={0}
        accentColor="#6366f1"
        isRenderedAudio={false}
        showTransportControls={true}
        durationSec={8.8}
        isPlaying={false}
        onTogglePlay={() => {}}
        onRestart={() => {}}
        height={24}
      />
    );

    const outerWrapper = container.firstElementChild as HTMLElement;
    expect(outerWrapper.className).toContain('min-w-0');
    expect(outerWrapper.className).toContain('overflow-hidden');
    expect(outerWrapper.className).not.toContain('min-w-[260px]');
  });

  it('renders TopBar without horizontal overflow-x-auto and switches App across desktop, tablet, and mobile profiles', () => {
    render(<App />);

    const root = screen.getByTestId('storia-app-root');
    const topbar = screen.getByTestId('studio-topbar');
    expect(topbar.className).not.toContain('overflow-x-auto');
    expect(topbar.className).toContain('overflow-hidden');

    // Default jsdom width (1024px) resolves to laptop_compact (3-pane)
    expect(root.getAttribute('data-ui-profile')).toBe('laptop_compact');
    expect(root.getAttribute('data-ui-density')).toBe('compact');
    expect(screen.getByTestId('left-panel-splitter')).toBeTruthy();
    expect(screen.getByTestId('right-panel-splitter')).toBeTruthy();

    // Switch to Tablet Drawers via TopBar UI Profile select
    const profileSelect = screen.getByTestId('topbar-ui-profile-select') as HTMLSelectElement;
    fireEvent.change(profileSelect, { target: { value: 'tablet' } });

    expect(root.getAttribute('data-ui-profile')).toBe('tablet');
    expect(screen.queryByTestId('left-panel-splitter')).toBeNull();
    const castDrawerBtn = screen.getByTestId('topbar-toggle-cast-drawer');
    fireEvent.click(castDrawerBtn);
    expect(screen.getByTestId('tablet-cast-drawer')).toBeTruthy();

    const agentDrawerBtn = screen.getByTestId('topbar-toggle-agent-drawer');
    fireEvent.click(agentDrawerBtn);
    expect(screen.getByTestId('tablet-agent-drawer')).toBeTruthy();
    expect(screen.queryByTestId('tablet-cast-drawer')).toBeNull();

    // Switch to Mobile Single-Pane
    fireEvent.change(profileSelect, { target: { value: 'mobile' } });
    expect(root.getAttribute('data-ui-profile')).toBe('mobile');
    expect(screen.getByTestId('mobile-bottom-nav')).toBeTruthy();

    fireEvent.click(screen.getByTestId('mobile-nav-agent'));
    expect(screen.getByTestId('role-master-chat-panel')).toBeTruthy();

    fireEvent.click(screen.getByTestId('mobile-nav-script'));
    expect(screen.getByTestId('script-blocks-scroll-container')).toBeTruthy();
  });
});

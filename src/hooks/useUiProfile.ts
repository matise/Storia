import React from 'react';
import { useStoriaStore } from '../store/useStoriaStore';
import {
  ResolvedUiProfile,
  resolveUiProfile,
} from '../core/layout/uiProfiles';

function readViewportInfo(): { width: number; isCoarse: boolean } {
  if (typeof window === 'undefined') {
    return { width: 1440, isCoarse: false };
  }
  const width = window.innerWidth || 1440;
  const isCoarse =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return { width, isCoarse };
}

export function useUiProfile(): ResolvedUiProfile {
  const uiProfileMode = useStoriaStore((s) => s.appSettings.uiProfile ?? 'auto');
  const [viewport, setViewport] = React.useState(readViewportInfo);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setViewport(readViewportInfo());
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return React.useMemo(
    () => resolveUiProfile(uiProfileMode, viewport.width, viewport.isCoarse),
    [uiProfileMode, viewport.width, viewport.isCoarse]
  );
}

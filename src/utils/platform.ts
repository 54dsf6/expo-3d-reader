import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * Returns true when running inside a packaged native Capacitor shell (Android / iOS).
 */
export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Reactive viewport hook that activates single-handed mobile UI below `breakpoint` (default 700px),
 * while leaving desktop browser layouts (>= 700px) completely untouched.
 */
export function useIsMobileViewport(breakpoint = 700): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(`(max-width: ${breakpoint - 1}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [breakpoint]);

  return isMobile;
}

/**
 * Synchronizes the native Android system status bar background & icon contrast
 * with the active bookshelf grade or reader paper theme. No-ops on desktop web.
 */
export async function syncNativeStatusBar(
  mode: 'dark' | 'light',
  backgroundColorHex: string
): Promise<void> {
  if (!isCapacitorNative()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({ color: backgroundColorHex });
    //Capacitor Style.Dark = light icons for dark backgrounds; Style.Light = dark icons for light backgrounds
    await StatusBar.setStyle({ style: mode === 'dark' ? Style.Dark : Style.Light });
  } catch {
    // Ignore on unsupported webviews
  }
}

/**
 * Intercepts Android hardware / edge-swipe Back navigation inside Capacitor.
 * Return `true` from `onBack` if an in-app layer (drawer, sheet, modal, or reader view)
 * handled the back gesture; return `false` at root bookshelf to minimize the app.
 */
export function useAndroidBackHandler(onBack: () => boolean): void {
  useEffect(() => {
    if (!isCapacitorNative()) return;
    let listenerHandle: { remove: () => Promise<void> } | null = null;
    let cancelled = false;

    void CapacitorApp.addListener('backButton', () => {
      const handled = onBack();
      if (!handled) {
        void CapacitorApp.minimizeApp();
      }
    }).then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        listenerHandle = handle;
      }
    });

    return () => {
      cancelled = true;
      if (listenerHandle) {
        void listenerHandle.remove();
      }
    };
  }, [onBack]);
}

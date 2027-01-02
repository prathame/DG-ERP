import { useEffect, useRef, useState } from 'react';
import { isNativeCapacitorShell } from '../../platforms/mobileMode';
import { nativeTabs, type NativeTabItem } from '../../platforms/nativeTabs';

export function NativeMobileTabBar({
  items,
  selectedId,
  onSelect,
  enabled,
}: {
  items: NativeTabItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  enabled: boolean;
}) {
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const [compactLayout, setCompactLayout] = useState(() => typeof window === 'undefined' || window.innerWidth < 1024);

  useEffect(() => {
    const updateLayout = () => setCompactLayout(window.innerWidth < 1024);
    window.addEventListener('resize', updateLayout);
    return () => window.removeEventListener('resize', updateLayout);
  }, []);

  const itemsJson = JSON.stringify(items);
  const nativeEnabled = enabled && compactLayout && isNativeCapacitorShell();

  useEffect(() => {
    const nativeItems = JSON.parse(itemsJson) as NativeTabItem[];
    if (!nativeEnabled || nativeItems.length === 0) {
      if (isNativeCapacitorShell()) void nativeTabs.setVisible({ visible: false }).catch(() => {});
      return;
    }

    let active = true;
    let listener: Awaited<ReturnType<typeof nativeTabs.addListener>> | undefined;

    // Native views sit above the WebView: CSS z-index cannot cover this bar.
    // Observe all dialog owners, including older forms that do not use AppModal.
    let lastVisible: boolean | undefined;
    const updateVisibility = () => {
      if (!active) return;
      const dialogOpen = [
        ...document.querySelectorAll<HTMLElement>('[role="dialog"], [aria-modal="true"], dialog[open]'),
      ].some(dialog => dialog.getClientRects().length > 0 && getComputedStyle(dialog).visibility !== 'hidden');
      const viewport = window.visualViewport;
      const keyboardOpen = !!viewport && window.innerHeight - viewport.height > 120;
      const visible = !dialogOpen && !keyboardOpen;
      if (lastVisible === visible) return;
      lastVisible = visible;
      void nativeTabs.setVisible({ visible }).catch(() => {
        lastVisible = undefined;
      });
    };
    let observer: MutationObserver | undefined;
    let frame = 0;
    const scheduleVisibility = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        updateVisibility();
      });
    };

    void (async () => {
      try {
        listener = await nativeTabs.addListener('tabSelected', event => onSelectRef.current(event.id));
        if (!active) {
          await listener.remove();
          return;
        }
        await nativeTabs.setItems({ items: nativeItems, selectedId: selectedIdRef.current });
        if (!active) return;
        observer = new MutationObserver(scheduleVisibility);
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'style', 'hidden', 'open', 'role', 'aria-modal'],
        });
        window.visualViewport?.addEventListener('resize', scheduleVisibility);
        updateVisibility();
        if (active) document.documentElement.classList.add('has-native-tabs');
      } catch {
        // The plugin is intentionally native-only; the web and PWA shells keep their own navigation.
      }
    })();

    return () => {
      active = false;
      observer?.disconnect();
      window.visualViewport?.removeEventListener('resize', scheduleVisibility);
      cancelAnimationFrame(frame);
      document.documentElement.classList.remove('has-native-tabs');
      void listener?.remove();
      void nativeTabs.setVisible({ visible: false }).catch(() => {});
    };
  }, [nativeEnabled, itemsJson]);

  useEffect(() => {
    if (nativeEnabled) void nativeTabs.setSelectedTab({ id: selectedId }).catch(() => {});
  }, [nativeEnabled, selectedId]);

  const darkMode = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  useEffect(() => {
    if (nativeEnabled) {
      void nativeTabs.setAppearance({ darkMode, tintColor: '#F27D26' }).catch(() => {});
    }
  }, [nativeEnabled, darkMode]);

  return null;
}

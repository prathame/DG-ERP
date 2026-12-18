import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type NativeTabItem = {
  id: string;
  label: string;
  /** SF Symbol name on iOS and a shared semantic name on Android. */
  icon: string;
};

type NativeTabsPlugin = {
  setItems(options: { items: NativeTabItem[]; selectedId: string }): Promise<void>;
  setSelectedTab(options: { id: string }): Promise<void>;
  setAppearance(options: { darkMode: boolean; tintColor: string }): Promise<void>;
  setVisible(options: { visible: boolean }): Promise<void>;
  addListener(
    eventName: 'tabSelected',
    listener: (event: { id: string }) => void,
  ): Promise<PluginListenerHandle>;
};

export const nativeTabs = registerPlugin<NativeTabsPlugin>('DhandhoNativeTabs');

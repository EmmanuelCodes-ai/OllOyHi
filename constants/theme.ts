/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#000000';
const tintColorDark = '#46A0E1';

export const Colors = {
  light: {
    primary: '#46A0E1',
    text: '#111827',
    textMuted: '#6b7280',
    background: '#f8fafc',
    surface: '#ffffff',
    border: '#e5e7eb',
    input: '#f3f4f6',
    tint: tintColorLight,
    icon: '#111827',
    tabIconDefault: '#9ca3af',
    tabIconSelected: tintColorLight,
    success: '#10b981',
    error: '#ef4444',
  },
  dark: {
    primary: '#46A0E1',
    text: '#f8fafc',
    textMuted: '#9ca3af',
    background: '#0f172a',
    surface: '#1e293b',
    border: '#334155',
    input: '#1e293b',
    tint: '#46A0E1',
    icon: '#f8fafc',
    tabIconDefault: '#64748b',
    tabIconSelected: '#46A0E1',
    success: '#10b981',
    error: '#f87171',
  },
};


export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

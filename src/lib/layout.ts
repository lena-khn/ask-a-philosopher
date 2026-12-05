// Screen layout helpers shared by every screen.
//
// Status bar: content starts a comfortable distance below the time and battery icons. Some phones
// (and the web on a phone) report no top inset, so a minimum is used there.
//
// Tablets and computers: the app is laid out as one centred column, at most MAX_CONTENT wide
// (see the root layout), so screens read like a phone app instead of stretching across an iPad.
import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const MAX_CONTENT = 760;

/** Safe-area insets, with extra room under the status bar. Use instead of useSafeAreaInsets in screens. */
export function useScreenInsets() {
  const insets = useSafeAreaInsets();
  return { ...insets, top: Math.max(insets.top, Platform.OS === 'web' ? 6 : 24) + 10 };
}

/** Width of the app column: the window width on phones, MAX_CONTENT on tablets and computers. */
export function useContentWidth() {
  const { width, height } = useWindowDimensions();
  return { width: Math.min(width, MAX_CONTENT), height, windowWidth: width };
}

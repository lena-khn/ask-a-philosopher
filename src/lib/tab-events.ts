// Tapping the tab you're already on (e.g. Home again) — screens listen to scroll to the top and refresh.
type Listener = () => void;
const listeners: Record<string, Set<Listener>> = {};

export function emitTabRepress(tab: string) {
  listeners[tab]?.forEach((l) => l());
}

export function onTabRepress(tab: string, l: Listener) {
  (listeners[tab] ??= new Set()).add(l);
  return () => {
    listeners[tab]?.delete(l);
  };
}

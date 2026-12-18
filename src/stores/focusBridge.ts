import type { TabContextType } from '@/stores/tabs';

export type PrincipalFocusZone = 'sidebar' | 'table';

export type SidebarFocusHandlers = {
  focusTree: () => void;
  focusSearch: () => void;
  isSidebarFocused: () => boolean;
};

export type TabFocusHandlers = {
  focusContent: () => boolean;
  isContentFocused?: () => boolean;
  focusWhere?: () => void;
  fillWhereFromCell?: () => void;
  clearWhere?: () => void;
  clearSort?: () => void;
  cycleSort?: () => void;
  openColumnProfile?: () => void;
  copyFieldName?: () => void;
  openColumnMenu?: () => void;
  openJumpToColumn?: () => void;
  prevPage?: () => void;
  nextPage?: () => void;
  toggleValueViewer?: () => void;
  moveRows?: (delta: number) => void;
  getSourcePath?: () => string | null;
};

let sidebarHandlers: SidebarFocusHandlers | null = null;
const tabHandlers = new Map<string, TabFocusHandlers>();
let lastPrincipalZone: PrincipalFocusZone = 'table';

export function setLastPrincipalZone(zone: PrincipalFocusZone) {
  lastPrincipalZone = zone;
}

export function getLastPrincipalZone(): PrincipalFocusZone {
  return lastPrincipalZone;
}

export function restorePrincipalFocus(
  currentTabId?: string | null,
  preferredZone?: PrincipalFocusZone,
): boolean {
  const zone = preferredZone ?? lastPrincipalZone;
  if (zone === 'sidebar') {
    if (sidebarHandlers) {
      sidebarHandlers.focusTree();
      return true;
    }
  }
  const tab = getTabFocus(currentTabId);
  if (tab?.focusContent()) {
    return true;
  }
  if (sidebarHandlers) {
    sidebarHandlers.focusTree();
    return true;
  }
  return false;
}

export function registerSidebarFocus(handlers: SidebarFocusHandlers): () => void {
  sidebarHandlers = handlers;
  return () => {
    if (sidebarHandlers === handlers) {
      sidebarHandlers = null;
    }
  };
}

export function getSidebarFocus(): SidebarFocusHandlers | null {
  return sidebarHandlers;
}

export function registerTabFocus(
  tabId: string,
  handlers: TabFocusHandlers,
): () => void {
  tabHandlers.set(tabId, handlers);
  return () => {
    if (tabHandlers.get(tabId) === handlers) {
      tabHandlers.delete(tabId);
    }
  };
}

export function getTabFocus(tabId?: string | null): TabFocusHandlers | null {
  if (!tabId) return null;
  return tabHandlers.get(tabId) ?? null;
}

export function extractFileName(fullPath: string): string {
  const normalized = fullPath.replace(/\\+/g, '/').replace(/\/+$/, '');
  const idx = normalized.lastIndexOf('/');
  return idx >= 0 ? normalized.slice(idx + 1) : normalized;
}

export function resolveTabSourcePath(tab?: TabContextType | null): string | null {
  if (!tab) return null;
  if ('path' in tab && typeof tab.path === 'string' && tab.path.trim()) {
    return tab.path;
  }
  if ('tableId' in tab && typeof tab.tableId === 'string' && tab.tableId.trim()) {
    return tab.tableId;
  }
  if ('schema' in tab && typeof tab.schema === 'string' && tab.schema.trim()) {
    return tab.schema;
  }
  return tab.displayName || null;
}

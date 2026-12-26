import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';

/** Logical scopes — only one “tree target” at a time; dialogs pause destructive keys. */
export type HotkeyScope = 'global' | 'editor' | 'tree' | 'table' | 'dialog';

export type HotkeyCategory =
  | 'general'
  | 'editor'
  | 'tabs'
  | 'tree'
  | 'table';

export type HotkeyId =
  | 'sidebar.toggle'
  | 'sidebar.focusSearch'
  | 'focus.content'
  | 'focus.sidebar'
  | 'openAnything'
  | 'hotkeys.help'
  | 'copy.path'
  | 'copy.filename'
  | 'editor.run'
  | 'editor.runNewTab'
  | 'editor.format'
  | 'editor.formatSelection'
  | 'editor.save'
  | 'tab.close'
  | 'tab.reopen'
  | 'tab.next'
  | 'tab.prev'
  | 'connection.rename'
  | 'connection.properties'
  | 'connection.editor'
  | 'connection.create'
  | 'tree.refresh'
  | 'tree.delete'
  | 'table.copy'
  | 'table.jumpToColumn'
  | 'table.focusWhere'
  | 'table.fillWhereFromCell'
  | 'table.clearWhere'
  | 'table.sortColumn'
  | 'table.clearSort'
  | 'table.columnProfile'
  | 'table.copyFieldName'
  | 'table.columnMenu'
  | 'table.prevPage'
  | 'table.nextPage'
  | 'table.toggleValueViewer'
  | 'table.pageUp'
  | 'table.pageDown';

export type HotkeyDef = {
  id: HotkeyId;
  /** TanStack hotkey string, e.g. `Mod+Enter`, `Shift+Alt+F`. */
  hotkey: string;
  label: MessageDescriptor;
  category: HotkeyCategory;
  scope: HotkeyScope;
  /**
   * When true, this entry is for documentation / menu labels only.
   * Actual binding is handled by Monaco / VTable (avoid double-fire).
   */
  displayOnly?: boolean;
};

export const HOTKEYS: Record<HotkeyId, HotkeyDef> = {
  'sidebar.toggle': {
    id: 'sidebar.toggle',
    hotkey: 'Mod+B',
    label: msg`Toggle sidebar`,
    category: 'general',
    scope: 'global',
  },
  'sidebar.focusSearch': {
    id: 'sidebar.focusSearch',
    hotkey: 'Mod+Shift+F',
    label: msg`Focus sidebar search`,
    category: 'tree',
    scope: 'global',
  },
  'focus.content': {
    id: 'focus.content',
    hotkey: 'F6',
    label: msg`Focus table / editor`,
    category: 'general',
    scope: 'global',
  },
  'focus.sidebar': {
    id: 'focus.sidebar',
    hotkey: 'F7',
    label: msg`Focus left panel`,
    category: 'general',
    scope: 'global',
  },
  'openAnything': {
    id: 'openAnything',
    hotkey: 'Mod+P',
    label: msg`Open anything`,
    category: 'general',
    scope: 'global',
  },
  'hotkeys.help': {
    id: 'hotkeys.help',
    hotkey: 'Mod+/',
    label: msg`Keyboard shortcuts`,
    category: 'general',
    scope: 'global',
  },
  'copy.path': {
    id: 'copy.path',
    hotkey: 'Mod+Shift+C',
    label: msg`Copy path`,
    category: 'general',
    scope: 'global',
  },
  'copy.filename': {
    id: 'copy.filename',
    hotkey: 'Mod+Alt+C',
    label: msg`Copy filename`,
    category: 'general',
    scope: 'global',
  },
  'editor.run': {
    id: 'editor.run',
    hotkey: 'Mod+Enter',
    label: msg`Run SQL`,
    category: 'editor',
    scope: 'editor',
    displayOnly: true,
  },
  'editor.runNewTab': {
    id: 'editor.runNewTab',
    hotkey: 'Mod+Shift+Enter',
    label: msg`Run SQL in new tab`,
    category: 'editor',
    scope: 'editor',
  },
  'editor.format': {
    id: 'editor.format',
    hotkey: 'Shift+Alt+F',
    label: msg`Format document`,
    category: 'editor',
    scope: 'editor',
    displayOnly: true,
  },
  'editor.formatSelection': {
    id: 'editor.formatSelection',
    hotkey: 'Mod+K Mod+F',
    label: msg`Format selection`,
    category: 'editor',
    scope: 'editor',
    displayOnly: true,
  },
  'editor.save': {
    id: 'editor.save',
    hotkey: 'Mod+S',
    label: msg`Save SQL file`,
    category: 'editor',
    scope: 'editor',
  },
  'tab.close': {
    id: 'tab.close',
    hotkey: 'Mod+W',
    label: msg`Close tab`,
    category: 'tabs',
    scope: 'global',
  },
  'tab.reopen': {
    id: 'tab.reopen',
    hotkey: 'Alt+3',
    label: msg`Reopen closed tab`,
    category: 'tabs',
    scope: 'global',
  },
  'tab.next': {
    id: 'tab.next',
    hotkey: 'Control+PageDown',
    label: msg`Next tab`,
    category: 'tabs',
    scope: 'global',
  },
  'tab.prev': {
    id: 'tab.prev',
    hotkey: 'Control+PageUp',
    label: msg`Previous tab`,
    category: 'tabs',
    scope: 'global',
  },
  'connection.rename': {
    id: 'connection.rename',
    hotkey: 'F2',
    label: msg`Rename connection`,
    category: 'tree',
    scope: 'tree',
  },
  'connection.properties': {
    id: 'connection.properties',
    hotkey: 'F3',
    label: msg`Connection properties`,
    category: 'tree',
    scope: 'tree',
  },
  'connection.editor': {
    id: 'connection.editor',
    hotkey: 'F4',
    label: msg`Open SQL editor`,
    category: 'tree',
    scope: 'tree',
  },
  'connection.create': {
    id: 'connection.create',
    hotkey: 'Mod+Shift+N',
    label: msg`Add data folder`,
    category: 'tree',
    scope: 'global',
  },
  'tree.refresh': {
    id: 'tree.refresh',
    hotkey: 'F5',
    label: msg`Refresh`,
    category: 'tree',
    scope: 'tree',
  },
  'tree.delete': {
    id: 'tree.delete',
    hotkey: 'Delete',
    label: msg`Delete connection`,
    category: 'tree',
    scope: 'tree',
  },
  'table.copy': {
    id: 'table.copy',
    hotkey: 'Mod+C',
    label: msg`Copy selection`,
    category: 'table',
    scope: 'table',
    displayOnly: true,
  },
  'table.jumpToColumn': {
    id: 'table.jumpToColumn',
    hotkey: 'Mod+G',
    label: msg`Jump to column`,
    category: 'table',
    scope: 'table',
  },
  'table.focusWhere': {
    id: 'table.focusWhere',
    hotkey: 'Mod+L',
    label: msg`Focus WHERE bar`,
    category: 'table',
    scope: 'table',
  },
  'table.fillWhereFromCell': {
    id: 'table.fillWhereFromCell',
    hotkey: 'Alt+F',
    label: msg`Filter WHERE by selected cell`,
    category: 'table',
    scope: 'table',
  },
  'table.clearWhere': {
    id: 'table.clearWhere',
    hotkey: 'Alt+Shift+F',
    label: msg`Clear WHERE filter`,
    category: 'table',
    scope: 'table',
  },
  'table.sortColumn': {
    id: 'table.sortColumn',
    hotkey: 'Alt+O',
    label: msg`Sort by selected column`,
    category: 'table',
    scope: 'table',
  },
  'table.clearSort': {
    id: 'table.clearSort',
    hotkey: 'Alt+Shift+O',
    label: msg`Clear sort`,
    category: 'table',
    scope: 'table',
  },
  'table.columnProfile': {
    id: 'table.columnProfile',
    hotkey: 'Alt+P',
    label: msg`Column profile for selected column`,
    category: 'table',
    scope: 'table',
  },
  'table.copyFieldName': {
    id: 'table.copyFieldName',
    hotkey: 'Alt+C',
    label: msg`Copy column header name`,
    category: 'table',
    scope: 'table',
  },
  'table.columnMenu': {
    id: 'table.columnMenu',
    hotkey: 'ContextMenu',
    label: msg`Open column menu`,
    category: 'table',
    scope: 'table',
  },
  'table.prevPage': {
    id: 'table.prevPage',
    hotkey: 'Alt+ArrowLeft',
    label: msg`Previous page`,
    category: 'table',
    scope: 'table',
  },
  'table.nextPage': {
    id: 'table.nextPage',
    hotkey: 'Alt+ArrowRight',
    label: msg`Next page`,
    category: 'table',
    scope: 'table',
  },
  'table.toggleValueViewer': {
    id: 'table.toggleValueViewer',
    hotkey: 'Alt+V',
    label: msg`Toggle value viewer`,
    category: 'table',
    scope: 'table',
  },
  'table.pageUp': {
    id: 'table.pageUp',
    hotkey: 'PageUp',
    label: msg`Move 30 rows up`,
    category: 'table',
    scope: 'table',
  },
  'table.pageDown': {
    id: 'table.pageDown',
    hotkey: 'PageDown',
    label: msg`Move 30 rows down`,
    category: 'table',
    scope: 'table',
  },
};

export const HOTKEY_LIST: HotkeyDef[] = Object.values(HOTKEYS);

export const HOTKEY_CATEGORY_LABELS: Record<
  HotkeyCategory,
  MessageDescriptor
> = {
  general: msg`General`,
  editor: msg`Editor`,
  tabs: msg`Tabs`,
  tree: msg`Database tree`,
  table: msg`Table`,
};

/** Detect duplicate combos within the same scope (for tests / boot assert). */
export function findHotkeyConflicts(
  defs: HotkeyDef[] = HOTKEY_LIST,
): Array<{ hotkey: string; scope: HotkeyScope; ids: HotkeyId[] }> {
  const map = new Map<string, HotkeyId[]>();
  for (const d of defs) {
    const key = `${d.scope}::${d.hotkey.toLowerCase()}`;
    const list = map.get(key) ?? [];
    list.push(d.id);
    map.set(key, list);
  }
  const conflicts: Array<{
    hotkey: string;
    scope: HotkeyScope;
    ids: HotkeyId[];
  }> = [];
  for (const [key, ids] of map) {
    if (ids.length > 1) {
      const [scope, hotkey] = key.split('::') as [HotkeyScope, string];
      conflicts.push({ scope, hotkey, ids });
    }
  }
  return conflicts;
}

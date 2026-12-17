import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
    clear: () => {
      storage.clear();
    },
  },
  configurable: true,
});

vi.mock('@/stores/tauriStore', () => ({
  tabsFileStorage: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
  tauriFileStorage: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
  createTauriFileStorage: () => ({
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  }),
}));

import { findHotkeyConflicts, HOTKEYS } from '@/hotkeys/registry';
import { formatHotkey } from '@/hotkeys/format';
import {
  extractFileName,
  resolveTabSourcePath,
} from '@/stores/focusBridge';
import { createDefaultLayout } from '@/stores/tabLayout';
import { useTabsStore, type TableContextType } from '@/stores/tabs';
import type { TreeNode } from '@/types';
import { filterTree } from '@/utils';

describe('new keyboard shortcuts & registry', () => {
  it('has zero conflicts across all default hotkey bindings', () => {
    expect(findHotkeyConflicts()).toEqual([]);
  });

  it('registers all requested table, tab, focus, and copy shortcuts', () => {
    expect(HOTKEYS['tab.close'].hotkey).toBe('Mod+W');
    expect(HOTKEYS['tab.reopen'].hotkey).toBe('Alt+3');
    expect(HOTKEYS['tab.next'].hotkey).toBe('Control+PageDown');
    expect(HOTKEYS['tab.prev'].hotkey).toBe('Control+PageUp');
    expect(HOTKEYS['table.jumpToColumn'].hotkey).toBe('Mod+G');
    expect(HOTKEYS['table.columnMenu'].hotkey).toBe('ContextMenu');
    expect(HOTKEYS['table.pageUp'].hotkey).toBe('PageUp');
    expect(HOTKEYS['table.pageDown'].hotkey).toBe('PageDown');
  });

  it('formats PageUp, PageDown, and ContextMenu cleanly', () => {
    expect(formatHotkey('Control+PageDown', false)).toBe('Ctrl+PgDn');
    expect(formatHotkey('Control+PageUp', false)).toBe('Ctrl+PgUp');
    expect(formatHotkey('ContextMenu', false)).toBe('Menu');
  });
});

describe('tabsStore reopenClosed and activateRelative', () => {
  beforeEach(() => {
    const leaf = createDefaultLayout();
    useTabsStore.setState({
      ids: [],
      tabs: {},
      currentId: null,
      layout: leaf,
      focusedPaneId: leaf.id,
      closedTabs: [],
    });
  });

  const makeTab = (id: string, tableId: string): TableContextType => ({
    id,
    dbId: 'db1',
    tableId,
    displayName: `${id}.parquet`,
    type: 'file',
  });

  it('cycles next and previous tabs with wrap-around', () => {
    const store = useTabsStore.getState();
    store.update(makeTab('a', '/dir1/a.parquet'));
    store.update(makeTab('b', '/dir1/b.parquet'));
    store.update(makeTab('c', '/dir1/c.parquet'));

    expect(useTabsStore.getState().currentId).toBe('c');

    useTabsStore.getState().activateRelative(1);
    expect(useTabsStore.getState().currentId).toBe('a');

    useTabsStore.getState().activateRelative(-1);
    expect(useTabsStore.getState().currentId).toBe('c');

    useTabsStore.getState().activateRelative(-1);
    expect(useTabsStore.getState().currentId).toBe('b');
  });

  it('reopens the most recently closed tab', () => {
    const store = useTabsStore.getState();
    store.update(makeTab('a', '/dir1/a.parquet'));
    store.update(makeTab('b', '/dir2/b.parquet'));

    useTabsStore.getState().remove('b');
    expect(useTabsStore.getState().ids).toEqual(['a']);
    expect(useTabsStore.getState().currentId).toBe('a');

    useTabsStore.getState().reopenClosed();
    expect(useTabsStore.getState().ids).toEqual(['a', 'b']);
    expect(useTabsStore.getState().currentId).toBe('b');
  });
});

describe('filterTree case sensitivity', () => {
  const tree: TreeNode = {
    path: 'root',
    name: 'root',
    type: 'root',
    children: [
      { path: '/data/Sales_2026.parquet', name: 'Sales_2026.parquet', type: 'file' },
      { path: '/data/orders.csv', name: 'orders.csv', type: 'file' },
    ],
  };

  it('matches case-insensitively by default', () => {
    const filtered = filterTree(tree, 'sales');
    expect(filtered?.children?.map((c) => c.name)).toEqual(['Sales_2026.parquet']);
  });

  it('enforces case sensitivity when caseSensitive is true', () => {
    expect(filterTree(tree, 'sales', { caseSensitive: true })).toBeNull();
    const matched = filterTree(tree, 'Sales', { caseSensitive: true });
    expect(matched?.children?.map((c) => c.name)).toEqual(['Sales_2026.parquet']);
  });
});

describe('focusBridge path helpers', () => {
  it('extracts filenames from Windows and POSIX paths', () => {
    expect(extractFileName('C:\\data\\2026\\sales.parquet')).toBe('sales.parquet');
    expect(extractFileName('/var/data/orders.csv')).toBe('orders.csv');
    expect(extractFileName('plain_table')).toBe('plain_table');
  });

  it('resolves tab source path preferring path then tableId', () => {
    expect(
      resolveTabSourcePath({
        id: '1',
        dbId: ':memory:',
        tableId: 'C:\\data\\q1\\report.parquet',
        displayName: 'report.parquet',
        type: 'file',
      }),
    ).toBe('C:\\data\\q1\\report.parquet');
  });
});

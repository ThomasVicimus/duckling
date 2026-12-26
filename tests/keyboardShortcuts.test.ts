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

import { DateDay, DateMillisecond, TimestampMillisecond } from '@apache-arrow/ts';
import { formatCellValueForSql } from '@/components/tables/format';
import { buildCellPredicate } from '@/lib/sql/drillDown';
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
    expect(HOTKEYS['table.clearWhere'].hotkey).toBe('Alt+Shift+F');
    expect(HOTKEYS['table.clearSort'].hotkey).toBe('Alt+Shift+O');
    expect(HOTKEYS['connection.create'].hotkey).toBe('Mod+Shift+N');
    expect(HOTKEYS['focus.content'].hotkey).toBe('F6');
    expect(HOTKEYS['focus.sidebar'].hotkey).toBe('F7');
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

describe('formatCellValueForSql for Date and Timestamp columns', () => {
  it('formats Arrow DateDay epoch days as YYYY-MM-DD SQL string literal', () => {
    // 2026-01-15 is 20468 days since 1970-01-01
    const formatted = formatCellValueForSql(20468, new DateDay(), 'DATE');
    expect(formatted).toBe('2026-01-15');
    expect(buildCellPredicate('trade_date', formatted, 'duckdb')).toBe(
      `"trade_date" = '2026-01-15'`,
    );
  });

  it('formats Arrow DateMillisecond epoch ms as YYYY-MM-DD in UTC', () => {
    const ms = Date.UTC(2026, 0, 15, 0, 0, 0);
    const formatted = formatCellValueForSql(ms, new DateMillisecond(), 'DATE');
    expect(formatted).toBe('2026-01-15');
    expect(buildCellPredicate('trade_date', formatted, 'duckdb')).toBe(
      `"trade_date" = '2026-01-15'`,
    );
  });

  it('formats Arrow TimestampMillisecond as YYYY-MM-DD HH:mm:ss', () => {
    const ms = Date.UTC(2026, 0, 15, 9, 30, 0);
    const formatted = formatCellValueForSql(
      ms,
      new TimestampMillisecond(),
      'TIMESTAMP',
    );
    expect(formatted).toBe('2026-01-15 09:30:00');
  });

  it('formats numeric string Date32 values and prefers formatted displayValue', () => {
    expect(formatCellValueForSql('20468', undefined, 'Date32')).toBe('2026-01-15');
    expect(
      formatCellValueForSql(20468, undefined, 'Date32', '2026-01-15'),
    ).toBe('2026-01-15');
  });

  it('preserves null and numeric values for non-date columns', () => {
    expect(formatCellValueForSql(null, new DateDay(), 'DATE')).toBeNull();
    expect(formatCellValueForSql(42, undefined, 'INTEGER')).toBe(42);
  });
});

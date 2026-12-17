import { useLingui } from '@lingui/react/macro';
import { HotkeysProvider } from '@tanstack/react-hotkeys';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { useAtomValue, useSetAtom } from 'jotai';
import { useCallback, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { OpenAnythingDialog } from '@/components/custom/OpenAnythingDialog';
import { createScratchEditor } from '@/lib/scratchSql';
import { openAnythingOpenAtom } from '@/stores/openAnything';
import { activePanelsAtom } from '@/pages/sidebar/aside';
import { docsAtom } from '@/stores/app';
import {
  getStoredDB,
  useDBListStore,
  useSelectedNodeStore,
  type NodeContextType,
} from '@/stores/dbList';
import {
  extractFileName,
  getSidebarFocus,
  getTabFocus,
  resolveTabSourcePath,
} from '@/stores/focusBridge';
import {
  getSidebarLayout,
  resolvePanelSide,
} from '@/stores/setting';
import { useTabsStore } from '@/stores/tabs';

import { HotkeysHelpDialog } from './HotkeysHelpDialog';
import { useAppHotkey } from './useAppHotkey';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  if (target.closest('.monaco-editor')) return true;
  return false;
}

function isConnectionRoot(node: NodeContextType | null): boolean {
  if (!node?.dbId) return false;
  if (!node.tableId) return true;
  if (node.tableId === node.dbId) return true;
  if (node.type === 'root' || node.type === 'database') return true;
  return false;
}

function hasOpenOverlay(): boolean {
  return Boolean(
    document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]'),
  );
}

/**
 * Global + tree-scoped + table-scoped hotkey bindings.
 * Editor run/format stay in Monaco (displayOnly in registry).
 */
function HotkeysBindings({ children }: { children: ReactNode }) {
  const { t } = useLingui();
  const [helpOpen, setHelpOpen] = useState(false);
  const openAnythingOpen = useAtomValue(openAnythingOpenAtom);
  const setOpenAnythingOpen = useSetAtom(openAnythingOpenAtom);
  const setActivePanels = useSetAtom(activePanelsAtom);
  const setDocs = useSetAtom(docsAtom);
  const selectedNode = useSelectedNodeStore((s) => s.selectedNode);
  const updateDB = useDBListStore((s) => s.updateByConfig);
  const updateTab = useTabsStore((s) => s.update);
  const removeTab = useTabsStore((s) => s.remove);
  const reopenClosed = useTabsStore((s) => s.reopenClosed);
  const activateRelative = useTabsStore((s) => s.activateRelative);
  const currentId = useTabsStore((s) => s.currentId);
  const tabs = useTabsStore((s) => s.tabs);

  const treeEnabled = !!selectedNode && !helpOpen && !openAnythingOpen;
  const tableEnabled = !!currentId && !helpOpen && !openAnythingOpen;

  const ensureDatabaseSidebarOpen = useCallback(
    (afterOpen: () => void) => {
      const layout = getSidebarLayout();
      const side = resolvePanelSide(
        layout.panelSides,
        'database',
        layout.side,
      );
      setActivePanels((prev) =>
        prev[side] === 'database' ? prev : { ...prev, [side]: 'database' },
      );
      requestAnimationFrame(() => {
        requestAnimationFrame(afterOpen);
      });
    },
    [setActivePanels],
  );

  useAppHotkey('sidebar.toggle', () => {
    setActivePanels((prev) => {
      const layout = getSidebarLayout();
      const side = resolvePanelSide(
        layout.panelSides,
        'database',
        layout.side,
      );
      return {
        ...prev,
        [side]: prev[side] === 'database' ? null : 'database',
      };
    });
  });

  useAppHotkey('sidebar.focusSearch', () => {
    ensureDatabaseSidebarOpen(() => {
      getSidebarFocus()?.focusSearch();
    });
  });

  useAppHotkey('focus.toggleSidebarContent', () => {
    const sidebar = getSidebarFocus();
    if (sidebar?.isSidebarFocused()) {
      const handled = getTabFocus(currentId)?.focusContent();
      if (!handled) {
        const editorEl = document.querySelector<HTMLElement>(
          '.monaco-editor textarea',
        );
        editorEl?.focus();
      }
    } else {
      ensureDatabaseSidebarOpen(() => {
        getSidebarFocus()?.focusTree();
      });
    }
  });

  useAppHotkey('hotkeys.help', () => {
    setHelpOpen((o) => !o);
  });

  useAppHotkey('openAnything', () => {
    setOpenAnythingOpen((o) => !o);
  });

  const resolveContextPath = useCallback((): string | null => {
    if (getSidebarFocus()?.isSidebarFocused() && selectedNode) {
      const nodePath =
        (selectedNode as { path?: string }).path || selectedNode.tableId;
      if (nodePath) return nodePath;
    }
    const tabHandlerPath = getTabFocus(currentId)?.getSourcePath?.();
    if (tabHandlerPath) return tabHandlerPath;
    const activeTab = currentId ? tabs[currentId] : undefined;
    return resolveTabSourcePath(activeTab);
  }, [currentId, selectedNode, tabs]);

  useAppHotkey('copy.path', () => {
    const path = resolveContextPath();
    if (!path) return;
    void writeText(path).then(() => {
      toast.success(t`Copied path`);
    });
  });

  useAppHotkey('copy.filename', () => {
    const path = resolveContextPath();
    if (!path) return;
    const filename = extractFileName(path);
    void writeText(filename).then(() => {
      toast.success(t`Copied: ${filename}`);
    });
  });

  useAppHotkey(
    'tab.close',
    () => {
      if (!currentId) return;
      const tab = tabs[currentId];
      removeTab(currentId, tab?.type === 'editor');
    },
    { enabled: !!currentId },
  );

  useAppHotkey('tab.reopen', () => {
    reopenClosed();
  });

  useAppHotkey(
    'tab.next',
    () => {
      activateRelative(1);
    },
    { enabled: !!currentId },
  );

  useAppHotkey(
    'tab.prev',
    () => {
      activateRelative(-1);
    },
    { enabled: !!currentId },
  );

  const withTableGuard = useCallback(
    (fn: () => void) => (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      if (getSidebarFocus()?.isSidebarFocused()) return;
      if (hasOpenOverlay()) return;
      if (!getTabFocus(currentId)) return;
      event.preventDefault();
      fn();
    },
    [currentId],
  );

  useAppHotkey(
    'table.jumpToColumn',
    () => {
      getTabFocus(currentId)?.openJumpToColumn?.();
    },
    { enabled: tableEnabled },
  );

  useAppHotkey(
    'table.focusWhere',
    () => {
      getTabFocus(currentId)?.focusWhere?.();
    },
    { enabled: tableEnabled },
  );

  useAppHotkey(
    'table.fillWhereFromCell',
    withTableGuard(() => {
      getTabFocus(currentId)?.fillWhereFromCell?.();
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.sortColumn',
    withTableGuard(() => {
      getTabFocus(currentId)?.cycleSort?.();
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.columnProfile',
    withTableGuard(() => {
      getTabFocus(currentId)?.openColumnProfile?.();
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.copyFieldName',
    withTableGuard(() => {
      getTabFocus(currentId)?.copyFieldName?.();
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.columnMenu',
    withTableGuard(() => {
      getTabFocus(currentId)?.openColumnMenu?.();
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.prevPage',
    withTableGuard(() => {
      getTabFocus(currentId)?.prevPage?.();
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.nextPage',
    withTableGuard(() => {
      getTabFocus(currentId)?.nextPage?.();
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.toggleValueViewer',
    withTableGuard(() => {
      getTabFocus(currentId)?.toggleValueViewer?.();
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.pageUp',
    withTableGuard(() => {
      getTabFocus(currentId)?.moveRows?.(-30);
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.pageDown',
    withTableGuard(() => {
      getTabFocus(currentId)?.moveRows?.(30);
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  const withTreeGuard = useCallback(
    (fn: () => void) => (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      if (!selectedNode) return;
      fn();
    },
    [selectedNode],
  );

  const emitTreeHotkey = useCallback(
    (action: string) => {
      window.dispatchEvent(
        new CustomEvent('duckling:tree-hotkey', {
          detail: { action, node: selectedNode },
        }),
      );
    },
    [selectedNode],
  );

  useAppHotkey(
    'connection.rename',
    withTreeGuard(() => {
      if (!isConnectionRoot(selectedNode)) return;
      emitTreeHotkey('rename');
    }),
    { enabled: treeEnabled },
  );

  useAppHotkey(
    'connection.properties',
    withTreeGuard(() => {
      emitTreeHotkey('properties');
    }),
    { enabled: treeEnabled },
  );

  useAppHotkey(
    'connection.editor',
    withTreeGuard(() => {
      if (!selectedNode?.dbId) return;
      const dbId = selectedNode.dbId;
      const db = getStoredDB(dbId);
      void createScratchEditor({
        dbId,
        displayName: db?.displayName ?? dbId,
      }).then(({ tab, content }) => {
        setDocs((prev) => ({ ...prev, [tab.id]: content }));
        updateTab(tab);
      });
    }),
    { enabled: treeEnabled },
  );

  useAppHotkey(
    'tree.refresh',
    withTreeGuard(() => {
      if (!selectedNode?.dbId) return;
      const latest = getStoredDB(selectedNode.dbId);
      if (!latest) return;
      void updateDB(
        selectedNode.dbId,
        latest.config ?? {
          path: latest.data?.path ?? '',
          dialect: latest.dialect ?? 'folder',
        },
      );
    }),
    { enabled: treeEnabled },
  );

  useAppHotkey(
    'tree.delete',
    withTreeGuard(() => {
      if (!isConnectionRoot(selectedNode)) return;
      emitTreeHotkey('delete');
    }),
    { enabled: treeEnabled },
  );

  return (
    <>
      {children}
      <HotkeysHelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      <OpenAnythingDialog />
    </>
  );
}

export function HotkeysRoot({ children }: { children: ReactNode }) {
  return (
    <HotkeysProvider
      defaultOptions={{
        hotkey: {
          preventDefault: true,
          ignoreInputs: false,
        },
      }}
    >
      <HotkeysBindings>{children}</HotkeysBindings>
    </HotkeysProvider>
  );
}

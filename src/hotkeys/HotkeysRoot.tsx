import { Trans, useLingui } from '@lingui/react/macro';
import { HotkeysProvider } from '@tanstack/react-hotkeys';
import { readText, writeText } from '@tauri-apps/plugin-clipboard-manager';
import * as tauriDialog from '@tauri-apps/plugin-dialog';
import { useAtomValue, useSetAtom } from 'jotai';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { getDB, isExistingDir } from '@/api';
import Dialog from '@/components/custom/Dialog';
import { OpenAnythingDialog } from '@/components/custom/OpenAnythingDialog';
import { Button } from '@/components/custom/ui/button';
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
  restorePrincipalFocus,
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

function stripSurroundingQuotes(raw: string): string {
  const s = raw.trim();
  if (
    s.length >= 2 &&
    ((s.startsWith('"') && s.endsWith('"')) ||
      (s.startsWith("'") && s.endsWith("'")))
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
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
  const [clipboardDirPrompt, setClipboardDirPrompt] = useState<string | null>(
    null,
  );
  const confirmAddDirRef = useRef<HTMLButtonElement>(null);
  const openAnythingOpen = useAtomValue(openAnythingOpenAtom);
  const setOpenAnythingOpen = useSetAtom(openAnythingOpenAtom);
  const setActivePanels = useSetAtom(activePanelsAtom);
  const setDocs = useSetAtom(docsAtom);
  const selectedNode = useSelectedNodeStore((s) => s.selectedNode);
  const appendDB = useDBListStore((s) => s.append);
  const updateDB = useDBListStore((s) => s.updateByConfig);
  const updateTab = useTabsStore((s) => s.update);
  const removeTab = useTabsStore((s) => s.remove);
  const reopenClosed = useTabsStore((s) => s.reopenClosed);
  const activateRelative = useTabsStore((s) => s.activateRelative);
  const currentId = useTabsStore((s) => s.currentId);
  const tabs = useTabsStore((s) => s.tabs);

  const treeEnabled =
    !!selectedNode && !helpOpen && !openAnythingOpen && !clipboardDirPrompt;
  const tableEnabled =
    !!currentId && !helpOpen && !openAnythingOpen && !clipboardDirPrompt;

  useEffect(() => {
    if (clipboardDirPrompt) {
      requestAnimationFrame(() => {
        confirmAddDirRef.current?.focus();
      });
    }
  }, [clipboardDirPrompt]);

  // Esc UX: return focus to principal navigation (sidebar tree or table grid)
  // when escaping from an input or closing any modal/dialog.
  useEffect(() => {
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const target = e.target;
      const overlayOpen = hasOpenOverlay();

      if (overlayOpen) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (!hasOpenOverlay()) {
              restorePrincipalFocus(currentId);
            }
          });
        });
        return;
      }

      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT') &&
        !target.closest('.monaco-editor')
      ) {
        e.preventDefault();
        target.blur();
        restorePrincipalFocus(currentId);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => {
      window.removeEventListener('keydown', onEscape);
    };
  }, [currentId]);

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

  const addFolderConnection = useCallback(
    async (folderPath: string) => {
      try {
        const data = await getDB({ path: folderPath, dialect: 'folder' });
        await appendDB(data);
        toast.success(t`Added data folder`);
        ensureDatabaseSidebarOpen(() => {
          getSidebarFocus()?.focusTree();
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : String(err));
      }
    },
    [appendDB, ensureDatabaseSidebarOpen, t],
  );

  const openAddFolderPicker = useCallback(async () => {
    const res = await tauriDialog.open({ directory: true });
    if (typeof res === 'string' && res) {
      await addFolderConnection(res);
    } else {
      restorePrincipalFocus(currentId);
    }
  }, [addFolderConnection, currentId]);

  useAppHotkey('connection.create', () => {
    void (async () => {
      try {
        const clip = await readText();
        const candidate = clip ? stripSurroundingQuotes(clip) : '';
        if (candidate && (await isExistingDir(candidate))) {
          setClipboardDirPrompt(candidate);
          return;
        }
      } catch {
        // Ignore clipboard errors and fall back to folder picker.
      }
      await openAddFolderPicker();
    })();
  });

  useAppHotkey(
    'table.fillWhereFromCell',
    withTableGuard(() => {
      getTabFocus(currentId)?.fillWhereFromCell?.();
    }),
    { enabled: tableEnabled, preventDefault: false },
  );

  useAppHotkey(
    'table.clearWhere',
    withTableGuard(() => {
      getTabFocus(currentId)?.clearWhere?.();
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
    'table.clearSort',
    withTableGuard(() => {
      getTabFocus(currentId)?.clearSort?.();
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
      <HotkeysHelpDialog
        open={helpOpen}
        onOpenChange={(next) => {
          setHelpOpen(next);
          if (!next) {
            requestAnimationFrame(() => restorePrincipalFocus(currentId));
          }
        }}
      />
      <OpenAnythingDialog />
      <Dialog
        open={clipboardDirPrompt !== null}
        onOpenChange={(next) => {
          if (!next) {
            setClipboardDirPrompt(null);
            requestAnimationFrame(() => restorePrincipalFocus(currentId));
          }
        }}
        title={<Trans>Add data folder</Trans>}
        className="min-w-[min(440px,92vw)]"
      >
        <div className="flex flex-col gap-4 py-1">
          <p className="text-sm text-muted-foreground">
            <Trans>Create a data folder connection from clipboard path?</Trans>
          </p>
          <div className="rounded border bg-muted/50 px-2.5 py-1.5 font-mono text-xs break-all">
            {clipboardDirPrompt}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setClipboardDirPrompt(null);
                void openAddFolderPicker();
              }}
            >
              <Trans>Choose another…</Trans>
            </Button>
            <Button
              ref={confirmAddDirRef}
              type="button"
              size="sm"
              onClick={() => {
                const dir = clipboardDirPrompt;
                setClipboardDirPrompt(null);
                if (dir) {
                  void addFolderConnection(dir);
                }
              }}
            >
              <Trans>Yes, add folder</Trans>
            </Button>
          </div>
        </div>
      </Dialog>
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

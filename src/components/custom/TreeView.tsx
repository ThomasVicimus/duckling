import {
  FeatureImplementation,
  ItemInstance,
  TreeInstance,
  expandAllFeature,
  hotkeysCoreFeature,
  searchFeature,
  selectionFeature,
  syncDataLoaderFeature,
} from '@headless-tree/core';
import { useTree } from '@headless-tree/react';
import { Virtualizer, useVirtualizer } from '@tanstack/react-virtual';
import { useLingui } from '@lingui/react/macro';
import { ChevronRight } from 'lucide-react';
import React, {
  PropsWithChildren,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';

import { DelayedTooltip } from '@/components/custom/tooltip';
import {
  nextFrame,
  resolveDbNodeTarget,
  revealNodeInTree,
} from '@/lib/revealInSidebar';
import { isBrowsablePathNode } from '@/lib/treeNode';
import { cn } from '@/lib/utils';
import { DB_TREE_ROOT, buildDatabaseTreeData } from '@/lib/dbTreeData';
import { ConnectionContextMenu } from '@/pages/sidebar/context-menu/ConnectionContextMenu';
import { SchemaContextMenu } from '@/pages/sidebar/context-menu/SchemaContextMenu';
import { TableContextMenu } from '@/pages/sidebar/context-menu/TableContextMenu';
import {
  DBType,
  NodeContextType,
  useDBListStore,
  useSelectedNodeStore,
} from '@/stores/dbList';
import { useRevealRequestStore } from '@/stores/reveal';
import { setLastPrincipalZone } from '@/stores/focusBridge';
import { TableContextType, useTabsStore } from '@/stores/tabs';
import { NodeElementType } from '@/types';
import { Node3Type, convertTreeToMap, filterTree } from '@/utils';

import { getTypeIcon } from './Icons';

const TREE_ROW_HEIGHT = 22.5;

declare module '@headless-tree/core' {
  export interface ItemInstance<T> {
    onDoubleClick?: () => void;
    onSelect?: () => void;
  }
}

export function ContextNode({
  children,
  data,
  isRoot,
}: PropsWithChildren<{ data: NodeElementType; isRoot: boolean }>) {
  // Subscribe to the actual connection object so password/config updates re-render menus.
  const db = useDBListStore((s) => s.dbList.find((item) => item.id === data?.dbId));
  if (!db) {
    return children;
  }

  const isDummy = data.type === 'path' && !isBrowsablePathNode(data, db.dialect);

  return isRoot ? (
    <ConnectionContextMenu db={db}>{children}</ConnectionContextMenu>
  ) : data.type == 'database' || data.type == 'schema' ? (
    <SchemaContextMenu db={db} node={data}>
      {children}
    </SchemaContextMenu>
  ) : !isDummy ? (
    <TableContextMenu db={db} node={data}>
      {children}
    </TableContextMenu>
  ) : (
    children
  );
}

interface NodeProps {
  tree: TreeInstance<Node3Type>;
  item: ItemInstance<Node3Type>;
  style: React.CSSProperties;
}
const Node = ({ tree, item, style }: NodeProps) => {
  try {
    item.getItemData();
  } catch (error) {
    console.warn('error:', item.getId(), item.getItemMeta());
    console.warn(error);
    return null;
  }
  const { onClick, ...props } = item.getProps();
  const rowAttrs: React.HTMLAttributes<any> = {
    role: 'treeitem',
    'aria-expanded': item.isExpanded(),
  };
  const node = item.getItemData();
  const { displayName, path, name, icon } = node?.data ?? {};
  const level = item.getItemMeta().level;

  const isRoot = level === 0;
  return (
    <div style={style} className="w-full h-6">
      <ContextNode data={node?.data} isRoot={isRoot}>
        <div
          key={item.getId()}
          ref={item.registerElement}
          data-tree-item-id={item.getId()}
          onDoubleClick={(e) => {
            onClick(e);
            props.onDoubleClick?.();
            props.onSelect?.();
          }}
          onClick={() => {
            item.setFocused();
            tree.setSelectedItems([item.getItemMeta().itemId]);
            setLastPrincipalZone('sidebar');
            props.onSelect?.();
          }}
          onFocus={() => {
            setLastPrincipalZone('sidebar');
            tree.setSelectedItems([item.getItemMeta().itemId]);
            props.onSelect?.();
          }}
          {...rowAttrs}
          {...props}
          tabIndex={0}
          style={{ paddingLeft: `${level * 16}px` }}
          className={cn(
            'group',
            'treeitem',
            'relative',
            'transition-colors',
            'flex items-center gap-1',
            'text-sm',
            'cursor-pointer',
            'select-none',
            'text-foreground',
            'outline-none',
            'hover:bg-accent',
            'focus:bg-selection',
            'focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring',
            'aria-selected:bg-selection',
            'aria-selected:hover:bg-selection',
            'h-6',
          )}
        >
          {item.isFolder() ? (
            <ChevronRight
              onClick={(e) => {
                onClick?.(e);
                item.onSelect?.();
              }}
              className={cn(
                'text-foreground-muted',
                'transition-transform duration-200',
                'size-4 shrink-0',
                'group-aria-expanded:rotate-90',
              )}
            />
          ) : (
            <div className="size-4 shrink-0"></div>
          )}
          <div
            className={cn(
              'relative flex shrink-0 items-center [&_svg]:size-4',
              isRoot && node?.data?.loading ? 'animate-spin duration-2000' : '',
            )}
          >
            {getTypeIcon(icon)}
          </div>
          <div className="min-w-0 flex-1">
            <DelayedTooltip content={path}>
              <div className="truncate font-mono">{displayName ?? name}</div>
            </DelayedTooltip>
          </div>
        </div>
      </ContextNode>
    </div>
  );
};

const Inner = forwardRef<
  Virtualizer<HTMLDivElement, Element>,
  {
    tree: TreeInstance<Node3Type>;
    onSelectNode: (item: ItemInstance<Node3Type>) => void;
    onDoubleClickNode: (item: ItemInstance<Node3Type>) => void;
  }
>(({ tree, onSelectNode, onDoubleClickNode }, ref) => {
  const parentRef = useRef<HTMLDivElement | null>(null);

  const virtualizer = useVirtualizer({
    count: tree.getItems().length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => TREE_ROW_HEIGHT,
    overscan: 50,
  });

  useImperativeHandle(ref, () => virtualizer);
  const totalSize = virtualizer.getTotalSize();

  const focusItemAt = (target: ItemInstance<Node3Type>, index: number) => {
    target.setFocused();
    tree.setSelectedItems([target.getId()]);
    onSelectNode(target);
    virtualizer.scrollToIndex(index, { align: 'auto' });
    const tryFocus = () => {
      const direct = target.getElement?.();
      if (direct instanceof HTMLElement) {
        direct.focus({ preventScroll: true });
        return true;
      }
      const escaped = CSS.escape(target.getId());
      const queried = parentRef.current?.querySelector<HTMLElement>(
        `[data-tree-item-id="${escaped}"]`,
      );
      if (queried) {
        queried.focus({ preventScroll: true });
        return true;
      }
      return false;
    };
    if (!tryFocus()) {
      requestAnimationFrame(() => {
        tryFocus();
      });
    }
  };

  const handleTreeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = tree.getItems();
    if (items.length === 0) return;

    const activeEl = document.activeElement as HTMLElement | null;
    const activeId = activeEl?.dataset?.treeItemId;
    let curIdx = activeId
      ? items.findIndex((it) => it.getId() === activeId)
      : -1;
    if (curIdx < 0) {
      const focused = tree.getFocusedItem?.();
      if (focused) {
        curIdx = items.findIndex((it) => it.getId() === focused.getId());
      }
    }
    if (curIdx < 0) curIdx = 0;
    const current = items[curIdx];

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      const nextIdx = Math.min(items.length - 1, curIdx + 1);
      focusItemAt(items[nextIdx], nextIdx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const prevIdx = Math.max(0, curIdx - 1);
      focusItemAt(items[prevIdx], prevIdx);
    } else if (e.key === 'Home') {
      e.preventDefault();
      e.stopPropagation();
      focusItemAt(items[0], 0);
    } else if (e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      focusItemAt(items[items.length - 1], items.length - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      if (current.isFolder()) {
        if (!current.isExpanded()) {
          current.expand();
        } else if (curIdx + 1 < items.length) {
          focusItemAt(items[curIdx + 1], curIdx + 1);
        }
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      if (current.isFolder() && current.isExpanded()) {
        current.collapse();
      } else {
        const parent = current.getParent?.();
        if (parent) {
          const pIdx = items.findIndex((it) => it.getId() === parent.getId());
          if (pIdx >= 0) {
            focusItemAt(items[pIdx], pIdx);
          }
        }
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (current.isFolder()) {
        if (current.isExpanded()) {
          current.collapse();
        } else {
          current.expand();
        }
      } else {
        onDoubleClickNode(current);
      }
    }
  };

  return (
    <div
      ref={parentRef}
      onKeyDown={handleTreeKeyDown}
      className="h-full overflow-auto overflow-x-hidden"
    >
      <div
        ref={tree.registerElement}
        className="tree w-full relative outline-none"
        style={{ height: `${totalSize}px` }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const item = tree.getItems()[virtualItem.index];
          const style = {
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            transform: `translateY(${virtualItem.start}px)`,
            // paddingLeft: `${item.getItemMeta().level * 16}px`,
          } as React.CSSProperties;

          return (
            <Node key={item.getId()} tree={tree} item={item} style={style} />
          );
        })}
      </div>
    </div>
  );
});

const ROOT = DB_TREE_ROOT;

interface TreeViewInnerProps {
  data: Record<string, Node3Type>;
  onSelectNode: (item: ItemInstance<Node3Type>) => void;
  onDoubleClickNode: (item: ItemInstance<Node3Type>) => void;
  onPrepareReveal?: () => void;
  revealActive?: boolean;
  ref?: React.Ref<unknown>;
}

export function TreeViewInner({
  data,
  onSelectNode,
  onDoubleClickNode,
  onPrepareReveal,
  revealActive = true,
  ref,
}: TreeViewInnerProps) {
  const { t } = useLingui();
  const revealRequest = useRevealRequestStore((s) => s.request);
  const consumeRequest = useRevealRequestStore((s) => s.consumeRequest);
  const virtualizer = useRef<Virtualizer<HTMLDivElement, Element> | null>(null);
  const treeInstanceRef = useRef<TreeInstance<Node3Type> | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const [state, setState] = useState({});

  const customClickBehavior: FeatureImplementation = {
    itemInstance: {
      getProps: ({ item, prev }) => ({
        ...prev?.(),
        onDoubleClick: (_e: MouseEvent) => {
          onDoubleClickNode(item);
          item.primaryAction();

          if (!item.isFolder()) {
            return;
          }

          if (item.isExpanded()) {
            item.collapse();
          } else {
            item.expand();
          }
        },
        onSelect: (_e: MouseEvent) => {
          onSelectNode(item);
        },
      }),
    },
  };

  const tree = useTree<Node3Type>({
    state,
    setState,
    rootItemId: ROOT,
    getItemName: (item) => item.getItemData()?.name,
    isItemFolder: (item) => !!item.getItemData()?.children,
    onPrimaryAction: (item) => {
      if (item.isFolder()) {
        if (item.isExpanded()) {
          item.collapse();
        } else {
          item.expand();
        }
        return;
      }
      onDoubleClickNode(item);
    },
    scrollToItem: (item) => {
      virtualizer.current?.scrollToIndex(item.getItemMeta().index, {
        align: 'center',
      });
    },
    dataLoader: {
      getItem: (id: string) => data[id],
      getChildren: (id: string) => data[id]?.children ?? [],
    },
    features: [
      syncDataLoaderFeature,
      selectionFeature,
      hotkeysCoreFeature,
      searchFeature,
      expandAllFeature,
      customClickBehavior,
    ],
  });
  treeInstanceRef.current = tree;

  useEffect(() => {
    tree.rebuildTree();
  }, [data]);

  useEffect(() => {
    if (!revealRequest || !revealActive) {
      return;
    }
    const { tab, nonce } = revealRequest;
    let cancelled = false;
    void (async () => {
      let stage: 'resolve' | 'expand' = 'resolve';
      try {
        onPrepareReveal?.();
        await nextFrame();
        await nextFrame();
        const dbList = useDBListStore.getState().dbList;
        const target = resolveDbNodeTarget(tab, dbList);
        const treeInstance = treeInstanceRef.current;
        let treeData = dataRef.current;
        for (let attempt = 0; attempt < 8 && target && !treeData[target.nodeId]; attempt++) {
          await nextFrame();
          treeData = dataRef.current;
        }
        if (!target || !treeInstance || !treeData[target.nodeId]) {
          throw new Error('not found');
        }
        if (cancelled) {
          return;
        }
        stage = 'expand';
        const item = await revealNodeInTree(
          treeInstance,
          target.nodeId,
          treeData,
          (index) => {
            virtualizer.current?.scrollToIndex(index, { align: 'center' });
          },
        );
        const nodeData = item.getItemData()?.data;
        if (nodeData) {
          useSelectedNodeStore
            .getState()
            .setSelectedNode(nodeData as unknown as NodeContextType);
        }
      } catch {
        if (!cancelled) {
          toast.warning(
            stage === 'resolve'
              ? t`Cannot find this tab in the database explorer`
              : t`Failed to reveal this tab in the database explorer`,
          );
        }
      } finally {
        if (!cancelled) {
          consumeRequest(nonce);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [consumeRequest, onPrepareReveal, revealActive, revealRequest, t]);

  useImperativeHandle(ref, () => tree);
  return (
    <div className="h-full min-h-0 overflow-hidden">
      <Inner
        tree={tree}
        ref={virtualizer}
        onSelectNode={onSelectNode}
        onDoubleClickNode={onDoubleClickNode}
      />
    </div>
  );
}

interface TreeViewProps {
  dbList: DBType[];
  search?: string;
  caseSensitive?: boolean;
  onPrepareReveal?: () => void;
  revealActive?: boolean;
  ref?: React.Ref<unknown>;
}

export function TreeView({
  dbList,
  search,
  caseSensitive = false,
  onPrepareReveal,
  revealActive = true,
  ref,
}: TreeViewProps) {
  const updateTab = useTabsStore((s) => s.update);
  const setSelectedNode = useSelectedNodeStore((s) => s.setSelectedNode);

  const treeData = useMemo(() => {
    const _treeData = buildDatabaseTreeData(dbList);

    return convertTreeToMap(
      filterTree(_treeData as NodeElementType, search, {
        caseSensitive,
      }) as NodeElementType,
    );
  }, [caseSensitive, dbList, search]);

  const handleSelectNode = (item: ItemInstance<Node3Type>) => {
    const itemData = item.getItemData()?.data;
    setSelectedNode(itemData as unknown as NodeContextType);
  };

  // BUG: 闭包存在问题，只能获取上一次的外部变量值
  const handleDoubleClickNode = (item: ItemInstance<Node3Type>) => {
    const node = item.getItemData()?.data;

    if (!node) {
      console.warn('doubleClick data is null!');
      return;
    }

    const { dbId, path } = node;

    const nodeContext = {
      dbId,
      tableId: path as string,
    };

    const noDataTypes = ['path', 'database', 'schema', 'root'];
    if (node && !noDataTypes.includes(node.type ?? '')) {
      const item: TableContextType = {
        ...nodeContext,
        id: node.id,
        dbId,
        displayName: node?.name as string,
        type: 'table',
      };

      console.log('update tab:', item);
      updateTab(item);
    } else {
      console.warn('doubleClick node is null!');
    }
  };
  return (
    <div className="h-full min-h-0 overflow-hidden">
      <TreeViewInner
        data={treeData}
        ref={ref}
        revealActive={revealActive}
        onPrepareReveal={onPrepareReveal}
        onSelectNode={handleSelectNode}
        onDoubleClickNode={handleDoubleClickNode}
      />
    </div>
  );
}

import { useLingui } from '@lingui/react/macro';
import {
  ArrowDownZA,
  ArrowUpAZ,
  BarChart3,
  Copy,
  EyeOff,
  LayoutGrid,
  Pin,
  PinOff,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import type { ColumnHeaderAnchor } from '@/components/tables/gridHandle';
import { cn } from '@/lib/utils';

export type ColumnHeaderMenuAction =
  | 'copy-field'
  | 'sort-asc'
  | 'sort-desc'
  | 'sort-clear'
  | 'column-profile'
  | 'pivot-column'
  | 'pin-left'
  | 'pin-right'
  | 'pin-clear'
  | 'hide-column';

type MenuItemDef = {
  action: ColumnHeaderMenuAction;
  label: string;
  icon: React.ReactNode;
  dividerBefore?: boolean;
};

export function ColumnHeaderMenu({
  anchor,
  canSort,
  canProfile,
  canPivot,
  canPin,
  onSelect,
  onClose,
}: {
  anchor: ColumnHeaderAnchor | null;
  canSort: boolean;
  canProfile: boolean;
  canPivot: boolean;
  canPin: boolean;
  onSelect: (action: ColumnHeaderMenuAction, columnName: string) => void;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const menuRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<MenuItemDef[]>(() => {
    const list: MenuItemDef[] = [
      {
        action: 'copy-field',
        label: t`Copy field name`,
        icon: <Copy className="size-3.5" />,
      },
    ];
    if (canSort) {
      list.push(
        {
          action: 'sort-asc',
          label: t`Sort ascending`,
          icon: <ArrowUpAZ className="size-3.5" />,
          dividerBefore: true,
        },
        {
          action: 'sort-desc',
          label: t`Sort descending`,
          icon: <ArrowDownZA className="size-3.5" />,
        },
        {
          action: 'sort-clear',
          label: t`Clear sort`,
          icon: <XCircle className="size-3.5" />,
        },
      );
    }
    if (canProfile || canPivot) {
      let first = true;
      if (canProfile) {
        list.push({
          action: 'column-profile',
          label: t`Column profile`,
          icon: <BarChart3 className="size-3.5" />,
          dividerBefore: first,
        });
        first = false;
      }
      if (canPivot) {
        list.push({
          action: 'pivot-column',
          label: t`Pivot table`,
          icon: <LayoutGrid className="size-3.5" />,
          dividerBefore: first,
        });
      }
    }
    if (canPin) {
      list.push(
        {
          action: 'pin-left',
          label: t`Pin to left`,
          icon: <Pin className="size-3.5" />,
          dividerBefore: true,
        },
        {
          action: 'pin-right',
          label: t`Pin to right`,
          icon: <Pin className="size-3.5 rotate-90" />,
        },
        {
          action: 'pin-clear',
          label: t`Unpin columns`,
          icon: <PinOff className="size-3.5" />,
        },
      );
    }
    list.push({
      action: 'hide-column',
      label: t`Hide column`,
      icon: <EyeOff className="size-3.5" />,
      dividerBefore: !canPin,
    });
    return list;
  }, [canPin, canPivot, canProfile, canSort, t]);

  useEffect(() => {
    if (!anchor) return;
    setActiveIndex(0);
    queueMicrotask(() => {
      menuRef.current?.focus();
    });
  }, [anchor]);

  useEffect(() => {
    if (!anchor) return;
    const handleKeyDownCapture = (e: KeyboardEvent) => {
      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === 'Enter' ||
        e.key === ' ' ||
        e.key === 'Escape'
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'ArrowDown') {
          setActiveIndex((i) => (i + 1) % items.length);
        } else if (e.key === 'ArrowUp') {
          setActiveIndex((i) => (i - 1 + items.length) % items.length);
        } else if (e.key === 'Home') {
          setActiveIndex(0);
        } else if (e.key === 'End') {
          setActiveIndex(items.length - 1);
        } else if (e.key === 'Enter' || e.key === ' ') {
          const item = items[activeIndex];
          if (item) {
            onSelect(item.action, anchor.columnName);
          }
          onClose();
        } else if (e.key === 'Escape') {
          onClose();
        }
      }
    };
    const handleMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDownCapture, true);
    window.addEventListener('mousedown', handleMouseDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDownCapture, true);
      window.removeEventListener('mousedown', handleMouseDown, true);
    };
  }, [activeIndex, anchor, items, onClose, onSelect]);

  if (!anchor) return null;

  const menuWidth = 210;
  const estHeight = items.length * 30 + 24;
  const left = Math.max(
    8,
    Math.min(anchor.rect.left, window.innerWidth - menuWidth - 8),
  );
  const top = Math.max(
    8,
    Math.min(
      anchor.rect.top + anchor.rect.height + 2,
      window.innerHeight - estHeight - 8,
    ),
  );

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      tabIndex={-1}
      style={{ position: 'fixed', left, top, width: menuWidth, zIndex: 100 }}
      className="rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
    >
      <div className="truncate border-b px-2 py-1 font-mono text-[11px] font-semibold text-muted-foreground">
        {anchor.columnName}
      </div>
      {items.map((item, idx) => {
        const active = idx === activeIndex;
        return (
          <div key={item.action}>
            {item.dividerBefore ? (
              <div className="my-1 h-px bg-border" />
            ) : null}
            <button
              type="button"
              role="menuitem"
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => {
                onSelect(item.action, anchor.columnName);
                onClose();
              }}
              className={cn(
                'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors',
                active
                  ? 'bg-accent text-accent-foreground'
                  : 'hover:bg-accent/50',
              )}
            >
              <span className="shrink-0 opacity-75">{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}

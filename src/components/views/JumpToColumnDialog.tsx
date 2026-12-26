import { msg } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { Columns3Icon, SearchIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import Dialog from '@/components/custom/Dialog';
import { cn } from '@/lib/utils';
import type { SchemaType } from '@/stores/dataset';

export function JumpToColumnDialog({
  open,
  onOpenChange,
  columns,
  hiddenColumns,
  onSelectColumn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  columns: SchemaType[];
  hiddenColumns?: Record<string, boolean>;
  onSelectColumn: (columnName: string) => void;
}) {
  const { t } = useLingui();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const visibleColumns = useMemo(
    () => columns.filter((col) => !hiddenColumns?.[col.name]),
    [columns, hiddenColumns],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleColumns;
    return visibleColumns.filter((col) => {
      const name = col.name.toLowerCase();
      if (name.includes(q)) return true;
      let idx = 0;
      for (const ch of name) {
        if (ch === q[idx]) idx += 1;
        if (idx === q.length) return true;
      }
      return false;
    });
  }, [query, visibleColumns]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const el = itemRefs.current[activeIndex];
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, filtered.length]);

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setQuery('');
    }
  };

  const selectColumn = (name: string) => {
    onOpenChange(false);
    setQuery('');
    onSelectColumn(name);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      if (filtered.length > 0) {
        setActiveIndex((i) => (i + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      if (filtered.length > 0) {
        setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Home') {
      e.preventDefault();
      e.stopPropagation();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      if (filtered.length > 0) {
        setActiveIndex(filtered.length - 1);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const col = filtered[activeIndex];
      if (col) {
        selectColumn(col.name);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleOpenChange(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t(msg`Jump to column`)}
      className="min-w-[min(460px,92vw)]"
    >
      {open ? (
        <div
          onKeyDown={handleKeyDown}
          className="flex flex-col gap-2 py-1"
        >
          <div className="flex items-center gap-2 rounded-md border bg-input/30 px-2.5 py-1.5">
            <SearchIcon className="size-4 shrink-0 opacity-60" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(msg`Type column name…`)}
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-[min(24rem,50vh)] overflow-y-auto pr-0.5">
            {filtered.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                {t(msg`No matching columns.`)}
              </div>
            ) : (
              <div className="flex flex-col gap-0.5">
                {filtered.map((col, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={col.name}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectColumn(col.name)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors',
                        selected
                          ? 'bg-accent text-accent-foreground font-medium'
                          : 'hover:bg-accent/50',
                      )}
                    >
                      <Columns3Icon className="size-4 shrink-0 opacity-70" />
                      <span className="min-w-0 flex-1 truncate font-mono text-xs">
                        {col.name}
                      </span>
                      {col.type ? (
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                          {col.type}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

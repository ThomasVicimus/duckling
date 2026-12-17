import { msg } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { Columns3Icon } from 'lucide-react';
import { useMemo, useState } from 'react';

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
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

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setQuery('');
    }
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t(msg`Jump to column`)}
      description={t(msg`Fuzzy-search and jump to a column in the current table`)}
      className="top-[16%] w-full max-w-[min(32rem,calc(100%-2rem))] sm:max-w-lg"
    >
      <Command shouldFilter={false} className="min-h-0">
        <CommandInput
          placeholder={t(msg`Type column name…`)}
          value={query}
          onValueChange={setQuery}
        />
        <CommandList className="max-h-[min(24rem,50vh)]">
          <CommandEmpty>{t(msg`No matching columns.`)}</CommandEmpty>
          <CommandGroup heading={t(msg`Columns`)}>
            {filtered.map((col) => (
              <CommandItem
                key={col.name}
                value={col.name}
                onSelect={() => {
                  onOpenChange(false);
                  setQuery('');
                  onSelectColumn(col.name);
                }}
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
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}

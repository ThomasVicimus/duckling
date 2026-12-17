import { Trans } from '@lingui/react/macro';
import { useEffect, useRef, useState } from 'react';

import Dialog from '@/components/custom/Dialog';
import { cn } from '@/lib/utils';

export type WhereActionMode = 'replace' | 'append';

export function WhereActionDialog({
  open,
  predicate,
  onChoose,
  onCancel,
}: {
  open: boolean;
  predicate: string;
  onChoose: (mode: WhereActionMode) => void;
  onCancel: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setActiveIndex(0);
      queueMicrotask(() => {
        listRef.current?.focus();
      });
    }
  }, [open]);

  const options: Array<{ mode: WhereActionMode; label: React.ReactNode }> = [
    {
      mode: 'append',
      label: <Trans>Append with AND</Trans>,
    },
    {
      mode: 'replace',
      label: <Trans>Replace existing WHERE</Trans>,
    },
  ];

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setActiveIndex((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      setActiveIndex((i) => (i - 1 + options.length) % options.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      onChoose(options[activeIndex].mode);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
      title={<Trans>WHERE clause already has content</Trans>}
      className="min-w-[min(420px,92vw)]"
    >
      <div
        ref={listRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="flex flex-col gap-3 py-1 outline-none"
      >
        <div className="rounded border bg-muted/50 px-2.5 py-1.5 font-mono text-xs text-foreground break-all">
          {predicate}
        </div>
        <div role="listbox" className="flex flex-col gap-1">
          {options.map((opt, idx) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={opt.mode}
                type="button"
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => onChoose(opt.mode)}
                className={cn(
                  'flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors',
                  selected
                    ? 'bg-accent text-accent-foreground font-medium'
                    : 'hover:bg-accent/50',
                )}
              >
                <span>{opt.label}</span>
                {selected ? (
                  <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    Enter
                  </kbd>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}

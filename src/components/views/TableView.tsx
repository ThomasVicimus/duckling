import { Data as ArrowDataType } from '@apache-arrow/ts';
import { useLingui } from '@lingui/react/macro';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import {
  ArrowDownUp,
  CopyIcon,
  FileTextIcon,
  ListFilter,
  Loader2Icon,
} from 'lucide-react';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';

import { ClauseHistoryPopover } from '@/components/custom/ClauseHistoryPopover';
import { useDialog } from '@/components/custom/use-dialog';
import {
  type EditorRef,
  SingleLineEditor,
} from '@/components/editor/SingleLineEditor';
import {
  sqlComparisonOperators,
  sqlWhereKeywords,
} from '@/components/editor/useRegister';
import type {
  ColumnHeaderAnchor,
  TableGridHandle,
} from '@/components/tables/gridHandle';
import { formatCellValueForSql } from '@/components/tables/format';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable';
import { usePageStore } from '@/hooks/context';
import { buildQuickFilterWhere, filterRows } from '@/lib/filterRows';
import { quoteIdent } from '@/lib/sql/countByColumn';
import { buildCellPredicate, mergeWhere } from '@/lib/sql/drillDown';
import { cn } from '@/lib/utils';
import { SchemaType } from '@/stores/dataset';
import { getStoredDB } from '@/stores/dbList';
import {
  registerTabFocus,
  resolveTabSourcePath,
} from '@/stores/focusBridge';
import { usePrecision } from '@/stores/setting';
import { useTableClauseHistoryStore } from '@/stores/tableClauseHistory';
import { TabContextType, TableContextType, useTabsStore } from '@/stores/tabs';

import {
  ColumnHeaderMenu,
  type ColumnHeaderMenuAction,
} from './ColumnHeaderMenu';
import { ColumnProfileDialog } from './ColumnProfileDialog';
import { ComputedColumnsDialog } from './ComputedColumnsDialog';
import { DataViewToolbar } from './DataViewToolbar';
import { JumpToColumnDialog } from './JumpToColumnDialog';
import { PivotDialog } from './PivotDialog';
import { TableDataPanel } from './TableDataPanel';
import { WhereActionDialog, type WhereActionMode } from './WhereActionDialog';

export const Loading = ({ className }: { className?: string }) => {
  return (
    <div
      className={cn(
        'flex size-full items-center justify-center',
        className,
      )}
    >
      <Loader2Icon className="h-16 w-16 animate-spin text-primary/60" />
    </div>
  );
};

export type SelectedCellType = {
  value?: string | number | ArrowDataType;
  displayValue?: string;
  field?: string;
  col: number;
  row: number;
  record?: Record<string, unknown>;
};

export function TableView({ context }: { context: TabContextType }) {
  const refresh = usePageStore((s) => s.refresh);
  const cancelRefresh = usePageStore((s) => s.cancelRefresh);
  const loading = usePageStore((s) => s.loading);
  const data = usePageStore((s) => s.data);
  const tableSchema = usePageStore((s) => s.tableSchema);
  const beautify = usePageStore((s) => s.beautify);
  const orderBy = usePageStore((s) => s.orderBy);
  const setOrderBy = usePageStore((s) => s.setOrderBy);
  const transpose = usePageStore((s) => s.transpose);
  const cross = usePageStore((s) => s.cross);
  const showValue = usePageStore((s) => s.showValue);
  const direction = usePageStore((s) => s.direction);
  const setShowValue = usePageStore((s) => s.setShowValue);
  const setDirection = usePageStore((s) => s.setDirection);
  const page = usePageStore((s) => s.page);
  const perPage = usePageStore((s) => s.perPage);
  const total = usePageStore((s) => s.total);
  const sql = usePageStore((s) => s.sql);
  const elapsed = usePageStore((s) => s.elapsed);
  const sqlWhere = usePageStore((s) => s.sqlWhere);
  const hiddenColumns = usePageStore((s) => s.hiddenColumns);
  const computedColumns = usePageStore((s) => s.computedColumns);
  const setBeautify = usePageStore((s) => s.setBeautify);
  const setPagination = usePageStore((s) => s.setPagination);
  const setTranspose = usePageStore((s) => s.setTranspose);
  const setHiddenColumns = usePageStore((s) => s.setHiddenColumns);
  const setComputedColumns = usePageStore((s) => s.setComputedColumns);
  const setCross = usePageStore((s) => s.setCross);
  const setSQLWhere = usePageStore((s) => s.setSQLWhere);
  const setSQLOrderBy = usePageStore((s) => s.setSQLOrderBy);

  const currentTab = useTabsStore((s) => s.currentId);
  const initialLoaded = useRef(false);

  useEffect(() => {
    if (currentTab == context.id && !initialLoaded.current) {
      (async () => {
        try {
          await refresh();
          initialLoaded.current = true;
        } catch (error) {
          toast.error((error as Error).message);
        }
      })();
    }
  }, [context.id, currentTab, refresh]);
  const precision = usePrecision();

  const { t } = useLingui();
  const profileDialog = useDialog();
  const pivotDialog = useDialog();
  const computedColumnsDialog = useDialog();
  const [resultFilter, setResultFilter] = useState('');
  const [profileColumn, setProfileColumn] = useState<string | undefined>();
  const [pivotRowField, setPivotRowField] = useState<string | undefined>();
  const [jumpOpen, setJumpOpen] = useState(false);
  const [pendingWherePredicate, setPendingWherePredicate] = useState<
    string | null
  >(null);
  const [columnMenuAnchor, setColumnMenuAnchor] =
    useState<ColumnHeaderAnchor | null>(null);

  const gridHandleRef = useRef<TableGridHandle>(null);
  const whereEditorRef = useRef<EditorRef>(null);
  const selectedCellRef = useRef<SelectedCellType | null>(null);
  const pendingFocusGridRef = useRef(false);
  const loadingRef = useRef(loading);
  loadingRef.current = loading;

  const focusGridNow = useCallback(() => {
    requestAnimationFrame(() => {
      gridHandleRef.current?.focusGrid();
    });
  }, []);

  const scheduleFocusGrid = useCallback(() => {
    pendingFocusGridRef.current = true;
    requestAnimationFrame(() => {
      if (!loadingRef.current) {
        pendingFocusGridRef.current = false;
        gridHandleRef.current?.focusGrid();
      }
    });
  }, []);

  useEffect(() => {
    if (!loading && pendingFocusGridRef.current) {
      pendingFocusGridRef.current = false;
      requestAnimationFrame(() => {
        gridHandleRef.current?.focusGrid();
      });
    }
  }, [loading]);

  const handleSelectedCellChange = useCallback(
    (cell: SelectedCellType | null) => {
      selectedCellRef.current = cell;
    },
    [],
  );

  const columnNames = useMemo(
    () => (tableSchema ?? []).map((c) => c.name),
    [tableSchema],
  );

  const filteredData = useMemo(
    () =>
      filterRows(
        (data ?? []) as Record<string, unknown>[],
        resultFilter,
        columnNames,
      ),
    [data, resultFilter, columnNames],
  );

  const resolveDialect = useCallback(
    () =>
      getStoredDB(context.dbId)?.dialect ??
      ((context as TableContextType).type === 'file' ? 'file' : 'generic'),
    [context],
  );

  const handleApplyFilterToWhere = useCallback(() => {
    if (!resultFilter.trim() || !columnNames.length) return;
    const clause = buildQuickFilterWhere(
      columnNames,
      resultFilter,
      resolveDialect(),
      quoteIdent,
    );
    if (!clause) return;
    setSQLWhere(mergeWhere(sqlWhere, clause));
    void refresh();
  }, [
    columnNames,
    refresh,
    resolveDialect,
    resultFilter,
    setSQLWhere,
    sqlWhere,
  ]);

  const formatValueForColumn = useCallback(
    (column: string, value: unknown, displayValue?: string): unknown => {
      const colSchema = (tableSchema ?? []).find((c) => c.name === column);
      return formatCellValueForSql(
        value,
        colSchema?.dataType,
        colSchema?.type,
        displayValue,
      );
    },
    [tableSchema],
  );

  const handleDrillDown = useCallback(
    (column: string, value: unknown) => {
      const formatted = formatValueForColumn(column, value);
      const predicate = buildCellPredicate(column, formatted, resolveDialect());
      setSQLWhere(mergeWhere(sqlWhere, predicate));
      pendingFocusGridRef.current = true;
      void refresh();
    },
    [formatValueForColumn, refresh, resolveDialect, setSQLWhere, sqlWhere],
  );

  const handleFilterCountValue = useCallback(
    (value: unknown) => {
      if (!profileColumn) return;
      handleDrillDown(profileColumn, value);
    },
    [profileColumn, handleDrillDown],
  );

  const handleCancel = useCallback(async () => {
    try {
      await cancelRefresh();
    } catch (e) {
      console.error(e);
    }
  }, [cancelRefresh]);

  const handleColumnProfile = useCallback(
    (col?: string) => {
      if (!col) return;
      setProfileColumn(col.replace(/\s*[↑↓]\s*$/, '').trim());
      profileDialog.trigger();
    },
    [profileDialog],
  );

  const handlePivotColumn = useCallback(
    (col?: string) => {
      if (!col) return;
      setPivotRowField(col.replace(/\s*[↑↓]\s*$/, '').trim());
      pivotDialog.trigger();
    },
    [pivotDialog],
  );

  const handleOrderByColumn = useCallback(
    (
      col?: string,
      options?: { desc?: boolean; clear?: boolean },
    ) => {
      if (!col || !setOrderBy) return;
      const name = col.replace(/\s*[↑↓]\s*$/, '').trim();
      setOrderBy(name, options);
    },
    [setOrderBy],
  );

  const tableContext = context as TableContextType;
  const sourcePath = useMemo(() => resolveTabSourcePath(context), [context]);

  const resolveActiveColumn = useCallback((): string | null => {
    const cell = selectedCellRef.current;
    if (cell?.field) {
      const cleaned = cell.field.replace(/\s*[↑↓]\s*$/, '').trim();
      if (cleaned && cleaned !== '__index__') return cleaned;
    }
    return gridHandleRef.current?.getSelectedColumnAnchor()?.columnName ?? null;
  }, []);

  const handleWhereActionChoose = useCallback(
    (mode: WhereActionMode) => {
      const predicate = pendingWherePredicate;
      setPendingWherePredicate(null);
      if (!predicate) return;
      const next =
        mode === 'replace' ? predicate : mergeWhere(sqlWhere, predicate);
      setSQLWhere(next);
      pendingFocusGridRef.current = true;
      void refresh();
    },
    [pendingWherePredicate, refresh, setSQLWhere, sqlWhere],
  );

  const handleColumnMenuSelect = useCallback(
    (action: ColumnHeaderMenuAction, columnName: string) => {
      if (action === 'copy-field') {
        void writeText(columnName).then(() => {
          toast.success(t`Copied: ${columnName}`);
        });
      } else if (action === 'sort-asc') {
        handleOrderByColumn(columnName, { desc: false });
      } else if (action === 'sort-desc') {
        handleOrderByColumn(columnName, { desc: true });
      } else if (action === 'sort-clear') {
        handleOrderByColumn(columnName, { clear: true });
      } else if (action === 'column-profile') {
        handleColumnProfile(columnName);
      } else if (action === 'pivot-column') {
        handlePivotColumn(columnName);
      } else if (action === 'pin-left') {
        gridHandleRef.current?.pinColumnLeft?.(columnName);
      } else if (action === 'pin-right') {
        gridHandleRef.current?.pinColumnRight?.(columnName);
      } else if (action === 'pin-clear') {
        gridHandleRef.current?.clearPinnedColumns?.();
      } else if (action === 'hide-column') {
        setHiddenColumns(columnName, true);
      }
    },
    [
      handleColumnProfile,
      handleOrderByColumn,
      handlePivotColumn,
      setHiddenColumns,
      t,
    ],
  );

  useEffect(() => {
    return registerTabFocus(context.id, {
      focusContent: () => gridHandleRef.current?.focusGrid() ?? false,
      isContentFocused: () => gridHandleRef.current?.isGridFocused() ?? false,
      focusWhere: () => {
        const editor = whereEditorRef.current?.editor();
        if (!editor) return;
        editor.focus();
        const model = editor.getModel();
        if (model) {
          editor.setSelection(model.getFullModelRange());
        }
      },
      fillWhereFromCell: () => {
        const cell = selectedCellRef.current;
        const col = resolveActiveColumn();
        if (!col) return;
        const rawVal =
          cell?.record && col in cell.record ? cell.record[col] : cell?.value;
        const formatted = formatValueForColumn(col, rawVal, cell?.displayValue);
        const predicate = buildCellPredicate(col, formatted, resolveDialect());
        if (!sqlWhere?.trim()) {
          setSQLWhere(predicate);
          pendingFocusGridRef.current = true;
          void refresh();
        } else {
          setPendingWherePredicate(predicate);
        }
      },
      clearWhere: () => {
        setSQLWhere('');
        pendingFocusGridRef.current = true;
        void refresh();
      },
      clearSort: () => {
        if (orderBy?.name) {
          handleOrderByColumn(orderBy.name, { clear: true });
        } else {
          setSQLOrderBy('');
          void refresh();
        }
        pendingFocusGridRef.current = true;
      },
      cycleSort: () => {
        const col = resolveActiveColumn();
        if (!col) return;
        if (orderBy?.name !== col) {
          handleOrderByColumn(col, { desc: false });
        } else if (!orderBy.desc) {
          handleOrderByColumn(col, { desc: true });
        } else {
          handleOrderByColumn(col, { clear: true });
        }
      },
      openColumnProfile: () => {
        const col = resolveActiveColumn();
        if (col) handleColumnProfile(col);
      },
      copyFieldName: () => {
        const col = resolveActiveColumn();
        if (!col) return;
        void writeText(col).then(() => {
          toast.success(t`Copied: ${col}`);
        });
      },
      openColumnMenu: () => {
        const anchor = gridHandleRef.current?.getSelectedColumnAnchor();
        if (anchor) {
          setColumnMenuAnchor(anchor);
        }
      },
      openJumpToColumn: () => {
        setJumpOpen(true);
      },
      prevPage: () => {
        if (page > 1) {
          setPagination?.({ page: page - 1 });
        }
      },
      nextPage: () => {
        if (page * perPage < total) {
          setPagination?.({ page: page + 1 });
        }
      },
      toggleValueViewer: () => {
        setShowValue();
      },
      moveRows: (delta: number) => {
        gridHandleRef.current?.moveRows(delta);
      },
      getSourcePath: () => sourcePath,
    });
  }, [
    context.id,
    formatValueForColumn,
    handleColumnProfile,
    handleOrderByColumn,
    orderBy?.desc,
    orderBy?.name,
    page,
    perPage,
    refresh,
    resolveActiveColumn,
    resolveDialect,
    setPagination,
    setSQLOrderBy,
    setSQLWhere,
    setShowValue,
    sourcePath,
    sqlWhere,
    t,
    total,
  ]);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <DataViewToolbar
        context={tableContext}
        dbId={context.dbId}
        length={filteredData.length}
        page={page}
        perPage={perPage}
        total={total}
        sql={sql}
        elapsed={elapsed}
        cross={cross}
        transpose={transpose}
        columns={tableSchema}
        hiddenColumns={hiddenColumns}
        setHiddenColumns={setHiddenColumns}
        resultFilter={resultFilter}
        onResultFilterChange={setResultFilter}
        onApplyFilterToWhere={handleApplyFilterToWhere}
        setShowValue={setShowValue}
        refresh={refresh}
        setBeautify={setBeautify}
        setPagination={setPagination}
        setTranspose={setTranspose}
        setCross={setCross}
        loading={loading}
        onCancel={handleCancel}
        onPivot={() => {
          setPivotRowField(undefined);
          pivotDialog.trigger();
        }}
        onComputedColumns={() => computedColumnsDialog.trigger()}
        hasComputedColumns={computedColumns.length > 0}
      />
      <TableDataPanel
        loading={loading}
        data={filteredData}
        schema={tableSchema ?? []}
        hiddenColumns={hiddenColumns}
        setHiddenColumns={setHiddenColumns}
        beautify={beautify}
        orderBy={orderBy}
        precision={precision}
        transpose={transpose}
        cross={cross}
        showValue={showValue}
        direction={direction}
        setShowValue={setShowValue}
        setDirection={setDirection}
        onColumnProfile={handleColumnProfile}
        onPivotColumn={handlePivotColumn}
        onOrderByColumn={handleOrderByColumn}
        onDrillDown={handleDrillDown}
        dialect={resolveDialect()}
        gridHandleRef={gridHandleRef}
        onSelectedCellChange={handleSelectedCellChange}
        beforeTable={
          <>
            {sourcePath ? <SourcePathBar path={sourcePath} /> : null}
            <InputToolbar
              context={tableContext}
              schema={tableSchema ?? []}
              whereEditorRef={whereEditorRef}
              onRestoreGridFocus={scheduleFocusGrid}
              onEscapeFocusGrid={focusGridNow}
            />
          </>
        }
      />
      <JumpToColumnDialog
        open={jumpOpen}
        onOpenChange={(next) => {
          setJumpOpen(next);
          if (!next) {
            requestAnimationFrame(() => {
              gridHandleRef.current?.focusGrid();
            });
          }
        }}
        columns={tableSchema ?? []}
        hiddenColumns={hiddenColumns}
        onSelectColumn={(colName) => {
          requestAnimationFrame(() => {
            gridHandleRef.current?.scrollToColumn(colName);
          });
        }}
      />
      <WhereActionDialog
        open={pendingWherePredicate !== null}
        predicate={pendingWherePredicate ?? ''}
        onChoose={handleWhereActionChoose}
        onCancel={() => {
          setPendingWherePredicate(null);
          queueMicrotask(() => {
            gridHandleRef.current?.focusGrid();
          });
        }}
      />
      <ColumnHeaderMenu
        anchor={columnMenuAnchor}
        canSort={true}
        canProfile={true}
        canPivot={true}
        canPin={true}
        onSelect={handleColumnMenuSelect}
        onClose={() => {
          setColumnMenuAnchor(null);
          queueMicrotask(() => {
            gridHandleRef.current?.focusGrid();
          });
        }}
      />
      <ColumnProfileDialog
        {...profileDialog.props}
        kind="table"
        column={profileColumn}
        context={tableContext}
        sqlWhere={sqlWhere}
        computedColumns={computedColumns}
        columns={tableSchema}
        beautify={beautify}
        onFilterByValue={handleFilterCountValue}
      />
      <PivotDialog
        {...pivotDialog.props}
        columns={tableSchema ?? []}
        context={tableContext}
        sqlWhere={sqlWhere}
        computedColumns={computedColumns}
        initialRowField={pivotRowField}
        beautify={beautify}
        sourceTabId={context.id}
      />
      <ComputedColumnsDialog
        {...computedColumnsDialog.props}
        columns={computedColumns}
        onApply={setComputedColumns}
      />
    </div>
  );
}

const SourcePathBar = memo(function SourcePathBar({ path }: { path: string }) {
  const { t } = useLingui();
  const handleCopy = () => {
    void writeText(path).then(() => {
      toast.success(t`Copied path`);
    });
  };
  return (
    <div
      className="flex h-6 min-h-6 w-full shrink-0 items-center gap-1.5 border-b bg-background/25 px-2 font-mono text-[11px] text-muted-foreground"
      title={path}
    >
      <FileTextIcon className="size-3 shrink-0 opacity-70" />
      <span className="min-w-0 flex-1 truncate select-all">{path}</span>
      <button
        type="button"
        onClick={handleCopy}
        title={t`Copy path`}
        className="flex size-4 shrink-0 items-center justify-center rounded hover:bg-accent hover:text-foreground"
      >
        <CopyIcon className="size-3" />
      </button>
    </div>
  );
});

const TMP_TABLE_NAME = '__tmp__';

export const InputToolbar = memo(function InputToolbar({
  context: _context,
  schema,
  whereEditorRef,
  onRestoreGridFocus,
  onEscapeFocusGrid,
}: {
  context: TableContextType;
  schema: SchemaType[];
  whereEditorRef?: React.Ref<EditorRef>;
  onRestoreGridFocus?: () => void;
  onEscapeFocusGrid?: () => void;
}) {
  const setSQLWhere = usePageStore((s) => s.setSQLWhere);
  const setSQLOrderBy = usePageStore((s) => s.setSQLOrderBy);
  const refresh = usePageStore((s) => s.refresh);
  const sqlWhere = usePageStore((s) => s.sqlWhere);
  const sqlOrderBy = usePageStore((s) => s.sqlOrderBy);

  const { t } = useLingui();
  const whereTerms = useTableClauseHistoryStore((s) => s.whereTerms);
  const orderByTerms = useTableClauseHistoryStore((s) => s.orderByTerms);
  const pushWhere = useTableClauseHistoryStore((s) => s.pushWhere);
  const pushOrderBy = useTableClauseHistoryStore((s) => s.pushOrderBy);
  const removeWhere = useTableClauseHistoryStore((s) => s.removeWhere);
  const removeOrderBy = useTableClauseHistoryStore((s) => s.removeOrderBy);
  const clearWhere = useTableClauseHistoryStore((s) => s.clearWhere);
  const clearOrderBy = useTableClauseHistoryStore((s) => s.clearOrderBy);

  const handleWhereEnter = useCallback(
    async (value: string) => {
      setSQLWhere(value);
      pushWhere(value);
      await refresh();
      onRestoreGridFocus?.();
    },
    [onRestoreGridFocus, pushWhere, refresh, setSQLWhere],
  );

  const handleOrderByEnter = useCallback(
    async (value: string) => {
      setSQLOrderBy(value);
      pushOrderBy(value);
      await refresh();
      onRestoreGridFocus?.();
    },
    [onRestoreGridFocus, pushOrderBy, refresh, setSQLOrderBy],
  );

  const applyWhere = useCallback(
    (term: string) => {
      setSQLWhere(term);
      void refresh();
    },
    [refresh, setSQLWhere],
  );

  const applyOrderBy = useCallback(
    (term: string) => {
      setSQLOrderBy(term);
      void refresh();
    },
    [refresh, setSQLOrderBy],
  );

  const columnMeta = useMemo(
    () => schema.map(({ name, type }) => ({ name, type: type ?? '' })),
    [schema],
  );

  const completeMetaBase = useMemo(
    () => ({
      tables: {
        '': {
          [TMP_TABLE_NAME]: columnMeta,
        },
      },
      keywords: sqlWhereKeywords,
      operators: sqlComparisonOperators,
      functions: [] as string[],
    }),
    [columnMeta],
  );

  const whereCompleteMeta = useMemo(
    () => ({
      ...completeMetaBase,
      prefixCode: `select * from ${TMP_TABLE_NAME} where `,
    }),
    [completeMetaBase],
  );

  const orderCompleteMeta = useMemo(
    () => ({
      ...completeMetaBase,
      prefixCode: `select * from ${TMP_TABLE_NAME} order by `,
    }),
    [completeMetaBase],
  );

  return (
    <div className="h-8 min-h-8 w-full shrink-0 overflow-hidden border-b bg-background/40 font-mono">
      <ResizablePanelGroup
        orientation="horizontal"
        className="size-full items-center"
      >
        <ResizablePanel
          defaultSize="50"
          minSize="10"
          maxSize="90"
          className="flex min-w-0 flex-row items-center overflow-hidden"
        >
          <div className="ml-1 flex shrink-0 items-center gap-0.5">
            <ClauseHistoryPopover
              icon={ListFilter}
              terms={whereTerms}
              ariaLabel={t`Recent WHERE clauses`}
              recentLabel={t`Recent WHERE`}
              emptyLabel={t`No recent WHERE clauses`}
              onSelect={applyWhere}
              onRemove={removeWhere}
              onClear={clearWhere}
            />
            <span className="min-w-fit pr-1 text-sm text-muted-foreground">
              WHERE
            </span>
          </div>
          <div className="min-w-0 flex-1 overflow-hidden">
            <SingleLineEditor
              ref={whereEditorRef}
              className="text-sm"
              initialValue={sqlWhere}
              onChange={setSQLWhere}
              onEnterDown={handleWhereEnter}
              onEscapeDown={onEscapeFocusGrid ?? onRestoreGridFocus}
              completeMeta={whereCompleteMeta}
            />
          </div>
        </ResizablePanel>
        <ResizableHandle className="mx-1 h-5 self-center after:w-2" />
        <ResizablePanel
          defaultSize="50"
          minSize="10"
          maxSize="90"
          className="flex min-w-0 flex-row items-center overflow-hidden"
        >
          <div className="ml-1 flex shrink-0 items-center gap-0.5">
            <ClauseHistoryPopover
              icon={ArrowDownUp}
              terms={orderByTerms}
              ariaLabel={t`Recent ORDER BY clauses`}
              recentLabel={t`Recent ORDER BY`}
              emptyLabel={t`No recent ORDER BY clauses`}
              onSelect={applyOrderBy}
              onRemove={removeOrderBy}
              onClear={clearOrderBy}
            />
            <span className="min-w-fit pr-1 text-sm text-muted-foreground">
              ORDER BY
            </span>
          </div>
          <div className="min-w-0 flex-1 overflow-hidden">
            <SingleLineEditor
              initialValue={sqlOrderBy}
              onChange={setSQLOrderBy}
              onEnterDown={handleOrderByEnter}
              onEscapeDown={onEscapeFocusGrid ?? onRestoreGridFocus}
              completeMeta={orderCompleteMeta}
            />
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
});

export type ColumnHeaderAnchor = {
  columnName: string;
  rect: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
};

export type TableGridHandle = {
  focusGrid: () => boolean;
  isGridFocused: () => boolean;
  scrollToColumn: (columnName: string) => boolean;
  moveRows: (delta: number) => boolean;
  getSelectedColumnAnchor: () => ColumnHeaderAnchor | null;
  pinColumnLeft?: (columnName: string) => void;
  pinColumnRight?: (columnName: string) => void;
  clearPinnedColumns?: () => void;
};

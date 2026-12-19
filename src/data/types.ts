export type Cell = string | number | null;

export type DatasetKey = 'ecommerce' | 'saas' | 'crm';

export type Variant = 'visible' | 'hidden';

export interface ColumnDef {
  name: string;
  type: 'INTEGER' | 'REAL' | 'TEXT';
  pk?: boolean;
  nullable?: boolean;
  ref?: string;
  note?: string;
}

export interface TableDef {
  name: string;
  columns: ColumnDef[];
  rows: Cell[][];
}

export interface DatasetDef {
  key: DatasetKey;
  label: string;
  tagline: string;
  story: string;
  tables: TableDef[];
}

export interface TableInfo {
  name: string;
  columns: ColumnDef[];
  rowCount: number;
}

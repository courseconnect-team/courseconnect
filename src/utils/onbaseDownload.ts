/**
 * Browser downloads of the OnBase import file. Column set and order always
 * come from ONBASE_COLUMNS (via buildOnBaseRows / toOnBaseCsv), never from the
 * on-screen table, so hiding a column can't change what OnBase receives.
 */
import * as XLSX from 'xlsx';
import {
  ONBASE_COLUMNS,
  buildOnBaseRows,
  toOnBaseCsv,
  type OnBaseAssignment,
} from './onbaseExport';

export function downloadOnBaseXlsx(
  rows: OnBaseAssignment[],
  basename: string
): void {
  const ws = XLSX.utils.json_to_sheet(buildOnBaseRows(rows), {
    header: ONBASE_COLUMNS as unknown as string[],
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Assignments');
  XLSX.writeFile(wb, `${basename}.xlsx`);
}

export function downloadOnBaseCsv(
  rows: OnBaseAssignment[],
  basename: string
): void {
  const csv = toOnBaseCsv(buildOnBaseRows(rows));
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${basename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

import writeExcelFile from 'write-excel-file/node';
import type { Report } from './report-fields';

export function workbook(report: Report, columns: string[], rows: Record<string, string>[]) {
  return writeExcelFile([
    columns.map(value => ({ value, fontWeight: 'bold' as const, color: '#FFFFFF', backgroundColor: '#87201C' })),
    ...rows.map(row => columns.map(field => ({ type: String, value: row[field] ?? '' }))),
  ], {
    sheet: report, stickyRowsCount: 1, autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: columns.length } },
    columns: columns.map(name => ({ width: Math.min(54, Math.max(18, name.length + 6,
      ...rows.slice(0, 100).map(row => (row[name]?.length ?? 0) + 3))) })),
  }).toBuffer();
}

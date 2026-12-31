// Excel and Google Sheets run a cell that starts with one of these characters as a formula.
// Guests type their own names, so such cells get an apostrophe in front.
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value) {
  const text = typeof value === 'string' && FORMULA_START.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export const toCsv = (rows) => rows.map((row) => row.map(cell).join(',')).join('\r\n');

export function downloadCsv(name, rows) {
  // Excel needs the byte order mark to read accents and Indian scripts.
  const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

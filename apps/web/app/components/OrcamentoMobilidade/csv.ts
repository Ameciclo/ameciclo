// Values may have been entered in the editor; neutralize spreadsheet formulas.
export function csvCell(value: unknown) {
  let text = String(value ?? "");
  let position = 0;
  while (position < text.length && (/\s/u.test(text[position]!) || text.charCodeAt(position) < 32)) position++;
  if ("=+@-".includes(text[position] ?? "\0")) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

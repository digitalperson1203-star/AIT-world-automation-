export const pageSize = 30;
export function pageNumber(value?: string | null) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 100000 ? n : 1;
}

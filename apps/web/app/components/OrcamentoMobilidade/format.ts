// Formats the decimal string without passing through floating point.
export function budgetCurrency(value: string | null | undefined) {
  if (!value || !/^-?\d{1,22}\.\d{2}$/.test(value)) return null;
  const [whole, decimals] = value.split(".");
  return `R$ ${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${decimals}`;
}

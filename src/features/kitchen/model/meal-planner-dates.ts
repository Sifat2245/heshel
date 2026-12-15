const utcDate = (value: string) => new Date(value + "T00:00:00Z");

export function shiftDate(value: string, days: number) {
  const date = utcDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function mealWeekStart(value: string) {
  return shiftDate(value, -((utcDate(value).getUTCDay() + 6) % 7));
}

export function formatMealDate(value: string, options: Intl.DateTimeFormatOptions) {
  return utcDate(value).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });
}

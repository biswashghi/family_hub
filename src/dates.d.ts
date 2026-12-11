export function localTodayISO(timeZone?: string, now?: Date): string;
export function parseISODate(iso: string): Date;
export function toISODate(date: Date): string;
export function addDaysISO(iso: string, days: number): string;
export function startOfWeekISO(iso: string): string;
export function isValidISODate(iso: string): boolean;
export function nextDueDateFromRule(
  currentDueDate: string,
  recurrenceUnit: "one_time" | "day" | "week" | "month" | "year",
  recurrenceInterval: number,
  recurrenceDayOfMonth?: number | null,
): string;

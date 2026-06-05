export interface DateFilter {
  from: Date | null;
  to: Date | null;
}

const SQLITE_DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;

const isValidDate = (date: Date): boolean => !Number.isNaN(date.getTime());

const parseNumericDate = (value: number): Date | null => {
  if (!Number.isFinite(value) || value <= 0) return null;
  const milliseconds = value > 1e10 ? value : value * 1000;
  const date = new Date(milliseconds);
  return isValidDate(date) ? date : null;
};

export const parseRecordDate = (value: unknown): Date | null => {
  if (value == null) return null;

  if (value instanceof Date) {
    return isValidDate(value) ? value : null;
  }

  if (typeof value === 'number') {
    return parseNumericDate(value);
  }

  const raw = String(value).trim();
  if (!raw) return null;

  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    return parseNumericDate(Number(raw));
  }

  const sqliteMatch = raw.match(SQLITE_DATE_TIME_PATTERN);
  if (sqliteMatch) {
    const [, year, month, day, hour = '0', minute = '0', second = '0'] = sqliteMatch;
    const date = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    );
    return isValidDate(date) ? date : null;
  }

  const normalized = raw.includes(' ') ? raw.replace(' ', 'T') : raw;
  const nativeDate = new Date(normalized);
  return isValidDate(nativeDate) ? nativeDate : null;
};

const startOfDay = (date: Date): number => {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy.getTime();
};

const endOfDay = (date: Date): number => {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy.getTime();
};

export const isDateFilterInvalid = (dateFilter: DateFilter): boolean => {
  if (!dateFilter.from || !dateFilter.to) return false;
  return startOfDay(dateFilter.from) > endOfDay(dateFilter.to);
};

export const isRecordInsideDateFilter = (
  fechaRegistro: unknown,
  dateFilter: DateFilter,
): boolean => {
  const hasDateFilter = Boolean(dateFilter.from || dateFilter.to);
  if (!hasDateFilter) return true;
  if (isDateFilterInvalid(dateFilter)) return false;

  const recordDate = parseRecordDate(fechaRegistro);
  if (!recordDate) return false;

  const recordTime = recordDate.getTime();
  if (dateFilter.from && recordTime < startOfDay(dateFilter.from)) return false;
  if (dateFilter.to && recordTime > endOfDay(dateFilter.to)) return false;
  return true;
};

export const compareRecordDatesDesc = (a: unknown, b: unknown): number => {
  const ta = parseRecordDate(a)?.getTime() ?? 0;
  const tb = parseRecordDate(b)?.getTime() ?? 0;
  return tb - ta;
};

/**
 * US equity session logic, computed in America/New_York regardless of the
 * host machine's timezone. We never assume the host is in ET — every wall
 * clock read/write goes through `Intl.DateTimeFormat` with an explicit
 * `timeZone`, and the reverse (ET wall clock -> UTC instant) is done by
 * probing the ET/UTC offset for that calendar day, since it flips between
 * EST (-5) and EDT (-4) on DST boundaries.
 *
 * Session windows (ET): pre 04:00-09:30, regular 09:30-16:00 (13:00 on
 * half days), post close-to-close+4h. Crypto trades 24/7 and is always
 * "open" — this module only governs stocks/ETFs.
 */

import type { AssetClass, MarketState } from "@/lib/types";

const ET_TZ = "America/New_York";

interface ETParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  /** 0 = Sunday .. 6 = Saturday */
  weekday: number;
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: ET_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
  hour12: false,
});

const offsetFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: ET_TZ,
  timeZoneName: "shortOffset",
});

/** Reads the ET wall-clock representation of a UTC instant. */
function getETParts(date: Date): ETParts {
  const map: Record<string, string> = {};
  for (const part of partsFormatter.formatToParts(date)) map[part.type] = part.value;
  // With hour12:false, Intl renders midnight as "24" in some environments.
  const hour = Number(map.hour) % 24;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour,
    minute: Number(map.minute),
    weekday: WEEKDAY_INDEX[map.weekday] ?? 0,
  };
}

function dateKey(p: Pick<ETParts, "year" | "month" | "day">): string {
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** ET's UTC offset in hours (-4 EDT / -5 EST) on a given calendar day. */
function etUtcOffsetHours(year: number, month: number, day: number): number {
  // Noon UTC is safely past the 2am ET DST transition, so the offset read
  // here holds for the whole ET calendar day.
  const probe = new Date(Date.UTC(year, month - 1, day, 12));
  const tzName = offsetFormatter
    .formatToParts(probe)
    .find((p) => p.type === "timeZoneName")?.value;
  const match = tzName ? /GMT([+-]\d+)/.exec(tzName) : null;
  return match ? Number(match[1]) : -5;
}

/** Converts an ET wall-clock time to a UTC epoch-ms instant. */
function etWallClockToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): number {
  const offset = etUtcOffsetHours(year, month, day);
  return Date.UTC(year, month - 1, day, hour - offset, minute);
}

type HolidayKind = "full" | "half";
interface Holiday {
  date: string; // ET calendar date, YYYY-MM-DD
  kind: HolidayKind;
  name: string;
}

// Hardcoded NYSE calendar. Covers 2026-2027; extend yearly. Source: NYSE's
// published holiday schedule (observed dates already applied for
// weekend-landing holidays).
const NYSE_HOLIDAYS: Holiday[] = [
  { date: "2026-01-01", kind: "full", name: "New Year's Day" },
  { date: "2026-01-19", kind: "full", name: "Martin Luther King Jr. Day" },
  { date: "2026-02-16", kind: "full", name: "Washington's Birthday" },
  { date: "2026-04-03", kind: "full", name: "Good Friday" },
  { date: "2026-05-25", kind: "full", name: "Memorial Day" },
  { date: "2026-06-19", kind: "full", name: "Juneteenth" },
  { date: "2026-07-03", kind: "full", name: "Independence Day (observed)" },
  { date: "2026-09-07", kind: "full", name: "Labor Day" },
  { date: "2026-11-26", kind: "full", name: "Thanksgiving Day" },
  { date: "2026-11-27", kind: "half", name: "Day after Thanksgiving" },
  { date: "2026-12-24", kind: "half", name: "Christmas Eve" },
  { date: "2026-12-25", kind: "full", name: "Christmas Day" },
  { date: "2027-01-01", kind: "full", name: "New Year's Day" },
  { date: "2027-01-18", kind: "full", name: "Martin Luther King Jr. Day" },
  { date: "2027-02-15", kind: "full", name: "Washington's Birthday" },
  { date: "2027-03-26", kind: "full", name: "Good Friday" },
  { date: "2027-05-31", kind: "full", name: "Memorial Day" },
  { date: "2027-06-18", kind: "full", name: "Juneteenth (observed)" },
  { date: "2027-07-05", kind: "full", name: "Independence Day (observed)" },
  { date: "2027-09-06", kind: "full", name: "Labor Day" },
  { date: "2027-11-25", kind: "full", name: "Thanksgiving Day" },
  { date: "2027-11-26", kind: "half", name: "Day after Thanksgiving" },
  { date: "2027-12-23", kind: "half", name: "Christmas Eve (observed early close)" },
  { date: "2027-12-24", kind: "full", name: "Christmas Day (observed)" },
];

const HOLIDAY_MAP = new Map(NYSE_HOLIDAYS.map((h) => [h.date, h]));

/** True when regular equity markets could trade at all on this date (weekday, not a full holiday). */
export function isTradingDay(date: Date = new Date()): boolean {
  const p = getETParts(date);
  if (p.weekday === 0 || p.weekday === 6) return false;
  const holiday = HOLIDAY_MAP.get(dateKey(p));
  return holiday?.kind !== "full";
}

const MINUTES_PRE_OPEN = 4 * 60; // 04:00
const MINUTES_REGULAR_OPEN = 9 * 60 + 30; // 09:30
const MINUTES_REGULAR_CLOSE = 16 * 60; // 16:00
const MINUTES_HALF_DAY_CLOSE = 13 * 60; // 13:00
const POST_MARKET_HOURS = 4;

/** Current session state for the given asset class, at the given instant (default now). */
export function getMarketState(assetClass: AssetClass, at: Date = new Date()): MarketState {
  if (assetClass === "crypto") return "open";

  const p = getETParts(at);
  if (p.weekday === 0 || p.weekday === 6) return "closed";
  const holiday = HOLIDAY_MAP.get(dateKey(p));
  if (holiday?.kind === "full") return "closed";

  const regularClose = holiday?.kind === "half" ? MINUTES_HALF_DAY_CLOSE : MINUTES_REGULAR_CLOSE;
  const postClose = regularClose + POST_MARKET_HOURS * 60;
  const minutesNow = p.hour * 60 + p.minute;

  if (minutesNow < MINUTES_PRE_OPEN) return "closed";
  if (minutesNow < MINUTES_REGULAR_OPEN) return "pre";
  if (minutesNow < regularClose) return "open";
  if (minutesNow < postClose) return "post";
  return "closed";
}

const SEARCH_HORIZON_DAYS = 14;

/** Epoch ms of the next regular-session open (09:30 ET) strictly after `at`. */
export function nextOpen(at: Date = new Date()): number {
  let cursor = at;
  for (let i = 0; i < SEARCH_HORIZON_DAYS; i++) {
    const p = getETParts(cursor);
    if (isTradingDay(cursor)) {
      const openMs = etWallClockToUtcMs(p.year, p.month, p.day, 9, 30);
      if (openMs > at.getTime()) return openMs;
    }
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
  }
  throw new Error("nextOpen: no trading day found within search horizon");
}

/** Epoch ms of the next regular-session close strictly after `at`. */
export function nextClose(at: Date = new Date()): number {
  let cursor = at;
  for (let i = 0; i < SEARCH_HORIZON_DAYS; i++) {
    const p = getETParts(cursor);
    if (isTradingDay(cursor)) {
      const holiday = HOLIDAY_MAP.get(dateKey(p));
      const closeHour = holiday?.kind === "half" ? 13 : 16;
      const closeMs = etWallClockToUtcMs(p.year, p.month, p.day, closeHour, 0);
      if (closeMs > at.getTime()) return closeMs;
    }
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
  }
  throw new Error("nextClose: no trading day found within search horizon");
}

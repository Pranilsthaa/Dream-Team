import { ApiError } from "@/lib/api/api-error";
import type { SquadPick, SquadPickInput } from "./types";

// ───────────── Decimal display ─────────────
// The server is authoritative for money and points. These helpers are for display
// and for live previews while building a squad; never send recomputed values back.

/** "9.50" → 950. Prices are 2-decimal strings, so integer cents stay exact. */
export function toCents(value: string | null | undefined): number | null {
  if (value == null) return null;
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(value.trim());
  if (!match) return null;
  const [, sign, whole = "0", fraction = ""] = match;
  const cents =
    Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
  return sign ? -cents : cents;
}

export function fromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Sum 2-decimal price strings exactly; unpriced entries count as zero. */
export function sumMoney(values: (string | null | undefined)[]): string {
  return fromCents(values.reduce<number>((sum, v) => sum + (toCents(v) ?? 0), 0));
}

/** "9.5" → "9.50"; null/invalid → "—". */
export function formatMoney(value: string | null | undefined): string {
  const cents = toCents(value);
  return cents === null ? "—" : fromCents(cents);
}

/** "87.0000" → "87", "12.5000" → "12.5". Display-only rounding. */
export function formatPoints(
  value: string | null | undefined,
  fractionDigits = 2,
): string {
  if (value == null) return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return Number(n.toFixed(fractionDigits)).toString();
}

/** "2.00" → "2×" */
export function formatMultiplier(value: string | null | undefined): string {
  return value == null ? "—" : `${formatPoints(value)}×`;
}

// ───────────── Round deadlines ─────────────

/** Human countdown such as "2d 4h", "3h 12m", "8m" or "Locked". */
export function formatCountdown(deadline: string, now = Date.now()): string {
  const ms = Date.parse(deadline) - now;
  if (Number.isNaN(ms)) return "—";
  if (ms <= 0) return "Locked";
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${Math.max(1, minutes)}m`;
}

// ───────────── Squad helpers ─────────────

/** Stable fingerprint of the player set (ignores slots, lineup and captaincy). */
export function playerSetSignature(
  picks: readonly Pick<SquadPickInput | SquadPick, "tournamentPlayerId">[],
): string {
  return picks
    .map((pick) => pick.tournamentPlayerId)
    .sort()
    .join(",");
}

/** Players leaving the baseline squad. Captain/lineup-only edits return zero. */
export function countTransfers(
  baselinePlayerIds: readonly string[],
  picks: readonly Pick<SquadPickInput, "tournamentPlayerId">[],
): number {
  const next = new Set(picks.map((pick) => pick.tournamentPlayerId));
  return baselinePlayerIds.filter((id) => !next.has(id)).length;
}

// ───────────── Idempotency keys ─────────────

type CryptoLike = {
  randomUUID?: () => string;
  getRandomValues?: (array: Uint8Array) => Uint8Array;
};

/** RFC 4122 v4 UUID, usable as a transfer `requestId` on any runtime. */
export function createRequestId(): string {
  const crypto = (globalThis as { crypto?: CryptoLike }).crypto;
  if (typeof crypto?.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof crypto?.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++)
      bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10).join(""),
  ].join("-");
}

// ───────────── Error classification ─────────────

const hasStatus = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status;

/** 404 on participant routes: fantasy not open yet, or the user has no entry yet. */
export const isNotFound = (error: unknown) => hasStatus(error, 404);
/** 403: e.g. non-member reading a private group, or a scorer attempting a write. */
export const isForbidden = (error: unknown) => hasStatus(error, 403);
/** 409: stale version, locked round, frozen rules, exhausted invite, no squad yet… */
export const isConflict = (error: unknown) => hasStatus(error, 409);

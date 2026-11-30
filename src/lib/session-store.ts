"use client";

import type { SessionRecord } from "@/types/interview";

const STORAGE_KEY = "voiceprep_sessions_v1";
const MAX_STORED_SESSIONS = 25;

export function loadSessions(): SessionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SessionRecord =>
        Boolean(item && typeof item.id === "string" && typeof item.createdAt === "number")
    );
  } catch {
    return [];
  }
}

export function saveSession(record: SessionRecord): SessionRecord[] {
  if (typeof window === "undefined") return [record];
  const existing = loadSessions();
  const updated = [record, ...existing.filter((s) => s.id !== record.id)].slice(
    0,
    MAX_STORED_SESSIONS
  );
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function clearSessions(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  OperationType,
  db,
  handleFirestoreError,
  sanitizeId,
} from "@/integrations/firebase/client";
import { HISTORY_LIMIT, type HistoryRecord } from "@/lib/calc/history";

export type SyncedSettings = {
  dark?: boolean;
  lang?: string;
  autoCalc?: boolean;
  angle?: "deg" | "rad";
  sci?: boolean;
  currency?: string;
};

type FirestoreHistoryDoc = {
  ownerId: string;
  transcript: string;
  normalizedExpression: string;
  result: string;
  inputMethod: string;
  timestamp: number;
};

type FirestoreSettingsDoc = {
  ownerId: string;
  dark: boolean;
  lang: string;
  angle: "deg" | "rad";
  sci: boolean;
  currency: string;
};

const VALID_LANG_PATTERN = /^[a-zA-Z0-9-]+$/;
const VALID_CURRENCY_PATTERN = /^(none|[A-Z]{3})$/;

function normalizeHistoryDoc(id: string, data: FirestoreHistoryDoc): HistoryRecord {
  return {
    id,
    transcript: data.transcript ? data.transcript : null,
    normalizedExpression: data.normalizedExpression,
    result: data.result,
    inputMethod: data.inputMethod === "voice" ? "voice" : "manual",
    timestamp: Number(data.timestamp),
  };
}

function buildHistoryPayload(userId: string, record: HistoryRecord) {
  const transcript = (record.transcript ?? "").slice(0, 2000);
  const normalizedExpression = (record.normalizedExpression.trim() || "0").slice(0, 500);
  const result = (record.result.trim() || "0").slice(0, 120);
  const timestamp =
    Number.isFinite(record.timestamp) && record.timestamp > 0
      ? Math.min(Math.floor(record.timestamp), 9_999_999_999_999)
      : Date.now();
  return {
    ownerId: userId,
    transcript,
    normalizedExpression,
    result,
    inputMethod: record.inputMethod === "voice" ? ("voice" as const) : ("manual" as const),
    timestamp,
  };
}

function normalizeSettingsPayload(userId: string, settings: SyncedSettings) {
  const langCandidate = (settings.lang ?? "en-US").slice(0, 20);
  const lang =
    langCandidate.length >= 2 && VALID_LANG_PATTERN.test(langCandidate) ? langCandidate : "en-US";
  const currencyCandidate = (settings.currency ?? "none").slice(0, 10);
  const currency = VALID_CURRENCY_PATTERN.test(currencyCandidate) ? currencyCandidate : "none";
  return {
    ownerId: userId,
    dark: Boolean(settings.dark),
    lang,
    angle: settings.angle === "rad" ? ("rad" as const) : ("deg" as const),
    sci: Boolean(settings.sci),
    currency,
  };
}

export function historyFromSnapshotDocs(
  docs: Array<{ id: string; data: () => unknown }>,
): HistoryRecord[] {
  return docs
    .map((d) => normalizeHistoryDoc(d.id, d.data() as FirestoreHistoryDoc))
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, HISTORY_LIMIT);
}

export function settingsFromDocData(data: unknown): SyncedSettings | null {
  if (!data || typeof data !== "object") return null;
  const s = data as Partial<FirestoreSettingsDoc>;
  return {
    ...(typeof s.dark === "boolean" ? { dark: s.dark } : {}),
    ...(typeof s.lang === "string" ? { lang: s.lang } : {}),
    ...(s.angle === "deg" || s.angle === "rad" ? { angle: s.angle } : {}),
    ...(typeof s.sci === "boolean" ? { sci: s.sci } : {}),
    ...(typeof s.currency === "string" ? { currency: s.currency } : {}),
  };
}

/** Newest first, de-duplicated by id, capped to the history limit. */
export function mergeHistory(a: HistoryRecord[], b: HistoryRecord[]): HistoryRecord[] {
  const map = new Map<string, HistoryRecord>();
  for (const r of [...a, ...b]) map.set(r.id, r);
  return [...map.values()].sort((x, y) => y.timestamp - x.timestamp).slice(0, HISTORY_LIMIT);
}

export async function ensureUserProfile(userId: string, displayName: string | null) {
  const path = `users/${userId}`;
  const ref = doc(db, "users", userId);
  try {
    const existing = await getDoc(ref);
    const cleanName = (displayName ?? "").trim().slice(0, 60);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: userId,
        displayName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return cleanName || null;
    }
    const currentName = String((existing.data() as { displayName?: string }).displayName ?? "");
    return currentName || cleanName || null;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function uploadHistory(userId: string, list: HistoryRecord[]) {
  if (!list.length) return;
  const path = `users/${userId}/calc_history`;
  try {
    const batch = writeBatch(db);
    for (const r of list.slice(0, HISTORY_LIMIT)) {
      const recordId = sanitizeId(r.id);
      const ref = doc(db, "users", userId, "calc_history", recordId);
      const payload = buildHistoryPayload(userId, r);
      batch.set(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchHistory(userId: string): Promise<HistoryRecord[]> {
  const path = `users/${userId}/calc_history`;
  try {
    const q = query(
      collection(db, "users", userId, "calc_history"),
      where("ownerId", "==", userId),
      limit(HISTORY_LIMIT),
    );
    const snap = await getDocs(q);
    return historyFromSnapshotDocs(snap.docs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function clearCloudHistory(userId: string) {
  const path = `users/${userId}/calc_history`;
  try {
    const q = query(
      collection(db, "users", userId, "calc_history"),
      where("ownerId", "==", userId),
      limit(HISTORY_LIMIT),
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchSettings(userId: string): Promise<SyncedSettings | null> {
  const path = `users/${userId}/calc_settings/prefs`;
  try {
    const snap = await getDoc(doc(db, "users", userId, "calc_settings", "prefs"));
    return snap.exists() ? settingsFromDocData(snap.data()) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSettings(userId: string, settings: SyncedSettings) {
  const path = `users/${userId}/calc_settings/prefs`;
  const ref = doc(db, "users", userId, "calc_settings", "prefs");
  const payload = normalizeSettingsPayload(userId, settings);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        dark: payload.dark,
        lang: payload.lang,
        angle: payload.angle,
        sci: payload.sci,
        currency: payload.currency,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

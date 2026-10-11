export const HISTORY_KEY = "voicecalc.history.v1";
export const HISTORY_LIMIT = 100;

export type HistoryRecord = {
  id: string;
  transcript: string | null;
  normalizedExpression: string;
  result: string;
  inputMethod: "voice" | "manual";
  timestamp: number;
};

let memory: HistoryRecord[] = [];

function isRecord(r: unknown): r is HistoryRecord {
  const x = r as HistoryRecord;
  return !!x && typeof x.id === "string" && typeof x.normalizedExpression === "string" &&
    typeof x.result === "string" && (x.inputMethod === "voice" || x.inputMethod === "manual") &&
    typeof x.timestamp === "number";
}

export function loadHistory(storage: Storage | undefined = globalThis.localStorage): HistoryRecord[] {
  try {
    const raw = storage?.getItem(HISTORY_KEY);
    if (!raw) return memory;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("corrupt");
    memory = parsed.filter(isRecord).slice(0, HISTORY_LIMIT);
    return memory;
  } catch {
    try { storage?.removeItem(HISTORY_KEY); } catch { /* ignore */ }
    return memory;
  }
}

/** Returns false when persistence failed and only the in-memory copy was kept. */
export function saveHistory(list: HistoryRecord[], storage: Storage | undefined = globalThis.localStorage): boolean {
  memory = list.slice(0, HISTORY_LIMIT);
  try {
    storage?.setItem(HISTORY_KEY, JSON.stringify(memory));
    return true;
  } catch {
    return false;
  }
}

export function makeRecord(p: Omit<HistoryRecord, "id" | "timestamp">): HistoryRecord {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return { ...p, id, timestamp: Date.now() };
}

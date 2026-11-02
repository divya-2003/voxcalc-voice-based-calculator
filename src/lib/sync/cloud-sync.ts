import { supabase } from "@/integrations/supabase/client";
import { HISTORY_LIMIT, type HistoryRecord } from "@/lib/calc/history";

export type SyncedSettings = { dark?: boolean; lang?: string; autoCalc?: boolean; angle?: "deg" | "rad"; sci?: boolean; currency?: string };

type Row = { id: string; user_id: string; transcript: string | null; normalized_expression: string; result: string; input_method: string; ts: number };
const toRow = (r: HistoryRecord, user_id: string): Row => ({
  id: r.id, user_id, transcript: r.transcript, normalized_expression: r.normalizedExpression, result: r.result, input_method: r.inputMethod, ts: r.timestamp,
});
export const fromRow = (r: Row): HistoryRecord => ({
  id: r.id, transcript: r.transcript, normalizedExpression: r.normalized_expression, result: r.result,
  inputMethod: r.input_method === "voice" ? "voice" : "manual", timestamp: Number(r.ts),
});

/** Newest first, de-duplicated by id, capped to the history limit. */
export function mergeHistory(a: HistoryRecord[], b: HistoryRecord[]): HistoryRecord[] {
  const map = new Map<string, HistoryRecord>();
  for (const r of [...a, ...b]) map.set(r.id, r);
  return [...map.values()].sort((x, y) => y.timestamp - x.timestamp).slice(0, HISTORY_LIMIT);
}

export async function uploadHistory(userId: string, list: HistoryRecord[]) {
  if (!list.length) return;
  const { error } = await supabase.from("calc_history").upsert(list.map((r) => toRow(r, userId)), { onConflict: "user_id,id" });
  if (error) throw error;
}

export async function fetchHistory(): Promise<HistoryRecord[]> {
  const { data, error } = await supabase.from("calc_history").select("*").order("ts", { ascending: false }).limit(HISTORY_LIMIT);
  if (error) throw error;
  return (data as Row[]).map(fromRow);
}

export async function clearCloudHistory(userId: string) {
  const { error } = await supabase.from("calc_history").delete().eq("user_id", userId);
  if (error) throw error;
}

export async function fetchSettings(): Promise<SyncedSettings | null> {
  const { data, error } = await supabase.from("calc_settings").select("settings").maybeSingle();
  if (error) throw error;
  return (data?.settings as SyncedSettings | undefined) ?? null;
}

export async function saveSettings(userId: string, settings: SyncedSettings) {
  const { error } = await supabase.from("calc_settings").upsert({ user_id: userId, settings, updated_at: new Date().toISOString() });
  if (error) throw error;
}

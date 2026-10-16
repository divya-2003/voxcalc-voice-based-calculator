import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { HistoryRecord } from "@/lib/calc/history";
import { fetchHistory, fetchSettings, mergeHistory, saveSettings, uploadHistory, type SyncedSettings } from "@/lib/sync/cloud-sync";

export type SyncState = "off" | "syncing" | "synced" | "error";

/** Signs-in aware sync: merges local + cloud history on sign-in, live-updates from other devices. */
export function useCloudSync(opts: {
  getLocal: () => HistoryRecord[];
  setHistory: (h: HistoryRecord[]) => void;
  settings: SyncedSettings;
  applySettings: (s: SyncedSettings) => void;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [state, setState] = useState<SyncState>("off");
  const ready = useRef(false);
  const o = useRef(opts); o.current = opts;

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "INITIAL_SESSION") setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    ready.current = false;
    if (!userId) { setState("off"); setName(null); return; }
    let cancelled = false;
    const pull = async () => {
      const merged = mergeHistory(o.current.getLocal(), await fetchHistory());
      if (!cancelled) o.current.setHistory(merged);
    };
    (async () => {
      setState("syncing");
      try {
        const { data: p } = await supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle();
        if (!cancelled) setName(p?.display_name ?? null);
        await uploadHistory(userId, o.current.getLocal());
        await pull();
        const s = await fetchSettings();
        if (cancelled) return;
        if (s) o.current.applySettings(s); else await saveSettings(userId, o.current.settings);
        ready.current = true; setState("synced");
      } catch { if (!cancelled) setState("error"); }
    })();
    const ch = supabase.channel(`sync-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "calc_history", filter: `user_id=eq.${userId}` }, (pl) => {
        if (pl.eventType === "DELETE") fetchHistory().then((h) => !cancelled && o.current.setHistory(h)).catch(() => {});
        else pull().catch(() => {});
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "calc_settings", filter: `user_id=eq.${userId}` }, (pl) => {
        const s = (pl.new as { settings?: SyncedSettings } | null)?.settings;
        if (s) o.current.applySettings(s);
      })
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(ch); };
  }, [userId]);

  // Push settings changes (debounced) once the first sync finished.
  const key = JSON.stringify(opts.settings);
  useEffect(() => {
    if (!userId || !ready.current) return;
    const t = setTimeout(() => { saveSettings(userId, JSON.parse(key)).catch(() => setState("error")); }, 600);
    return () => clearTimeout(t);
  }, [key, userId]);

  return { userId, name, state, signOut: () => supabase.auth.signOut() };
}

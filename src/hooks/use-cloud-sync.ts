import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut as firebaseSignOut } from "firebase/auth";
import { collection, doc, limit, onSnapshot, query, where } from "firebase/firestore";
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  sanitizeId,
} from "@/integrations/firebase/client";
import { HISTORY_LIMIT, type HistoryRecord } from "@/lib/calc/history";
import {
  ensureUserProfile,
  fetchHistory,
  fetchSettings,
  historyFromSnapshotDocs,
  mergeHistory,
  saveSettings,
  settingsFromDocData,
  uploadHistory,
  type SyncedSettings,
} from "@/lib/sync/cloud-sync";

export type SyncState = "off" | "syncing" | "synced" | "error";

/** Signs-in aware Firestore sync: merges local + cloud history on sign-in, live-updates across devices. */
export function useCloudSync(opts: {
  getLocal: () => HistoryRecord[];
  setHistory: (h: HistoryRecord[]) => void;
  settings: SyncedSettings;
  applySettings: (s: SyncedSettings) => void;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [state, setState] = useState<SyncState>("off");
  const ready = useRef(false);
  const lastSavedKey = useRef("");
  const o = useRef(opts);
  o.current = opts;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUserId(user?.uid ?? null);
      setDisplayName(user?.displayName ?? null);
      setEmailVerified(Boolean(user?.emailVerified));
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    ready.current = false;
    lastSavedKey.current = "";
    if (!authReady || !userId || !emailVerified) {
      setState("off");
      setName(null);
      return;
    }

    let cancelled = false;
    const historyPath = `users/${userId}/calc_history`;
    const settingsPath = `users/${userId}/calc_settings/prefs`;

    (async () => {
      setState("syncing");
      try {
        const profileName = await ensureUserProfile(userId, displayName);
        if (!cancelled) setName(profileName);

        const cloud = await fetchHistory(userId);
        const cloudIds = new Set(cloud.map((item) => sanitizeId(item.id)));
        const missingLocal = o.current
          .getLocal()
          .filter((item) => !cloudIds.has(sanitizeId(item.id)));
        if (missingLocal.length > 0) {
          await uploadHistory(userId, missingLocal);
        }
        if (cancelled) return;
        o.current.setHistory(mergeHistory(o.current.getLocal(), cloud));

        const s = await fetchSettings(userId);
        if (cancelled) return;
        if (s) {
          lastSavedKey.current = JSON.stringify({
            dark: Boolean(s.dark),
            lang: s.lang ?? "en-US",
            angle: s.angle === "rad" ? "rad" : "deg",
            sci: Boolean(s.sci),
            currency: s.currency ?? "none",
          });
          o.current.applySettings(s);
        } else {
          const initial = o.current.settings;
          await saveSettings(userId, initial);
          lastSavedKey.current = JSON.stringify({
            dark: Boolean(initial.dark),
            lang: initial.lang ?? "en-US",
            angle: initial.angle === "rad" ? "rad" : "deg",
            sci: Boolean(initial.sci),
            currency: initial.currency ?? "none",
          });
        }
        ready.current = true;
        setState("synced");
      } catch (err) {
        console.error("Cloud sync error", err);
        if (!cancelled) setState("error");
      }
    })();

    const historyQuery = query(
      collection(db, "users", userId, "calc_history"),
      where("ownerId", "==", userId),
      limit(HISTORY_LIMIT),
    );
    const unsubHistory = onSnapshot(
      historyQuery,
      (snapshot) => {
        if (cancelled || !ready.current) return;
        const cloud = historyFromSnapshotDocs(snapshot.docs);
        o.current.setHistory(cloud);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, historyPath);
      },
    );

    const unsubSettings = onSnapshot(
      doc(db, "users", userId, "calc_settings", "prefs"),
      (snapshot) => {
        if (cancelled || !snapshot.exists()) return;
        const s = settingsFromDocData(snapshot.data());
        if (s) {
          lastSavedKey.current = JSON.stringify({
            dark: Boolean(s.dark),
            lang: s.lang ?? "en-US",
            angle: s.angle === "rad" ? "rad" : "deg",
            sci: Boolean(s.sci),
            currency: s.currency ?? "none",
          });
          o.current.applySettings(s);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, settingsPath);
      },
    );

    return () => {
      cancelled = true;
      unsubHistory();
      unsubSettings();
    };
  }, [authReady, userId, emailVerified, displayName]);

  // Push settings changes (debounced >= 1.2s) once initial sync completes, skipping no-op writes.
  const normalizedKey = JSON.stringify({
    dark: Boolean(opts.settings.dark),
    lang: opts.settings.lang ?? "en-US",
    angle: opts.settings.angle === "rad" ? "rad" : "deg",
    sci: Boolean(opts.settings.sci),
    currency: opts.settings.currency ?? "none",
  });
  useEffect(() => {
    if (!authReady || !userId || !emailVerified || !ready.current) return;
    if (normalizedKey === lastSavedKey.current) return;
    const t = setTimeout(() => {
      lastSavedKey.current = normalizedKey;
      saveSettings(userId, JSON.parse(normalizedKey) as SyncedSettings).catch(() =>
        setState("error"),
      );
    }, 1200);
    return () => clearTimeout(t);
  }, [normalizedKey, authReady, userId, emailVerified]);

  return {
    userId: authReady && emailVerified ? userId : null,
    name,
    state,
    authReady,
    signOut: () => firebaseSignOut(auth),
  };
}

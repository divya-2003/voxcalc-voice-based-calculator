import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { FileImage, LoaderCircle, Plus, Save, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OperationType, db, handleFirestoreError } from "@/integrations/firebase/client";
import { extractFinanceImage } from "@/lib/finance.functions";
import { summarizeTransactions, type FinancePeriod, type FinanceRecord } from "@/lib/finance";
import { cn } from "@/lib/utils";

type EntryDraft = Omit<FinanceRecord, "id"> & { id: string };
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const fieldClass = "h-9 min-w-0 rounded-md border-border bg-background text-sm";

function validateRow(row: {
  transaction_date: string;
  amount: number;
  description: string;
}): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(row.transaction_date) &&
    Number.isFinite(row.amount) &&
    row.amount > 0 &&
    row.amount <= 1_000_000_000_000 &&
    row.description.trim().length > 0 &&
    row.description.trim().length <= 240
  );
}

export function FinanceManager({ userId }: { userId: string | null }) {
  const extract = useServerFn(extractFinanceImage);
  const picker = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<FinanceRecord[]>([]);
  const [pending, setPending] = useState<EntryDraft[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [source, setSource] = useState<"receipt" | "statement">("statement");
  const [period, setPeriod] = useState<FinancePeriod>("month");
  const [periodDate, setPeriodDate] = useState(today);
  const [form, setForm] = useState<{
    date: string;
    direction: "credit" | "debit";
    amount: string;
    description: string;
  }>({ date: today(), direction: "debit", amount: "", description: "" });
  const [loading, setLoading] = useState(false);
  const [reading, setReading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const summary = useMemo(
    () => summarizeTransactions(items, period, periodDate),
    [items, period, periodDate],
  );

  useEffect(() => {
    if (!userId) {
      setItems([]);
      return;
    }
    const path = `users/${userId}/finance_transactions`;
    setLoading(true);
    const liveQuery = query(
      collection(db, "users", userId, "finance_transactions"),
      where("ownerId", "==", userId),
      limit(500),
    );
    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const records: FinanceRecord[] = snapshot.docs
          .map((d): FinanceRecord => {
            const data = d.data() as Omit<FinanceRecord, "id">;
            return {
              id: d.id,
              transaction_date: data.transaction_date,
              direction: data.direction === "credit" ? "credit" : "debit",
              amount: Number(data.amount),
              description: data.description,
              source:
                data.source === "receipt" || data.source === "statement" ? data.source : "manual",
            };
          })
          .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));
        setItems(records);
        setLoading(false);
      },
      (snapshotError) => {
        setError("Your saved entries could not be loaded.");
        setLoading(false);
        handleFirestoreError(snapshotError, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [userId]);

  const saveManual = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!userId) return;
    const amount = Number(form.amount);
    const description = form.description.trim().slice(0, 240);
    if (!validateRow({ transaction_date: form.date, amount, description })) {
      setError("Enter an exact date, description, and amount above zero.");
      return;
    }
    setError("");
    setLoading(true);
    const path = `users/${userId}/finance_transactions`;
    try {
      await addDoc(collection(db, "users", userId, "finance_transactions"), {
        ownerId: userId,
        transaction_date: form.date,
        direction: form.direction,
        amount,
        description,
        source: "manual",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setForm({ date: today(), direction: "debit", amount: "", description: "" });
    } catch (insertError) {
      setError("This entry could not be saved. Please try again.");
      handleFirestoreError(insertError, OperationType.CREATE, path);
    } finally {
      setLoading(false);
    }
  };

  const onImage = async (file: File | undefined) => {
    if (!file || !userId) return;
    setError("");
    setNotes([]);
    setPending([]);
    if (!(file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp")) {
      setError("Choose a JPG, PNG, or WebP screenshot.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose an image smaller than 5 MB.");
      return;
    }
    setReading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("The selected image could not be opened."));
        reader.onload = () =>
          typeof reader.result === "string"
            ? resolve(reader.result)
            : reject(new Error("The selected image could not be opened."));
        reader.readAsDataURL(file);
      });
      const result = await extract({ data: { dataUrl, source } });
      setNotes(result.notes);
      setPending(
        result.transactions.map((transaction) => ({
          ...transaction,
          id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
          transaction_date: transaction.date ?? "",
          source,
        })),
      );
      if (!result.transactions.length && !result.notes.length) {
        setNotes(["No dated transactions were detected. You can enter one manually below."]);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The screenshot could not be read. Try another image.",
      );
    } finally {
      setReading(false);
      if (picker.current) picker.current.value = "";
    }
  };

  const updateDraft = (id: string, patch: Partial<EntryDraft>) =>
    setPending((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  const saveReviewed = async () => {
    if (!userId || !pending.length) return;
    const invalid = pending.some(
      (row) =>
        !validateRow({
          transaction_date: row.transaction_date,
          amount: Number(row.amount),
          description: row.description,
        }),
    );
    if (invalid) {
      setError(
        "Review every suggested row and add a real date, description, and positive amount before saving.",
      );
      return;
    }
    setSavingDraft(true);
    setError("");
    const path = `users/${userId}/finance_transactions`;
    try {
      const batch = writeBatch(db);
      for (const row of pending) {
        const ref = doc(collection(db, "users", userId, "finance_transactions"));
        batch.set(ref, {
          ownerId: userId,
          transaction_date: row.transaction_date,
          direction: row.direction,
          amount: Number(row.amount),
          description: row.description.trim().slice(0, 240),
          source: row.source,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setPending([]);
      setNotes(["Reviewed transactions saved to your account."]);
    } catch (insertError) {
      setError("The reviewed entries could not be saved. Please try again.");
      handleFirestoreError(insertError, OperationType.WRITE, path);
    } finally {
      setSavingDraft(false);
    }
  };

  const updateSaved = async (row: FinanceRecord) => {
    if (!userId) return;
    if (
      !validateRow({
        transaction_date: row.transaction_date,
        amount: Number(row.amount),
        description: row.description,
      })
    ) {
      setError("Enter a valid date, description, and positive amount before updating.");
      return;
    }
    setBusyIds((ids) => [...ids, row.id]);
    setError("");
    const path = `users/${userId}/finance_transactions/${row.id}`;
    try {
      await updateDoc(doc(db, "users", userId, "finance_transactions", row.id), {
        transaction_date: row.transaction_date,
        direction: row.direction,
        amount: Number(row.amount),
        description: row.description.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });
    } catch (updateError) {
      setError("This entry could not be updated.");
      handleFirestoreError(updateError, OperationType.UPDATE, path);
    } finally {
      setBusyIds((ids) => ids.filter((id) => id !== row.id));
    }
  };

  const deleteSaved = async (id: string) => {
    if (!userId) return;
    setBusyIds((ids) => [...ids, id]);
    setError("");
    const path = `users/${userId}/finance_transactions/${id}`;
    try {
      await deleteDoc(doc(db, "users", userId, "finance_transactions", id));
    } catch (deleteError) {
      setError("This entry could not be deleted.");
      handleFirestoreError(deleteError, OperationType.DELETE, path);
    } finally {
      setBusyIds((ids) => ids.filter((itemId) => itemId !== id));
    }
  };

  if (!userId) {
    return (
      <section aria-label="Credit and debit records" className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Credit &amp; debit</h2>
        <p className="text-sm text-muted-foreground">
          Sign in to save dated finance records and see them on your other devices.
        </p>
        <Button asChild>
          <Link to="/auth">Sign in to sync</Link>
        </Button>
      </section>
    );
  }

  return (
    <section aria-label="Credit and debit records" className="space-y-4 pb-4">
      <header>
        <h2 className="font-display text-lg font-semibold">Credit &amp; debit</h2>
        <p className="text-xs text-muted-foreground">
          Dated entries saved to your account and shared across signed-in devices.
        </p>
      </header>

      <div className="grid grid-cols-3 gap-2" aria-live="polite">
        {[
          ["Credit", summary.credits, "text-success"],
          ["Debit", summary.debits, "text-destructive"],
          ["Net", summary.balance, "text-foreground"],
        ].map(([label, amount, color]) => (
          <div key={String(label)} className="min-w-0 border-y border-border py-2">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className={cn("break-all font-mono text-sm font-semibold", color)}>
              {Number(amount).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Summary period"
          className="inline-flex rounded-md border border-border p-0.5"
        >
          {(["day", "month", "year"] as const).map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={period === value ? "secondary" : "ghost"}
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
              className="h-7 px-2.5 capitalize"
            >
              {value}
            </Button>
          ))}
        </div>
        <Input
          type="date"
          aria-label="Select summary date"
          value={periodDate}
          onChange={(event) => setPeriodDate(event.target.value)}
          className="h-8 w-auto min-w-0 text-xs"
        />
      </div>

      <form onSubmit={saveManual} className="space-y-2 border-y border-border py-3">
        <h3 className="text-sm font-semibold">Add an entry</h3>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
          <Input
            required
            type="date"
            aria-label="New entry exact date"
            value={form.date}
            onChange={(event) => setForm((value) => ({ ...value, date: event.target.value }))}
            className={fieldClass}
          />
          <select
            aria-label="New entry type"
            value={form.direction}
            onChange={(event) =>
              setForm((value) => ({
                ...value,
                direction: event.target.value as "credit" | "debit",
              }))
            }
            className={cn(fieldClass, "rounded-md border px-3")}
          >
            <option value="credit">Credit / received</option>
            <option value="debit">Debit / paid</option>
          </select>
          <Input
            required
            min="0.01"
            step="0.01"
            type="number"
            aria-label="New entry amount"
            placeholder="Amount"
            value={form.amount}
            onChange={(event) => setForm((value) => ({ ...value, amount: event.target.value }))}
            className={fieldClass}
          />
          <Input
            required
            maxLength={240}
            aria-label="New entry description"
            placeholder="Description"
            value={form.description}
            onChange={(event) =>
              setForm((value) => ({ ...value, description: event.target.value }))
            }
            className={fieldClass}
          />
        </div>
        <Button type="submit" size="sm" disabled={loading}>
          <Plus /> Save entry
        </Button>
      </form>

      <div className="space-y-2 border-b border-border pb-3">
        <h3 className="text-sm font-semibold">Read a screenshot</h3>
        <p className="text-xs text-muted-foreground">
          Suggestions are not saved until you review and confirm every date and amount. The image
          is processed for extraction and not saved by VoiceCalc.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Screenshot type"
            value={source}
            onChange={(event) => setSource(event.target.value as "receipt" | "statement")}
            className="h-9 rounded-md border border-border bg-background px-2 text-sm"
          >
            <option value="statement">Bank statement</option>
            <option value="receipt">Receipt</option>
          </select>
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label="Choose a receipt or statement screenshot"
            onChange={(event) => {
              void onImage(event.target.files?.[0]);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={reading}
            onClick={() => picker.current?.click()}
          >
            {reading ? (
              <LoaderCircle className="animate-spin motion-reduce:animate-none" />
            ) : (
              <Upload />
            )}{" "}
            {reading ? "Reading…" : "Choose screenshot"}
          </Button>
          <span className="text-xs text-muted-foreground">JPG, PNG, WebP · up to 5 MB</span>
        </div>
        {reading && (
          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
            <FileImage className="h-4 w-4" /> Checking visible transactions. No entries are being
            saved yet.
          </p>
        )}
        {notes.map((note, index) => (
          <p key={`${index}-${note}`} role="status" className="text-xs text-muted-foreground">
            {note}
          </p>
        ))}
        {pending.length > 0 && (
          <div className="space-y-3 pt-1">
            <p className="text-xs font-medium">
              Review {pending.length} suggested {pending.length === 1 ? "entry" : "entries"}
            </p>
            {pending.map((row) => (
              <article key={row.id} className="space-y-2 border-t border-border pt-2">
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
                  <Input
                    required
                    type="date"
                    aria-label={`Exact date for ${row.description}`}
                    value={row.transaction_date}
                    onChange={(event) =>
                      updateDraft(row.id, { transaction_date: event.target.value })
                    }
                    className={fieldClass}
                  />
                  <select
                    aria-label={`Credit or debit for ${row.description}`}
                    value={row.direction}
                    onChange={(event) =>
                      updateDraft(row.id, {
                        direction: event.target.value as "credit" | "debit",
                      })
                    }
                    className={cn(fieldClass, "rounded-md border px-3")}
                  >
                    <option value="credit">Credit</option>
                    <option value="debit">Debit</option>
                  </select>
                  <Input
                    required
                    min="0.01"
                    step="0.01"
                    type="number"
                    aria-label={`Amount for ${row.description}`}
                    value={row.amount}
                    onChange={(event) => updateDraft(row.id, { amount: Number(event.target.value) })}
                    className={fieldClass}
                  />
                  <Input
                    required
                    maxLength={240}
                    aria-label={`Description for ${row.description}`}
                    value={row.description}
                    onChange={(event) => updateDraft(row.id, { description: event.target.value })}
                    className={fieldClass}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove suggestion ${row.description}`}
                  onClick={() => setPending((rows) => rows.filter((item) => item.id !== row.id))}
                >
                  <Trash2 /> Remove
                </Button>
              </article>
            ))}
            <Button
              type="button"
              size="sm"
              disabled={savingDraft || pending.length === 0}
              onClick={() => void saveReviewed()}
            >
              {savingDraft ? (
                <LoaderCircle className="animate-spin motion-reduce:animate-none" />
              ) : (
                <Save />
              )}{" "}
              {savingDraft ? "Saving…" : "Save reviewed entries"}
            </Button>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Entries for this {period}</h3>
        {loading && (
          <p role="status" className="text-xs text-muted-foreground">
            Loading account entries…
          </p>
        )}
        {!loading && summary.items.length === 0 && (
          <p className="text-sm text-muted-foreground">No entries for this {period}.</p>
        )}
        {summary.items.map((row) => (
          <article key={row.id} className="space-y-2 border-t border-border py-2">
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
              <Input
                type="date"
                aria-label={`Date for ${row.description}`}
                value={row.transaction_date}
                onChange={(event) =>
                  setItems((list) =>
                    list.map((item) =>
                      item.id === row.id ? { ...item, transaction_date: event.target.value } : item,
                    ),
                  )
                }
                className={fieldClass}
              />
              <select
                aria-label={`Type for ${row.description}`}
                value={row.direction}
                onChange={(event) =>
                  setItems((list) =>
                    list.map((item) =>
                      item.id === row.id
                        ? { ...item, direction: event.target.value as "credit" | "debit" }
                        : item,
                    ),
                  )
                }
                className={cn(fieldClass, "rounded-md border px-3")}
              >
                <option value="credit">Credit</option>
                <option value="debit">Debit</option>
              </select>
              <Input
                min="0.01"
                step="0.01"
                type="number"
                aria-label={`Amount for ${row.description}`}
                value={row.amount}
                onChange={(event) =>
                  setItems((list) =>
                    list.map((item) =>
                      item.id === row.id ? { ...item, amount: Number(event.target.value) } : item,
                    ),
                  )
                }
                className={fieldClass}
              />
              <Input
                maxLength={240}
                aria-label={`Description for ${row.description}`}
                value={row.description}
                onChange={(event) =>
                  setItems((list) =>
                    list.map((item) =>
                      item.id === row.id ? { ...item, description: event.target.value } : item,
                    ),
                  )
                }
                className={fieldClass}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {row.source === "manual" ? "Manual entry" : `From ${row.source}`}
              </span>
              <div className="flex gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busyIds.includes(row.id)}
                  aria-label={`Save changes to ${row.description}`}
                  onClick={() => void updateSaved(row)}
                >
                  <Save /> Update
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={busyIds.includes(row.id)}
                  aria-label={`Delete ${row.description}`}
                  onClick={() => void deleteSaved(row.id)}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
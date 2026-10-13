import { Mic, Keyboard, Trash2, Download } from "lucide-react";
import { downloadCsv } from "@/lib/calc/csv";
import type { HistoryRecord } from "@/lib/calc/history";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function HistoryList({ items, pretty, onRecall, onClear, persisted }: {
  items: HistoryRecord[];
  pretty: (e: string) => string;
  onRecall: (r: HistoryRecord) => void;
  onClear: () => void;
  persisted: boolean;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold">History</h2>
        <div className="flex items-center gap-1">
        <button disabled={!items.length} onClick={() => downloadCsv(items)} aria-label="Export history as CSV"
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
          <Download className="h-3.5 w-3.5" /> CSV
        </button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button disabled={!items.length}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Clear all history?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes {items.length} saved calculation{items.length === 1 ? "" : "s"} from this browser. Your current calculation and settings stay as they are.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={onClear}>Clear history</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        </div>
      </div>
      {!persisted && <p className="mb-2 text-xs text-warning">Browser storage unavailable — history is kept only for this session.</p>}
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No calculations yet.</p>
      ) : (
        <ul className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
          {items.map((r) => (
            <li key={r.id}>
              <button onClick={() => onRecall(r)}
                aria-label={`Recall ${pretty(r.normalizedExpression)} equals ${r.result}`}
                className="w-full rounded-lg border border-transparent p-2.5 text-left transition-colors hover:border-border hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none">
                <div className="break-all font-mono text-xs text-muted-foreground">{pretty(r.normalizedExpression)}</div>
                <div className="break-all font-mono text-lg font-semibold">= {r.result}</div>
                {r.transcript && <div className="truncate text-xs italic text-muted-foreground">“{r.transcript}”</div>}
                <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 ${r.inputMethod === "voice" ? "bg-listening/15 text-listening" : "bg-primary/15 text-primary"}`}>
                    {r.inputMethod === "voice" ? <Mic className="h-3 w-3" /> : <Keyboard className="h-3 w-3" />}
                    {r.inputMethod === "voice" ? "Voice" : "Manual"}
                  </span>
                  <time dateTime={new Date(r.timestamp).toISOString()}>
                    {new Date(r.timestamp).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </time>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

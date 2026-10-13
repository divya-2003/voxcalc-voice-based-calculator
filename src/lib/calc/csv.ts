import type { HistoryRecord } from "./history";

const cell = (v: string) => (/[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? "'" : "") + v.replace(/"/g, '""')}"` : v);

export function historyToCsv(items: HistoryRecord[]): string {
  const rows = [["Expression", "Result", "Timestamp", "Input method", "Transcript"]];
  for (const r of items) rows.push([r.normalizedExpression, r.result, new Date(r.timestamp).toISOString(), r.inputMethod === "voice" ? "Voice" : "Manual", r.transcript ?? ""]);
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(items: HistoryRecord[]) {
  const blob = new Blob(["\uFEFF" + historyToCsv(items)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `voicecalc-history-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import { describe, it, expect, vi } from "vitest";
vi.mock("@/integrations/firebase/client", () => ({
  db: {},
  auth: { currentUser: null },
  OperationType: {
    CREATE: "create",
    UPDATE: "update",
    DELETE: "delete",
    LIST: "list",
    GET: "get",
    WRITE: "write",
  },
  handleFirestoreError: (err: unknown) => {
    throw err;
  },
  sanitizeId: (raw: string) => raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128),
}));
import { mergeHistory } from "@/lib/sync/cloud-sync";

const r = (id: string, t: number) => ({ id, transcript: null, normalizedExpression: "1+1", result: "2", inputMethod: "manual" as const, timestamp: t });

describe("history merge across devices", () => {
  it("keeps one copy of each calculation, newest first", () => {
    const out = mergeHistory([r("a", 1), r("b", 3)], [r("b", 3), r("c", 2)]);
    expect(out.map((x) => x.id)).toEqual(["b", "c", "a"]);
  });
  it("caps at 100 entries", () => {
    const many = Array.from({ length: 150 }, (_, i) => r(String(i), i));
    expect(mergeHistory(many, [])).toHaveLength(100);
  });
});

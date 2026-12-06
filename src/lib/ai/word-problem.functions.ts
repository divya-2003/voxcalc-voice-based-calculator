import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type WordProblemResult =
  | { ok: true; expression: string; steps: string[]; summary: string }
  | { ok: false; error: string };

export const solveWordProblem = createServerFn({ method: "POST" })
  .inputValidator((d: { text: string; currency?: string }) =>
    z.object({
      text: z.string().trim().min(1).max(2000),
      currency: z.string().regex(/^[A-Z]{3}$/).optional(),
      imageDataUrl: z.string().max(7_000_000).regex(/^data:image\/(?:jpeg|png|webp);base64,/).optional(),
    }).parse(d))
  .handler(async ({ data }): Promise<WordProblemResult> => {
    const { runWordProblem } = await import("./word-problem.server");
    return runWordProblem(data.text, data.currency, data.imageDataUrl);
  });

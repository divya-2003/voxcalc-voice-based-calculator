import { createOpenAI } from "@ai-sdk/openai";
import { streamText, Output, NoObjectGeneratedError, APICallError } from "ai";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { createLovableAiGatewayRunIdFetch } from "./run-id.server";
import type { WordProblemResult } from "./word-problem.functions";

const schema = z.object({
  expression: z.string(),
  steps: z.array(z.string()),
  summary: z.string(),
});

const INSTRUCTIONS = `You convert word problems or plain-language calculation requests into ONE calculator expression.
Allowed syntax only: numbers, + - * / ^ % ! ( ), functions sqrt( sin( cos( tan( asin( acos( atan( log( ln( abs(, constants pi and e. Angles are in degrees.
No variables, units, commas in numbers, "=" or words in the expression. If the request is not a calculation, return an empty expression and explain in summary.
steps: short numbered-free sentences explaining how the expression was built and evaluated step by step (max 6).
summary: one sentence stating what the final number represents.`;

export async function runWordProblem(text: string, currency?: string, imageDataUrl?: string): Promise<WordProblemResult> {
  if (imageDataUrl) return runWordProblemFromImage(text, currency, imageDataUrl);
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return { ok: false, error: "AI is not configured for this app." };
  const runId = createLovableAiGatewayRunIdFetch();
  const provider = createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: runId.fetch,
  });
  try {
    const result = streamText({
      model: provider.responses("openai/gpt-6-astra"),
      instructions: INSTRUCTIONS + (currency ? `\nThe user wants money answers in ${currency}; mention ${currency} in the summary. Do not convert currencies — keep the numbers as given.` : ""),
      messages: [{ role: "user", content: text }],
      output: Output.object({ schema }),
      maxRetries: 0,
      providerOptions: {
        openai: {
          forceReasoning: true,
          reasoningEffort: "low",
          reasoningSummary: "auto",
          store: false,
          include: ["reasoning.encrypted_content"],
        },
      },
    });
    let out: z.infer<typeof schema>;
    try {
      out = await result.output;
    } catch (e) {
      if (NoObjectGeneratedError.isInstance(e) && e.text) out = schema.parse(JSON.parse(e.text));
      else throw e;
    }
    const expression = out.expression.replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "pi");
    if (!expression) return { ok: false, error: out.summary || "That doesn't look like a calculation." };
    return { ok: true, expression, steps: out.steps.slice(0, 8), summary: out.summary };
  } catch (e) {
    const status = APICallError.isInstance(e) ? e.statusCode : undefined;
    if (status === 429) return { ok: false, error: "Too many requests right now. Please wait a moment and try again." };
    if (status === 402) return { ok: false, error: "AI credits have run out for this workspace." };
    if (status === 403) return { ok: false, error: "AI access is not available for this request." };
    console.error("word problem failed", e);
    return { ok: false, error: "Couldn't solve that right now. Please try again." };
  }
}

async function runWordProblemFromImage(text: string, currency: string | undefined, imageDataUrl: string): Promise<WordProblemResult> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: INSTRUCTIONS + (currency ? `\nThe user wants money answers in ${currency}; mention ${currency} in the summary. Do not convert currencies — keep the numbers as given.` : "") +
        " Read the math problem from the attached image. If the image is unreadable or is not a calculation, return an empty expression and explain that in the summary. Never guess unclear values.",
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: text.trim() || "Solve the math problem shown in this image." },
          { type: "input_image", image_url: imageDataUrl, detail: "high" },
        ],
      }],
      text: {
        format: {
          type: "json_schema",
          name: "word_problem_solution",
          strict: true,
          schema: {
            type: "object",
            properties: {
              expression: { type: "string" },
              steps: { type: "array", items: { type: "string" } },
              summary: { type: "string" },
            },
            required: ["expression", "steps", "summary"],
            additionalProperties: false,
          },
        },
      },
      reasoning: { effort: "low" },
    });
    let responseText = "";
    for await (const event of stream) {
      if (event.type !== "response.completed") continue;
      for (const item of event.response.output) {
        if (item.type !== "message") continue;
        for (const part of item.content) if (part.type === "output_text") responseText += part.text;
      }
    }
    if (!responseText) throw new Error("No structured response was returned.");
    const out = schema.parse(JSON.parse(responseText));
    const expression = out.expression.replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "pi");
    if (!expression) return { ok: false, error: out.summary || "That doesn't look like a calculation." };
    return { ok: true, expression, steps: out.steps.slice(0, 8), summary: out.summary };
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("word problem image solve failed", {
        code: error.code,
        httpStatus: error.httpStatus,
        outcome: error.outcome,
        recovery: error.recovery,
        requestId: error.ids?.requestId,
      });
      if (error.httpStatus === 429) return { ok: false, error: "Too many requests right now. Please wait a moment and try again." };
      if (error.httpStatus === 402) return { ok: false, error: "AI credits have run out for this workspace." };
      if (error.httpStatus === 403) return { ok: false, error: "AI access is not available for this request." };
      return { ok: false, error: "Couldn't read that photo clearly. Try another image or type the question." };
    }
    console.error("word problem image solve returned an invalid result.");
    return { ok: false, error: "Couldn't read that photo clearly. Try another image or type the question." };
  }
}

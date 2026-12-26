import { z } from "zod";
import { extractGeminiErrorMessage, getGeminiClient, parseDataUrl } from "./gemini.server";
import type { WordProblemResult } from "./word-problem.functions";

const schema = z.object({
  expression: z.string(),
  steps: z.array(z.string()),
  summary: z.string(),
});

const WORD_PROBLEM_JSON_SCHEMA = {
  type: "object",
  properties: {
    expression: {
      type: "string",
      description:
        "ONE calculator expression using only numbers, + - * / ^ % ! ( ), sqrt(, sin(, cos(, tan(, asin(, acos(, atan(, log(, ln(, abs(, pi, e. Empty string if not a calculation.",
    },
    steps: {
      type: "array",
      items: { type: "string" },
      description: "Short sentences explaining how the expression was built and evaluated (max 6).",
    },
    summary: {
      type: "string",
      description: "One sentence stating what the final number represents.",
    },
  },
  required: ["expression", "steps", "summary"],
};

const INSTRUCTIONS = `You convert word problems or plain-language calculation requests into ONE calculator expression.
Allowed syntax only: numbers, + - * / ^ % ! ( ), functions sqrt( sin( cos( tan( asin( acos( atan( log( ln( abs(, constants pi and e. Angles are in degrees.
No variables, units, commas in numbers, "=" or words in the expression. If the request is not a calculation, return an empty expression and explain in summary.
steps: short numbered-free sentences explaining how the expression was built and evaluated step by step (max 6).
summary: one sentence stating what the final number represents.`;

export async function runWordProblem(
  text: string,
  currency?: string,
  imageDataUrl?: string,
): Promise<WordProblemResult> {
  try {
    const ai = getGeminiClient();
    const currencyNote = currency
      ? `\nThe user wants money answers in ${currency}; mention ${currency} in the summary. Do not convert currencies — keep the numbers as given.`
      : "";

    const systemInstruction = imageDataUrl
      ? `${INSTRUCTIONS}${currencyNote}\nRead the math problem from the attached image. If the image is unreadable or is not a calculation, return an empty expression and explain that in the summary. Never guess unclear values.`
      : `${INSTRUCTIONS}${currencyNote}`;

    const input = imageDataUrl
      ? (() => {
          const { mimeType, base64 } = parseDataUrl(imageDataUrl);
          return [
            { type: "image" as const, mime_type: mimeType, data: base64 },
            {
              type: "text" as const,
              text: text.trim() || "Solve the math problem shown in this image.",
            },
          ];
        })()
      : text;

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: WORD_PROBLEM_JSON_SCHEMA,
      },
      store: false,
    });

    const responseText = interaction.output_text?.trim();
    if (!responseText) {
      return { ok: false, error: "Couldn't get a structured answer from Gemini. Please try again." };
    }

    const out = schema.parse(JSON.parse(responseText));
    const expression = out.expression
      .replace(/\s+/g, "")
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/π/g, "pi");

    if (!expression) {
      return { ok: false, error: out.summary || "That doesn't look like a calculation." };
    }
    return { ok: true, expression, steps: out.steps.slice(0, 8), summary: out.summary };
  } catch (error) {
    console.error("word problem failed", error);
    return {
      ok: false,
      error: extractGeminiErrorMessage(
        error,
        imageDataUrl
          ? "Couldn't read that photo clearly. Try another image or type the question."
          : "Couldn't solve that right now. Please try again.",
      ),
    };
  }
}

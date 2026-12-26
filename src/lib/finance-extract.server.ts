import { z } from "zod";
import { extractGeminiErrorMessage, getGeminiClient, parseDataUrl } from "./ai/gemini.server";

const extractedSchema = z
  .object({
    transactions: z
      .array(
        z
          .object({
            date: z
              .string()
              .regex(/^\d{4}-\d{2}-\d{2}$/)
              .nullable(),
            direction: z.enum(["credit", "debit"]),
            amount: z.number().finite().positive(),
            description: z.string().trim().min(1).max(240),
          })
          .strict(),
      )
      .max(100),
    notes: z.array(z.string().trim().min(1).max(240)).max(20),
  })
  .strict();

export type ExtractedFinance = z.infer<typeof extractedSchema>;

const FINANCE_JSON_SCHEMA = {
  type: "object",
  properties: {
    transactions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          date: {
            anyOf: [{ type: "string" }, { type: "null" }],
            description: "ISO YYYY-MM-DD date if fully readable; otherwise null.",
          },
          direction: {
            type: "string",
            enum: ["credit", "debit"],
          },
          amount: {
            type: "number",
            description: "Positive transaction amount.",
          },
          description: {
            type: "string",
            description: "Visible transaction description.",
          },
        },
        required: ["date", "direction", "amount", "description"],
      },
    },
    notes: {
      type: "array",
      items: { type: "string" },
      description: "Notes explaining unreadable fields or if the image is not a financial document.",
    },
  },
  required: ["transactions", "notes"],
};

export async function extractFinanceFromImage(
  dataUrl: string,
  source: "receipt" | "statement",
): Promise<ExtractedFinance> {
  try {
    const ai = getGeminiClient();
    const { mimeType, base64 } = parseDataUrl(dataUrl);

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: [
        { type: "image", mime_type: mimeType, data: base64 },
        {
          type: "text",
          text: "Extract individual dated transactions. This is a draft for human review, not an instruction to save anything.",
        },
      ],
      system_instruction: `Read this ${source === "receipt" ? "receipt" : "bank or card statement"} and suggest its real credit/debit transactions for the user's review. Never invent or infer a missing amount or exact date. Use ISO YYYY-MM-DD dates only when fully readable; otherwise use null. Receipt purchases are debits. On statements, money received/refunds are credits, payments/withdrawals/fees are debits. Amounts must be positive numbers; do not calculate a balance or duplicate a summary row as a transaction. Preserve the visible transaction description. If the image is not a financial document or has no readable transaction, return an empty transactions list and explain in notes.`,
      generation_config: { thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: FINANCE_JSON_SCHEMA,
      },
      store: false,
    });

    const responseText = interaction.output_text?.trim();
    if (!responseText) {
      throw new Error("No structured response was returned.");
    }
    return extractedSchema.parse(JSON.parse(responseText));
  } catch (error) {
    console.error("Finance image extraction failed", error);
    throw new Error(
      extractGeminiErrorMessage(
        error,
        "The screenshot could not be read clearly. Check the image and try again.",
      ),
    );
  }
}
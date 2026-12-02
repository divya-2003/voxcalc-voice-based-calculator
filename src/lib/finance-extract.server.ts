import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";

const extractedSchema = z.object({
  transactions: z.array(z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    direction: z.enum(["credit", "debit"]),
    amount: z.number().finite().positive(),
    description: z.string().trim().min(1).max(240),
  }).strict()).max(100),
  notes: z.array(z.string().trim().min(1).max(240)).max(20),
}).strict();

export type ExtractedFinance = z.infer<typeof extractedSchema>;

export async function extractFinanceFromImage(dataUrl: string, source: "receipt" | "statement"): Promise<ExtractedFinance> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: `Read this ${source === "receipt" ? "receipt" : "bank or card statement"} and suggest its real credit/debit transactions for the user's review. Never invent or infer a missing amount or exact date. Use ISO YYYY-MM-DD dates only when fully readable; otherwise use null. Receipt purchases are debits. On statements, money received/refunds are credits, payments/withdrawals/fees are debits. Amounts must be positive numbers; do not calculate a balance or duplicate a summary row as a transaction. Preserve the visible transaction description. If the image is not a financial document or has no readable transaction, return an empty transactions list and explain in notes.`,
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: "Extract individual dated transactions. This is a draft for human review, not an instruction to save anything." },
          { type: "input_image", image_url: dataUrl, detail: "high" },
        ],
      }],
      text: {
        format: {
          type: "json_schema",
          name: "reviewable_finance_transactions",
          strict: true,
          schema: {
            type: "object",
            properties: {
              transactions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    date: { anyOf: [{ type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, { type: "null" }] },
                    direction: { type: "string", enum: ["credit", "debit"] },
                    amount: { type: "number" },
                    description: { type: "string" },
                  },
                  required: ["date", "direction", "amount", "description"],
                  additionalProperties: false,
                },
              },
              notes: { type: "array", items: { type: "string" } },
            },
            required: ["transactions", "notes"],
            additionalProperties: false,
          },
        },
      },
      store: false,
      reasoning: { effort: "low" },
    });

    let responseText = "";
    for await (const event of stream) {
      if (event.type === "response.completed") {
        for (const item of event.response.output) {
          if (item.type !== "message") continue;
          for (const part of item.content) if (part.type === "output_text") responseText += part.text;
        }
      }
    }
    if (!responseText) throw new Error("No structured response was returned.");
    return extractedSchema.parse(JSON.parse(responseText));
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("Finance image extraction failed", {
        code: error.code,
        httpStatus: error.httpStatus,
        outcome: error.outcome,
        recovery: error.recovery,
        requestId: error.ids?.requestId,
      });
      if (error.httpStatus === 402) throw new Error("Image reading is unavailable because this workspace has run out of AI credits.");
      if (error.httpStatus === 429) throw new Error("Image reading is busy. Please wait before trying again.");
      if (error.httpStatus === 403) throw new Error("Image reading is not available for this request.");
      throw new Error("The screenshot could not be read. Check the image and try again.");
    }
    console.error("Finance image extraction returned an invalid result.");
    throw new Error("The screenshot could not be read clearly. Try another image.");
  }
}
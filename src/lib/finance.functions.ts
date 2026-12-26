import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireFirebaseAuth } from "@/integrations/firebase/auth-middleware";

const requestSchema = z.object({
  dataUrl: z
    .string()
    .max(7_100_000)
    .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
  source: z.enum(["receipt", "statement"]),
});

export const extractFinanceImage = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((data: { dataUrl: string; source: "receipt" | "statement" }) =>
    requestSchema.parse(data),
  )
  .handler(async ({ data }) => {
    const { extractFinanceFromImage } = await import("./finance-extract.server");
    return extractFinanceFromImage(data.dataUrl, data.source);
  });
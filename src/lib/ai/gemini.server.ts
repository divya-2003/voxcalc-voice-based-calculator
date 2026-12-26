import { GoogleGenAI } from "@google/genai";

let cachedClient: GoogleGenAI | undefined;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedClient;
}

export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match || !match[1] || !match[2]) {
    throw new Error("Unsupported image format. Choose a JPG, PNG, or WebP image.");
  }
  return { mimeType: match[1], base64: match[2] };
}

export function extractGeminiErrorMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/GEMINI_API_KEY is not configured/i.test(message)) {
    return "Gemini API key is not configured yet. Please select or add one in Settings > Secrets.";
  }
  if (/PERMISSION_DENIED|API_KEY_INVALID|\b403\b|\b401\b/i.test(message)) {
    return "Gemini API access was rejected. Please check your API key in Settings > Secrets.";
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(message)) {
    return "Gemini API quota is busy or exhausted. Please wait a moment or check your billing key in Settings > Secrets.";
  }
  return fallback;
}

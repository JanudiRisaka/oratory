// app/api/speech-tip/route.ts
import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

export const dynamic = "force-dynamic";

const cache = {
  tip: "",
  lastFetched: 0,
};

const CACHE_DURATION_MS = 60 * 60 * 1000;

export async function GET() {
  const now = Date.now();

  if (cache.tip && now - cache.lastFetched < CACHE_DURATION_MS) {
    return NextResponse.json({ tip: cache.tip, fromCache: true });
  }

  const apiKey = process.env.GOOGLE_GEMINI_API_KEY;
  const modelName = process.env.GOOGLE_GEMINI_MODEL;
  const fallbackTip = "Pause briefly after key points so the audience has time to absorb them.";

  if (!apiKey || !modelName) {
    return NextResponse.json({ tip: fallbackTip, fromFallback: true });
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: modelName });

    const prompt =
      "Give me one short, actionable public speaking tip related to confidence, body language, or facial expressions. Keep it under 25 words.";

    const result = await model.generateContent({
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
    });

    const text = result?.response?.text?.().trim();
    if (!text) {
      return NextResponse.json({
        tip: fallbackTip,
        fromFallback: true,
      });
    }

    cache.tip = text;
    cache.lastFetched = now;

    return NextResponse.json({ tip: text, fromCache: false });

  } catch {
    console.error("Could not fetch a speaking tip from Gemini.");

    if (cache.tip) {
      return NextResponse.json({
        tip: cache.tip,
        fromCache: true
      });
    }

    return NextResponse.json({
      tip: fallbackTip,
      fromFallback: true,
    });
  }
}
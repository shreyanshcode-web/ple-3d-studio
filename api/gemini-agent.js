/**
 * Vercel Fluid Compute Node.js Serverless Function for Autonomous Gemini 3D Engineering Agent.
 * Uses `@google/genai` Interactions API + live `cannon-es` 6-DOF physics verification.
 */

import { ALLOWED_GEMINI_MODELS, runGeminiAutonomousAgent } from "../src/sim3d/geminiAgentEngine.js";

export async function POST(request) {
  try {
    const body = await request.json();
    const prompt = String(body?.prompt || "").trim();
    if (!prompt) {
      return Response.json({ ok: false, error: "prompt is required" }, { status: 400 });
    }

    const headerKey = request.headers.get("x-gemini-api-key") || "";
    const serverKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
    const apiKey = String(headerKey || serverKey).trim();

    const requestedModel = String(body?.model || "gemini-4-hydrogen").trim();
    const model = ALLOWED_GEMINI_MODELS.has(requestedModel) ? requestedModel : "gemini-4-hydrogen";

    const result = await runGeminiAutonomousAgent({
      prompt,
      discipline: String(body?.discipline || "mechanical"),
      mode: String(body?.mode || "append"),
      environment: String(body?.environment || "earth"),
      solverProfile: String(body?.solver_profile || "unreal_chaos"),
      objects: Array.isArray(body?.objects) ? body.objects : [],
      envOverrides: body?.env_overrides || null,
      model,
      apiKey,
      maxTurns: Math.min(8, Math.max(2, Number(body?.max_turns) || 7)),
    });

    return Response.json({
      ...result,
      server_key_configured: Boolean(serverKey),
    });
  } catch (err) {
    return Response.json(
      { ok: false, error: String(err?.message || err) },
      { status: 500 }
    );
  }
}

export async function GET() {
  const serverKey = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  return Response.json({
    ok: true,
    service: "ple-3d-studio-gemini-agent",
    server_key_configured: serverKey,
    default_model: "gemini-4-hydrogen",
  });
}

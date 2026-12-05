export function mockMode() {
  return process.env.MOCK_RESEARCH === "true" && process.env.NODE_ENV !== "production" && !process.env.VERCEL;
}

export function generationConfig() {
  if (mockMode()) return { available: true, demo: true, reason: null };
  if (process.env.GENERATION_ENABLED === "false") return { available: false, demo: false, reason: "Live research is paused. You can still explore the reviewed guides." };
  const ready = Boolean(process.env.OPENAI_API_KEY && process.env.DATABASE_URL && process.env.RATE_LIMIT_SALT);
  return {
    available: ready, demo: false,
    reason: ready ? null : "Live research is not configured on this deployment yet. Try the saved demo or browse the guide library.",
  };
}

export function positiveSetting(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export const RUN_DURATION_MS = 240_000;

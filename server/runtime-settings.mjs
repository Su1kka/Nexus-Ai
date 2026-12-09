export const DEFAULT_RUNTIME_SETTINGS = Object.freeze({
  requestTimeoutMs: 30000,
  maxOutputTokens: 1200,
  maxPromptChars: 12000,
  requestsPerMinute: 10
});

const BOUNDS = {
  requestTimeoutMs: [5000, 180000],
  maxOutputTokens: [128, 8192],
  maxPromptChars: [1000, 50000],
  requestsPerMinute: [1, 60]
};

export function normalizeRuntimeSettings(input = {}) {
  const result = {};
  for (const [key, [min, max]] of Object.entries(BOUNDS)) {
    const value = Number(input[key]);
    result[key] = Number.isFinite(value)
      ? Math.min(max, Math.max(min, Math.round(value)))
      : DEFAULT_RUNTIME_SETTINGS[key];
  }
  return result;
}

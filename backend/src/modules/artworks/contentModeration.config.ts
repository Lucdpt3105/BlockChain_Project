const readRatio = (name: string, fallback: number) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${name} phải trong khoảng 0–1.`);
  return value;
};
const readPositive = (name: string, fallback: number) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} phải là số nguyên dương.`);
  return value;
};

const modelName = process.env.MODERATION_MODEL_NAME || "MobileNetV2Mid";
if (modelName !== "MobileNetV2" && modelName !== "MobileNetV2Mid") {
  throw new Error("MODERATION_MODEL_NAME phải là MobileNetV2 hoặc MobileNetV2Mid.");
}

export const moderationConfig = Object.freeze({
  blockedExplicit: readRatio("MODERATION_BLOCKED_EXPLICIT", 0.85),
  flaggedExplicit: readRatio("MODERATION_FLAGGED_EXPLICIT", 0.15),
  flaggedSexy: readRatio("MODERATION_FLAGGED_SEXY", 0.60),
  maxBytes: readPositive("MODERATION_MAX_BYTES", 25 * 1024 * 1024),
  maxPixels: readPositive("MODERATION_MAX_PIXELS", 40_000_000),
  maxConcurrent: readPositive("MODERATION_MAX_CONCURRENT", 2),
  timeoutMs: readPositive("MODERATION_TIMEOUT_MS", 30_000),
  policyVersion: process.env.MODERATION_POLICY_VERSION || "krypt-nsfw-v2",
  modelName,
  modelVersion: "nsfwjs@4.4.0",
});

if (moderationConfig.blockedExplicit < moderationConfig.flaggedExplicit) {
  throw new Error("Ngưỡng BLOCKED phải lớn hơn hoặc bằng FLAGGED.");
}

import sharp from "sharp";
import * as tf from "@tensorflow/tfjs";
import * as nsfwjs from "nsfwjs/core";
import { ContentModerationStatus } from "@prisma/client";
import { moderationConfig as config } from "./contentModeration.config";

export type ModerationScores = { Drawing: number; Neutral: number; Sexy: number; Hentai: number; Porn: number };
export type ModerationOutcome = {
  status: ContentModerationStatus;
  scores: ModerationScores | null;
  explicitScore: number | null;
  reason: string;
  checkedAt: Date;
  modelName: string;
  modelVersion: string;
  policyVersion: string;
};

let modelPromise: ReturnType<typeof nsfwjs.load> | null = null;
let active = 0;
let backendName = "cpu";

async function loadModel() {
  try {
    require("@tensorflow/tfjs-node");
    await tf.setBackend("tensorflow");
    backendName = "tensorflow";
  } catch {
    await tf.setBackend("cpu");
    backendName = "cpu";
  }
  await tf.ready();
  const definition = config.modelName === "MobileNetV2"
    ? (await import("nsfwjs/models/mobilenet_v2")).MobileNetV2Model
    : (await import("nsfwjs/models/mobilenet_v2_mid")).MobileNetV2MidModel;
  const model = await nsfwjs.load(config.modelName, { modelDefinitions: [definition] });
  return model;
}

export function moderationBackend() { return backendName; }

export function decideModeration(scores: ModerationScores): { status: ContentModerationStatus; explicitScore: number; reason: string } {
  const names: (keyof ModerationScores)[] = ["Drawing", "Neutral", "Sexy", "Hentai", "Porn"];
  if (names.some(name => !Number.isFinite(scores[name]) || scores[name] < 0 || scores[name] > 1)) throw new Error("Kết quả phân loại không hợp lệ.");
  const sum = names.reduce((total, name) => total + scores[name], 0);
  if (Math.abs(sum - 1) > 0.02) throw new Error("Tổng điểm phân loại không hợp lệ.");
  const explicitScore = scores.Porn + scores.Hentai;
  if (explicitScore >= config.blockedExplicit) return { status: ContentModerationStatus.BLOCKED, explicitScore, reason: "Nội dung nhạy cảm vượt ngưỡng tạm chặn; có thể gửi yêu cầu xem xét." };
  if (explicitScore >= config.flaggedExplicit || scores.Sexy >= config.flaggedSexy) return { status: ContentModerationStatus.FLAGGED, explicitScore, reason: "Hình ảnh có dấu hiệu nội dung nhạy cảm; cần quản trị viên xem xét." };
  return { status: ContentModerationStatus.PASSED, explicitScore, reason: "Chưa phát hiện nội dung vượt ngưỡng kiểm duyệt." };
}

async function classify(buffer: Buffer): Promise<ModerationScores> {
  if (buffer.length < 12 || buffer.length > config.maxBytes) throw new Error("Dung lượng ảnh không hợp lệ.");
  const metadata = await sharp(buffer, { limitInputPixels: config.maxPixels }).metadata();
  if (!metadata.width || !metadata.height || metadata.width * metadata.height > config.maxPixels || !["jpeg", "png", "webp", "gif"].includes(metadata.format || "")) throw new Error("Ảnh không hợp lệ.");
  if (!modelPromise) modelPromise = loadModel().catch(error => { modelPromise = null; throw error; });
  const model = await modelPromise;
  const { data, info } = await sharp(buffer, { limitInputPixels: config.maxPixels }).rotate().resize(224, 224, { fit: "fill" }).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 3) throw new Error("Không thể chuyển ảnh sang RGB.");
  const tensor = tf.tensor3d(new Int32Array(data), [224, 224, 3], "int32");
  try {
    const predictions = await model.classify(tensor, 5);
    const output = Object.fromEntries(predictions.map(({ className, probability }) => [className, probability])) as Partial<ModerationScores>;
    const names: (keyof ModerationScores)[] = ["Drawing", "Neutral", "Sexy", "Hentai", "Porn"];
    if (names.some(name => output[name] === undefined)) throw new Error("Model không trả đủ năm nhóm dự đoán.");
    return output as ModerationScores;
  } finally { tensor.dispose(); }
}

export async function moderateContent(buffer: Buffer): Promise<ModerationOutcome> {
  const base = { checkedAt: new Date(), modelName: config.modelName, modelVersion: config.modelVersion, policyVersion: config.policyVersion };
  if (active >= config.maxConcurrent) return { ...base, status: ContentModerationStatus.FAILED, scores: null, explicitScore: null, reason: "Hệ thống đang quá tải. Vui lòng thử lại." };
  active++;
  const operation = classify(buffer).finally(() => { active--; });
  let timer: NodeJS.Timeout | undefined;
  try {
    const scores = await Promise.race([operation, new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error("Inference timeout")), config.timeoutMs); })]);
    const decision = decideModeration(scores);
    return { ...base, status: decision.status, scores, explicitScore: decision.explicitScore, reason: decision.reason };
  } catch {
    operation.catch(() => undefined);
    return { ...base, status: ContentModerationStatus.FAILED, scores: null, explicitScore: null, reason: "Chưa thể kiểm duyệt nội dung ảnh. Vui lòng thử lại." };
  } finally { if (timer) clearTimeout(timer); }
}

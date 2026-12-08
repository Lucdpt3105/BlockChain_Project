import "dotenv/config";
import { randomBytes } from "crypto";
if (process.env.NODE_ENV === "production" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error("JWT_SECRET must contain at least 32 characters in production.");
}
export const jwtSecret = process.env.JWT_SECRET || randomBytes(32).toString("hex");

import { z } from "zod";

export const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  search: z.string().trim().max(100).default(""),
  status: z.string().default("all"),
}).strict();

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(500).default(""),
}).strict();
export const collectionSchema = z.object({
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().max(500).default(""),
}).strict();
export const createUserSchema = z.object({
  username: z.string().trim().min(3).max(40),
  walletAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).refine(value => !/^0x0{40}$/i.test(value)).transform(value => value.toLowerCase()),
  role: z.enum(["USER", "ADMIN"]).default("USER"),
}).strict();
export const updateUserSchema = z.object({
  username: z.string().trim().min(3).max(40).optional(),
  bio: z.string().trim().max(250).nullable().optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
  accountStatus: z.enum(["ACTIVE", "DISABLED"]).optional(),
}).strict().refine(value => Object.keys(value).length > 0);
export const updateArtworkSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  collectionId: z.string().uuid().nullable().optional(),
}).strict().refine(value => Object.keys(value).length > 0);

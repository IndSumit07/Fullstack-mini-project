import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().min(2).max(80).trim(),
  email: z.string().email().toLowerCase().trim(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
  expertise: z.array(z.string().trim()).max(10).optional().default([]),
});

export const loginSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(1, "Password is required"),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8)
    .regex(/[A-Z]/, "Must contain an uppercase letter")
    .regex(/[0-9]/, "Must contain a number"),
});

export const objectIdSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format"),
});

export const ALLOWED_CATEGORIES = [
  "internship",
  "placement",
  "resume",
  "dsa",
  "coding-interview",
  "career",
  "general",
];

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(80).trim().optional(),
  bio: z.string().max(500).trim().optional(),
  expertise: z
    .array(z.string().trim().toLowerCase().min(1).max(40))
    .max(10)
    .optional(),
});

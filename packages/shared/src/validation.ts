import { z } from "zod";

export const usernameSchema = z
  .string()
  .min(3, "Username must be at least 3 characters")
  .max(24, "Username must be 24 characters or fewer")
  .regex(/^[a-z0-9._]+$/i, "Usernames can only contain letters, numbers, periods and underscores");

export const displayNameSchema = z.string().min(1, "Display name is required").max(50);

export const bioSchema = z.string().max(160).optional();

export const postFormatSchema = z.enum(["video", "photo", "carousel", "text"]);

export const postCaptionSchema = z.string().max(2200).optional();

export const signUpSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  username: usernameSchema,
});

export const createPostSchema = z.object({
  format: postFormatSchema,
  caption: postCaptionSchema,
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;

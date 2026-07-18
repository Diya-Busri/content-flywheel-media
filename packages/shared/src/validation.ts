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

const MIN_AGE_YEARS = 13;

export const dateOfBirthSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid date")
  .refine((value) => {
    const dob = new Date(value);
    const ageMs = Date.now() - dob.getTime();
    const ageYears = ageMs / (365.25 * 24 * 60 * 60 * 1000);
    return ageYears >= MIN_AGE_YEARS;
  }, `You must be at least ${MIN_AGE_YEARS} years old to use Feed Forward`);

// Username is intentionally NOT part of sign-up: it's collected as its own
// step after the account is created (see usernameSchema below).
export const signUpSchema = z
  .object({
    email: z.string().email("Enter a valid email address"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
    dateOfBirth: dateOfBirthSchema,
    acceptedGuidelines: z.literal(true, {
      message: "You must accept the community guidelines to continue",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export const requestPasswordResetSchema = z.object({
  email: z.string().email("Enter a valid email address"),
});

export const usernameSetupSchema = z.object({
  username: usernameSchema,
});

export const editProfileSchema = z.object({
  displayName: displayNameSchema,
  bio: bioSchema,
  isPrivate: z.boolean(),
});

export const createPostSchema = z.object({
  format: postFormatSchema,
  caption: postCaptionSchema,
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UsernameSetupInput = z.infer<typeof usernameSetupSchema>;
export type EditProfileInput = z.infer<typeof editProfileSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;

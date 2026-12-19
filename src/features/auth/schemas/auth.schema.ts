import { z } from "zod";
import { isValidNewPassword, passwordLengthMessage } from "./password-policy";

export const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  password: z.string().refine(isValidNewPassword, passwordLengthMessage),
});

export type RegisterFormData = z.infer<typeof registerSchema>;

import { z } from "zod";

const serverSchema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
});

const clientSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
});

function parseServerEnv() {
  const result = serverSchema.safeParse(process.env);
  if (!result.success) {
    console.error(
      "Invalid server environment variables:",
      result.error.flatten().fieldErrors,
    );
    throw new Error("Invalid server environment variables");
  }
  return result.data;
}

function parseClientEnv() {
  const result = clientSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });
  if (!result.success) {
    console.error(
      "Invalid client environment variables:",
      result.error.flatten().fieldErrors,
    );
    throw new Error("Invalid client environment variables");
  }
  return result.data;
}

export const env = {
  get server() {
    if (typeof window !== "undefined") {
      throw new Error(
        "Server environment variables cannot be accessed in the browser",
      );
    }
    return parseServerEnv();
  },
  client: parseClientEnv(),
};

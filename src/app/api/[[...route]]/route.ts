import { Hono } from "hono";
import { handle } from "hono/vercel";
import { injectUser } from "@/lib/hono-auth";
import dashboard from "@/server/routes/dashboard";

const app = new Hono().basePath("/api");

app.get("/health", (c) => c.json({ success: true, data: { ok: true } }));

app.use("/*", injectUser());

app.route("/dashboard", dashboard);

export const GET = handle(app);
export const POST = handle(app);
export const PUT = handle(app);
export const DELETE = handle(app);

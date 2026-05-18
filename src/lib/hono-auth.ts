import type { Context, MiddlewareHandler } from "hono";
import { Role } from "@/generated/prisma/enums";

interface AuthUser {
  userId: number;
  role: Role;
}

declare module "hono" {
  interface ContextVariableMap {
    user: AuthUser;
  }
}

export function getUser(c: Context): AuthUser {
  return c.get("user");
}

// middleware.ts가 주입한 x-user-id / x-user-role 헤더를 Context에 user로 세팅
export function injectUser(): MiddlewareHandler {
  return async (c, next) => {
    const rawId = c.req.header("x-user-id");
    const rawRole = c.req.header("x-user-role");

    if (!rawId || !rawRole) {
      return c.json(
        {
          success: false,
          error: { code: "UNAUTHORIZED", message: "인증이 필요합니다" },
        },
        401,
      );
    }

    const userId = Number(rawId);
    const role = rawRole as Role;

    if (isNaN(userId) || !Object.values(Role).includes(role)) {
      return c.json(
        {
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "유효하지 않은 인증 정보입니다",
          },
        },
        401,
      );
    }

    c.set("user", { userId, role });
    await next();
  };
}

export function requireRole(...roles: Role[]): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get("user");

    if (!user) {
      return c.json(
        {
          success: false,
          error: { code: "UNAUTHORIZED", message: "인증이 필요합니다" },
        },
        401,
      );
    }

    if (!roles.includes(user.role)) {
      return c.json(
        {
          success: false,
          error: { code: "FORBIDDEN", message: "접근 권한이 없습니다" },
        },
        403,
      );
    }

    await next();
  };
}

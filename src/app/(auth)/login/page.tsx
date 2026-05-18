"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// ---------------------------------------------------------------------------
// Zod 스키마
// ---------------------------------------------------------------------------
const loginSchema = z.object({
  email: z
    .string()
    .min(1, "이메일을 입력해주세요.")
    .email("올바른 이메일 형식을 입력해주세요."),
  password: z
    .string()
    .min(1, "비밀번호를 입력해주세요.")
    .min(8, "비밀번호는 최소 8자 이상이어야 합니다."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

// ---------------------------------------------------------------------------
// API 응답 타입
// ---------------------------------------------------------------------------
interface LoginSuccessResponse {
  success: true;
  data: {
    accessToken: string;
    user: {
      id: number;
      name: string;
      role: "STAFF" | "PM_MASTER" | "PLANNING_MASTER";
    };
  };
}

interface LoginErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

type LoginResponse = LoginSuccessResponse | LoginErrorResponse;

// ---------------------------------------------------------------------------
// 로그인 페이지 컴포넌트
// ---------------------------------------------------------------------------
export default function LoginPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  // 이미 로그인된 경우 대시보드로 redirect
  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    if (token) {
      router.replace("/dashboard");
    }
  }, [router]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data: LoginResponse = await res.json();

      if (!data.success) {
        // 인증 실패 또는 유효성 오류: 입력값을 유지한 채 오류 메시지 표시
        const errorCode = data.error.code;
        if (errorCode === "INVALID_CREDENTIALS") {
          setServerError("이메일 또는 비밀번호가 틀렸습니다.");
        } else {
          setServerError(data.error.message ?? "오류가 발생했습니다. 다시 시도해주세요.");
        }
        return;
      }

      // 로그인 성공: 토큰 및 사용자 정보 저장 후 대시보드로 이동
      localStorage.setItem("accessToken", data.data.accessToken);
      localStorage.setItem("user", JSON.stringify(data.data.user));

      router.push("/dashboard");
    } catch {
      setServerError("오류가 발생했습니다. 다시 시도해주세요.");
    }
  };

  return (
    <div className="w-full max-w-md">
      {/* 카드 컨테이너 */}
      <div className="rounded-xl border border-border bg-card px-8 py-10 shadow-sm">
        {/* 타이틀 */}
        <h1 className="mb-8 text-center text-2xl font-semibold tracking-tight text-card-foreground">
          업무 일일 보고 시스템
        </h1>

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="flex flex-col gap-5">
            {/* 이메일 필드 */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="email"
                className="text-sm font-medium text-foreground"
              >
                이메일
              </label>
              <Input
                id="email"
                type="email"
                placeholder="example@company.com"
                autoComplete="email"
                autoFocus
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "email-error" : undefined}
                {...register("email")}
              />
              {errors.email && (
                <p
                  id="email-error"
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.email.message}
                </p>
              )}
            </div>

            {/* 비밀번호 필드 */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="password"
                className="text-sm font-medium text-foreground"
              >
                비밀번호
              </label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                autoComplete="current-password"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? "password-error" : undefined}
                {...register("password")}
              />
              {errors.password && (
                <p
                  id="password-error"
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.password.message}
                </p>
              )}
            </div>

            {/* 서버 오류 메시지 (인증 실패 등) */}
            {serverError && (
              <p
                role="alert"
                className="text-sm text-destructive"
              >
                * {serverError}
              </p>
            )}

            {/* 제출 버튼 */}
            <Button
              type="submit"
              size="lg"
              className="mt-1 w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  로그인 중...
                </>
              ) : (
                "로그인"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

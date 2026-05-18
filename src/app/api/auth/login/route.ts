import { NextRequest, NextResponse } from "next/server";

// 임시 목 사용자 데이터 (실제 구현 시 DB 조회로 대체)
const MOCK_USERS = [
  {
    id: 1,
    name: "홍길동",
    email: "staff@test.com",
    password: "Test1234!",
    role: "STAFF" as const,
  },
  {
    id: 2,
    name: "김철수",
    email: "pm@test.com",
    password: "Test1234!",
    role: "PM_MASTER" as const,
  },
  {
    id: 3,
    name: "이영희",
    email: "plan@test.com",
    password: "Test1234!",
    role: "PLANNING_MASTER" as const,
  },
];

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "요청 형식이 올바르지 않습니다." },
      },
      { status: 400 },
    );
  }

  // 기본 유효성 검사
  if (
    typeof body !== "object" ||
    body === null ||
    !("email" in body) ||
    !("password" in body)
  ) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "이메일과 비밀번호를 입력해주세요." },
      },
      { status: 400 },
    );
  }

  const { email, password } = body as { email: unknown; password: unknown };

  if (typeof email !== "string" || typeof password !== "string") {
    return NextResponse.json(
      {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "이메일과 비밀번호 형식이 올바르지 않습니다." },
      },
      { status: 400 },
    );
  }

  // 이메일 형식 검사
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "이메일 형식이 올바르지 않습니다." },
      },
      { status: 400 },
    );
  }

  // 비밀번호 최소 길이 검사
  if (password.length < 8) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "비밀번호는 최소 8자 이상이어야 합니다." },
      },
      { status: 400 },
    );
  }

  // 사용자 조회 및 인증
  const user = MOCK_USERS.find(
    (u) => u.email === email && u.password === password,
  );

  if (!user) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "이메일 또는 비밀번호가 올바르지 않습니다.",
        },
      },
      { status: 401 },
    );
  }

  // 임시 액세스 토큰 생성 (실제 구현 시 JWT 라이브러리 사용)
  const accessToken = Buffer.from(
    JSON.stringify({ id: user.id, email: user.email, role: user.role, iat: Date.now() }),
  ).toString("base64");

  return NextResponse.json(
    {
      success: true,
      data: {
        accessToken,
        user: {
          id: user.id,
          name: user.name,
          role: user.role,
        },
      },
    },
    { status: 200 },
  );
}

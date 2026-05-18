import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getUser, requireRole } from "@/lib/hono-auth";
import { Role } from "@/generated/prisma/enums";

// HH:MM 형식 시간 문자열 검증 패턴
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

// Work Log 생성/수정 공통 입력 스키마
const workLogBodySchema = z.object({
  type: z.enum(["WORK", "MEETING"]),
  title: z
    .string()
    .min(1, "제목은 필수입니다")
    .max(100, "제목은 최대 100자입니다"),
  description: z.string().max(1000, "내용은 최대 1000자입니다").optional(),
  startTime: z
    .string()
    .regex(TIME_REGEX, "시작시간은 HH:MM 형식이어야 합니다")
    .optional(),
  endTime: z
    .string()
    .regex(TIME_REGEX, "종료시간은 HH:MM 형식이어야 합니다")
    .optional(),
  sortOrder: z.number().int("sortOrder는 정수여야 합니다"),
});

/**
 * KST 기준으로 오늘 날짜 문자열(YYYY-MM-DD)을 반환한다.
 * UTC+9 오프셋을 적용한다.
 */
function getTodayKst(): string {
  const now = new Date();
  // KST = UTC + 9시간
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstDate = new Date(now.getTime() + kstOffset);
  // ISO 문자열은 항상 UTC 기준이므로 toISOString() 후 날짜 부분만 추출
  return kstDate.toISOString().slice(0, 10);
}

/**
 * DB에 저장된 reportDate(UTC DateTime)를 KST 날짜 문자열로 변환한다.
 */
function toKstDateString(date: Date): string {
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstDate = new Date(date.getTime() + kstOffset);
  return kstDate.toISOString().slice(0, 10);
}

/**
 * 시작시간 문자열이 종료시간보다 이전인지 비교한다.
 * HH:MM 형식을 분 단위로 변환하여 비교한다.
 */
function parseTimeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

// /:reportId/work-logs 하위 경로를 처리하는 라우터
// hono-auth.ts에서 ContextVariableMap을 전역 확장하므로 별도 타입 파라미터 불필요
const workLogsRouter = new Hono();

/**
 * POST /reports/:reportId/work-logs
 * Work Log 행 추가 — STAFF 본인 당일 보고서만 허용
 */
workLogsRouter.post(
  "/:reportId/work-logs",
  requireRole(Role.STAFF),
  async (c) => {
    const user = getUser(c);
    const reportId = Number(c.req.param("reportId"));

    if (isNaN(reportId)) {
      return c.json(
        {
          success: false,
          error: { code: "VALIDATION_ERROR", message: "유효하지 않은 reportId입니다" },
        },
        400,
      );
    }

    // 요청 본문 파싱 및 검증
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json(
        {
          success: false,
          error: { code: "VALIDATION_ERROR", message: "요청 본문이 올바른 JSON 형식이 아닙니다" },
        },
        400,
      );
    }

    const parseResult = workLogBodySchema.safeParse(rawBody);
    if (!parseResult.success) {
      return c.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: parseResult.error.errors[0]?.message ?? "입력값이 올바르지 않습니다",
          },
        },
        400,
      );
    }

    const body = parseResult.data;

    // startTime과 endTime이 둘 다 존재할 때 종료시간 >= 시작시간 검증
    if (body.startTime && body.endTime) {
      if (parseTimeToMinutes(body.endTime) < parseTimeToMinutes(body.startTime)) {
        return c.json(
          {
            success: false,
            error: {
              code: "VALIDATION_ERROR",
              message: "종료시간은 시작시간 이후여야 합니다",
            },
          },
          400,
        );
      }
    }

    // 보고서 소유권 및 당일 여부 확인
    const report = await prisma.dailyReport.findUnique({
      where: { id: reportId },
      select: { userId: true, reportDate: true },
    });

    if (!report) {
      return c.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "보고서를 찾을 수 없습니다" },
        },
        404,
      );
    }

    // 소유권 확인: 본인 보고서만 허용
    if (report.userId !== user.userId) {
      return c.json(
        {
          success: false,
          error: { code: "FORBIDDEN", message: "접근 권한이 없습니다" },
        },
        403,
      );
    }

    // 당일 여부 확인: KST 기준 오늘 날짜인지 검사
    const reportDateKst = toKstDateString(report.reportDate);
    const todayKst = getTodayKst();
    if (reportDateKst !== todayKst) {
      return c.json(
        {
          success: false,
          error: { code: "FORBIDDEN", message: "당일 보고서만 수정할 수 있습니다" },
        },
        403,
      );
    }

    // Work Log 생성
    const workLog = await prisma.workLog.create({
      data: {
        reportId,
        type: body.type,
        title: body.title,
        description: body.description ?? null,
        startTime: body.startTime ?? null,
        endTime: body.endTime ?? null,
        sortOrder: body.sortOrder,
      },
      select: {
        id: true,
        type: true,
        title: true,
        description: true,
        startTime: true,
        endTime: true,
        sortOrder: true,
      },
    });

    return c.json({ success: true, data: workLog }, 201);
  },
);

/**
 * PUT /reports/:reportId/work-logs/:workLogId
 * Work Log 행 수정 — STAFF 본인 당일 보고서만 허용
 */
workLogsRouter.put(
  "/:reportId/work-logs/:workLogId",
  requireRole(Role.STAFF),
  async (c) => {
    const user = getUser(c);
    const reportId = Number(c.req.param("reportId"));
    const workLogId = Number(c.req.param("workLogId"));

    if (isNaN(reportId) || isNaN(workLogId)) {
      return c.json(
        {
          success: false,
          error: { code: "VALIDATION_ERROR", message: "유효하지 않은 ID입니다" },
        },
        400,
      );
    }

    // 요청 본문 파싱 및 검증
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json(
        {
          success: false,
          error: { code: "VALIDATION_ERROR", message: "요청 본문이 올바른 JSON 형식이 아닙니다" },
        },
        400,
      );
    }

    const parseResult = workLogBodySchema.safeParse(rawBody);
    if (!parseResult.success) {
      return c.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: parseResult.error.errors[0]?.message ?? "입력값이 올바르지 않습니다",
          },
        },
        400,
      );
    }

    const body = parseResult.data;

    // startTime과 endTime이 둘 다 존재할 때 종료시간 >= 시작시간 검증
    if (body.startTime && body.endTime) {
      if (parseTimeToMinutes(body.endTime) < parseTimeToMinutes(body.startTime)) {
        return c.json(
          {
            success: false,
            error: {
              code: "VALIDATION_ERROR",
              message: "종료시간은 시작시간 이후여야 합니다",
            },
          },
          400,
        );
      }
    }

    // 보고서 소유권 및 당일 여부 확인
    const report = await prisma.dailyReport.findUnique({
      where: { id: reportId },
      select: { userId: true, reportDate: true },
    });

    if (!report) {
      return c.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "보고서를 찾을 수 없습니다" },
        },
        404,
      );
    }

    // 소유권 확인
    if (report.userId !== user.userId) {
      return c.json(
        {
          success: false,
          error: { code: "FORBIDDEN", message: "접근 권한이 없습니다" },
        },
        403,
      );
    }

    // 당일 여부 확인
    const reportDateKst = toKstDateString(report.reportDate);
    const todayKst = getTodayKst();
    if (reportDateKst !== todayKst) {
      return c.json(
        {
          success: false,
          error: { code: "FORBIDDEN", message: "당일 보고서만 수정할 수 있습니다" },
        },
        403,
      );
    }

    // workLogId가 해당 reportId 소속인지 확인
    const existingWorkLog = await prisma.workLog.findUnique({
      where: { id: workLogId },
      select: { id: true, reportId: true },
    });

    if (!existingWorkLog || existingWorkLog.reportId !== reportId) {
      return c.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Work Log를 찾을 수 없습니다" },
        },
        404,
      );
    }

    // Work Log 수정
    const updatedWorkLog = await prisma.workLog.update({
      where: { id: workLogId },
      data: {
        type: body.type,
        title: body.title,
        description: body.description ?? null,
        startTime: body.startTime ?? null,
        endTime: body.endTime ?? null,
        sortOrder: body.sortOrder,
      },
      select: {
        id: true,
        type: true,
        title: true,
        description: true,
        startTime: true,
        endTime: true,
        sortOrder: true,
      },
    });

    return c.json({ success: true, data: updatedWorkLog }, 200);
  },
);

/**
 * DELETE /reports/:reportId/work-logs/:workLogId
 * Work Log 행 삭제 — STAFF 본인 당일 보고서만 허용
 */
workLogsRouter.delete(
  "/:reportId/work-logs/:workLogId",
  requireRole(Role.STAFF),
  async (c) => {
    const user = getUser(c);
    const reportId = Number(c.req.param("reportId"));
    const workLogId = Number(c.req.param("workLogId"));

    if (isNaN(reportId) || isNaN(workLogId)) {
      return c.json(
        {
          success: false,
          error: { code: "VALIDATION_ERROR", message: "유효하지 않은 ID입니다" },
        },
        400,
      );
    }

    // 보고서 소유권 및 당일 여부 확인
    const report = await prisma.dailyReport.findUnique({
      where: { id: reportId },
      select: { userId: true, reportDate: true },
    });

    if (!report) {
      return c.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "보고서를 찾을 수 없습니다" },
        },
        404,
      );
    }

    // 소유권 확인
    if (report.userId !== user.userId) {
      return c.json(
        {
          success: false,
          error: { code: "FORBIDDEN", message: "접근 권한이 없습니다" },
        },
        403,
      );
    }

    // 당일 여부 확인
    const reportDateKst = toKstDateString(report.reportDate);
    const todayKst = getTodayKst();
    if (reportDateKst !== todayKst) {
      return c.json(
        {
          success: false,
          error: { code: "FORBIDDEN", message: "당일 보고서만 수정할 수 있습니다" },
        },
        403,
      );
    }

    // workLogId가 해당 reportId 소속인지 확인
    const existingWorkLog = await prisma.workLog.findUnique({
      where: { id: workLogId },
      select: { id: true, reportId: true },
    });

    if (!existingWorkLog || existingWorkLog.reportId !== reportId) {
      return c.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Work Log를 찾을 수 없습니다" },
        },
        404,
      );
    }

    // Work Log 삭제
    await prisma.workLog.delete({ where: { id: workLogId } });

    return c.json({ success: true, data: { id: workLogId } }, 200);
  },
);

export { workLogsRouter };

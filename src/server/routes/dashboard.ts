import { Hono } from "hono";
import { prisma } from "@/lib/db";
import { getUser } from "@/lib/hono-auth";
import { Role } from "@/generated/prisma/enums";

const dashboard = new Hono();

/**
 * KST(UTC+9) 기준 오늘 날짜의 시작/끝 범위를 반환한다.
 * reportDate 컬럼이 Date(datetime) 타입이므로 범위 조건으로 오늘 하루를 필터링한다.
 */
function getTodayRangeKST(): { start: Date; end: Date } {
  const nowUtc = new Date();
  // KST = UTC + 9시간
  const kstOffset = 9 * 60 * 60 * 1000;
  const nowKst = new Date(nowUtc.getTime() + kstOffset);

  const year = nowKst.getUTCFullYear();
  const month = nowKst.getUTCMonth();
  const date = nowKst.getUTCDate();

  // KST 자정 → UTC로 변환 (UTC = KST - 9h)
  const startKst = new Date(Date.UTC(year, month, date, 0, 0, 0, 0));
  const startUtc = new Date(startKst.getTime() - kstOffset);

  const endKst = new Date(Date.UTC(year, month, date, 23, 59, 59, 999));
  const endUtc = new Date(endKst.getTime() - kstOffset);

  return { start: startUtc, end: endUtc };
}

// GET /dashboard
dashboard.get("/", async (c) => {
  const user = getUser(c);

  try {
    if (user.role === Role.STAFF) {
      return await getStaffDashboard(c, user.userId);
    } else {
      // PM_MASTER 또는 PLANNING_MASTER
      return await getMasterDashboard(c, user.userId);
    }
  } catch (err) {
    console.error("[dashboard] 오류:", err);
    return c.json(
      {
        success: false,
        error: { code: "INTERNAL_ERROR", message: "서버 오류가 발생했습니다" },
      },
      500,
    );
  }
});

/**
 * STAFF 대시보드:
 * - 오늘 보고서 존재 여부
 * - 본인 보고서의 reportItems에 달린 최근 댓글 10건
 */
async function getStaffDashboard(c: Parameters<typeof getUser>[0], userId: number) {
  const { start, end } = getTodayRangeKST();

  // 오늘 보고서 조회
  const todayReport = await prisma.dailyReport.findFirst({
    where: {
      userId,
      reportDate: { gte: start, lte: end },
    },
    select: { id: true },
  });

  // 본인 보고서의 reportItems에 달린 최근 댓글 10건
  // comments → reportItem → report → userId 경로로 필터링
  const recentComments = await prisma.comment.findMany({
    where: {
      reportItem: {
        report: {
          userId,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      content: true,
      createdAt: true,
      reportItemId: true,
      user: {
        select: { name: true, role: true },
      },
      reportItem: {
        select: {
          reportId: true,
        },
      },
    },
  });

  const formattedComments = recentComments.map((comment) => ({
    id: comment.id,
    content: comment.content,
    user: {
      name: comment.user.name,
      role: comment.user.role,
    },
    reportId: comment.reportItem.reportId,
    reportItemId: comment.reportItemId,
    createdAt: comment.createdAt.toISOString(),
  }));

  return c.json({
    success: true,
    data: {
      todayReport: todayReport ? { id: todayReport.id, submitted: true } : null,
      recentComments: formattedComments,
    },
  });
}

/**
 * PM_MASTER / PLANNING_MASTER 대시보드:
 * - 오늘 STAFF 제출 현황 (totalStaff, submittedCount, notSubmittedUsers)
 * - 본인이 아직 댓글을 달지 않은 보고서 목록 (pendingCommentReports)
 */
async function getMasterDashboard(c: Parameters<typeof getUser>[0], userId: number) {
  const { start, end } = getTodayRangeKST();

  // STAFF 전체 목록 조회
  const allStaff = await prisma.user.findMany({
    where: { role: Role.STAFF },
    select: { id: true, name: true },
  });

  // 오늘 보고서를 제출한 STAFF의 userId 집합
  const todayReports = await prisma.dailyReport.findMany({
    where: {
      reportDate: { gte: start, lte: end },
      user: { role: Role.STAFF },
    },
    select: { userId: true, id: true },
  });

  const submittedUserIds = new Set(todayReports.map((r) => r.userId));

  const notSubmittedUsers = allStaff
    .filter((s) => !submittedUserIds.has(s.id))
    .map((s) => ({ id: s.id, name: s.name }));

  // 본인이 아직 댓글을 달지 않은 보고서 목록
  // "본인 댓글이 하나도 없는 보고서" = 전체 보고서 중 본인의 comment가 없는 것
  // 구현 방식: 본인이 댓글을 단 reportId 집합을 구한 뒤 그 외 보고서를 반환
  const myCommentedReportIds = await prisma.comment.findMany({
    where: { userId },
    select: {
      reportItem: {
        select: { reportId: true },
      },
    },
  });

  const commentedReportIdSet = new Set(
    myCommentedReportIds.map((c) => c.reportItem.reportId),
  );

  // 전체 보고서 중 내가 댓글을 달지 않은 것 (본인 보고서 제외)
  const allReports = await prisma.dailyReport.findMany({
    where: {
      // 상급자 본인의 보고서는 해당 없음 (STAFF 보고서만 대상)
      user: { role: Role.STAFF },
    },
    select: {
      id: true,
      reportDate: true,
      user: { select: { name: true } },
    },
    orderBy: { reportDate: "desc" },
  });

  const pendingCommentReports = allReports
    .filter((r) => !commentedReportIdSet.has(r.id))
    .map((r) => ({
      reportId: r.id,
      userName: r.user.name,
      reportDate: r.reportDate.toISOString().split("T")[0],
    }));

  return c.json({
    success: true,
    data: {
      todaySummary: {
        totalStaff: allStaff.length,
        submittedCount: submittedUserIds.size,
        notSubmittedUsers,
      },
      pendingCommentReports,
    },
  });
}

export default dashboard;

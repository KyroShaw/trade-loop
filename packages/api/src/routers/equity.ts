import { db } from "@trade-loop/db";
import { orders } from "@trade-loop/db/schema/order-review";
import { userSettings } from "@trade-loop/db/schema/settings";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../index";
import { callAi } from "../lib/ai-client";
import { cache } from "../lib/cache";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface OrderSummary {
	id: string;
	pnl: number | null;
	symbol: string;
}

export interface EquityDataPoint {
	cumulativePnl: number;
	dailyPnl: number;
	date: string;
	orderCount: number;
	ordersOnDate: OrderSummary[];
}

export interface EquityStats {
	avgHoldingHours: number;
	currentConsecutiveLoss: number;
	currentConsecutiveWin: number;
	lossTrades: number;
	maxDrawdown: number;
	maxDrawdownPercent: number;
	profitFactor: number;
	totalPnl: number;
	totalPnlPercent: number;
	totalTrades: number;
	tradeFrequencyPerDay: number;
	winRate: number;
	winTrades: number;
}

export interface ConsecutiveStreak {
	count: number;
	endDate: string;
	startDate: string;
	type: "loss" | "win";
}

interface AiSummaryResult {
	disclaimer: string;
	generatedAt: string;
	strengths: string[];
	suggestions: string[];
	summary: string;
	weaknesses: string[];
}

// ─── Input schema ─────────────────────────────────────────────────────────────

const periodSchema = z.enum(["7d", "30d", "90d", "all"]);
const AI_JSON_RE = /\{[\s\S]*\}/;

function periodToStartDate(period: z.infer<typeof periodSchema>): Date {
	const now = new Date();
	if (period === "7d") {
		return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
	}
	if (period === "30d") {
		return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
	}
	if (period === "90d") {
		return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
	}
	return new Date(0);
}

// ─── Calculation functions (TASK-044) ────────────────────────────────────────

function calculateMaxDrawdown(dataPoints: EquityDataPoint[]): {
	maxDrawdown: number;
	maxDrawdownPercent: number;
} {
	if (dataPoints.length === 0) {
		return { maxDrawdown: 0, maxDrawdownPercent: 0 };
	}

	let peak = dataPoints[0]?.cumulativePnl ?? 0;
	let maxDrawdown = 0;
	let maxDrawdownPercent = 0;

	for (const point of dataPoints) {
		if (point.cumulativePnl > peak) {
			peak = point.cumulativePnl;
		} else if (peak > 0) {
			const drawdown = peak - point.cumulativePnl;
			const pct = (drawdown / peak) * 100;
			if (drawdown > maxDrawdown) {
				maxDrawdown = drawdown;
			}
			if (pct > maxDrawdownPercent) {
				maxDrawdownPercent = pct;
			}
		}
	}

	return { maxDrawdown, maxDrawdownPercent };
}

interface OrderForCalc {
	exitAt: Date | null;
	holdingDurationMs: number | null;
	pnl: string | null;
}

function calculateConsecutiveStreaks(
	orderRows: OrderForCalc[]
): ConsecutiveStreak[] {
	const rows = orderRows
		.filter((r) => r.exitAt !== null && r.pnl !== null)
		.sort((a, b) => (a.exitAt?.getTime() ?? 0) - (b.exitAt?.getTime() ?? 0));

	const streaks: ConsecutiveStreak[] = [];
	if (rows.length === 0) {
		return streaks;
	}

	let streakType: "loss" | "win" | null = null;
	let streakStart: Date | null = null;
	let streakEnd: Date | null = null;
	let streakCount = 0;

	for (const row of rows) {
		const pnl = Number(row.pnl);
		const type: "win" | "loss" = pnl >= 0 ? "win" : "loss";

		if (type === streakType) {
			streakCount++;
			streakEnd = row.exitAt;
		} else {
			if (streakType !== null && streakCount >= 2 && streakStart && streakEnd) {
				streaks.push({
					type: streakType,
					startDate: streakStart.toISOString().slice(0, 10),
					endDate: streakEnd.toISOString().slice(0, 10),
					count: streakCount,
				});
			}
			streakType = type;
			streakStart = row.exitAt;
			streakEnd = row.exitAt;
			streakCount = 1;
		}
	}

	if (streakType !== null && streakCount >= 2 && streakStart && streakEnd) {
		streaks.push({
			type: streakType,
			startDate: streakStart.toISOString().slice(0, 10),
			endDate: streakEnd.toISOString().slice(0, 10),
			count: streakCount,
		});
	}

	return streaks;
}

function calculateCurrentStreaks(orderRows: OrderForCalc[]): {
	currentLoss: number;
	currentWin: number;
} {
	const sorted = orderRows
		.filter((r) => r.exitAt !== null && r.pnl !== null)
		.sort((a, b) => (b.exitAt?.getTime() ?? 0) - (a.exitAt?.getTime() ?? 0));

	let currentLoss = 0;
	let currentWin = 0;

	const firstRow = sorted[0];
	if (!firstRow) {
		return { currentLoss: 0, currentWin: 0 };
	}

	const firstType = Number(firstRow.pnl) >= 0 ? "win" : "loss";

	for (const row of sorted) {
		const type = Number(row.pnl) >= 0 ? "win" : "loss";
		if (type !== firstType) {
			break;
		}
		if (firstType === "win") {
			currentWin++;
		} else {
			currentLoss++;
		}
	}

	return { currentLoss, currentWin };
}

function calculateWinRate(orderRows: OrderForCalc[]): number {
	const rows = orderRows.filter((r) => r.pnl !== null);
	if (rows.length === 0) {
		return 0;
	}
	const wins = rows.filter((r) => Number(r.pnl) > 0).length;
	return (wins / rows.length) * 100;
}

function calculateProfitFactor(orderRows: OrderForCalc[]): number {
	const rows = orderRows.filter((r) => r.pnl !== null);
	const totalWin = rows
		.filter((r) => Number(r.pnl) > 0)
		.reduce((acc, r) => acc + Number(r.pnl), 0);
	const totalLoss = Math.abs(
		rows
			.filter((r) => Number(r.pnl) < 0)
			.reduce((acc, r) => acc + Number(r.pnl), 0)
	);
	if (totalLoss === 0) {
		return totalWin > 0 ? Number.POSITIVE_INFINITY : 0;
	}
	return totalWin / totalLoss;
}

function calculateAvgHoldingHours(orderRows: OrderForCalc[]): number {
	const rows = orderRows.filter((r) => r.holdingDurationMs !== null);
	if (rows.length === 0) {
		return 0;
	}
	const totalMs = rows.reduce((acc, r) => acc + (r.holdingDurationMs ?? 0), 0);
	return totalMs / rows.length / 3_600_000;
}

function calculateTradeFrequency(
	orderRows: OrderForCalc[],
	periodDays: number
): number {
	if (periodDays <= 0) {
		return 0;
	}
	return orderRows.length / periodDays;
}

// ─── Core data builder (reused by getCurveData + getStats) ───────────────────

interface CurveDataResult {
	cachedAt: string;
	consecutiveStreaks: ConsecutiveStreak[];
	dataPoints: EquityDataPoint[];
	stats: EquityStats;
}

async function buildCurveData(
	userId: string,
	period: z.infer<typeof periodSchema>
): Promise<CurveDataResult> {
	const cacheKey = `equity:curveData:${userId}:${period}`;
	const cached = cache.get<CurveDataResult>(cacheKey);
	if (cached) {
		return cached;
	}

	const startDate = periodToStartDate(period);
	const periodDays =
		period === "all" ? 365 : Number.parseInt(period.replace("d", ""), 10);

	const orderRows = await db
		.select({
			exitAt: orders.exitAt,
			holdingDurationMs: orders.holdingDurationMs,
			id: orders.id,
			pnl: orders.pnl,
			symbol: orders.symbol,
		})
		.from(orders)
		.where(and(eq(orders.userId, userId), gte(orders.exitAt, startDate)))
		.orderBy(asc(orders.exitAt));

	const settings = await db
		.select({ totalAssetsUsdt: userSettings.totalAssetsUsdt })
		.from(userSettings)
		.where(eq(userSettings.userId, userId))
		.then((r) => r[0]);

	const totalAssetsUsdt = settings?.totalAssetsUsdt
		? Number(settings.totalAssetsUsdt)
		: null;

	const byDate = new Map<
		string,
		{ dailyPnl: number; orders: OrderSummary[] }
	>();

	for (const row of orderRows) {
		if (!row.exitAt) {
			continue;
		}
		const dateKey = row.exitAt.toISOString().slice(0, 10);
		const existing = byDate.get(dateKey) ?? { dailyPnl: 0, orders: [] };
		const pnl = row.pnl ? Number(row.pnl) : null;
		existing.dailyPnl += pnl ?? 0;
		existing.orders.push({ id: row.id, symbol: row.symbol, pnl });
		byDate.set(dateKey, existing);
	}

	const sortedDates = [...byDate.keys()].sort();
	let cumulative = 0;
	const dataPoints: EquityDataPoint[] = [];
	for (const date of sortedDates) {
		const day = byDate.get(date);
		if (!day) {
			continue;
		}
		cumulative += day.dailyPnl;
		dataPoints.push({
			date,
			cumulativePnl: cumulative,
			dailyPnl: day.dailyPnl,
			orderCount: day.orders.length,
			ordersOnDate: day.orders,
		});
	}

	const totalPnl = cumulative;
	const totalPnlPercent =
		totalAssetsUsdt && totalAssetsUsdt > 0
			? (totalPnl / totalAssetsUsdt) * 100
			: 0;

	const { maxDrawdown, maxDrawdownPercent } = calculateMaxDrawdown(dataPoints);
	const streaks = calculateConsecutiveStreaks(orderRows);
	const { currentLoss, currentWin } = calculateCurrentStreaks(orderRows);
	const winRate = calculateWinRate(orderRows);
	const profitFactor = calculateProfitFactor(orderRows);
	const avgHoldingHours = calculateAvgHoldingHours(orderRows);
	const tradeFrequencyPerDay = calculateTradeFrequency(orderRows, periodDays);

	const winTrades = orderRows.filter((r) => Number(r.pnl ?? 0) > 0).length;
	const lossTrades = orderRows.filter((r) => Number(r.pnl ?? 0) < 0).length;

	const stats: EquityStats = {
		totalPnl,
		totalPnlPercent,
		maxDrawdown,
		maxDrawdownPercent,
		winRate,
		profitFactor:
			profitFactor === Number.POSITIVE_INFINITY ? 9999 : profitFactor,
		avgHoldingHours,
		totalTrades: orderRows.length,
		winTrades,
		lossTrades,
		tradeFrequencyPerDay,
		currentConsecutiveLoss: currentLoss,
		currentConsecutiveWin: currentWin,
	};

	const result: CurveDataResult = {
		dataPoints,
		stats,
		consecutiveStreaks: streaks,
		cachedAt: new Date().toISOString(),
	};

	cache.set(cacheKey, result, 5 * 60 * 1000);
	return result;
}

// ─── Router (TASK-045 + TASK-046) ────────────────────────────────────────────

export const equityRouter = router({
	getCurveData: protectedProcedure
		.input(z.object({ period: periodSchema }))
		.query(async ({ ctx, input }) =>
			buildCurveData(ctx.session.user.id, input.period)
		),

	getStats: protectedProcedure
		.input(z.object({ period: periodSchema }))
		.query(async ({ ctx, input }) => {
			const { stats } = await buildCurveData(ctx.session.user.id, input.period);
			return stats;
		}),

	generateAiSummary: protectedProcedure
		.input(z.object({ period: periodSchema }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const cacheKey = `equity:aiSummary:${userId}:${input.period}`;
			const cached = cache.get<AiSummaryResult>(cacheKey);
			if (cached) {
				return cached;
			}

			const { stats } = await buildCurveData(userId, input.period);

			const periodLabel =
				input.period === "all" ? "所有时间" : `近 ${input.period}`;
			const profitFactorDisplay =
				stats.profitFactor >= 9999 ? "∞" : stats.profitFactor.toFixed(2);

			const prompt = `请对以下交易账户在${periodLabel}的表现进行总结分析。

账户数据：
- 总盈亏：${stats.totalPnl.toFixed(2)} USDT（${stats.totalPnlPercent.toFixed(2)}%）
- 胜率：${stats.winRate.toFixed(1)}%
- 盈亏比：${profitFactorDisplay}
- 最大回撤：${stats.maxDrawdownPercent.toFixed(2)}%
- 总交易次数：${stats.totalTrades}
- 平均每日交易频率：${stats.tradeFrequencyPerDay.toFixed(2)} 笔
- 当前连续盈利：${stats.currentConsecutiveWin} 笔
- 当前连续亏损：${stats.currentConsecutiveLoss} 笔

请以 JSON 格式输出，字段如下：
{ "summary": string, "strengths": [string], "weaknesses": [string], "suggestions": [string], "disclaimer": string }

重要提示：本分析仅供参考，不构成投资建议。`;

			let aiText: string;
			try {
				aiText = await callAi(prompt, { maxTokens: 800 });
			} catch {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "AI 总结生成失败，请稍后重试",
				});
			}

			const match = AI_JSON_RE.exec(aiText);
			if (!match) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "AI 返回格式异常",
				});
			}

			let parsed: Omit<AiSummaryResult, "generatedAt">;
			try {
				parsed = JSON.parse(match[0]) as typeof parsed;
			} catch {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "AI 返回解析失败",
				});
			}

			const result: AiSummaryResult = {
				...parsed,
				generatedAt: new Date().toISOString(),
			};

			cache.set(cacheKey, result, 60 * 60 * 1000);
			return result;
		}),
});

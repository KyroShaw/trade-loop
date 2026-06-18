import { db } from "@trade-loop/db";
import { orders } from "@trade-loop/db/schema/order-review";
import { riskAlerts } from "@trade-loop/db/schema/risk-alert";
import { userSettings } from "@trade-loop/db/schema/settings";
import { and, desc, eq, gte, sql } from "drizzle-orm";

type RiskType =
	| "consecutive_loss"
	| "consecutive_win"
	| "daily_loss_exceeded"
	| "high_frequency";

type Severity = "high" | "medium";

interface AlertUpsertData {
	message: string;
	metadata: Record<string, number>;
	severity: Severity;
	suggestion: string;
}

async function upsertRiskAlert(
	userId: string,
	type: RiskType,
	data: AlertUpsertData
): Promise<void> {
	const todayStart = new Date();
	todayStart.setHours(0, 0, 0, 0);

	const existing = await db
		.select({ id: riskAlerts.id, isAcknowledged: riskAlerts.isAcknowledged })
		.from(riskAlerts)
		.where(
			and(
				eq(riskAlerts.userId, userId),
				eq(riskAlerts.type, type),
				gte(riskAlerts.createdAt, todayStart)
			)
		)
		.limit(1);

	const record = existing[0];

	if (record?.isAcknowledged) {
		return;
	}

	if (record) {
		await db
			.update(riskAlerts)
			.set({ message: data.message, metadata: data.metadata })
			.where(eq(riskAlerts.id, record.id));
		return;
	}

	await db.insert(riskAlerts).values({
		id: crypto.randomUUID(),
		userId,
		type,
		severity: data.severity,
		message: data.message,
		suggestion: data.suggestion,
		metadata: data.metadata,
	});
}

interface OrderRow {
	exitAt: Date | null;
	pnl: string | null;
}

function calcCurrentStreaks(rows: OrderRow[]): {
	loss: number;
	win: number;
} {
	let loss = 0;
	let win = 0;
	for (const row of rows) {
		const pnl = Number(row.pnl ?? 0);
		if (pnl < 0) {
			if (win > 0) {
				break;
			}
			loss++;
		} else if (pnl > 0) {
			if (loss > 0) {
				break;
			}
			win++;
		} else {
			break;
		}
	}
	return { loss, win };
}

async function checkStreaks(
	userId: string,
	rows: OrderRow[],
	lossThreshold: number,
	winThreshold: number
): Promise<void> {
	const { loss, win } = calcCurrentStreaks(rows);
	if (loss >= lossThreshold) {
		await upsertRiskAlert(userId, "consecutive_loss", {
			severity: "high",
			message: `您已连续亏损 ${loss} 笔，请注意风险管理`,
			suggestion: "建议暂停交易，复盘最近的操作，检查是否偏离交易计划",
			metadata: { count: loss },
		});
	}
	if (win >= winThreshold) {
		await upsertRiskAlert(userId, "consecutive_win", {
			severity: "medium",
			message: `您已连续盈利 ${win} 笔，注意防止过度自信`,
			suggestion: "保持理性，严格执行仓位管理，避免因连续盈利而加大风险",
			metadata: { count: win },
		});
	}
}

async function checkDailyLoss(
	userId: string,
	rows: OrderRow[],
	totalAssetsUsdt: string | null,
	dailyLossLimitPercent: string
): Promise<void> {
	const totalAssets = totalAssetsUsdt ? Number(totalAssetsUsdt) : null;
	if (!totalAssets || totalAssets <= 0) {
		return;
	}

	const todayStart = new Date();
	todayStart.setHours(0, 0, 0, 0);
	const todayPnl = rows
		.filter((o) => o.exitAt && o.exitAt >= todayStart)
		.reduce((sum, o) => sum + Number(o.pnl ?? 0), 0);

	if (todayPnl >= 0) {
		return;
	}
	const lossPercent = (Math.abs(todayPnl) / totalAssets) * 100;
	const limit = Number(dailyLossLimitPercent);
	if (lossPercent >= limit) {
		await upsertRiskAlert(userId, "daily_loss_exceeded", {
			severity: "high",
			message: `今日亏损已达 ${lossPercent.toFixed(2)}%，超过设定上限 ${limit}%`,
			suggestion: "建议立即停止今日交易，等待明日市场",
			metadata: { lossPercent, limit },
		});
	}
}

async function checkHighFreq(userId: string, threshold: number): Promise<void> {
	const last24hStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
	const count = await db
		.select({ count: sql<number>`count(*)` })
		.from(orders)
		.where(and(eq(orders.userId, userId), gte(orders.exitAt, last24hStart)))
		.then((r) => Number(r[0]?.count ?? 0));

	if (count >= threshold) {
		await upsertRiskAlert(userId, "high_frequency", {
			severity: "medium",
			message: `过去 24 小时内完成 ${count} 笔交易，超过高频阈值 ${threshold} 笔`,
			suggestion:
				"高频交易会增加手续费成本，建议降低交易频率，等待更明确的信号",
			metadata: { count, threshold },
		});
	}
}

export async function checkRisksAfterSync(userId: string): Promise<void> {
	try {
		const settings = await db
			.select({
				consecutiveLossThreshold: userSettings.consecutiveLossThreshold,
				consecutiveWinThreshold: userSettings.consecutiveWinThreshold,
				dailyLossLimitPercent: userSettings.dailyLossLimitPercent,
				highFreqTradeCount: userSettings.highFreqTradeCount,
				totalAssetsUsdt: userSettings.totalAssetsUsdt,
			})
			.from(userSettings)
			.where(eq(userSettings.userId, userId))
			.then((r) => r[0]);

		if (!settings) {
			return;
		}

		const recentOrders = await db
			.select({ exitAt: orders.exitAt, pnl: orders.pnl })
			.from(orders)
			.where(eq(orders.userId, userId))
			.orderBy(desc(orders.exitAt))
			.limit(50);

		await checkStreaks(
			userId,
			recentOrders,
			settings.consecutiveLossThreshold,
			settings.consecutiveWinThreshold
		);
		await checkDailyLoss(
			userId,
			recentOrders,
			settings.totalAssetsUsdt,
			settings.dailyLossLimitPercent
		);
		await checkHighFreq(userId, settings.highFreqTradeCount);
	} catch {
		// risk check failures are non-fatal
	}
}

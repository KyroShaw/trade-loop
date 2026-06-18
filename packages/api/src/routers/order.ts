import { db } from "@trade-loop/db";
import { orderReviews, orders } from "@trade-loop/db/schema/order-review";
import { userSettings } from "@trade-loop/db/schema/settings";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, isNotNull, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../index";
import { callAi } from "../lib/ai-client";
import { binanceRequest } from "../lib/binance-client";
import { decryptApiKey } from "../lib/crypto";
import { checkRisksAfterSync } from "../lib/risk-check";

export interface ReviewDimension {
	comment: string;
	score: number;
}

export interface ReviewResult {
	dimensions: {
		directionJudgment: ReviewDimension;
		disciplineExecution: ReviewDimension;
		emotionalImpact: ReviewDimension;
		entryQuality: ReviewDimension;
		exitQuality: ReviewDimension;
		improvements: string[];
		positionManagement: ReviewDimension;
		riskControl: ReviewDimension;
	};
	generatedAt: string;
	orderId: string;
	overallScore: number;
}

export interface Order {
	entryAt: string;
	entryPrice: number;
	entryReason: string | null;
	exitAt: string | null;
	exitPrice: number | null;
	exitReason: string | null;
	hasReview: boolean;
	holdingDuration: number | null;
	id: string;
	linkedPlanId: string | null;
	market: "spot" | "futures";
	pnl: number | null;
	quantity: number;
	review: ReviewResult | null;
	side: "buy" | "sell";
	symbol: string;
}

function toNum(v: string | null | undefined): number | null {
	if (v === null || v === undefined) {
		return null;
	}
	const n = Number(v);
	return Number.isNaN(n) ? null : n;
}

const AI_REVIEW_RE = /\{[\s\S]*\}/;

function rowToOrder(
	row: typeof orders.$inferSelect,
	review: typeof orderReviews.$inferSelect | null
): Order {
	let parsedReview: ReviewResult | null = null;
	if (review) {
		parsedReview = {
			orderId: row.id,
			overallScore: Number(review.overallScore),
			dimensions: review.dimensionScores as ReviewResult["dimensions"],
			generatedAt: review.generatedAt.toISOString(),
		};
	}
	return {
		id: row.id,
		symbol: row.symbol,
		side: row.side as "buy" | "sell",
		entryPrice: Number(row.entryPrice),
		exitPrice: toNum(row.exitPrice),
		pnl: toNum(row.pnl),
		quantity: Number(row.quantity),
		entryAt: row.entryAt.toISOString(),
		exitAt: row.exitAt?.toISOString() ?? null,
		holdingDuration:
			row.holdingDurationMs === null
				? null
				: Math.floor(row.holdingDurationMs / 1000),
		market: row.marketType as "spot" | "futures",
		entryReason: row.entryReason,
		exitReason: row.exitReason,
		hasReview: review !== null,
		linkedPlanId: null,
		review: parsedReview,
	};
}

export const orderRouter = router({
	sync: protectedProcedure.mutation(async ({ ctx }) => {
		const userId = ctx.session.user.id;

		const settings = await db
			.select()
			.from(userSettings)
			.where(eq(userSettings.userId, userId))
			.then((r) => r[0]);

		if (
			!(settings?.binanceApiKeyEncrypted && settings.binanceApiSecretEncrypted)
		) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "请先配置 Binance API Key",
			});
		}

		const apiKey = decryptApiKey(settings.binanceApiKeyEncrypted);
		const apiSecret = decryptApiKey(settings.binanceApiSecretEncrypted);

		const fromId = settings.lastSyncedSpotTradeId ?? undefined;
		const startTime = fromId
			? undefined
			: Date.now() - 90 * 24 * 60 * 60 * 1000;

		const params: Record<string, unknown> = { limit: 1000 };
		if (fromId) {
			params.fromId = fromId;
		}
		if (startTime) {
			params.startTime = startTime;
		}

		interface BinanceTrade {
			commission: string;
			commissionAsset: string;
			id: number;
			isBestMatch: boolean;
			isBuyer: boolean;
			isMaker: boolean;
			orderId: number;
			price: string;
			qty: string;
			symbol: string;
			time: number;
		}

		let synced = 0;
		let lastTradeId: string | undefined;

		try {
			const trades = await binanceRequest<BinanceTrade[]>({
				apiKey,
				apiSecret,
				endpoint: "/api/v3/myTrades",
				market: "spot",
				params,
			});

			for (const trade of trades) {
				const tradeId = String(trade.id);
				await db
					.insert(orders)
					.values({
						id: tradeId,
						userId,
						symbol: trade.symbol,
						side: trade.isBuyer ? "buy" : "sell",
						type: "TRADE",
						entryPrice: trade.price,
						quantity: trade.qty,
						entryAt: new Date(trade.time),
						marketType: "spot",
						rawData: trade,
					})
					.onConflictDoNothing();
				synced++;
				lastTradeId = tradeId;
			}
		} catch {
			// sync failures are non-fatal; return partial results
		}

		const [updated] = await db
			.update(userSettings)
			.set({
				lastSyncedAt: new Date(),
				lastSyncedSpotTradeId: lastTradeId ?? settings.lastSyncedSpotTradeId,
			})
			.where(eq(userSettings.userId, userId))
			.returning({ lastSyncedAt: userSettings.lastSyncedAt });

		const [{ count }] = await db
			.select({ count: db.$count(orders, eq(orders.userId, userId)) })
			.from(orders)
			.where(eq(orders.userId, userId));

		try {
			await checkRisksAfterSync(userId);
		} catch {
			// non-fatal
		}

		return {
			lastSyncedAt:
				updated?.lastSyncedAt?.toISOString() ?? new Date().toISOString(),
			syncedCount: synced,
			totalOrders: Number(count),
		};
	}),

	getSyncStatus: protectedProcedure.query(async ({ ctx }) => {
		const userId = ctx.session.user.id;

		const settings = await db
			.select({
				lastSyncedAt: userSettings.lastSyncedAt,
			})
			.from(userSettings)
			.where(eq(userSettings.userId, userId))
			.then((r) => r[0]);

		const [{ count }] = await db
			.select({ count: db.$count(orders, eq(orders.userId, userId)) })
			.from(orders)
			.where(eq(orders.userId, userId));

		return {
			isSyncing: false,
			lastSyncedAt: settings?.lastSyncedAt?.toISOString() ?? null,
			totalOrders: Number(count),
		};
	}),

	list: protectedProcedure
		.input(
			z.object({
				cursor: z.string().optional(),
				hasReview: z.boolean().optional(),
				limit: z.number().int().min(1).max(100).default(20),
			})
		)
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const rows = await db
				.select({ order: orders, review: orderReviews })
				.from(orders)
				.leftJoin(orderReviews, eq(orderReviews.orderId, orders.id))
				.where(
					and(
						eq(orders.userId, userId),
						input.cursor
							? lt(orders.exitAt, new Date(input.cursor))
							: undefined,
						input.hasReview === true ? isNotNull(orderReviews.id) : undefined,
						input.hasReview === false ? isNull(orderReviews.id) : undefined
					)
				)
				.orderBy(desc(orders.exitAt))
				.limit(input.limit + 1);

			const hasMore = rows.length > input.limit;
			const items = hasMore ? rows.slice(0, input.limit) : rows;
			const lastItem = items.at(-1);
			const nextCursor =
				hasMore && lastItem?.order.exitAt
					? lastItem.order.exitAt.toISOString()
					: null;

			return {
				items: items.map((r) => rowToOrder(r.order, r.review)),
				nextCursor,
			};
		}),

	getById: protectedProcedure
		.input(z.object({ id: z.string() }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const rows = await db
				.select({ order: orders, review: orderReviews })
				.from(orders)
				.leftJoin(orderReviews, eq(orderReviews.orderId, orders.id))
				.where(and(eq(orders.id, input.id), eq(orders.userId, userId)));

			const row = rows[0];
			if (!row) {
				return null;
			}

			return rowToOrder(row.order, row.review);
		}),

	saveReviewNotes: protectedProcedure
		.input(
			z.object({
				entryReason: z.string().optional(),
				exitReason: z.string().optional(),
				orderId: z.string(),
			})
		)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const result = await db
				.update(orders)
				.set({
					entryReason: input.entryReason,
					exitReason: input.exitReason,
				})
				.where(and(eq(orders.id, input.orderId), eq(orders.userId, userId)))
				.returning({ id: orders.id });

			if (result.length === 0) {
				throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
			}

			return { success: true };
		}),

	generateReview: protectedProcedure
		.input(z.object({ orderId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const rows = await db
				.select({ order: orders })
				.from(orders)
				.where(and(eq(orders.id, input.orderId), eq(orders.userId, userId)));

			const orderRow = rows[0];
			if (!orderRow) {
				throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
			}

			const order = orderRow.order;
			if (!(order.entryReason || order.exitReason)) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "请至少填写开仓理由或平仓理由",
				});
			}

			const prompt = `请对以下交易进行复盘分析，从 8 个维度给出评分（1-10）和评价，并在最后给出 2-3 条具体改进建议。

交易数据：
- 交易对：${order.symbol}
- 方向：${order.side === "buy" ? "买入" : "卖出"}
- 开仓价：${order.entryPrice} | 平仓价：${order.exitPrice ?? "未平仓"}
- 盈亏：${order.pnl ?? "N/A"}
- 持仓时长：${order.holdingDurationMs === null ? "未知" : Math.floor(order.holdingDurationMs / 1000)}秒

用户填写的理由：
- 开仓理由：${order.entryReason ?? "未填写"}
- 平仓理由：${order.exitReason ?? "未填写"}

请以 JSON 格式输出，字段如下：
{ "overallScore": number, "dimensions": { "directionJudgment": { "score": number, "comment": string }, "entryQuality": { "score": number, "comment": string }, "exitQuality": { "score": number, "comment": string }, "positionManagement": { "score": number, "comment": string }, "riskControl": { "score": number, "comment": string }, "disciplineExecution": { "score": number, "comment": string }, "emotionalImpact": { "score": number, "comment": string }, "improvements": [string] } }

重要提示：本分析仅供参考，不构成投资建议。`;

			let aiText: string;
			try {
				aiText = await callAi(prompt, { maxTokens: 1500 });
			} catch {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "AI 复盘生成失败，请稍后重试",
				});
			}

			const match = AI_REVIEW_RE.exec(aiText);
			if (!match) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "AI 返回格式异常",
				});
			}

			let parsed: {
				dimensions: ReviewResult["dimensions"];
				overallScore: number;
			};
			try {
				parsed = JSON.parse(match[0]) as typeof parsed;
			} catch {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "AI 返回解析失败",
				});
			}

			const now = new Date();

			await db
				.delete(orderReviews)
				.where(eq(orderReviews.orderId, input.orderId));

			await db.insert(orderReviews).values({
				orderId: input.orderId,
				overallScore: String(parsed.overallScore),
				dimensionScores: parsed.dimensions,
				suggestions: parsed.dimensions.improvements,
				aiModel: "claude-haiku-4-5-20251001",
				generatedAt: now,
			});

			const result: ReviewResult = {
				orderId: input.orderId,
				overallScore: parsed.overallScore,
				dimensions: parsed.dimensions,
				generatedAt: now.toISOString(),
			};

			return result;
		}),
});

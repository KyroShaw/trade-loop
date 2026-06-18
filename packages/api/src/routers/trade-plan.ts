import { db } from "@trade-loop/db";
import { tradePlanOrders, tradePlans } from "@trade-loop/db/schema/trade-plan";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, lt } from "drizzle-orm";
import { z } from "zod";

import { protectedProcedure, router } from "../index";

export interface TradePlan {
	createdAt: string;
	direction: "long" | "short" | "dca";
	entryPrice: number | null;
	entryReason: string;
	hasStopLoss: boolean;
	id: string;
	linkedOrderIds: string[];
	notes: string | null;
	positionAmount: number | null;
	status: "active" | "completed" | "cancelled";
	stopLossPrice: number | null;
	symbol: string;
	takeProfitPrice: number | null;
	updatedAt: string;
}

const tradePlanCreateInput = z.object({
	direction: z.enum(["long", "short", "dca"]),
	entryPrice: z.number().nullable(),
	entryReason: z.string().min(10, "开仓理由至少 10 个字符"),
	notes: z.string().nullable(),
	positionAmount: z.number().nullable(),
	stopLossPrice: z.number().nullable(),
	symbol: z.string().min(1).max(20).toUpperCase(),
	takeProfitPrice: z.number().nullable(),
});

function toNumber(value: string | null | undefined): number | null {
	if (value === null || value === undefined) {
		return null;
	}
	const n = Number(value);
	return Number.isNaN(n) ? null : n;
}

function rowToTradePlan(
	row: typeof tradePlans.$inferSelect,
	linkedOrderIds: string[]
): TradePlan {
	return {
		id: row.id,
		symbol: row.symbol,
		direction: row.direction as TradePlan["direction"],
		entryReason: row.entryReason,
		entryPrice: toNumber(row.entryPrice),
		takeProfitPrice: toNumber(row.takeProfitPrice),
		stopLossPrice: toNumber(row.stopLossPrice),
		positionAmount: toNumber(row.positionAmount),
		hasStopLoss: row.hasStopLoss,
		notes: row.notes ?? null,
		status: row.status as TradePlan["status"],
		linkedOrderIds,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

export const tradePlanRouter = router({
	create: protectedProcedure
		.input(tradePlanCreateInput)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const hasStopLoss = input.stopLossPrice !== null;

			const [created] = await db
				.insert(tradePlans)
				.values({
					userId,
					symbol: input.symbol,
					direction: input.direction,
					entryReason: input.entryReason,
					entryPrice: input.entryPrice?.toString() ?? null,
					takeProfitPrice: input.takeProfitPrice?.toString() ?? null,
					stopLossPrice: input.stopLossPrice?.toString() ?? null,
					positionAmount: input.positionAmount?.toString() ?? null,
					hasStopLoss,
					notes: input.notes,
				})
				.returning({ id: tradePlans.id, createdAt: tradePlans.createdAt });

			if (!created) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "创建失败",
				});
			}

			return { createdAt: created.createdAt.toISOString(), id: created.id };
		}),

	list: protectedProcedure
		.input(
			z.object({
				cursor: z.string().optional(),
				limit: z.number().int().min(1).max(100).default(20),
				status: z.enum(["active", "completed", "cancelled"]).optional(),
			})
		)
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const conditions = [eq(tradePlans.userId, userId)];
			if (input.status) {
				conditions.push(eq(tradePlans.status, input.status));
			}
			if (input.cursor) {
				conditions.push(lt(tradePlans.createdAt, new Date(input.cursor)));
			}

			const rows = await db
				.select()
				.from(tradePlans)
				.where(and(...conditions))
				.orderBy(desc(tradePlans.createdAt))
				.limit(input.limit + 1);

			const hasMore = rows.length > input.limit;
			const items = hasMore ? rows.slice(0, input.limit) : rows;
			const lastItem = items.at(-1);
			const nextCursor =
				hasMore && lastItem ? lastItem.createdAt.toISOString() : null;

			return {
				items: items.map((r) => rowToTradePlan(r, [])),
				nextCursor,
			};
		}),

	getById: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const rows = await db
				.select()
				.from(tradePlans)
				.where(and(eq(tradePlans.id, input.id), eq(tradePlans.userId, userId)));

			const row = rows[0];
			if (!row) {
				return null;
			}

			const linkedRows = await db
				.select({ orderId: tradePlanOrders.orderId })
				.from(tradePlanOrders)
				.where(eq(tradePlanOrders.planId, input.id));

			return rowToTradePlan(
				row,
				linkedRows.map((r) => r.orderId)
			);
		}),

	updateStatus: protectedProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				status: z.enum(["completed", "cancelled"]),
			})
		)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const result = await db
				.update(tradePlans)
				.set({ status: input.status, updatedAt: new Date() })
				.where(and(eq(tradePlans.id, input.id), eq(tradePlans.userId, userId)))
				.returning({ id: tradePlans.id });

			if (result.length === 0) {
				throw new TRPCError({ code: "NOT_FOUND", message: "计划不存在" });
			}

			return { success: true };
		}),

	linkOrder: protectedProcedure
		.input(z.object({ orderId: z.string(), planId: z.string().uuid() }))
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const plan = await db
				.select({ id: tradePlans.id })
				.from(tradePlans)
				.where(
					and(eq(tradePlans.id, input.planId), eq(tradePlans.userId, userId))
				);

			if (plan.length === 0) {
				throw new TRPCError({ code: "NOT_FOUND", message: "计划不存在" });
			}

			await db
				.insert(tradePlanOrders)
				.values({ planId: input.planId, orderId: input.orderId })
				.onConflictDoNothing();

			return { success: true };
		}),

	unlinkOrder: protectedProcedure
		.input(z.object({ orderId: z.string(), planId: z.string().uuid() }))
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const plan = await db
				.select({ id: tradePlans.id })
				.from(tradePlans)
				.where(
					and(eq(tradePlans.id, input.planId), eq(tradePlans.userId, userId))
				);

			if (plan.length === 0) {
				throw new TRPCError({ code: "NOT_FOUND", message: "计划不存在" });
			}

			await db
				.delete(tradePlanOrders)
				.where(
					and(
						eq(tradePlanOrders.planId, input.planId),
						eq(tradePlanOrders.orderId, input.orderId)
					)
				);

			return { success: true };
		}),
});

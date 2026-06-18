import { db } from "@trade-loop/db";
import { riskAlerts } from "@trade-loop/db/schema/risk-alert";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../index";

export interface RiskAlert {
	createdAt: string;
	id: string;
	isAcknowledged: boolean;
	message: string;
	metadata: Record<string, number> | null;
	severity: "high" | "medium";
	suggestion: string;
	type:
		| "consecutive_loss"
		| "consecutive_win"
		| "daily_loss_exceeded"
		| "high_frequency";
}

export const riskAlertRouter = router({
	getActive: protectedProcedure.query(async ({ ctx }) => {
		const userId = ctx.session.user.id;

		const rows = await db
			.select()
			.from(riskAlerts)
			.where(
				and(eq(riskAlerts.userId, userId), eq(riskAlerts.isAcknowledged, false))
			)
			.orderBy(desc(riskAlerts.createdAt));

		const alerts: RiskAlert[] = rows.map((r) => ({
			id: r.id,
			type: r.type as RiskAlert["type"],
			severity: r.severity as "high" | "medium",
			message: r.message,
			suggestion: r.suggestion,
			metadata: r.metadata as Record<string, number> | null,
			isAcknowledged: r.isAcknowledged,
			createdAt: r.createdAt.toISOString(),
		}));

		const hasHighRisk = alerts.some((a) => a.severity === "high");

		return { alerts, hasHighRisk };
	}),

	acknowledge: protectedProcedure
		.input(
			z.object({
				alertId: z.string(),
				continueReason: z.string().optional(),
			})
		)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			const result = await db
				.update(riskAlerts)
				.set({
					isAcknowledged: true,
					continueReason: input.continueReason,
					acknowledgedAt: new Date(),
				})
				.where(
					and(
						eq(riskAlerts.id, input.alertId),
						eq(riskAlerts.userId, userId),
						eq(riskAlerts.isAcknowledged, false)
					)
				)
				.returning({ id: riskAlerts.id });

			if (result.length === 0) {
				throw new TRPCError({ code: "NOT_FOUND", message: "风险提醒不存在" });
			}

			return { success: true };
		}),

	dismissAll: protectedProcedure
		.input(z.object({ continueReason: z.string().optional() }))
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;

			await db
				.update(riskAlerts)
				.set({
					isAcknowledged: true,
					continueReason: input.continueReason,
					acknowledgedAt: new Date(),
				})
				.where(
					and(
						eq(riskAlerts.userId, userId),
						eq(riskAlerts.isAcknowledged, false),
						isNull(riskAlerts.acknowledgedAt)
					)
				);

			return { success: true };
		}),
});

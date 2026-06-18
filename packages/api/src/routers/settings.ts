import { db } from "@trade-loop/db";
import { userSettings } from "@trade-loop/db/schema/settings";
import { eq } from "drizzle-orm";
import z from "zod";
import { protectedProcedure, router } from "../index";
import { encryptApiKey } from "../lib/crypto";

const riskThresholdsSchema = z.object({
	consecutiveLossThreshold: z.number().int().positive(),
	consecutiveWinThreshold: z.number().int().positive(),
	dailyLossLimitPercent: z.number().positive(),
	positionSizeLimitPercent: z.number().positive(),
	highFreqTradeCount: z.number().int().positive(),
});

export const settingsRouter = router({
	getBinanceApiStatus: protectedProcedure.query(
		async ({
			ctx,
		}): Promise<{ isConfigured: boolean; maskedKey: string | null }> => {
			const row = await db
				.select({
					binanceApiKeyEncrypted: userSettings.binanceApiKeyEncrypted,
					binanceApiKeyMasked: userSettings.binanceApiKeyMasked,
				})
				.from(userSettings)
				.where(eq(userSettings.userId, ctx.session.user.id))
				.limit(1);
			const settings = row[0];
			if (!settings?.binanceApiKeyEncrypted) {
				return { isConfigured: false, maskedKey: null };
			}
			return {
				isConfigured: true,
				maskedKey: settings.binanceApiKeyMasked ?? null,
			};
		}
	),

	setBinanceApi: protectedProcedure
		.input(
			z.object({
				apiKey: z.string().min(1),
				apiSecret: z.string().min(1),
			})
		)
		.mutation(async ({ ctx, input }): Promise<{ success: boolean }> => {
			const encryptedKey = encryptApiKey(input.apiKey);
			const encryptedSecret = encryptApiKey(input.apiSecret);
			const maskedKey =
				input.apiKey.length >= 8
					? `${input.apiKey.slice(0, 4)}****${input.apiKey.slice(-4)}`
					: "****";
			await db
				.insert(userSettings)
				.values({
					userId: ctx.session.user.id,
					binanceApiKeyEncrypted: encryptedKey,
					binanceApiSecretEncrypted: encryptedSecret,
					binanceApiKeyMasked: maskedKey,
				})
				.onConflictDoUpdate({
					target: userSettings.userId,
					set: {
						binanceApiKeyEncrypted: encryptedKey,
						binanceApiSecretEncrypted: encryptedSecret,
						binanceApiKeyMasked: maskedKey,
						updatedAt: new Date(),
					},
				});
			return { success: true };
		}),

	clearBinanceApi: protectedProcedure.mutation(
		async ({ ctx }): Promise<{ success: boolean }> => {
			await db
				.insert(userSettings)
				.values({ userId: ctx.session.user.id })
				.onConflictDoUpdate({
					target: userSettings.userId,
					set: {
						binanceApiKeyEncrypted: null,
						binanceApiSecretEncrypted: null,
						binanceApiKeyMasked: null,
						updatedAt: new Date(),
					},
				});
			return { success: true };
		}
	),

	getRiskThresholds: protectedProcedure.query(
		async ({ ctx }): Promise<z.infer<typeof riskThresholdsSchema>> => {
			const row = await db
				.select({
					consecutiveLossThreshold: userSettings.consecutiveLossThreshold,
					consecutiveWinThreshold: userSettings.consecutiveWinThreshold,
					dailyLossLimitPercent: userSettings.dailyLossLimitPercent,
					positionSizeLimitPercent: userSettings.positionSizeLimitPercent,
					highFreqTradeCount: userSettings.highFreqTradeCount,
				})
				.from(userSettings)
				.where(eq(userSettings.userId, ctx.session.user.id))
				.limit(1);
			const settings = row[0];
			return {
				consecutiveLossThreshold: settings?.consecutiveLossThreshold ?? 3,
				consecutiveWinThreshold: settings?.consecutiveWinThreshold ?? 5,
				dailyLossLimitPercent: Number(
					settings?.dailyLossLimitPercent ?? "5.00"
				),
				positionSizeLimitPercent: Number(
					settings?.positionSizeLimitPercent ?? "20.00"
				),
				highFreqTradeCount: settings?.highFreqTradeCount ?? 10,
			};
		}
	),

	setRiskThresholds: protectedProcedure
		.input(riskThresholdsSchema.partial())
		.mutation(async ({ ctx, input }): Promise<{ success: boolean }> => {
			const setValues: Record<string, unknown> = { updatedAt: new Date() };
			if (input.consecutiveLossThreshold !== undefined) {
				setValues.consecutiveLossThreshold = input.consecutiveLossThreshold;
			}
			if (input.consecutiveWinThreshold !== undefined) {
				setValues.consecutiveWinThreshold = input.consecutiveWinThreshold;
			}
			if (input.dailyLossLimitPercent !== undefined) {
				setValues.dailyLossLimitPercent = String(input.dailyLossLimitPercent);
			}
			if (input.positionSizeLimitPercent !== undefined) {
				setValues.positionSizeLimitPercent = String(
					input.positionSizeLimitPercent
				);
			}
			if (input.highFreqTradeCount !== undefined) {
				setValues.highFreqTradeCount = input.highFreqTradeCount;
			}
			await db
				.insert(userSettings)
				.values({ userId: ctx.session.user.id })
				.onConflictDoUpdate({
					target: userSettings.userId,
					set: setValues,
				});
			return { success: true };
		}),
});

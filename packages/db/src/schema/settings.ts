import { relations } from "drizzle-orm";
import {
	integer,
	numeric,
	pgTable,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

export const userSettings = pgTable("user_settings", {
	id: uuid("id").primaryKey().defaultRandom(),
	userId: text("user_id")
		.notNull()
		.unique()
		.references(() => user.id, { onDelete: "cascade" }),
	binanceApiKeyEncrypted: text("binance_api_key_encrypted"),
	binanceApiSecretEncrypted: text("binance_api_secret_encrypted"),
	binanceApiKeyMasked: text("binance_api_key_masked"),
	consecutiveLossThreshold: integer("consecutive_loss_threshold")
		.notNull()
		.default(3),
	consecutiveWinThreshold: integer("consecutive_win_threshold")
		.notNull()
		.default(5),
	dailyLossLimitPercent: numeric("daily_loss_limit_percent", {
		precision: 5,
		scale: 2,
	})
		.notNull()
		.default("5.00"),
	positionSizeLimitPercent: numeric("position_size_limit_percent", {
		precision: 5,
		scale: 2,
	})
		.notNull()
		.default("20.00"),
	highFreqTradeCount: integer("high_freq_trade_count").notNull().default(10),
	lastSyncedSpotTradeId: text("last_synced_spot_trade_id"),
	lastSyncedFuturesTradeId: text("last_synced_futures_trade_id"),
	lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
	totalAssetsUsdt: numeric("total_assets_usdt", { precision: 20, scale: 8 }),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date()),
});

export const userSettingsRelations = relations(userSettings, ({ one }) => ({
	user: one(user, {
		fields: [userSettings.userId],
		references: [user.id],
	}),
}));

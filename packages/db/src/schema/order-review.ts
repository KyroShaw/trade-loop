import { relations } from "drizzle-orm";
import {
	bigint,
	jsonb,
	numeric,
	pgTable,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

export const orders = pgTable("orders", {
	id: text("id").primaryKey(),
	userId: text("user_id")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
	symbol: text("symbol").notNull(),
	side: text("side", { enum: ["buy", "sell"] }).notNull(),
	type: text("type").notNull(),
	entryPrice: numeric("entry_price", { precision: 20, scale: 8 }).notNull(),
	exitPrice: numeric("exit_price", { precision: 20, scale: 8 }),
	quantity: numeric("quantity", { precision: 20, scale: 8 }).notNull(),
	pnl: numeric("pnl", { precision: 20, scale: 8 }),
	entryAt: timestamp("entry_at", { withTimezone: true }).notNull(),
	exitAt: timestamp("exit_at", { withTimezone: true }),
	holdingDurationMs: bigint("holding_duration_ms", { mode: "number" }),
	marketType: text("market_type", { enum: ["spot", "futures"] }).notNull(),
	entryReason: text("entry_reason"),
	exitReason: text("exit_reason"),
	rawData: jsonb("raw_data").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const orderReviews = pgTable("order_reviews", {
	id: uuid("id").primaryKey().defaultRandom(),
	orderId: text("order_id")
		.notNull()
		.unique()
		.references(() => orders.id, { onDelete: "cascade" }),
	overallScore: numeric("overall_score", { precision: 4, scale: 1 }).notNull(),
	dimensionScores: jsonb("dimension_scores").notNull(),
	suggestions: jsonb("suggestions").notNull(),
	aiModel: text("ai_model").notNull(),
	generatedAt: timestamp("generated_at", { withTimezone: true }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const ordersRelations = relations(orders, ({ one }) => ({
	review: one(orderReviews, {
		fields: [orders.id],
		references: [orderReviews.orderId],
	}),
}));

export const orderReviewsRelations = relations(orderReviews, ({ one }) => ({
	order: one(orders, {
		fields: [orderReviews.orderId],
		references: [orders.id],
	}),
}));

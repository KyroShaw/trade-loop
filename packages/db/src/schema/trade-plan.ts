import { relations } from "drizzle-orm";
import {
	boolean,
	numeric,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

export const tradePlans = pgTable("trade_plans", {
	id: uuid("id").primaryKey().defaultRandom(),
	userId: text("user_id")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
	symbol: text("symbol").notNull(),
	direction: text("direction", { enum: ["long", "short", "dca"] }).notNull(),
	entryReason: text("entry_reason").notNull(),
	entryPrice: numeric("entry_price", { precision: 20, scale: 8 }),
	takeProfitPrice: numeric("take_profit_price", { precision: 20, scale: 8 }),
	stopLossPrice: numeric("stop_loss_price", { precision: 20, scale: 8 }),
	positionAmount: numeric("position_amount", { precision: 20, scale: 8 }),
	hasStopLoss: boolean("has_stop_loss").notNull().default(false),
	notes: text("notes"),
	status: text("status", { enum: ["active", "completed", "cancelled"] })
		.notNull()
		.default("active"),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date()),
});

export const tradePlanOrders = pgTable(
	"trade_plan_orders",
	{
		planId: uuid("plan_id")
			.notNull()
			.references(() => tradePlans.id, { onDelete: "cascade" }),
		orderId: text("order_id").notNull(),
		linkedAt: timestamp("linked_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [primaryKey({ columns: [t.planId, t.orderId] })]
);

export const tradePlansRelations = relations(tradePlans, ({ many }) => ({
	planOrders: many(tradePlanOrders),
}));

export const tradePlanOrdersRelations = relations(
	tradePlanOrders,
	({ one }) => ({
		plan: one(tradePlans, {
			fields: [tradePlanOrders.planId],
			references: [tradePlans.id],
		}),
	})
);

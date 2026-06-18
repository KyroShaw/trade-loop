import {
	boolean,
	index,
	jsonb,
	pgTable,
	text,
	timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

export const riskAlerts = pgTable(
	"risk_alerts",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		type: text("type").notNull(),
		severity: text("severity").notNull(),
		message: text("message").notNull(),
		suggestion: text("suggestion").notNull(),
		metadata: jsonb("metadata"),
		isAcknowledged: boolean("is_acknowledged").notNull().default(false),
		continueReason: text("continue_reason"),
		acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		index("risk_alerts_user_ack_idx").on(
			t.userId,
			t.isAcknowledged,
			t.createdAt
		),
	]
);

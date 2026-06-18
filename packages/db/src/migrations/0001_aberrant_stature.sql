CREATE TABLE "trade_plan_orders" (
	"plan_id" uuid NOT NULL,
	"order_id" text NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trade_plan_orders_plan_id_order_id_pk" PRIMARY KEY("plan_id","order_id")
);
--> statement-breakpoint
CREATE TABLE "trade_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"symbol" text NOT NULL,
	"direction" text NOT NULL,
	"entry_reason" text NOT NULL,
	"entry_price" numeric(20, 8),
	"take_profit_price" numeric(20, 8),
	"stop_loss_price" numeric(20, 8),
	"position_amount" numeric(20, 8),
	"has_stop_loss" boolean DEFAULT false NOT NULL,
	"notes" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trade_plan_orders" ADD CONSTRAINT "trade_plan_orders_plan_id_trade_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."trade_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trade_plans" ADD CONSTRAINT "trade_plans_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
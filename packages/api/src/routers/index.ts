import { protectedProcedure, publicProcedure, router } from "../index";
import { alphaRouter } from "./alpha";
import { equityRouter } from "./equity";
import { marketRouter } from "./market";
import { orderRouter } from "./order";
import { riskAlertRouter } from "./risk-alert";
import { settingsRouter } from "./settings";
import { todoRouter } from "./todo";
import { tradePlanRouter } from "./trade-plan";

export const appRouter = router({
	alpha: alphaRouter,
	equity: equityRouter,
	healthCheck: publicProcedure.query(() => "OK"),
	market: marketRouter,
	order: orderRouter,
	privateData: protectedProcedure.query(({ ctx }) => ({
		message: "This is private",
		user: ctx.session.user,
	})),
	riskAlert: riskAlertRouter,
	settings: settingsRouter,
	todo: todoRouter,
	tradePlan: tradePlanRouter,
});
export type AppRouter = typeof appRouter;

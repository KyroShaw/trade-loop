import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { AiSummaryPanel } from "@/features/equity/ai-summary-panel";
import { EquityCurveChart } from "@/features/equity/equity-curve-chart";
import { PeriodSelector } from "@/features/equity/period-selector";
import { StatGrid } from "@/features/equity/stat-grid";
import { trpc } from "@/utils/trpc";

const STALE_TIME = 5 * 60 * 1000;

const PERIOD_VALUES = ["7d", "30d", "90d", "all"] as const;
type PeriodValue = (typeof PERIOD_VALUES)[number];

const searchSchema = z.object({
	period: z.enum(PERIOD_VALUES).optional().default("30d"),
});

export const Route = createFileRoute("/_auth/equity")({
	validateSearch: searchSchema,
	component: EquityPage,
});

function EquityPage() {
	const navigate = useNavigate();
	const { period } = Route.useSearch();

	const { data, isLoading, isError } = useQuery({
		...trpc.equity.getCurveData.queryOptions({ period }),
		staleTime: STALE_TIME,
	});

	const { data: thresholds } = useQuery({
		...trpc.settings.getRiskThresholds.queryOptions(),
		staleTime: STALE_TIME,
	});

	function handlePeriodChange(next: PeriodValue) {
		navigate({ to: "/equity", search: { period: next } });
	}

	const hasOrders =
		!(isLoading || isError) && (data?.dataPoints.length ?? 0) > 0;
	const noOrders =
		!(isLoading || isError) && (data?.dataPoints.length ?? 0) === 0;

	return (
		<div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
			<div className="flex items-center justify-between">
				<h1 className="font-bold text-2xl">资金曲线</h1>
				<PeriodSelector onChange={handlePeriodChange} value={period} />
			</div>

			{noOrders && (
				<div className="rounded-xl border p-8 text-center">
					<p className="mb-2 text-muted-foreground">该时间段内暂无交易数据</p>
					<p className="mb-4 text-muted-foreground text-sm">
						请先同步 Binance 订单，再查看资金曲线
					</p>
					<Link className="text-primary text-sm underline" to="/orders">
						前往订单页同步
					</Link>
				</div>
			)}

			{isError && (
				<p className="rounded-xl border p-6 text-center text-muted-foreground">
					加载失败，请稍后重试
				</p>
			)}

			<EquityCurveChart
				consecutiveStreaks={data?.consecutiveStreaks ?? []}
				dataPoints={data?.dataPoints ?? []}
				isLoading={isLoading}
			/>

			{(isLoading || hasOrders) && (
				<StatGrid
					isLoading={isLoading}
					stats={data?.stats}
					thresholds={thresholds ?? { consecutiveLossThreshold: 3 }}
				/>
			)}

			{hasOrders && (
				<section aria-labelledby="ai-summary-heading">
					<h2 className="mb-3 font-semibold text-lg" id="ai-summary-heading">
						AI 总结
					</h2>
					<AiSummaryPanel period={period} />
				</section>
			)}
		</div>
	);
}

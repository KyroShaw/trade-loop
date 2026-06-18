import { Link } from "@tanstack/react-router";
import type { TradePlan } from "@trade-loop/api/routers/trade-plan";
import { PlanStatusBadge } from "./plan-status-badge";

const DIRECTION_LABELS: Record<TradePlan["direction"], string> = {
	dca: "定投",
	long: "做多",
	short: "做空",
};

function formatPrice(value: number | null): string {
	if (value === null) {
		return "—";
	}
	return `$${value.toLocaleString()}`;
}

function formatDate(iso: string): string {
	return new Date(iso).toLocaleDateString("zh-CN", {
		month: "2-digit",
		day: "2-digit",
		year: "numeric",
	});
}

interface TradePlanCardProps {
	plan: TradePlan;
}

export function TradePlanCard({ plan }: TradePlanCardProps) {
	return (
		<Link
			className="block rounded-xl border bg-card p-4 transition-colors hover:bg-muted/50"
			params={{ id: plan.id }}
			to="/trade-plans/$id"
		>
			<div className="mb-2 flex items-center justify-between">
				<span className="font-semibold">
					{plan.symbol} · {DIRECTION_LABELS[plan.direction]}
				</span>
				<PlanStatusBadge status={plan.status} />
			</div>

			<p className="mb-3 line-clamp-2 text-muted-foreground text-sm">
				{plan.entryReason}
			</p>

			{!plan.hasStopLoss && (
				<p className="mb-2 font-medium text-orange-600 text-xs">⚠ 无止损</p>
			)}

			<div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
				<span className="text-muted-foreground">
					入场: {formatPrice(plan.entryPrice)}
				</span>
				<span className="text-muted-foreground">
					止盈: {formatPrice(plan.takeProfitPrice)}
				</span>
				{plan.hasStopLoss && (
					<span className="text-muted-foreground">
						止损: {formatPrice(plan.stopLossPrice)}
					</span>
				)}
				{plan.positionAmount !== null && (
					<span className="text-muted-foreground">
						仓位: {formatPrice(plan.positionAmount)}
					</span>
				)}
				<span className="col-span-2 text-muted-foreground text-xs">
					创建: {formatDate(plan.createdAt)}
				</span>
			</div>
		</Link>
	);
}

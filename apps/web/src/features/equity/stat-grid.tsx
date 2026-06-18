import type { EquityStats } from "@trade-loop/api/routers/equity";
import { Skeleton } from "@trade-loop/ui/components/skeleton";
import { StatCard } from "./stat-card";

interface UserRiskThresholds {
	consecutiveLossThreshold: number;
}

interface StatGridProps {
	isLoading: boolean;
	stats: EquityStats | undefined;
	thresholds: UserRiskThresholds;
}

function fmt(n: number | undefined, decimals = 2): string | null {
	if (n === undefined) {
		return null;
	}
	return n.toFixed(decimals);
}

function signedColorClass(n: number | undefined): string {
	if (n === undefined) {
		return "";
	}
	if (n >= 0) {
		return "text-green-600";
	}
	return "text-red-600";
}

function formatSigned(n: number | undefined, suffix = ""): string | null {
	if (n === undefined) {
		return null;
	}
	const sign = n >= 0 ? "+" : "";
	return `${sign}${fmt(n)}${suffix}`;
}

function formatProfitFactor(pf: number | undefined): string | null {
	if (pf === undefined) {
		return null;
	}
	if (pf >= 9999) {
		return "∞";
	}
	return fmt(pf);
}

function LoadingGrid() {
	return (
		<div className="grid grid-cols-3 gap-4">
			{[1, 2, 3, 4, 5, 6].map((i) => (
				<Skeleton className="h-20 rounded-xl" key={i} />
			))}
		</div>
	);
}

export function StatGrid({ isLoading, stats, thresholds }: StatGridProps) {
	if (isLoading) {
		return <LoadingGrid />;
	}

	const winRateWarning = stats?.winRate !== undefined && stats.winRate < 40;
	const lossStreakWarning =
		stats?.currentConsecutiveLoss !== undefined &&
		stats.currentConsecutiveLoss >= thresholds.consecutiveLossThreshold;

	return (
		<div className="grid grid-cols-3 gap-4">
			<StatCard
				colorClass={signedColorClass(stats?.totalPnl)}
				label="总收益 (USDT)"
				value={formatSigned(stats?.totalPnl)}
			/>
			<StatCard
				colorClass={signedColorClass(stats?.totalPnlPercent)}
				label="收益率"
				value={formatSigned(stats?.totalPnlPercent, "%")}
			/>
			<StatCard
				colorClass="text-red-600"
				label="最大回撤"
				value={
					stats?.maxDrawdownPercent === undefined
						? null
						: `${fmt(stats.maxDrawdownPercent)}%`
				}
			/>
			<StatCard
				hasWarning={winRateWarning}
				label="胜率"
				value={
					stats?.winRate === undefined ? null : `${fmt(stats.winRate, 1)}%`
				}
			/>
			<StatCard
				label="盈亏比"
				value={formatProfitFactor(stats?.profitFactor)}
			/>
			<StatCard
				hasWarning={lossStreakWarning}
				label="连续亏损次数"
				value={stats?.currentConsecutiveLoss ?? null}
			/>
		</div>
	);
}

import { calculateRisk } from "./risk-calculator";

const MAX_LOSS_PERCENT_THRESHOLD = 20;

interface RiskCalculatorDisplayProps {
	entryPrice: number | null;
	positionAmount: number | null;
	stopLossPrice: number | null;
	totalAssetsUsdt?: number;
}

export function RiskCalculatorDisplay({
	entryPrice,
	positionAmount,
	stopLossPrice,
	totalAssetsUsdt,
}: RiskCalculatorDisplayProps) {
	if (
		entryPrice === null ||
		stopLossPrice === null ||
		positionAmount === null
	) {
		return null;
	}

	const { maxLossAmount, maxLossPercent } = calculateRisk(
		entryPrice,
		stopLossPrice,
		positionAmount,
		totalAssetsUsdt
	);

	const isHighRisk =
		maxLossPercent !== null && maxLossPercent > MAX_LOSS_PERCENT_THRESHOLD;

	return (
		<div
			className={`rounded-lg border p-4 text-sm transition-all ${
				isHighRisk ? "border-orange-400 bg-orange-50" : "border bg-muted/50"
			}`}
		>
			<p className="mb-1 font-medium">风险计算</p>
			<p>最大亏损: ${maxLossAmount.toFixed(2)}</p>
			{maxLossPercent !== null && <p>占账户: {maxLossPercent.toFixed(1)}%</p>}
			{isHighRisk && (
				<p className="mt-1 text-orange-700">
					超过仓位上限 {MAX_LOSS_PERCENT_THRESHOLD}%
				</p>
			)}
		</div>
	);
}

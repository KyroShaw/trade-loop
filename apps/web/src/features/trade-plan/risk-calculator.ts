export interface RiskResult {
	maxLossAmount: number;
	maxLossPercent: number | null;
}

export function calculateRisk(
	entryPrice: number,
	stopLossPrice: number,
	positionAmount: number,
	totalAssetsUsdt?: number
): RiskResult {
	if (entryPrice === stopLossPrice) {
		return { maxLossAmount: 0, maxLossPercent: totalAssetsUsdt ? 0 : null };
	}
	const maxLossAmount =
		(Math.abs(entryPrice - stopLossPrice) / entryPrice) * positionAmount;
	const maxLossPercent = totalAssetsUsdt
		? (maxLossAmount / totalAssetsUsdt) * 100
		: null;
	return { maxLossAmount, maxLossPercent };
}

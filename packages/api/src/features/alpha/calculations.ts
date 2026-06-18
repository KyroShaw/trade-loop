import type { OHLCV } from "../../lib/market-data";

export function calcAthDrawdown(
	currentPrice: number,
	ohlcvHistory: OHLCV[]
): number {
	if (ohlcvHistory.length === 0) {
		return 0;
	}
	const ath = Math.max(...ohlcvHistory.map((k) => k.high));
	if (ath <= 0) {
		return 0;
	}
	return ((ath - currentPrice) / ath) * 100;
}

export function calcConsolidationDays(
	currentPrice: number,
	ohlcvHistory: OHLCV[]
): number {
	if (ohlcvHistory.length === 0) {
		return 0;
	}
	const lower = currentPrice * 0.85;
	const upper = currentPrice * 1.15;
	let days = 0;
	for (let i = ohlcvHistory.length - 1; i >= 0; i--) {
		const candle = ohlcvHistory[i];
		if (!candle) {
			break;
		}
		if (candle.close >= lower && candle.close <= upper) {
			days++;
		} else {
			break;
		}
	}
	return days;
}

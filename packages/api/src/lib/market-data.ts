import { env } from "@trade-loop/env/server";

export interface Category {
	id: string;
	marketCapChange24h: number | null;
	name: string;
}

export interface Token {
	change24h: number;
	id: string;
	name: string;
	price: number;
	symbol: string;
}

export interface OHLCV {
	close: number;
	high: number;
	low: number;
	open: number;
	timestamp: number;
	volume: number;
}

const BASE_URL = "https://api.coingecko.com/api/v3";

function buildHeaders(): Record<string, string> {
	const headers: Record<string, string> = { Accept: "application/json" };
	if (env.COINGECKO_API_KEY) {
		headers["x-cg-demo-api-key"] = env.COINGECKO_API_KEY;
	}
	return headers;
}

export async function getHotCategories(): Promise<Category[]> {
	try {
		const response = await fetch(
			`${BASE_URL}/coins/categories?order=market_cap_desc`,
			{
				headers: buildHeaders(),
				signal: AbortSignal.timeout(8000),
			}
		);
		if (!response.ok) {
			return [];
		}
		const data = (await response.json()) as Array<{
			id: string;
			name: string;
			market_cap_change_24h: number | null;
		}>;
		return data.slice(0, 20).map((c) => ({
			id: c.id,
			name: c.name,
			marketCapChange24h: c.market_cap_change_24h ?? null,
		}));
	} catch {
		return [];
	}
}

export async function getTokensByCategory(
	categoryId: string
): Promise<Token[]> {
	try {
		const url = `${BASE_URL}/coins/markets?vs_currency=usd&category=${encodeURIComponent(categoryId)}&order=market_cap_desc&per_page=10&page=1&sparkline=false`;
		const response = await fetch(url, {
			headers: buildHeaders(),
			signal: AbortSignal.timeout(8000),
		});
		if (!response.ok) {
			return [];
		}
		const data = (await response.json()) as Array<{
			id: string;
			symbol: string;
			name: string;
			current_price: number;
			price_change_percentage_24h: number | null;
		}>;
		return data.map((t) => ({
			id: t.id,
			symbol: t.symbol.toUpperCase(),
			name: t.name,
			price: t.current_price ?? 0,
			change24h: t.price_change_percentage_24h ?? 0,
		}));
	} catch {
		return [];
	}
}

export async function getTokenPrice(symbol: string): Promise<number | null> {
	try {
		const id = symbol.toLowerCase();
		const url = `${BASE_URL}/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=usd`;
		const response = await fetch(url, {
			headers: buildHeaders(),
			signal: AbortSignal.timeout(5000),
		});
		if (!response.ok) {
			return null;
		}
		const data = (await response.json()) as Record<string, { usd?: number }>;
		return data[id]?.usd ?? null;
	} catch {
		return null;
	}
}

export async function getTokenOHLCV(
	symbol: string,
	days: number
): Promise<OHLCV[]> {
	try {
		const id = symbol.toLowerCase();
		const url = `${BASE_URL}/coins/${encodeURIComponent(id)}/ohlcv?vs_currency=usd&days=${days}`;
		const response = await fetch(url, {
			headers: buildHeaders(),
			signal: AbortSignal.timeout(8000),
		});
		if (!response.ok) {
			return [];
		}
		const data = (await response.json()) as [
			number,
			number,
			number,
			number,
			number,
			number,
		][];
		return data.map((row) => ({
			timestamp: row[0] ?? 0,
			open: row[1] ?? 0,
			high: row[2] ?? 0,
			low: row[3] ?? 0,
			close: row[4] ?? 0,
			volume: row[5] ?? 0,
		}));
	} catch {
		return [];
	}
}

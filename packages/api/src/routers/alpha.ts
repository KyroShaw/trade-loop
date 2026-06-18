import alphaProjectsData from "../data/alpha-projects.json";
import type { AiStatus } from "../features/alpha/ai-status";
import { generateAiStatus } from "../features/alpha/ai-status";
import {
	calcAthDrawdown,
	calcConsolidationDays,
} from "../features/alpha/calculations";
import { protectedProcedure, router } from "../index";
import { cache } from "../lib/cache";
import { getTokenOHLCV, getTokenPrice } from "../lib/market-data";

export interface AlphaProject {
	aiStatus: AiStatus | null;
	aiStatusReason: string | null;
	allTimeHigh: number | null;
	athDrawdownPercent: number | null;
	change7d: number | null;
	change24h: number | null;
	consolidationDays: number | null;
	currentPrice: number | null;
	name: string;
	symbol: string;
	volume24h: number | null;
}

const RAW_PROJECTS = alphaProjectsData as Array<{
	symbol: string;
	name: string;
}>;
const DISCLAIMER =
	"本内容仅作为辅助参考，不构成投资建议。加密资产市场波动剧烈，投资有风险，请独立判断。";
const TTL_15_MIN = 15 * 60 * 1000;
const TTL_1_HOUR = 60 * 60 * 1000;

const STATUS_SORT_ORDER: Record<string, number> = {
	"bottom-consolidation": 0,
	"early-launch": 1,
	pumped: 2,
	"high-risk": 3,
};

async function fetchProjectMarketData(symbol: string) {
	const cacheKey = `alpha:klines:${symbol}`;
	const cachedOhlcv =
		cache.get<
			ReturnType<typeof getTokenOHLCV> extends Promise<infer T> ? T : never
		>(cacheKey);

	const id = symbol.toLowerCase();

	const [price, ohlcv] = await Promise.allSettled([
		getTokenPrice(id),
		cachedOhlcv
			? Promise.resolve(cachedOhlcv)
			: getTokenOHLCV(id, 90).then((data) => {
					cache.set(cacheKey, data, TTL_1_HOUR);
					return data;
				}),
	]);

	const currentPrice = price.status === "fulfilled" ? price.value : null;
	const ohlcvData = ohlcv.status === "fulfilled" ? ohlcv.value : [];

	return { currentPrice, ohlcvData };
}

export const alphaRouter = router({
	getProjects: protectedProcedure.query(async () => {
		const cachedList = cache.get<AlphaProject[]>("alpha:projectList");

		let projects: AlphaProject[];

		if (cachedList) {
			projects = cachedList;
		} else {
			const projectResults = await Promise.allSettled(
				RAW_PROJECTS.map(async (raw) => {
					const { currentPrice, ohlcvData } = await fetchProjectMarketData(
						raw.symbol
					);

					const athDrawdownPercent =
						currentPrice !== null && ohlcvData.length > 0
							? calcAthDrawdown(currentPrice, ohlcvData)
							: null;

					const consolidationDays =
						currentPrice !== null && ohlcvData.length > 0
							? calcConsolidationDays(currentPrice, ohlcvData)
							: null;

					const allTimeHigh =
						ohlcvData.length > 0
							? Math.max(...ohlcvData.map((k) => k.high))
							: null;

					return {
						symbol: raw.symbol,
						name: raw.name,
						currentPrice,
						change24h: null,
						change7d: null,
						volume24h: null,
						allTimeHigh,
						athDrawdownPercent,
						consolidationDays,
						aiStatus: null,
						aiStatusReason: null,
					} satisfies AlphaProject;
				})
			);

			projects = projectResults
				.filter((r) => r.status === "fulfilled")
				.map((r) => (r as PromiseFulfilledResult<AlphaProject>).value);

			cache.set("alpha:projectList", projects, TTL_15_MIN);
		}

		const aiData = await generateAiStatus(
			projects
				.filter((p) => p.currentPrice !== null)
				.map((p) => ({
					symbol: p.symbol,
					currentPrice: p.currentPrice ?? 0,
					change24h: p.change24h ?? 0,
					consolidationDays: p.consolidationDays ?? 0,
					athDrawdownPercent: p.athDrawdownPercent ?? 0,
					volume24h: p.volume24h ?? 0,
				}))
		);

		const aiMap = new Map(aiData.map((r) => [r.symbol, r]));

		const enriched: AlphaProject[] = projects.map((p) => {
			const ai = aiMap.get(p.symbol);
			return {
				...p,
				aiStatus: ai?.status ?? null,
				aiStatusReason: ai?.reason ?? null,
			};
		});

		enriched.sort((a, b) => {
			const aOrder =
				a.aiStatus === null ? 99 : (STATUS_SORT_ORDER[a.aiStatus] ?? 99);
			const bOrder =
				b.aiStatus === null ? 99 : (STATUS_SORT_ORDER[b.aiStatus] ?? 99);
			return aOrder - bOrder;
		});

		return {
			cachedAt: new Date().toISOString(),
			disclaimer: DISCLAIMER,
			projects: enriched,
		};
	}),
});

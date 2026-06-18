import { TRPCError } from "@trpc/server";
import macroEventsData from "../data/macro-events.json";
import { protectedProcedure, router } from "../index";
import { callAi } from "../lib/ai-client";
import { cache } from "../lib/cache";
import { getHotCategories, getTokensByCategory } from "../lib/market-data";

const JSON_ARRAY_RE = /\[[\s\S]*\]/;

type Trend = "rising" | "falling" | "stable";
type Sentiment = "bullish" | "bearish" | "neutral" | "uncertain";
type EventCategory = "macro" | "regulation" | "etf" | "liquidity" | "other";

interface TopToken {
	change24h: number;
	name: string;
	price: number;
	symbol: string;
}

interface Sector {
	id: string;
	name: string;
	narrative: string;
	topTokens: TopToken[];
	trend: Trend;
}

interface MacroEvent {
	aiReasoning: string | null;
	aiSentiment: Sentiment | null;
	category: EventCategory;
	id: string;
	occurredAt: string;
	summary: string;
	title: string;
}

interface AiEventResult {
	id: string;
	reasoning: string;
	sentiment: Sentiment;
}

const MACRO_EVENTS = macroEventsData as Array<{
	id: string;
	title: string;
	summary: string;
	occurredAt: string;
	category: string;
}>;

const DISCLAIMER =
	"本内容仅作为辅助参考，不构成投资建议。加密资产市场波动剧烈，投资有风险，请独立判断。";

const TTL_15_MIN = 15 * 60 * 1000;
const TTL_1_HOUR = 60 * 60 * 1000;

function deriveTrend(change: number): Trend {
	if (change > 2) {
		return "rising";
	}
	if (change < -2) {
		return "falling";
	}
	return "stable";
}

async function fetchHotSectors(): Promise<Sector[]> {
	const categories = await getHotCategories();
	const sectors: Sector[] = [];

	for (const category of categories.slice(0, 8)) {
		const tokens = await getTokensByCategory(category.id);
		if (tokens.length === 0) {
			continue;
		}

		const avgChange =
			tokens.reduce((sum, t) => sum + t.change24h, 0) / tokens.length;

		sectors.push({
			id: category.id,
			name: category.name,
			narrative: category.name,
			trend: deriveTrend(avgChange),
			topTokens: tokens.slice(0, 10).map((t) => ({
				symbol: t.symbol,
				name: t.name,
				price: t.price,
				change24h: t.change24h,
			})),
		});

		if (sectors.length >= 6) {
			break;
		}
	}

	return sectors;
}

export const marketRouter = router({
	getHotSectors: protectedProcedure.query(async () => {
		const cached = cache.get<{ sectors: Sector[]; cachedAt: string }>(
			"market:hotSectors"
		);
		if (cached) {
			return cached;
		}

		const sectors = await fetchHotSectors();

		if (sectors.length === 0) {
			throw new TRPCError({
				code: "INTERNAL_SERVER_ERROR",
				message: "市场数据暂时不可用，请稍后重试",
			});
		}

		const result = {
			sectors,
			cachedAt: new Date().toISOString(),
		};
		cache.set("market:hotSectors", result, TTL_15_MIN);
		return result;
	}),

	getMacroEvents: protectedProcedure.query(async () => {
		const cachedAi = cache.get<AiEventResult[]>(
			"market:macroAiInterpretations"
		);

		let aiResults: AiEventResult[] = [];

		if (cachedAi) {
			aiResults = cachedAi;
		} else {
			const prompt = `以下是近期影响加密市场的宏观事件，请为每个事件给出简短的市场影响判断和1-3句理由。
请严格返回 JSON 数组，格式如下：
[{"id":"evt-001","sentiment":"bullish","reasoning":"理由..."},...]
sentiment 只能是 bullish / bearish / neutral / uncertain 之一。

事件列表：
${JSON.stringify(
	MACRO_EVENTS.map((e) => ({
		id: e.id,
		title: e.title,
		summary: e.summary,
	})),
	null,
	2
)}`;

			try {
				const raw = await callAi(prompt, { maxTokens: 1000 });
				const jsonMatch = raw.match(JSON_ARRAY_RE);
				if (jsonMatch) {
					aiResults = JSON.parse(jsonMatch[0]) as AiEventResult[];
				}
			} catch {
				// AI 失败时 aiResults 保持为空数组，事件仍正常返回
			}

			if (aiResults.length > 0) {
				cache.set("market:macroAiInterpretations", aiResults, TTL_1_HOUR);
			}
		}

		const aiMap = new Map<string, AiEventResult>(
			aiResults.map((r) => [r.id, r])
		);

		const events: MacroEvent[] = MACRO_EVENTS.map((e) => {
			const ai = aiMap.get(e.id);
			return {
				id: e.id,
				title: e.title,
				summary: e.summary,
				occurredAt: e.occurredAt,
				category: (e.category as EventCategory) ?? "other",
				aiSentiment: ai?.sentiment ?? null,
				aiReasoning: ai?.reasoning ?? null,
			};
		});

		return { events, disclaimer: DISCLAIMER };
	}),

	getOverview: protectedProcedure.query(async () => {
		const cached = cache.get<{ sectors: Sector[]; cachedAt: string }>(
			"market:hotSectors"
		);

		let sectors: Sector[] = [];
		if (cached) {
			sectors = cached.sectors;
		} else {
			sectors = await fetchHotSectors();
			if (sectors.length > 0) {
				cache.set(
					"market:hotSectors",
					{ sectors, cachedAt: new Date().toISOString() },
					TTL_15_MIN
				);
			}
		}

		const topSectors = sectors.slice(0, 3).map((s) => ({
			name: s.name,
			trend: s.trend,
		}));

		let aiOneLiner = "市场数据加载中...";
		if (topSectors.length > 0) {
			const prompt = `以下是当前加密市场热门板块：${topSectors
				.map((s) => `${s.name}(${s.trend})`)
				.join(
					"、"
				)}。请用一句话（20字以内）总结当前市场整体情绪。只返回那句话，不要其他内容。`;
			try {
				const result = await callAi(prompt, { maxTokens: 60 });
				if (result.trim().length > 0) {
					aiOneLiner = result.trim();
				}
			} catch {
				// 降级到默认文本
			}
		}

		return { topSectors, aiOneLiner };
	}),
});

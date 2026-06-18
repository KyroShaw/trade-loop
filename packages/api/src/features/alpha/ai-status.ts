import { callAi } from "../../lib/ai-client";
import { cache } from "../../lib/cache";

export type AiStatus =
	| "bottom-consolidation"
	| "early-launch"
	| "pumped"
	| "high-risk";

export interface AiStatusResult {
	reason: string;
	status: AiStatus;
	symbol: string;
}

interface AlphaProjectData {
	athDrawdownPercent: number;
	change24h: number;
	consolidationDays: number;
	currentPrice: number;
	symbol: string;
	volume24h: number;
}

const TTL_1_HOUR = 60 * 60 * 1000;
const JSON_ARRAY_RE = /\[[\s\S]*\]/;

export async function generateAiStatus(
	projects: AlphaProjectData[]
): Promise<AiStatusResult[]> {
	const cached = cache.get<AiStatusResult[]>("alpha:aiStatus");
	if (cached) {
		return cached;
	}

	if (projects.length === 0) {
		return [];
	}

	const prompt = `你是一名加密货币分析师，专门分析 Binance Alpha 项目的价格状态。
以下是 ${projects.length} 个 Binance Alpha 项目的数据，请为每个项目判断当前状态。

状态定义：
- bottom-consolidation: 距历史高点回撤 >50%，横盘时间 >30 天，无明显放量
- early-launch: 近期成交量开始放大，价格开始脱离底部区间
- pumped: 价格已大幅拉升，距历史高点 <20%
- high-risk: 近期大幅下跌或成交量萎缩严重

项目数据：
${JSON.stringify(projects, null, 2)}

请严格返回 JSON 数组，格式如下：
[{"symbol":"TOKEN","status":"bottom-consolidation","reason":"1-2句判断依据"},...]
只能使用上述4种状态之一。`;

	try {
		const raw = await callAi(prompt, { maxTokens: 2000 });
		const jsonMatch = raw.match(JSON_ARRAY_RE);
		if (!jsonMatch) {
			return [];
		}
		const results = JSON.parse(jsonMatch[0]) as AiStatusResult[];
		cache.set("alpha:aiStatus", results, TTL_1_HOUR);
		return results;
	} catch {
		return [];
	}
}

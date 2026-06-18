import { env } from "@trade-loop/env/server";

interface CallAiOptions {
	maxTokens?: number;
}

export async function callAi(
	prompt: string,
	options?: CallAiOptions
): Promise<string> {
	const apiKey = env.ANTHROPIC_API_KEY;
	if (!apiKey) {
		throw new Error("ANTHROPIC_API_KEY is not configured");
	}

	const response = await fetch("https://api.anthropic.com/v1/messages", {
		method: "POST",
		headers: {
			"x-api-key": apiKey,
			"anthropic-version": "2023-06-01",
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			model: "claude-haiku-4-5-20251001",
			max_tokens: options?.maxTokens ?? 500,
			messages: [{ role: "user", content: prompt }],
			system: "你是一名加密货币市场分析师。",
		}),
		signal: AbortSignal.timeout(30_000),
	});

	if (!response.ok) {
		const text = await response.text();
		throw new Error(`AI API error ${response.status}: ${text}`);
	}

	const data = (await response.json()) as {
		content: Array<{ type: string; text: string }>;
	};
	const textBlock = data.content.find((c) => c.type === "text");
	return textBlock?.text ?? "";
}

import { useState } from "react";

import { SentimentLabel } from "./sentiment-label";

type Sentiment = "bullish" | "bearish" | "neutral" | "uncertain" | null;
type EventCategory = "macro" | "regulation" | "etf" | "liquidity" | "other";

export interface MacroEventData {
	aiReasoning: string | null;
	aiSentiment: Sentiment;
	category: EventCategory;
	id: string;
	occurredAt: string;
	summary: string;
	title: string;
}

interface MacroEventCardProps {
	event: MacroEventData;
}

const CATEGORY_LABELS: Record<EventCategory, string> = {
	macro: "宏观",
	regulation: "监管",
	etf: "ETF",
	liquidity: "流动性",
	other: "其他",
};

export function MacroEventCard({ event }: MacroEventCardProps) {
	const [expanded, setExpanded] = useState(false);

	return (
		<div className="rounded-xl border bg-card p-4">
			<div className="mb-2 flex flex-wrap items-start justify-between gap-2">
				<div className="flex items-center gap-2">
					<span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground text-xs">
						{CATEGORY_LABELS[event.category]}
					</span>
					<time
						className="text-muted-foreground text-xs"
						dateTime={event.occurredAt}
					>
						{event.occurredAt}
					</time>
				</div>
				<SentimentLabel sentiment={event.aiSentiment} />
			</div>

			<h3 className="mb-1.5 font-semibold text-sm leading-snug">
				{event.title}
			</h3>

			<p
				className={`text-muted-foreground text-sm leading-relaxed ${expanded ? "" : "line-clamp-2"}`}
			>
				{event.summary}
			</p>

			<button
				aria-controls={`ai-reasoning-${event.id}`}
				aria-expanded={expanded}
				className="mt-2 text-muted-foreground text-xs transition-colors hover:text-foreground"
				onClick={() => setExpanded((prev) => !prev)}
				type="button"
			>
				{expanded ? "收起 AI 解读 ↑" : "查看 AI 解读 ↓"}
			</button>

			{expanded && (
				<div
					className="mt-2 rounded-lg bg-muted/50 p-3"
					id={`ai-reasoning-${event.id}`}
				>
					{event.aiReasoning ? (
						<>
							<p className="text-sm leading-relaxed">{event.aiReasoning}</p>
							<p className="mt-2 text-muted-foreground text-xs">
								⚠️ 以上解读由 AI 生成，仅供参考，不构成投资建议
							</p>
						</>
					) : (
						<p className="text-muted-foreground text-sm">AI 解读暂不可用</p>
					)}
				</div>
			)}
		</div>
	);
}

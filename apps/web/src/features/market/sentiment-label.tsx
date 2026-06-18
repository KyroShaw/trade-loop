type Sentiment = "bullish" | "bearish" | "neutral" | "uncertain" | null;

interface SentimentLabelProps {
	sentiment: Sentiment;
}

const SENTIMENT_CONFIG: Record<
	NonNullable<Sentiment>,
	{ icon: string; label: string; className: string }
> = {
	bullish: {
		icon: "🟢",
		label: "利多",
		className:
			"text-green-600 bg-green-50 dark:text-green-400 dark:bg-green-900/30",
	},
	bearish: {
		icon: "🔴",
		label: "利空",
		className: "text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-900/30",
	},
	neutral: {
		icon: "⚪",
		label: "中性",
		className: "text-gray-500 bg-gray-50 dark:text-gray-400 dark:bg-gray-800",
	},
	uncertain: {
		icon: "❓",
		label: "不确定",
		className:
			"text-yellow-600 bg-yellow-50 dark:text-yellow-400 dark:bg-yellow-900/30",
	},
};

export function SentimentLabel({ sentiment }: SentimentLabelProps) {
	if (!sentiment) {
		return (
			<span className="inline-flex items-center gap-1 rounded-full bg-gray-50 px-2 py-0.5 font-medium text-gray-400 text-xs dark:bg-gray-800">
				AI 解读暂不可用
			</span>
		);
	}

	const config = SENTIMENT_CONFIG[sentiment];
	return (
		<span
			className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-xs ${config.className}`}
		>
			<span aria-hidden="true">{config.icon}</span>
			{config.label}
		</span>
	);
}

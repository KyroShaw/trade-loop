interface DisclaimerBannerProps {
	text?: string;
}

const DEFAULT_TEXT =
	"本内容仅作为辅助参考，不构成投资建议。加密资产市场波动剧烈，投资有风险，请独立判断。";

export function DisclaimerBanner({
	text = DEFAULT_TEXT,
}: DisclaimerBannerProps) {
	return (
		<div
			className="sticky top-0 z-10 border-b bg-yellow-50 px-4 py-2 dark:bg-yellow-900/20"
			role="note"
		>
			<p className="text-center text-xs text-yellow-800 dark:text-yellow-300">
				⚠️ {text}
			</p>
		</div>
	);
}

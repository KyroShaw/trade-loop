interface RiskBannerProps {
	hasHighRisk: boolean;
	onViewDetail: () => void;
}

export function RiskBanner({ hasHighRisk, onViewDetail }: RiskBannerProps) {
	if (!hasHighRisk) {
		return null;
	}

	return (
		<div
			aria-live="polite"
			className="flex w-full items-center justify-between border-destructive border-b bg-destructive/10 px-4 py-2"
			role="alert"
		>
			<span className="font-medium text-sm">
				⚠ 当前存在高风险交易状态，点击查看详情
			</span>
			<button
				aria-label="查看风险详情"
				className="ml-4 text-sm underline hover:no-underline"
				onClick={onViewDetail}
				type="button"
			>
				查看详情 →
			</button>
		</div>
	);
}

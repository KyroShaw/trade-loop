interface StopLossWarningProps {
	show: boolean;
}

export function StopLossWarning({ show }: StopLossWarningProps) {
	if (!show) {
		return null;
	}
	return (
		<div
			className="rounded-lg border border-amber-400 bg-amber-50 px-4 py-3 text-amber-800 text-sm"
			role="alert"
		>
			⚠ 未设置止损，亏损风险可能无限扩大
		</div>
	);
}

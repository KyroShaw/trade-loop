import type { RiskAlert } from "@trade-loop/api/routers/risk-alert";

const LABEL_MAP: Record<RiskAlert["type"], string> = {
	consecutive_loss: "连续亏损",
	consecutive_win: "连续盈利",
	daily_loss_exceeded: "单日亏损超限",
	high_frequency: "高频交易",
};

const COLOR_MAP: Record<RiskAlert["type"], string> = {
	consecutive_loss: "text-red-700 bg-red-100",
	consecutive_win: "text-amber-700 bg-amber-100",
	daily_loss_exceeded: "text-red-700 bg-red-100",
	high_frequency: "text-amber-700 bg-amber-100",
};

interface RiskTypeBadgeProps {
	type: RiskAlert["type"];
}

export function RiskTypeBadge({ type }: RiskTypeBadgeProps) {
	return (
		<span
			className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium text-xs ${COLOR_MAP[type]}`}
		>
			{LABEL_MAP[type]}
		</span>
	);
}

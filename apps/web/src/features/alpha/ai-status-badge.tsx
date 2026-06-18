type AiStatus =
	| "bottom-consolidation"
	| "early-launch"
	| "pumped"
	| "high-risk"
	| null;

interface AiStatusBadgeProps {
	status: AiStatus;
}

const STATUS_CONFIG: Record<
	NonNullable<AiStatus>,
	{ label: string; className: string }
> = {
	"bottom-consolidation": {
		label: "底部盘整",
		className:
			"bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
	},
	"early-launch": {
		label: "启动初期",
		className:
			"bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400",
	},
	pumped: {
		label: "已拉升",
		className:
			"bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
	},
	"high-risk": {
		label: "高风险",
		className: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400",
	},
};

export function AiStatusBadge({ status }: AiStatusBadgeProps) {
	if (!status) {
		return (
			<span className="inline-flex items-center rounded-full bg-gray-50 px-2 py-0.5 font-medium text-gray-400 text-xs dark:bg-gray-800">
				状态分析暂不可用
			</span>
		);
	}
	const config = STATUS_CONFIG[status];
	return (
		<span
			className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium text-xs ${config.className}`}
		>
			{config.label}
		</span>
	);
}

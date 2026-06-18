type Trend = "rising" | "falling" | "stable";

interface TrendBadgeProps {
	trend: Trend;
}

const TREND_CONFIG: Record<
	Trend,
	{ icon: string; label: string; className: string }
> = {
	rising: {
		icon: "🔥",
		label: "升温",
		className:
			"bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
	},
	falling: {
		icon: "↓",
		label: "降温",
		className: "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400",
	},
	stable: {
		icon: "→",
		label: "持平",
		className: "bg-gray-50 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
	},
};

export function TrendBadge({ trend }: TrendBadgeProps) {
	const config = TREND_CONFIG[trend];
	return (
		<span
			className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-xs ${config.className}`}
		>
			<span aria-hidden="true">{config.icon}</span>
			{config.label}
		</span>
	);
}

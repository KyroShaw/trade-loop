interface DrawdownBadgeProps {
	drawdown: number | null;
}

export function DrawdownBadge({ drawdown }: DrawdownBadgeProps) {
	if (drawdown === null) {
		return <span className="text-muted-foreground text-xs">—</span>;
	}
	return (
		<span
			aria-label={`距历史最高点下跌${drawdown.toFixed(1)}%`}
			className="inline-flex items-center rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-600 text-xs tabular-nums dark:bg-red-900/30 dark:text-red-400"
			role="img"
		>
			▼ {drawdown.toFixed(1)}%
		</span>
	);
}

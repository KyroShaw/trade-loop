interface ConsolidationBadgeProps {
	days: number | null;
}

export function ConsolidationBadge({ days }: ConsolidationBadgeProps) {
	if (days === null) {
		return <span className="text-muted-foreground text-xs">—</span>;
	}
	return (
		<span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-600 text-xs tabular-nums dark:bg-blue-900/30 dark:text-blue-400">
			~{days} 天（估算）
		</span>
	);
}

interface StatCardProps {
	colorClass?: string;
	hasWarning?: boolean;
	label: string;
	value: null | number | string;
}

export function StatCard({
	colorClass = "",
	hasWarning = false,
	label,
	value,
}: StatCardProps) {
	return (
		<div
			className={`rounded-xl border p-4 ${hasWarning ? "border-orange-400 bg-orange-50" : ""}`}
		>
			<dl>
				<dt className="text-muted-foreground text-xs">{label}</dt>
				<dd className={`mt-1 font-bold text-xl tabular-nums ${colorClass}`}>
					{value ?? "—"}
				</dd>
			</dl>
		</div>
	);
}

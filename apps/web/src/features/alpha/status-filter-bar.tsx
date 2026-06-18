type AiStatus =
	| "bottom-consolidation"
	| "early-launch"
	| "pumped"
	| "high-risk";
type FilterValue = AiStatus | "all";

interface StatusCounts {
	all: number;
	"bottom-consolidation": number;
	"early-launch": number;
	"high-risk": number;
	pumped: number;
}

interface StatusFilterBarProps {
	counts: StatusCounts;
	isDisabled?: boolean;
	onChange: (status: FilterValue) => void;
	selected: FilterValue;
}

const FILTERS: Array<{ value: FilterValue; label: string }> = [
	{ value: "all", label: "全部" },
	{ value: "bottom-consolidation", label: "底部盘整" },
	{ value: "early-launch", label: "启动初期" },
	{ value: "pumped", label: "已拉升" },
	{ value: "high-risk", label: "高风险" },
];

export function StatusFilterBar({
	selected,
	counts,
	onChange,
	isDisabled = false,
}: StatusFilterBarProps) {
	return (
		<div
			aria-label="按状态筛选"
			className="flex gap-2 overflow-x-auto pb-1"
			role="tablist"
		>
			{FILTERS.map(({ value, label }) => {
				const isActive = selected === value;
				const isTabDisabled = isDisabled && value !== "all";
				const count = counts[value];

				return (
					<button
						aria-disabled={isTabDisabled}
						aria-selected={isActive}
						className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
							isActive
								? "border-foreground bg-foreground text-background"
								: "border-border bg-background text-muted-foreground hover:border-foreground/50 hover:text-foreground"
						} ${isTabDisabled ? "cursor-not-allowed opacity-40" : ""}`}
						disabled={isTabDisabled}
						key={value}
						onClick={() => {
							if (!isTabDisabled) {
								onChange(value);
							}
						}}
						role="tab"
						title={isTabDisabled ? "AI 状态分析暂不可用" : undefined}
						type="button"
					>
						{label}
						<span className="rounded-full bg-muted px-1.5 py-0.5 text-xs">
							{count}
						</span>
					</button>
				);
			})}
		</div>
	);
}

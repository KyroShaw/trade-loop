import { Button } from "@trade-loop/ui/components/button";

const PERIODS = [
	{ label: "本周", value: "7d" },
	{ label: "本月", value: "30d" },
	{ label: "本季", value: "90d" },
	{ label: "全部", value: "all" },
] as const;

type PeriodValue = (typeof PERIODS)[number]["value"];

interface PeriodSelectorProps {
	onChange: (period: PeriodValue) => void;
	value: PeriodValue;
}

export function PeriodSelector({ onChange, value }: PeriodSelectorProps) {
	return (
		<div aria-label="时间周期" className="flex gap-1" role="radiogroup">
			{PERIODS.map((p) => {
				const selected = value === p.value;
				return (
					<Button
						aria-checked={selected}
						key={p.value}
						onClick={() => onChange(p.value)}
						role="radio"
						size="sm"
						type="button"
						variant={selected ? "default" : "outline"}
					>
						{p.label}
					</Button>
				);
			})}
		</div>
	);
}

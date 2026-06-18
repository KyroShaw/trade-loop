import type { TradePlan } from "@trade-loop/api/routers/trade-plan";

const OPTIONS: { label: string; value: TradePlan["direction"] }[] = [
	{ label: "做多", value: "long" },
	{ label: "做空", value: "short" },
	{ label: "定投", value: "dca" },
];

interface DirectionSelectorProps {
	onChange: (value: TradePlan["direction"]) => void;
	value: TradePlan["direction"];
}

export function DirectionSelector({ onChange, value }: DirectionSelectorProps) {
	return (
		<div aria-label="交易方向" className="flex gap-2" role="radiogroup">
			{OPTIONS.map((opt) => (
				<label
					className={`cursor-pointer rounded-lg border px-4 py-2 text-sm transition-colors ${
						value === opt.value
							? "bg-primary text-primary-foreground"
							: "hover:bg-muted"
					}`}
					key={opt.value}
				>
					<input
						checked={value === opt.value}
						className="sr-only"
						name="direction"
						onChange={() => onChange(opt.value)}
						type="radio"
						value={opt.value}
					/>
					{opt.label}
				</label>
			))}
		</div>
	);
}

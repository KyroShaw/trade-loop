export interface TokenData {
	change24h: number;
	name: string;
	price: number;
	symbol: string;
}

interface TokenRowProps {
	onTokenClick: (token: TokenData) => void;
	token: TokenData;
}

function PriceChangeChip({ change }: { change: number }) {
	const isPositive = change >= 0;
	const className = isPositive
		? "text-green-600 bg-green-50 dark:text-green-400 dark:bg-green-900/30"
		: "text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-900/30";
	return (
		<span
			className={`rounded px-1.5 py-0.5 font-medium text-xs tabular-nums ${className}`}
		>
			{isPositive ? "+" : ""}
			{change.toFixed(2)}%
		</span>
	);
}

export function TokenRow({ token, onTokenClick }: TokenRowProps) {
	return (
		<button
			className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/50"
			onClick={() => onTokenClick(token)}
			type="button"
		>
			<div className="flex flex-col">
				<span className="font-medium text-sm">{token.symbol}</span>
				<span className="text-muted-foreground text-xs">{token.name}</span>
			</div>
			<div className="flex flex-col items-end gap-0.5">
				<span className="font-medium text-sm tabular-nums">
					${token.price.toLocaleString("en-US", { maximumFractionDigits: 4 })}
				</span>
				<PriceChangeChip change={token.change24h} />
			</div>
		</button>
	);
}

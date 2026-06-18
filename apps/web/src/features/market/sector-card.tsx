import { useState } from "react";

import type { TokenData } from "./token-row";
import { TokenRow } from "./token-row";
import { TrendBadge } from "./trend-badge";

interface SectorData {
	id: string;
	name: string;
	narrative: string;
	topTokens: TokenData[];
	trend: "rising" | "falling" | "stable";
}

interface SectorCardProps {
	onTokenClick: (token: TokenData) => void;
	sector: SectorData;
}

export function SectorCard({ sector, onTokenClick }: SectorCardProps) {
	const [expanded, setExpanded] = useState(false);

	const visibleTokens = expanded
		? sector.topTokens.slice(0, 10)
		: sector.topTokens.slice(0, 3);

	const canExpand = sector.topTokens.length > 3;

	return (
		<div className="flex flex-col rounded-xl border bg-card p-4">
			<div className="mb-3 flex items-start justify-between gap-2">
				<div>
					<h3 className="font-semibold text-sm">{sector.name}</h3>
					{sector.narrative !== sector.name && (
						<p className="mt-0.5 text-muted-foreground text-xs">
							{sector.narrative}
						</p>
					)}
				</div>
				<TrendBadge trend={sector.trend} />
			</div>

			<div className="flex-1 space-y-0.5">
				{visibleTokens.map((token) => (
					<TokenRow
						key={token.symbol}
						onTokenClick={onTokenClick}
						token={token}
					/>
				))}
			</div>

			{canExpand && (
				<button
					aria-expanded={expanded}
					className="mt-3 w-full rounded-md py-1 text-center text-muted-foreground text-xs transition-colors hover:bg-muted/50 hover:text-foreground"
					onClick={() => setExpanded((prev) => !prev)}
					type="button"
				>
					{expanded
						? "收起"
						: `展开更多 ${sector.topTokens.length - 3} 个 Token`}
				</button>
			)}
		</div>
	);
}

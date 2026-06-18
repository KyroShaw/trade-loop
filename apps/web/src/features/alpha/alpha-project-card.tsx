import { useState } from "react";

import { AiStatusBadge } from "./ai-status-badge";
import { ConsolidationBadge } from "./consolidation-badge";
import { DrawdownBadge } from "./drawdown-badge";

type AiStatus =
	| "bottom-consolidation"
	| "early-launch"
	| "pumped"
	| "high-risk"
	| null;

export interface AlphaProjectData {
	aiStatus: AiStatus;
	aiStatusReason: string | null;
	allTimeHigh: number | null;
	athDrawdownPercent: number | null;
	change7d: number | null;
	change24h: number | null;
	consolidationDays: number | null;
	currentPrice: number | null;
	name: string;
	symbol: string;
	volume24h: number | null;
}

interface AlphaProjectCardProps {
	onCreatePlan: (symbol: string) => void;
	project: AlphaProjectData;
}

function PriceCell({ value }: { value: number | null }) {
	if (value === null) {
		return <span className="text-muted-foreground">—</span>;
	}
	return (
		<span className="tabular-nums">
			${value.toLocaleString("en-US", { maximumFractionDigits: 6 })}
		</span>
	);
}

function ChangeCell({ value }: { value: number | null }) {
	if (value === null) {
		return <span className="text-muted-foreground">—</span>;
	}
	const isPositive = value >= 0;
	return (
		<span
			className={`tabular-nums ${isPositive ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}
		>
			{isPositive ? "+" : ""}
			{value.toFixed(2)}%
		</span>
	);
}

export function AlphaProjectCard({
	project,
	onCreatePlan,
}: AlphaProjectCardProps) {
	const [expanded, setExpanded] = useState(false);

	return (
		<div className="rounded-xl border bg-card p-4">
			<div className="mb-3 flex items-start justify-between gap-3">
				<div>
					<div className="flex items-center gap-2">
						<span className="font-bold text-base">{project.symbol}</span>
						<AiStatusBadge status={project.aiStatus} />
					</div>
					<span className="text-muted-foreground text-sm">{project.name}</span>
				</div>
				<div className="text-right">
					<PriceCell value={project.currentPrice} />
					<div className="text-xs">
						<ChangeCell value={project.change24h} />
					</div>
				</div>
			</div>

			<div className="mb-3 flex flex-wrap gap-2 text-xs">
				<div className="flex items-center gap-1">
					<span className="text-muted-foreground">ATH 回撤</span>
					<DrawdownBadge drawdown={project.athDrawdownPercent} />
				</div>
				<div className="flex items-center gap-1">
					<span className="text-muted-foreground">横盘时间</span>
					<ConsolidationBadge days={project.consolidationDays} />
				</div>
			</div>

			<div className="flex items-center justify-between gap-2">
				<button
					aria-controls={`ai-reason-${project.symbol}`}
					aria-expanded={expanded}
					className="text-muted-foreground text-xs transition-colors hover:text-foreground"
					onClick={() => setExpanded((prev) => !prev)}
					type="button"
				>
					{expanded ? "收起 AI 依据 ↑" : "查看 AI 判断依据 ↓"}
				</button>
				<button
					className="rounded-lg border px-3 py-1 text-sm transition-colors hover:bg-muted"
					onClick={() => onCreatePlan(project.symbol)}
					type="button"
				>
					创建交易计划
				</button>
			</div>

			{expanded && (
				<div
					className="mt-3 rounded-lg bg-muted/50 p-3"
					id={`ai-reason-${project.symbol}`}
				>
					{project.aiStatusReason ? (
						<p className="text-sm leading-relaxed">{project.aiStatusReason}</p>
					) : (
						<p className="text-muted-foreground text-sm">AI 判断依据暂不可用</p>
					)}
				</div>
			)}
		</div>
	);
}

import type { ReviewResult } from "@trade-loop/api/routers/order";
import { Button } from "@trade-loop/ui/components/button";

const DIMENSION_LABELS: Record<
	keyof Omit<ReviewResult["dimensions"], "improvements">,
	string
> = {
	directionJudgment: "方向判断",
	disciplineExecution: "纪律执行",
	emotionalImpact: "情绪影响",
	entryQuality: "入场质量",
	exitQuality: "出场质量",
	positionManagement: "仓位管理",
	riskControl: "风险控制",
};

const DIMENSION_KEYS = Object.keys(DIMENSION_LABELS) as Array<
	keyof typeof DIMENSION_LABELS
>;

function Stars({ score }: { score: number }) {
	const filled = Math.round(Math.min(10, Math.max(0, score)));
	const empty = 10 - filled;
	return (
		<span aria-hidden="true">
			{"★".repeat(filled)}
			{"☆".repeat(empty)}
		</span>
	);
}

interface ReviewScoreBoardProps {
	onRegenerate: () => void;
	review: ReviewResult;
}

export function ReviewScoreBoard({
	onRegenerate,
	review,
}: ReviewScoreBoardProps) {
	return (
		<div className="space-y-6">
			<div className="flex items-start justify-between">
				<div>
					<p className="font-bold text-4xl leading-none">
						{review.overallScore.toFixed(1)}
					</p>
					<p className="mt-1 text-amber-500 text-lg tracking-widest">
						<Stars score={review.overallScore} />
					</p>
					<p className="text-muted-foreground text-xs">综合评分（满分 10）</p>
				</div>
				<Button
					onClick={onRegenerate}
					size="sm"
					type="button"
					variant="outline"
				>
					重新生成
				</Button>
			</div>

			<div className="overflow-x-auto">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b text-left text-muted-foreground text-xs">
							<th className="pb-2 font-medium" scope="col">
								维度
							</th>
							<th className="pb-2 font-medium" scope="col">
								评分
							</th>
							<th className="pb-2 font-medium" scope="col">
								评价
							</th>
						</tr>
					</thead>
					<tbody className="divide-y">
						{DIMENSION_KEYS.map((key) => {
							const dim = review.dimensions[key];
							return (
								<tr key={key}>
									<td className="py-2 pr-4 font-medium">
										{DIMENSION_LABELS[key]}
									</td>
									<td className="py-2 pr-4 tabular-nums">
										<span>
											{dim.score}
											<span className="text-muted-foreground text-xs">/10</span>
										</span>
									</td>
									<td className="py-2 text-muted-foreground">{dim.comment}</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>

			{review.dimensions.improvements.length > 0 && (
				<div>
					<h4 className="mb-2 font-semibold text-sm">改进建议</h4>
					<ul className="space-y-1">
						{review.dimensions.improvements.map((item) => (
							<li
								className="flex gap-2 text-muted-foreground text-sm"
								key={item}
							>
								<span
									aria-hidden="true"
									className="mt-0.5 shrink-0 text-primary"
								>
									•
								</span>
								{item}
							</li>
						))}
					</ul>
				</div>
			)}

			<p className="text-muted-foreground text-xs">
				生成时间：
				{new Date(review.generatedAt).toLocaleString("zh-CN")}
			</p>
		</div>
	);
}

import { useQuery } from "@tanstack/react-query";
import { Button } from "@trade-loop/ui/components/button";
import { trpc } from "@/utils/trpc";

type PeriodValue = "7d" | "30d" | "90d" | "all";

interface AiSummaryPanelProps {
	period: PeriodValue;
}

export function AiSummaryPanel({ period }: AiSummaryPanelProps) {
	const { data, error, isFetching, refetch } = useQuery({
		...trpc.equity.generateAiSummary.queryOptions({ period }),
		enabled: false,
		staleTime: 60 * 60 * 1000,
	});

	if (isFetching) {
		return (
			<div className="rounded-xl border p-6">
				<p className="text-muted-foreground text-sm">AI 正在分析账户数据...</p>
				<Button
					className="mt-3"
					disabled
					size="sm"
					type="button"
					variant="outline"
				>
					生成 AI 总结
				</Button>
			</div>
		);
	}

	if (error) {
		return (
			<div className="rounded-xl border bg-orange-50 p-6">
				<p className="font-medium text-orange-700 text-sm">AI 总结生成失败</p>
				<p className="mt-1 text-muted-foreground text-xs">{error.message}</p>
				<Button
					className="mt-3"
					onClick={() => refetch()}
					size="sm"
					type="button"
					variant="outline"
				>
					重试
				</Button>
			</div>
		);
	}

	if (data) {
		return (
			<div className="space-y-4 rounded-xl border p-6">
				<div className="flex items-center justify-between">
					<h3 className="font-semibold">AI 账户分析</h3>
					<Button
						onClick={() => refetch()}
						size="sm"
						type="button"
						variant="outline"
					>
						重新生成
					</Button>
				</div>

				<p className="text-sm leading-relaxed">{data.summary}</p>

				{data.strengths.length > 0 && (
					<div>
						<p className="mb-1 font-medium text-green-700 text-sm">主要优势</p>
						<ul className="space-y-1">
							{data.strengths.map((s) => (
								<li
									className="flex gap-2 text-muted-foreground text-sm"
									key={s}
								>
									<span aria-hidden="true" className="shrink-0 text-green-600">
										+
									</span>
									{s}
								</li>
							))}
						</ul>
					</div>
				)}

				{data.weaknesses.length > 0 && (
					<div>
						<p className="mb-1 font-medium text-red-700 text-sm">主要问题</p>
						<ul className="space-y-1">
							{data.weaknesses.map((w) => (
								<li
									className="flex gap-2 text-muted-foreground text-sm"
									key={w}
								>
									<span aria-hidden="true" className="shrink-0 text-red-600">
										-
									</span>
									{w}
								</li>
							))}
						</ul>
					</div>
				)}

				{data.suggestions.length > 0 && (
					<div>
						<p className="mb-1 font-medium text-sm">改进建议</p>
						<ul className="space-y-1">
							{data.suggestions.map((s) => (
								<li
									className="flex gap-2 text-muted-foreground text-sm"
									key={s}
								>
									<span aria-hidden="true" className="shrink-0 text-primary">
										•
									</span>
									{s}
								</li>
							))}
						</ul>
					</div>
				)}

				<p className="text-muted-foreground text-xs">{data.disclaimer}</p>
				<p className="text-muted-foreground text-xs">
					生成于 {new Date(data.generatedAt).toLocaleTimeString("zh-CN")}
				</p>
			</div>
		);
	}

	return (
		<div className="rounded-xl border p-6 text-center">
			<p className="mb-3 text-muted-foreground text-sm">
				点击下方按钮，AI 将分析您的交易表现并给出建议
			</p>
			<Button onClick={() => refetch()} size="sm" type="button">
				生成 AI 总结
			</Button>
			<p className="mt-3 text-muted-foreground text-xs">
				*本分析仅供参考，不构成投资建议
			</p>
		</div>
	);
}

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { DisclaimerBanner } from "@trade-loop/ui/components/disclaimer-banner";
import { Skeleton } from "@trade-loop/ui/components/skeleton";
import { useMemo } from "react";
import { z } from "zod";

import { AlphaProjectCard } from "@/features/alpha/alpha-project-card";
import { StatusFilterBar } from "@/features/alpha/status-filter-bar";
import { trpc } from "@/utils/trpc";

type AiStatus =
	| "bottom-consolidation"
	| "early-launch"
	| "pumped"
	| "high-risk";
type FilterValue = AiStatus | "all";

const searchSchema = z.object({
	status: z
		.enum([
			"all",
			"bottom-consolidation",
			"early-launch",
			"pumped",
			"high-risk",
		])
		.optional()
		.default("all"),
});

export const Route = createFileRoute("/_auth/alpha")({
	validateSearch: searchSchema,
	component: AlphaPage,
});

const STALE_TIME = 15 * 60 * 1000;
const SKELETON_KEYS = ["sk-1", "sk-2", "sk-3", "sk-4", "sk-5", "sk-6"];

function AlphaPage() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { status: selectedStatus } = Route.useSearch();

	const { data, isLoading, isError } = useQuery({
		...trpc.alpha.getProjects.queryOptions(),
		staleTime: STALE_TIME,
	});

	const projects = data?.projects ?? [];

	const aiAvailable = projects.some((p) => p.aiStatus !== null);

	const filtered = useMemo(
		() =>
			selectedStatus === "all"
				? projects
				: projects.filter((p) => p.aiStatus === selectedStatus),
		[projects, selectedStatus]
	);

	const counts = useMemo(
		() => ({
			all: projects.length,
			"bottom-consolidation": projects.filter(
				(p) => p.aiStatus === "bottom-consolidation"
			).length,
			"early-launch": projects.filter((p) => p.aiStatus === "early-launch")
				.length,
			pumped: projects.filter((p) => p.aiStatus === "pumped").length,
			"high-risk": projects.filter((p) => p.aiStatus === "high-risk").length,
		}),
		[projects]
	);

	const handleFilterChange = (status: FilterValue) => {
		navigate({ to: "/alpha", search: { status } });
	};

	const handleCreatePlan = (symbol: string) => {
		navigate({ to: "/trade-plans/new", search: { symbol } });
	};

	const handleRefresh = () => {
		queryClient.invalidateQueries({ queryKey: ["alpha"] });
	};

	return (
		<>
			<DisclaimerBanner />
			<div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
				<div className="flex items-center justify-between">
					<h1 className="font-bold text-2xl">Alpha 项目追踪</h1>
					<div className="flex items-center gap-3">
						{data?.cachedAt && (
							<span className="text-muted-foreground text-xs">
								更新于{" "}
								{Math.floor(
									(Date.now() - new Date(data.cachedAt).getTime()) / 60_000
								)}{" "}
								分钟前
							</span>
						)}
						<button
							className="rounded-lg border px-3 py-1.5 text-sm transition-colors hover:bg-muted"
							onClick={handleRefresh}
							type="button"
						>
							刷新
						</button>
					</div>
				</div>

				<StatusFilterBar
					counts={counts}
					isDisabled={!aiAvailable}
					onChange={handleFilterChange}
					selected={selectedStatus as FilterValue}
				/>

				{isLoading && (
					<div className="space-y-3">
						{SKELETON_KEYS.map((k) => (
							<Skeleton className="h-36 rounded-xl" key={k} />
						))}
					</div>
				)}

				{isError && (
					<p className="rounded-xl border p-6 text-center text-muted-foreground">
						Alpha 项目数据加载失败，请稍后重试
					</p>
				)}

				{!(isLoading || isError) && filtered.length === 0 && (
					<p className="rounded-xl border p-6 text-center text-muted-foreground">
						{selectedStatus === "all"
							? "暂无 Alpha 项目数据"
							: "该状态下暂无项目"}
					</p>
				)}

				{!(isLoading || isError) && filtered.length > 0 && (
					<div className="space-y-3">
						{filtered.map((project) => (
							<AlphaProjectCard
								key={project.symbol}
								onCreatePlan={handleCreatePlan}
								project={project}
							/>
						))}
					</div>
				)}
			</div>
		</>
	);
}

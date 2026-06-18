import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Skeleton } from "@trade-loop/ui/components/skeleton";
import { z } from "zod";

import { TradePlanCard } from "@/features/trade-plan/trade-plan-card";
import { trpc } from "@/utils/trpc";

const STALE_TIME = 5 * 60 * 1000;
const STATUS_TABS = [
	{ label: "进行中", value: "active" },
	{ label: "已完成", value: "completed" },
	{ label: "已取消", value: "cancelled" },
	{ label: "全部", value: "all" },
] as const;

type TabValue = (typeof STATUS_TABS)[number]["value"];

const searchSchema = z.object({
	status: z
		.enum(["active", "completed", "cancelled", "all"])
		.optional()
		.default("active"),
});

export const Route = createFileRoute("/_auth/trade-plans/")({
	validateSearch: searchSchema,
	component: TradePlansPage,
});

const SKELETON_KEYS = ["sk-1", "sk-2", "sk-3"];

function TradePlansPage() {
	const navigate = useNavigate();
	const { status } = Route.useSearch();

	const queryInput =
		status === "all"
			? {}
			: { status: status as "active" | "completed" | "cancelled" };

	const { data, isLoading, isError } = useQuery({
		...trpc.tradePlan.list.queryOptions(queryInput),
		staleTime: STALE_TIME,
	});

	const plans = data?.items ?? [];

	const handleTabChange = (value: TabValue) => {
		navigate({ to: "/trade-plans", search: { status: value } });
	};

	return (
		<div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
			<div className="flex items-center justify-between">
				<h1 className="font-bold text-2xl">交易计划</h1>
				<Link
					className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground text-sm transition-colors hover:bg-primary/90"
					to="/trade-plans/new"
				>
					+ 创建计划
				</Link>
			</div>

			<div className="flex gap-1 overflow-x-auto border-b" role="tablist">
				{STATUS_TABS.map((tab) => (
					<button
						aria-selected={status === tab.value}
						className={`whitespace-nowrap px-4 py-2 text-sm transition-colors ${
							status === tab.value
								? "border-primary border-b-2 font-medium"
								: "text-muted-foreground hover:text-foreground"
						}`}
						key={tab.value}
						onClick={() => handleTabChange(tab.value)}
						role="tab"
						type="button"
					>
						{tab.label}
					</button>
				))}
			</div>

			{isLoading && (
				<div className="space-y-3">
					{SKELETON_KEYS.map((k) => (
						<Skeleton className="h-32 rounded-xl" key={k} />
					))}
				</div>
			)}

			{isError && (
				<p className="rounded-xl border p-6 text-center text-muted-foreground">
					加载失败，请稍后重试
				</p>
			)}

			{!(isLoading || isError) && plans.length === 0 && (
				<div className="rounded-xl border p-8 text-center text-muted-foreground">
					<p className="mb-4">
						暂无
						{status === "all"
							? ""
							: (STATUS_TABS.find((t) => t.value === status)?.label ?? "")}
						计划
					</p>
					<Link
						className="text-primary text-sm underline"
						to="/trade-plans/new"
					>
						创建计划
					</Link>
				</div>
			)}

			{!(isLoading || isError) && plans.length > 0 && (
				<div className="space-y-3">
					{plans.map((plan) => (
						<TradePlanCard key={plan.id} plan={plan} />
					))}
				</div>
			)}
		</div>
	);
}

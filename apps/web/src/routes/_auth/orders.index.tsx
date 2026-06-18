import { useInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Skeleton } from "@trade-loop/ui/components/skeleton";
import { useEffect, useRef } from "react";
import { z } from "zod";

import { OrderCard } from "@/features/order-review/order-card";
import { SyncStatusBar } from "@/features/order-review/sync-status-bar";
import { trpc } from "@/utils/trpc";

const STALE_TIME = 5 * 60 * 1000;
const SKELETON_KEYS = ["sk-1", "sk-2", "sk-3"];
const STATUS_TABS = [
	{ label: "全部", value: "all" },
	{ label: "未复盘", value: "pending" },
	{ label: "已复盘", value: "reviewed" },
] as const;

type TabValue = (typeof STATUS_TABS)[number]["value"];

const searchSchema = z.object({
	tab: z.enum(["all", "pending", "reviewed"]).optional().default("all"),
});

export const Route = createFileRoute("/_auth/orders/")({
	validateSearch: searchSchema,
	component: OrdersPage,
});

function OrdersPage() {
	const navigate = useNavigate();
	const { tab } = Route.useSearch();
	const loadMoreRef = useRef<HTMLDivElement>(null);

	let hasReview: boolean | undefined;
	if (tab === "reviewed") {
		hasReview = true;
	} else if (tab === "pending") {
		hasReview = false;
	}

	const {
		data,
		fetchNextPage,
		hasNextPage,
		isFetchingNextPage,
		isLoading,
		isError,
	} = useInfiniteQuery(
		trpc.order.list.infiniteQueryOptions(
			{ hasReview },
			{
				getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
				staleTime: STALE_TIME,
			}
		)
	);

	const orders = data?.pages.flatMap((p) => p.items) ?? [];

	useEffect(() => {
		const el = loadMoreRef.current;
		if (!el) {
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
					fetchNextPage();
				}
			},
			{ threshold: 0.1 }
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, [fetchNextPage, hasNextPage, isFetchingNextPage]);

	const handleTabChange = (value: TabValue) => {
		navigate({ to: "/orders", search: { tab: value } });
	};

	return (
		<div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
			<h1 className="font-bold text-2xl">订单复盘</h1>

			<SyncStatusBar />

			<div className="flex gap-1 border-b" role="tablist">
				{STATUS_TABS.map((t) => (
					<button
						aria-selected={tab === t.value}
						className={`whitespace-nowrap px-4 py-2 text-sm transition-colors ${
							tab === t.value
								? "border-primary border-b-2 font-medium"
								: "text-muted-foreground hover:text-foreground"
						}`}
						key={t.value}
						onClick={() => handleTabChange(t.value)}
						role="tab"
						type="button"
					>
						{t.label}
					</button>
				))}
			</div>

			{isLoading && (
				<div className="space-y-3">
					{SKELETON_KEYS.map((k) => (
						<Skeleton className="h-20 rounded-xl" key={k} />
					))}
				</div>
			)}

			{isError && (
				<p className="rounded-xl border p-6 text-center text-muted-foreground">
					加载失败，请稍后重试
				</p>
			)}

			{!(isLoading || isError) && orders.length === 0 && (
				<p className="rounded-xl border p-6 text-center text-muted-foreground">
					暂无订单，请先同步 Binance 订单
				</p>
			)}

			{orders.length > 0 && (
				<div className="space-y-3">
					{orders.map((order) => (
						<OrderCard key={order.id} order={order} />
					))}
					<div className="py-2 text-center" ref={loadMoreRef}>
						{isFetchingNextPage && (
							<p className="text-muted-foreground text-sm">加载更多...</p>
						)}
					</div>
				</div>
			)}
		</div>
	);
}

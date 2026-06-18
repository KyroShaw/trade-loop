import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@trade-loop/ui/components/button";
import { Skeleton } from "@trade-loop/ui/components/skeleton";
import { useState } from "react";

import { LinkOrderModal } from "@/features/trade-plan/link-order-modal";
import { PlanStatusBadge } from "@/features/trade-plan/plan-status-badge";
import { trpc } from "@/utils/trpc";

export const Route = createFileRoute("/_auth/trade-plans/$id")({
	component: TradePlanDetailPage,
});

const DIRECTION_LABELS = { dca: "定投", long: "做多", short: "做空" } as const;

function formatPrice(value: number | null): string {
	if (value === null) {
		return "—";
	}
	return `$${value.toLocaleString()}`;
}

function formatDate(iso: string): string {
	return new Date(iso).toLocaleDateString("zh-CN", {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
	});
}

function TradePlanDetailPage() {
	const { id } = Route.useParams();
	const queryClient = useQueryClient();
	const [showConfirm, setShowConfirm] = useState<
		"completed" | "cancelled" | null
	>(null);
	const [showLinkModal, setShowLinkModal] = useState(false);

	const { data: plan, isLoading } = useQuery({
		...trpc.tradePlan.getById.queryOptions({ id }),
	});

	const updateStatusMutation = useMutation(
		trpc.tradePlan.updateStatus.mutationOptions({
			onSuccess: async () => {
				await queryClient.invalidateQueries({
					queryKey: trpc.tradePlan.list.queryKey(),
				});
				await queryClient.invalidateQueries({
					queryKey: trpc.tradePlan.getById.queryKey({ id }),
				});
				setShowConfirm(null);
			},
		})
	);

	const unlinkMutation = useMutation(
		trpc.tradePlan.unlinkOrder.mutationOptions({
			onSuccess: async () => {
				await queryClient.invalidateQueries({
					queryKey: trpc.tradePlan.getById.queryKey({ id }),
				});
			},
		})
	);

	if (isLoading) {
		return (
			<div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
				<Skeleton className="h-8 w-48" />
				<Skeleton className="h-32 rounded-xl" />
				<Skeleton className="h-24 rounded-xl" />
			</div>
		);
	}

	if (!plan) {
		return (
			<div className="mx-auto max-w-2xl px-4 py-12 text-center">
				<p className="mb-4 text-muted-foreground">计划不存在或无访问权限</p>
				<Link className="text-primary text-sm underline" to="/trade-plans">
					返回计划列表
				</Link>
			</div>
		);
	}

	const handleUpdateStatus = (status: "completed" | "cancelled") => {
		updateStatusMutation.mutate({ id, status });
	};

	return (
		<div className="mx-auto max-w-2xl px-4 py-6">
			<div className="mb-4 flex items-center gap-3">
				<Link
					className="text-muted-foreground text-sm hover:text-foreground"
					to="/trade-plans"
				>
					← 返回计划列表
				</Link>
			</div>

			<div className="mb-6 flex items-start justify-between">
				<div>
					<h1 className="font-bold text-2xl">
						{plan.symbol} · {DIRECTION_LABELS[plan.direction]}
					</h1>
					<p className="mt-1 text-muted-foreground text-sm">
						创建于 {formatDate(plan.createdAt)}
					</p>
				</div>
				<PlanStatusBadge status={plan.status} />
			</div>

			<div className="mb-6 rounded-xl border p-4">
				<p className="mb-2 font-medium text-sm">开仓理由</p>
				<p className="text-sm leading-relaxed">{plan.entryReason}</p>
			</div>

			{!plan.hasStopLoss && (
				<p className="mb-4 font-medium text-orange-600 text-sm">⚠ 无止损</p>
			)}

			<div className="mb-6 grid grid-cols-3 gap-4 text-sm">
				<div>
					<p className="text-muted-foreground">入场价</p>
					<p className="font-medium">{formatPrice(plan.entryPrice)}</p>
				</div>
				<div>
					<p className="text-muted-foreground">止盈价</p>
					<p className="font-medium">{formatPrice(plan.takeProfitPrice)}</p>
				</div>
				<div>
					<p className="text-muted-foreground">止损价</p>
					<p className="font-medium">{formatPrice(plan.stopLossPrice)}</p>
				</div>
				{plan.positionAmount !== null && (
					<div>
						<p className="text-muted-foreground">仓位</p>
						<p className="font-medium">{formatPrice(plan.positionAmount)}</p>
					</div>
				)}
			</div>

			<div className="mb-6">
				<div className="mb-3 flex items-center justify-between">
					<p className="font-medium">关联订单</p>
					<Button
						onClick={() => setShowLinkModal(true)}
						size="sm"
						type="button"
						variant="outline"
					>
						关联 Binance 订单
					</Button>
				</div>
				{plan.linkedOrderIds.length === 0 ? (
					<p className="text-muted-foreground text-sm">暂无关联订单</p>
				) : (
					<ul className="space-y-2">
						{plan.linkedOrderIds.map((orderId) => (
							<li
								className="flex items-center justify-between rounded-lg border px-4 py-2 text-sm"
								key={orderId}
							>
								<span className="font-mono text-xs">{orderId}</span>
								<button
									className="text-muted-foreground text-xs hover:text-destructive"
									onClick={() => unlinkMutation.mutate({ orderId, planId: id })}
									type="button"
								>
									取消关联
								</button>
							</li>
						))}
					</ul>
				)}
			</div>

			{plan.status === "active" && (
				<div className="flex gap-3">
					<Button
						disabled={updateStatusMutation.isPending}
						onClick={() => setShowConfirm("completed")}
						type="button"
						variant="outline"
					>
						标记为已完成
					</Button>
					<Button
						disabled={updateStatusMutation.isPending}
						onClick={() => setShowConfirm("cancelled")}
						type="button"
						variant="destructive"
					>
						取消计划
					</Button>
				</div>
			)}

			{showConfirm !== null && (
				<div
					aria-label="确认操作"
					aria-modal="true"
					className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
					role="dialog"
				>
					<div className="w-full max-w-sm rounded-xl bg-background p-6 shadow-xl">
						<h2 className="mb-3 font-semibold text-lg">
							{showConfirm === "completed" ? "标记为已完成" : "取消计划"}
						</h2>
						<p className="mb-6 text-muted-foreground text-sm">
							{showConfirm === "completed"
								? "确认将此计划标记为已完成？"
								: "确认取消此交易计划？此操作无法撤销。"}
						</p>
						<div className="flex justify-end gap-3">
							<Button
								onClick={() => setShowConfirm(null)}
								type="button"
								variant="outline"
							>
								返回
							</Button>
							<Button
								disabled={updateStatusMutation.isPending}
								onClick={() => handleUpdateStatus(showConfirm)}
								type="button"
								variant={
									showConfirm === "cancelled" ? "destructive" : "default"
								}
							>
								{updateStatusMutation.isPending ? "处理中..." : "确认"}
							</Button>
						</div>
					</div>
				</div>
			)}

			{showLinkModal && (
				<LinkOrderModal onClose={() => setShowLinkModal(false)} planId={id} />
			)}
		</div>
	);
}

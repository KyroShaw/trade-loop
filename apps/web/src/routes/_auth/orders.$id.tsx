import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Skeleton } from "@trade-loop/ui/components/skeleton";
import { useState } from "react";
import {
	AiReviewPanel,
	type ReviewPanelState,
} from "@/features/order-review/ai-review-panel";
import { ReviewReasonForm } from "@/features/order-review/review-reason-form";
import { trpc } from "@/utils/trpc";

const STALE_TIME = 5 * 60 * 1000;

export const Route = createFileRoute("/_auth/orders/$id")({
	component: OrderDetailPage,
});

function formatPrice(n: number | null): string {
	if (n === null) {
		return "—";
	}
	return `$${n.toFixed(4)}`;
}

function formatPnl(n: number | null): {
	className: string;
	text: string;
} {
	if (n === null) {
		return { className: "text-muted-foreground", text: "—" };
	}
	if (n > 0) {
		return {
			className: "text-green-600 font-semibold",
			text: `+$${n.toFixed(2)}`,
		};
	}
	if (n < 0) {
		return {
			className: "text-red-600 font-semibold",
			text: `-$${Math.abs(n).toFixed(2)}`,
		};
	}
	return { className: "text-muted-foreground", text: "$0.00" };
}

function formatDate(iso: string | null): string {
	if (!iso) {
		return "—";
	}
	return new Date(iso).toLocaleString("zh-CN", {
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		month: "2-digit",
		year: "numeric",
	});
}

function OrderDetailPage() {
	const { id } = Route.useParams();
	const queryClient = useQueryClient();

	const {
		data: order,
		isLoading,
		isError,
	} = useQuery({
		...trpc.order.getById.queryOptions({ id }),
		staleTime: STALE_TIME,
	});

	const initialReviewState = (): ReviewPanelState => {
		if (order?.review) {
			return { review: order.review, status: "done" };
		}
		return { status: "idle" };
	};

	const [reviewState, setReviewState] =
		useState<ReviewPanelState>(initialReviewState);

	const saveNotesMutation = useMutation(
		trpc.order.saveReviewNotes.mutationOptions({})
	);

	const generateMutation = useMutation(
		trpc.order.generateReview.mutationOptions({
			onSuccess: (result) => {
				setReviewState({ review: result, status: "done" });
				queryClient.invalidateQueries({
					queryKey: trpc.order.getById.queryKey({ id }),
				});
			},
			onError: (err) => {
				setReviewState({
					message: err.message ?? "生成失败，请稍后重试",
					status: "error",
				});
			},
		})
	);

	function handleFormSubmit(values: {
		entryReason: string;
		exitReason: string;
	}) {
		setReviewState({ status: "loading" });
		saveNotesMutation.mutate(
			{
				entryReason: values.entryReason || undefined,
				exitReason: values.exitReason || undefined,
				orderId: id,
			},
			{
				onSuccess: () => {
					generateMutation.mutate({ orderId: id });
				},
				onError: (err) => {
					setReviewState({
						message: err.message ?? "保存失败，请稍后重试",
						status: "error",
					});
				},
			}
		);
	}

	function handleRetry() {
		if (!order) {
			return;
		}
		setReviewState({ status: "idle" });
	}

	function handleRegenerate() {
		setReviewState({ status: "idle" });
	}

	if (isLoading) {
		return (
			<div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
				<Skeleton className="h-8 w-32" />
				<Skeleton className="h-40 rounded-xl" />
				<Skeleton className="h-64 rounded-xl" />
			</div>
		);
	}

	if (isError || !order) {
		return (
			<div className="mx-auto max-w-2xl px-4 py-12 text-center">
				<p className="mb-4 text-muted-foreground">订单不存在或无访问权限</p>
				<Link className="text-primary text-sm underline" to="/orders">
					返回订单列表
				</Link>
			</div>
		);
	}

	const pnl = formatPnl(order.pnl);
	const isPending = saveNotesMutation.isPending || generateMutation.isPending;

	const showReviewForm =
		reviewState.status === "idle" || reviewState.status === "error";

	return (
		<div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
			<div className="flex items-center gap-3">
				<Link
					className="text-muted-foreground text-sm hover:text-foreground"
					to="/orders"
				>
					← 订单列表
				</Link>
			</div>

			<div className="rounded-xl border p-5">
				<div className="mb-4 flex items-start justify-between">
					<div>
						<h1 className="font-bold text-xl">{order.symbol}</h1>
						<div className="mt-1 flex items-center gap-2 text-sm">
							<span className="rounded bg-muted px-2 py-0.5 text-xs">
								{order.side === "buy" ? "买入" : "卖出"}
							</span>
							<span className="text-muted-foreground">
								{order.market === "spot" ? "现货" : "合约"}
							</span>
						</div>
					</div>
					<span className={pnl.className}>{pnl.text}</span>
				</div>

				<dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
					<div>
						<dt className="text-muted-foreground text-xs">开仓价</dt>
						<dd className="font-medium">{formatPrice(order.entryPrice)}</dd>
					</div>
					<div>
						<dt className="text-muted-foreground text-xs">平仓价</dt>
						<dd className="font-medium">{formatPrice(order.exitPrice)}</dd>
					</div>
					<div>
						<dt className="text-muted-foreground text-xs">数量</dt>
						<dd className="font-medium">{order.quantity}</dd>
					</div>
					<div>
						<dt className="text-muted-foreground text-xs">持仓时长</dt>
						<dd className="font-medium">
							{order.holdingDuration === null
								? "—"
								: `${Math.round(order.holdingDuration / 3600)}h`}
						</dd>
					</div>
					<div>
						<dt className="text-muted-foreground text-xs">开仓时间</dt>
						<dd className="font-medium">{formatDate(order.entryAt)}</dd>
					</div>
					<div>
						<dt className="text-muted-foreground text-xs">平仓时间</dt>
						<dd className="font-medium">{formatDate(order.exitAt)}</dd>
					</div>
				</dl>
			</div>

			<section aria-labelledby="review-heading" className="space-y-4">
				<h2 className="font-semibold text-lg" id="review-heading">
					交易复盘
				</h2>

				{showReviewForm && (
					<ReviewReasonForm
						entryReasonDefault={order.entryReason}
						exitReasonDefault={order.exitReason}
						isPending={isPending}
						onSubmit={handleFormSubmit}
					/>
				)}

				<AiReviewPanel
					onRegenerate={handleRegenerate}
					onRetry={handleRetry}
					state={reviewState}
				/>
			</section>
		</div>
	);
}

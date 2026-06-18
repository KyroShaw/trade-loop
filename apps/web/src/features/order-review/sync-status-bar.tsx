import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@trade-loop/ui/components/button";
import { trpc } from "@/utils/trpc";

const STALE_TIME = 2 * 60 * 1000;

export function SyncStatusBar() {
	const { data, refetch } = useQuery({
		...trpc.order.getSyncStatus.queryOptions(),
		staleTime: STALE_TIME,
	});

	const syncMutation = useMutation(
		trpc.order.sync.mutationOptions({
			onSuccess: () => {
				refetch();
			},
		})
	);

	const lastSynced = data?.lastSyncedAt
		? Math.floor((Date.now() - new Date(data.lastSyncedAt).getTime()) / 60_000)
		: null;

	return (
		<div
			aria-busy={syncMutation.isPending}
			className="flex items-center justify-between rounded-xl border px-4 py-3"
		>
			<div className="text-muted-foreground text-sm">
				{syncMutation.isPending && <span>同步中...</span>}
				{!syncMutation.isPending && lastSynced === null && (
					<span>从未同步</span>
				)}
				{!syncMutation.isPending && lastSynced !== null && (
					<span>上次同步：{lastSynced} 分钟前</span>
				)}
				{data?.totalOrders !== undefined && (
					<span className="ml-3">共 {data.totalOrders} 条订单</span>
				)}
			</div>
			<Button
				disabled={syncMutation.isPending}
				onClick={() => syncMutation.mutate()}
				size="sm"
				type="button"
				variant="outline"
			>
				{syncMutation.isPending ? "同步中..." : "同步 Binance 订单"}
			</Button>
		</div>
	);
}

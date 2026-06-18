import { Link } from "@tanstack/react-router";
import type { Order } from "@trade-loop/api/routers/order";
import { useEffect, useState } from "react";

function formatPnl(pnl: number | null): { color: string; text: string } {
	if (pnl === null) {
		return { color: "text-muted-foreground", text: "—" };
	}
	if (pnl > 0) {
		return { color: "text-green-600", text: `+$${pnl.toFixed(2)}` };
	}
	if (pnl < 0) {
		return { color: "text-red-600", text: `-$${Math.abs(pnl).toFixed(2)}` };
	}
	return { color: "text-muted-foreground", text: "$0.00" };
}

function formatDate(iso: string): string {
	return new Date(iso).toLocaleDateString("zh-CN", {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
	});
}

interface OrderCardProps {
	isNew?: boolean;
	order: Order;
}

export function OrderCard({ isNew = false, order }: OrderCardProps) {
	const [showNewBadge, setShowNewBadge] = useState(isNew);
	const { color: pnlColor, text: pnlText } = formatPnl(order.pnl);

	useEffect(() => {
		if (!isNew) {
			return;
		}
		const timer = setTimeout(() => setShowNewBadge(false), 30_000);
		return () => clearTimeout(timer);
	}, [isNew]);

	return (
		<Link
			className="block rounded-xl border bg-card p-4 transition-colors hover:bg-muted/50"
			params={{ id: order.id }}
			to="/orders/$id"
		>
			<div className="mb-2 flex items-center justify-between">
				<div className="flex items-center gap-2">
					<span className="font-semibold">{order.symbol}</span>
					<span className="rounded bg-muted px-1.5 py-0.5 text-xs">
						{order.side === "buy" ? "买入" : "卖出"}
					</span>
					{showNewBadge && (
						<span className="rounded bg-blue-100 px-1.5 py-0.5 font-medium text-blue-700 text-xs">
							新
						</span>
					)}
				</div>
				<span className={`font-medium ${pnlColor}`}>{pnlText}</span>
			</div>

			<div className="flex items-center justify-between text-muted-foreground text-sm">
				<span>
					{order.exitAt ? formatDate(order.exitAt) : "未平仓"}
					{" · "}
					{order.market === "spot" ? "现货" : "合约"}
				</span>
				{order.hasReview ? (
					<span className="rounded-full bg-green-100 px-2 py-0.5 text-green-700 text-xs">
						已复盘
					</span>
				) : (
					<span className="text-muted-foreground text-xs">未复盘</span>
				)}
			</div>
		</Link>
	);
}

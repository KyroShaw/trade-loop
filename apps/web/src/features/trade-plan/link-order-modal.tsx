import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@trade-loop/ui/components/button";
import { useEffect, useRef } from "react";
import { trpc } from "@/utils/trpc";

interface LinkOrderModalProps {
	onClose: () => void;
	planId: string;
}

export function LinkOrderModal({ onClose, planId }: LinkOrderModalProps) {
	const queryClient = useQueryClient();
	const dialogRef = useRef<HTMLDivElement>(null);

	const linkMutation = useMutation(
		trpc.tradePlan.linkOrder.mutationOptions({
			onSuccess: async () => {
				await queryClient.invalidateQueries({
					queryKey: trpc.tradePlan.getById.queryKey({ id: planId }),
				});
				onClose();
			},
		})
	);

	useEffect(() => {
		const handleKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				onClose();
			}
		};
		document.addEventListener("keydown", handleKey);
		return () => document.removeEventListener("keydown", handleKey);
	}, [onClose]);

	useEffect(() => {
		const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
			"button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"
		);
		firstFocusable?.focus();
	}, []);

	return (
		<div
			aria-label="关联 Binance 订单"
			aria-modal="true"
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
			role="dialog"
		>
			<div
				className="w-full max-w-lg rounded-xl bg-background shadow-xl"
				ref={dialogRef}
			>
				<div className="flex items-center justify-between border-b px-6 py-4">
					<h2 className="font-semibold text-lg">关联 Binance 订单</h2>
					<button
						className="rounded p-1 hover:bg-muted"
						onClick={onClose}
						type="button"
					>
						✕
					</button>
				</div>

				<div className="px-6 py-4">
					<p className="text-muted-foreground text-sm">
						暂无已同步订单，请先同步 Binance 订单
					</p>
				</div>

				<div className="flex justify-end gap-3 border-t px-6 py-4">
					<Button onClick={onClose} type="button" variant="outline">
						取消
					</Button>
					<Button
						disabled={linkMutation.isPending}
						onClick={() => onClose()}
						type="button"
					>
						确认关联
					</Button>
				</div>
			</div>
		</div>
	);
}

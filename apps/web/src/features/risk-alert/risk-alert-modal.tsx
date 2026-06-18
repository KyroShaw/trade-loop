import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { trpc } from "@/utils/trpc";
import { RiskTypeBadge } from "./risk-type-badge";

const FOCUSABLE_SELECTORS =
	'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface FocusTrapOptions {
	enabled: boolean;
}

function useFocusTrap(
	ref: React.RefObject<HTMLElement | null>,
	{ enabled }: FocusTrapOptions
) {
	useEffect(() => {
		if (!enabled) {
			return;
		}
		const el = ref.current;
		if (!el) {
			return;
		}

		const focusables = Array.from(
			el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTORS)
		);
		const first = focusables[0];
		const last = focusables.at(-1);

		first?.focus();

		function handleKeyDown(e: KeyboardEvent) {
			if (e.key === "Escape") {
				e.preventDefault();
				e.stopPropagation();
				return;
			}
			if (e.key !== "Tab") {
				return;
			}
			if (focusables.length === 0) {
				e.preventDefault();
				return;
			}
			if (e.shiftKey) {
				if (document.activeElement === first) {
					e.preventDefault();
					last?.focus();
				}
			} else if (document.activeElement === last) {
				e.preventDefault();
				first?.focus();
			}
		}

		el.addEventListener("keydown", handleKeyDown, true);
		return () => {
			el.removeEventListener("keydown", handleKeyDown, true);
		};
	}, [ref, enabled]);
}

export function RiskAlertModal() {
	const [continueReason, setContinueReason] = useState("");
	const dialogRef = useRef<HTMLDivElement>(null);
	const queryClient = useQueryClient();

	const { data } = useQuery({
		...trpc.riskAlert.getActive.queryOptions(),
		refetchInterval: 30_000,
	});

	const alerts = data?.alerts ?? [];
	const isOpen = alerts.length > 0;

	useFocusTrap(dialogRef, { enabled: isOpen });

	const dismissMutation = useMutation(
		trpc.riskAlert.dismissAll.mutationOptions({
			onSuccess: async () => {
				await queryClient.invalidateQueries({
					queryKey: trpc.riskAlert.getActive.queryKey(),
				});
				setContinueReason("");
			},
		})
	);

	if (!isOpen) {
		return null;
	}

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center">
			<div className="absolute inset-0 bg-black/60" />
			<div
				aria-describedby="risk-modal-desc"
				aria-label="风险提醒"
				aria-modal="true"
				className="relative z-10 mx-4 max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-lg bg-background p-6 shadow-xl"
				ref={dialogRef}
				role="alertdialog"
			>
				<h2 className="mb-1 font-bold text-destructive text-lg">⚠ 风险提醒</h2>
				<p className="mb-4 text-muted-foreground text-sm" id="risk-modal-desc">
					系统检测到以下风险，请确认后方可继续操作：
				</p>

				<ul className="mb-4 space-y-4">
					{alerts.map((alert) => (
						<li
							className="rounded-md border border-destructive/30 bg-destructive/5 p-3"
							key={alert.id}
						>
							<div className="mb-1 flex items-center gap-2">
								<RiskTypeBadge type={alert.type} />
								<span className="font-medium text-muted-foreground text-xs uppercase">
									{alert.severity === "high" ? "高风险" : "中风险"}
								</span>
							</div>
							<p className="mb-1 font-medium text-sm">{alert.message}</p>
							<p className="text-muted-foreground text-xs">
								{alert.suggestion}
							</p>
						</li>
					))}
				</ul>

				<div className="mb-4">
					<label
						className="mb-1 block font-medium text-sm"
						htmlFor="continue-reason"
					>
						继续交易理由（选填）
					</label>
					<textarea
						className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
						id="continue-reason"
						onChange={(e) => setContinueReason(e.target.value)}
						placeholder="请填写您继续交易的理由..."
						rows={3}
						value={continueReason}
					/>
				</div>

				<button
					className="w-full rounded-md bg-destructive px-4 py-2 font-medium text-destructive-foreground text-sm hover:bg-destructive/90 disabled:opacity-50"
					disabled={dismissMutation.isPending}
					onClick={() =>
						dismissMutation.mutate({
							continueReason: continueReason || undefined,
						})
					}
					type="button"
				>
					{dismissMutation.isPending ? "确认中..." : "我已了解，继续交易"}
				</button>

				<p className="mt-3 text-center text-muted-foreground text-xs">
					本提醒仅供参考，不构成投资建议。交易风险自负。
				</p>
			</div>
		</div>
	);
}

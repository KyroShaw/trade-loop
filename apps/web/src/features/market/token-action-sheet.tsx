import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import type { TokenData } from "./token-row";

interface TokenActionSheetProps {
	onClose: () => void;
	token: TokenData | null;
}

export function TokenActionSheet({ token, onClose }: TokenActionSheetProps) {
	const navigate = useNavigate();

	useEffect(() => {
		if (!token) {
			return;
		}

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				onClose();
			}
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [token, onClose]);

	if (!token) {
		return null;
	}

	const isPositive = token.change24h >= 0;
	const changeClass = isPositive
		? "text-green-600 dark:text-green-400"
		: "text-red-600 dark:text-red-400";

	return (
		<div
			aria-modal="true"
			className="fixed inset-0 z-50 flex items-center justify-center"
			role="dialog"
		>
			<div
				aria-hidden="true"
				className="absolute inset-0 bg-black/50"
				onClick={onClose}
			/>
			<div className="fade-in relative mx-4 w-full max-w-sm animate-in rounded-2xl bg-card p-6 shadow-xl">
				<div className="mb-4 flex items-center justify-between">
					<div>
						<h2 className="font-bold text-xl">{token.symbol}</h2>
						<p className="text-muted-foreground text-sm">{token.name}</p>
					</div>
					<button
						aria-label="关闭"
						className="rounded-full p-2 transition-colors hover:bg-muted"
						onClick={onClose}
						type="button"
					>
						✕
					</button>
				</div>

				<div className="mb-6 space-y-1">
					<p className="font-semibold text-2xl tabular-nums">
						${token.price.toLocaleString("en-US", { maximumFractionDigits: 4 })}
					</p>
					<p className={`font-medium text-sm tabular-nums ${changeClass}`}>
						{isPositive ? "+" : ""}
						{token.change24h.toFixed(2)}% (24h)
					</p>
				</div>

				<button
					className="w-full rounded-xl bg-primary py-3 font-semibold text-primary-foreground text-sm transition-opacity hover:opacity-90"
					onClick={() => {
						navigate({
							to: "/trade-plans/new",
							search: { symbol: token.symbol },
						});
						onClose();
					}}
					type="button"
				>
					创建交易计划
				</button>
			</div>
		</div>
	);
}

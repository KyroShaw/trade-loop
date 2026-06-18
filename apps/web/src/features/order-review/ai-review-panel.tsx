import type { ReviewResult } from "@trade-loop/api/routers/order";
import { Button } from "@trade-loop/ui/components/button";
import { ReviewScoreBoard } from "./review-score-board";
import { StreamingText } from "./streaming-text";

export type ReviewPanelState =
	| { status: "idle" }
	| { status: "loading" }
	| { status: "done"; review: ReviewResult }
	| { status: "error"; message: string };

interface AiReviewPanelProps {
	onRegenerate: () => void;
	onRetry: () => void;
	state: ReviewPanelState;
}

export function AiReviewPanel({
	onRegenerate,
	onRetry,
	state,
}: AiReviewPanelProps) {
	if (state.status === "idle") {
		return (
			<div className="rounded-xl border-2 border-dashed p-8 text-center text-muted-foreground text-sm">
				填写复盘理由后，点击「生成 AI 复盘」
			</div>
		);
	}

	if (state.status === "loading") {
		return (
			<div className="rounded-xl border p-6">
				<StreamingText
					className="text-muted-foreground"
					text="AI 正在分析交易数据..."
				/>
				<p className="mt-2 text-muted-foreground text-xs">通常需要 10-30 秒</p>
			</div>
		);
	}

	if (state.status === "error") {
		const isTimeout = state.message.includes("timeout");
		return (
			<div
				className={`rounded-xl border p-6 ${isTimeout ? "bg-orange-50" : "bg-red-50"}`}
			>
				<p
					className={`font-medium text-sm ${isTimeout ? "text-orange-700" : "text-red-700"}`}
				>
					{isTimeout ? "生成超时（30s）" : "生成失败"}
				</p>
				<p className="mt-1 text-muted-foreground text-xs">{state.message}</p>
				<Button
					className="mt-3"
					onClick={onRetry}
					size="sm"
					type="button"
					variant="outline"
				>
					重试
				</Button>
			</div>
		);
	}

	return (
		<div className="rounded-xl border p-5">
			<ReviewScoreBoard onRegenerate={onRegenerate} review={state.review} />
		</div>
	);
}

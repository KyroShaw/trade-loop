import { Button } from "@trade-loop/ui/components/button";
import { useState } from "react";

interface ReviewReasonFormProps {
	entryReasonDefault?: string | null;
	exitReasonDefault?: string | null;
	isPending: boolean;
	onSubmit: (values: { entryReason: string; exitReason: string }) => void;
}

export function ReviewReasonForm({
	entryReasonDefault,
	exitReasonDefault,
	isPending,
	onSubmit,
}: ReviewReasonFormProps) {
	const [entryReason, setEntryReason] = useState(entryReasonDefault ?? "");
	const [exitReason, setExitReason] = useState(exitReasonDefault ?? "");
	const [inlineError, setInlineError] = useState<string | null>(null);

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		if (!(entryReason.trim() || exitReason.trim())) {
			setInlineError("请至少填写开仓理由或平仓理由");
			return;
		}
		setInlineError(null);
		onSubmit({ entryReason, exitReason });
	}

	return (
		<form className="space-y-4" onSubmit={handleSubmit}>
			<div className="space-y-2">
				<label className="font-medium text-sm" htmlFor="entry-reason">
					开仓理由
					{entryReasonDefault && (
						<span className="ml-1 text-muted-foreground text-xs">
							（已从关联计划预填）
						</span>
					)}
				</label>
				<textarea
					className="w-full rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
					disabled={isPending}
					id="entry-reason"
					onChange={(e) => setEntryReason(e.target.value)}
					placeholder="描述开仓逻辑、信号或判断依据..."
					rows={3}
					value={entryReason}
				/>
			</div>

			<div className="space-y-2">
				<label className="font-medium text-sm" htmlFor="exit-reason">
					平仓理由
					<span className="ml-1 text-muted-foreground text-xs">（选填）</span>
				</label>
				<textarea
					className="w-full rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
					disabled={isPending}
					id="exit-reason"
					onChange={(e) => setExitReason(e.target.value)}
					placeholder="描述平仓原因..."
					rows={3}
					value={exitReason}
				/>
			</div>

			{inlineError && <p className="text-red-600 text-sm">{inlineError}</p>}

			<Button disabled={isPending} type="submit">
				{isPending ? "生成中..." : "生成 AI 复盘"}
			</Button>
		</form>
	);
}

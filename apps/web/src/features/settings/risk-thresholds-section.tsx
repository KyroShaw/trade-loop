import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@trade-loop/ui/components/button";
import { Input } from "@trade-loop/ui/components/input";
import { Label } from "@trade-loop/ui/components/label";
import { Skeleton } from "@trade-loop/ui/components/skeleton";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { trpc, trpcClient } from "@/utils/trpc";

interface RiskThresholds {
	consecutiveLossThreshold: number;
	consecutiveWinThreshold: number;
	dailyLossLimitPercent: number;
	highFreqTradeCount: number;
	positionSizeLimitPercent: number;
}

const DEFAULTS: RiskThresholds = {
	consecutiveLossThreshold: 3,
	consecutiveWinThreshold: 5,
	dailyLossLimitPercent: 5,
	positionSizeLimitPercent: 20,
	highFreqTradeCount: 10,
};

export function RiskThresholdsSection() {
	const queryClient = useQueryClient();
	const [values, setValues] = useState<RiskThresholds>(DEFAULTS);

	const thresholds = useQuery(trpc.settings.getRiskThresholds.queryOptions());

	useEffect(() => {
		if (thresholds.data) {
			setValues(thresholds.data);
		}
	}, [thresholds.data]);

	const saveMutation = useMutation({
		mutationFn: (input: RiskThresholds) =>
			trpcClient.settings.setRiskThresholds.mutate(input),
		onSuccess: () => {
			toast.success("保存成功");
			queryClient.invalidateQueries({
				queryKey: trpc.settings.getRiskThresholds.queryKey(),
			});
		},
		onError: () => {
			toast.error("保存失败，请重试");
		},
	});

	const skeletonKeys = [
		"skel-loss",
		"skel-win",
		"skel-daily",
		"skel-position",
		"skel-freq",
	];

	if (thresholds.isLoading) {
		return (
			<div className="space-y-3 rounded-xl border p-6">
				<Skeleton className="h-5 w-32" />
				{skeletonKeys.map((k) => (
					<Skeleton className="h-10 w-full" key={k} />
				))}
			</div>
		);
	}

	const fields: Array<{
		key: keyof RiskThresholds;
		label: string;
		unit: string;
		isInt: boolean;
	}> = [
		{
			key: "consecutiveLossThreshold",
			label: "连续亏损触发阈值",
			unit: "笔",
			isInt: true,
		},
		{
			key: "consecutiveWinThreshold",
			label: "连续盈利触发阈值",
			unit: "笔",
			isInt: true,
		},
		{
			key: "dailyLossLimitPercent",
			label: "单日最大亏损",
			unit: "%",
			isInt: false,
		},
		{
			key: "positionSizeLimitPercent",
			label: "最大单笔仓位",
			unit: "%",
			isInt: false,
		},
		{
			key: "highFreqTradeCount",
			label: "高频交易次数（24h）",
			unit: "笔",
			isInt: true,
		},
	];

	return (
		<div className="space-y-4 rounded-xl border p-6">
			<h2 className="font-semibold text-lg">风险阈值配置</h2>

			<div className="space-y-3">
				{fields.map(({ key, label, unit, isInt }) => (
					<div className="flex items-center justify-between" key={key}>
						<Label className="flex-1" htmlFor={key}>
							{label}
						</Label>
						<div className="flex items-center gap-2">
							<Input
								className="w-24 text-center"
								id={key}
								min={0}
								onChange={(e) => {
									const parsed = isInt
										? Number.parseInt(e.target.value, 10)
										: Number.parseFloat(e.target.value);
									if (!Number.isNaN(parsed)) {
										setValues((prev) => ({ ...prev, [key]: parsed }));
									}
								}}
								step={isInt ? 1 : 0.01}
								type="number"
								value={values[key]}
							/>
							<span className="w-4 text-muted-foreground text-sm">{unit}</span>
						</div>
					</div>
				))}
			</div>

			<Button
				disabled={saveMutation.isPending}
				onClick={() => saveMutation.mutate(values)}
			>
				{saveMutation.isPending ? "保存中..." : "保存风险阈值"}
			</Button>
		</div>
	);
}

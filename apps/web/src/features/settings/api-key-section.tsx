import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@trade-loop/ui/components/button";
import { Input } from "@trade-loop/ui/components/input";
import { Label } from "@trade-loop/ui/components/label";
import { Skeleton } from "@trade-loop/ui/components/skeleton";
import { useState } from "react";
import { toast } from "sonner";

import { trpc, trpcClient } from "@/utils/trpc";

export function ApiKeySection() {
	const queryClient = useQueryClient();
	const [isEditing, setIsEditing] = useState(false);
	const [apiKey, setApiKey] = useState("");
	const [apiSecret, setApiSecret] = useState("");

	const status = useQuery(trpc.settings.getBinanceApiStatus.queryOptions());

	const saveMutation = useMutation({
		mutationFn: (input: { apiKey: string; apiSecret: string }) =>
			trpcClient.settings.setBinanceApi.mutate(input),
		onSuccess: () => {
			toast.success("保存成功");
			setIsEditing(false);
			setApiKey("");
			setApiSecret("");
			queryClient.invalidateQueries({
				queryKey: trpc.settings.getBinanceApiStatus.queryKey(),
			});
		},
		onError: () => {
			toast.error("保存失败，请重试");
		},
	});

	const clearMutation = useMutation({
		mutationFn: () => trpcClient.settings.clearBinanceApi.mutate(),
		onSuccess: () => {
			toast.success("已清除 API 配置");
			setIsEditing(false);
			queryClient.invalidateQueries({
				queryKey: trpc.settings.getBinanceApiStatus.queryKey(),
			});
		},
		onError: () => {
			toast.error("清除失败，请重试");
		},
	});

	if (status.isLoading) {
		return (
			<div className="space-y-3 rounded-xl border p-6">
				<Skeleton className="h-5 w-32" />
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
			</div>
		);
	}

	const isConfigured = status.data?.isConfigured ?? false;
	const maskedKey = status.data?.maskedKey;

	return (
		<div className="space-y-4 rounded-xl border p-6">
			<div className="flex items-center justify-between">
				<h2 className="font-semibold text-lg">Binance API 配置</h2>
				{isConfigured && !isEditing && (
					<span className="rounded-full bg-green-100 px-2 py-0.5 font-medium text-green-700 text-xs dark:bg-green-900/30 dark:text-green-400">
						已配置
					</span>
				)}
			</div>

			{isConfigured && !isEditing ? (
				<div className="space-y-3">
					<div className="space-y-1">
						<Label>API Key</Label>
						<Input className="bg-muted" readOnly value={maskedKey ?? ""} />
					</div>
					<div className="flex gap-2">
						<Button onClick={() => setIsEditing(true)} variant="outline">
							重新配置
						</Button>
						<Button
							disabled={clearMutation.isPending}
							onClick={() => clearMutation.mutate()}
							variant="destructive"
						>
							{clearMutation.isPending ? "清除中..." : "清除配置"}
						</Button>
					</div>
				</div>
			) : (
				<div className="space-y-3">
					<div className="space-y-1">
						<Label htmlFor="api-key">API Key</Label>
						<Input
							id="api-key"
							onChange={(e) => setApiKey(e.target.value)}
							placeholder="输入 Binance API Key"
							value={apiKey}
						/>
					</div>
					<div className="space-y-1">
						<Label htmlFor="api-secret">API Secret</Label>
						<Input
							id="api-secret"
							onChange={(e) => setApiSecret(e.target.value)}
							placeholder="输入 Binance API Secret"
							type="password"
							value={apiSecret}
						/>
					</div>
					<div className="flex gap-2">
						<Button
							disabled={saveMutation.isPending || !apiKey || !apiSecret}
							onClick={() => saveMutation.mutate({ apiKey, apiSecret })}
						>
							{saveMutation.isPending ? "保存中..." : "保存"}
						</Button>
						{isConfigured && (
							<Button onClick={() => setIsEditing(false)} variant="outline">
								取消
							</Button>
						)}
					</div>
				</div>
			)}
		</div>
	);
}

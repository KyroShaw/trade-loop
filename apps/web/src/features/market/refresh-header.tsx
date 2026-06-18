import { useQueryClient } from "@tanstack/react-query";

interface RefreshHeaderProps {
	cachedAt: string | null;
	title: string;
}

function formatMinutesAgo(iso: string): string {
	const diff = Date.now() - new Date(iso).getTime();
	const minutes = Math.floor(diff / 60_000);
	if (minutes < 1) {
		return "0 分钟前";
	}
	return `${minutes} 分钟前`;
}

export function RefreshHeader({ title, cachedAt }: RefreshHeaderProps) {
	const queryClient = useQueryClient();

	const handleRefresh = () => {
		queryClient.invalidateQueries({ queryKey: ["market"] });
	};

	return (
		<div className="flex items-center justify-between">
			<h1 className="font-bold text-2xl">{title}</h1>
			<div className="flex items-center gap-3">
				{cachedAt && (
					<span className="text-muted-foreground text-xs">
						更新于 {formatMinutesAgo(cachedAt)}
					</span>
				)}
				<button
					className="rounded-lg border px-3 py-1.5 text-sm transition-colors hover:bg-muted"
					onClick={handleRefresh}
					type="button"
				>
					刷新
				</button>
			</div>
		</div>
	);
}

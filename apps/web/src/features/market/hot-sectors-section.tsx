import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@trade-loop/ui/components/skeleton";

import { trpc } from "@/utils/trpc";

import { SectorCard } from "./sector-card";
import type { TokenData } from "./token-row";

const SKELETON_KEYS = ["skel-sector-1", "skel-sector-2", "skel-sector-3"];
const HOT_SECTORS_STALE_TIME = 15 * 60 * 1000;

interface HotSectorsSectionProps {
	onTokenClick: (token: TokenData) => void;
}

export function HotSectorsSection({ onTokenClick }: HotSectorsSectionProps) {
	const { data, isLoading, isError } = useQuery({
		...trpc.market.getHotSectors.queryOptions(),
		staleTime: HOT_SECTORS_STALE_TIME,
	});

	if (isLoading) {
		return (
			<section aria-label="热门板块加载中">
				<h2 className="mb-4 font-semibold text-lg">热门板块</h2>
				<div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
					{SKELETON_KEYS.map((k) => (
						<Skeleton className="h-48 rounded-xl" key={k} />
					))}
				</div>
			</section>
		);
	}

	if (isError || !data) {
		return (
			<section aria-label="热门板块">
				<h2 className="mb-4 font-semibold text-lg">热门板块</h2>
				<p className="rounded-xl border p-6 text-center text-muted-foreground">
					市场数据暂时不可用{" "}
					<button
						className="underline hover:no-underline"
						onClick={() => window.location.reload()}
						type="button"
					>
						[重试]
					</button>
				</p>
			</section>
		);
	}

	return (
		<section aria-label="热门板块">
			<h2 className="mb-4 font-semibold text-lg">热门板块</h2>
			<div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
				{data.sectors.map((sector) => (
					<SectorCard
						key={sector.id}
						onTokenClick={onTokenClick}
						sector={sector}
					/>
				))}
			</div>
		</section>
	);
}

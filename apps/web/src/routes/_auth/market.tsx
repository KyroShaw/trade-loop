import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { DisclaimerBanner } from "@trade-loop/ui/components/disclaimer-banner";
import { useState } from "react";
import { HotSectorsSection } from "@/features/market/hot-sectors-section";
import { MacroEventsSection } from "@/features/market/macro-events-section";
import { RefreshHeader } from "@/features/market/refresh-header";
import { TokenActionSheet } from "@/features/market/token-action-sheet";
import type { TokenData } from "@/features/market/token-row";
import { trpc } from "@/utils/trpc";

export const Route = createFileRoute("/_auth/market")({
	component: MarketPage,
});

const HOT_SECTORS_STALE_TIME = 15 * 60 * 1000;

function MarketPage() {
	const [selectedToken, setSelectedToken] = useState<TokenData | null>(null);

	const { data: sectorsData } = useQuery({
		...trpc.market.getHotSectors.queryOptions(),
		staleTime: HOT_SECTORS_STALE_TIME,
	});

	return (
		<>
			<DisclaimerBanner />
			<div className="mx-auto max-w-5xl space-y-8 px-4 py-6">
				<RefreshHeader
					cachedAt={sectorsData?.cachedAt ?? null}
					title="行情调研"
				/>
				<HotSectorsSection onTokenClick={setSelectedToken} />
				<MacroEventsSection />
			</div>
			<TokenActionSheet
				onClose={() => setSelectedToken(null)}
				token={selectedToken}
			/>
		</>
	);
}

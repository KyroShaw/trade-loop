import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@trade-loop/ui/components/skeleton";

import { trpc } from "@/utils/trpc";

import { MacroEventCard } from "./macro-event-card";

const SKELETON_KEYS = ["skel-event-1", "skel-event-2", "skel-event-3"];
const MACRO_EVENTS_STALE_TIME = 60 * 60 * 1000;

export function MacroEventsSection() {
	const { data, isLoading, isError } = useQuery({
		...trpc.market.getMacroEvents.queryOptions(),
		staleTime: MACRO_EVENTS_STALE_TIME,
	});

	if (isLoading) {
		return (
			<section aria-label="宏观事件加载中">
				<h2 className="mb-4 font-semibold text-lg">宏观事件</h2>
				<div className="space-y-3">
					{SKELETON_KEYS.map((k) => (
						<Skeleton className="h-28 rounded-xl" key={k} />
					))}
				</div>
			</section>
		);
	}

	if (isError || !data) {
		return (
			<section aria-label="宏观事件">
				<h2 className="mb-4 font-semibold text-lg">宏观事件</h2>
				<p className="rounded-xl border p-6 text-center text-muted-foreground">
					宏观事件数据暂时不可用
				</p>
			</section>
		);
	}

	return (
		<section aria-label="宏观事件">
			<h2 className="mb-4 font-semibold text-lg">宏观事件</h2>

			{data.events.length === 0 ? (
				<p className="rounded-xl border p-6 text-center text-muted-foreground">
					暂无近期宏观事件
				</p>
			) : (
				<div className="space-y-3">
					{data.events.map((event) => (
						<MacroEventCard event={event} key={event.id} />
					))}
				</div>
			)}
		</section>
	);
}

import type {
	ConsecutiveStreak,
	EquityDataPoint,
} from "@trade-loop/api/routers/equity";
import { Skeleton } from "@trade-loop/ui/components/skeleton";
import {
	CartesianGrid,
	Line,
	LineChart,
	ReferenceArea,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";

interface TooltipPayloadItem {
	payload: EquityDataPoint;
}

interface CustomTooltipProps {
	active?: boolean;
	label?: string;
	payload?: TooltipPayloadItem[];
}

function CustomTooltip({ active, label, payload }: CustomTooltipProps) {
	if (!(active && payload?.[0])) {
		return null;
	}

	const point = payload[0].payload;

	return (
		<div className="rounded-lg border bg-background p-3 text-sm shadow-md">
			<p className="mb-1 font-medium">{label}</p>
			<p className="text-muted-foreground text-xs">
				累计盈亏：
				<span
					className={
						point.cumulativePnl >= 0 ? "text-green-600" : "text-red-600"
					}
				>
					{point.cumulativePnl >= 0 ? "+" : ""}
					{point.cumulativePnl.toFixed(2)} USDT
				</span>
			</p>
			<p className="text-muted-foreground text-xs">
				当日盈亏：
				<span
					className={point.dailyPnl >= 0 ? "text-green-600" : "text-red-600"}
				>
					{point.dailyPnl >= 0 ? "+" : ""}
					{point.dailyPnl.toFixed(2)} USDT
				</span>
			</p>
			{point.ordersOnDate.length > 0 && (
				<div className="mt-1 border-t pt-1">
					{point.ordersOnDate.slice(0, 3).map((o) => (
						<p className="text-muted-foreground text-xs" key={o.id}>
							{o.symbol}:{" "}
							{o.pnl === null
								? "—"
								: `${o.pnl >= 0 ? "+" : ""}${o.pnl.toFixed(2)}`}
						</p>
					))}
					{point.ordersOnDate.length > 3 && (
						<p className="text-muted-foreground text-xs">
							+{point.ordersOnDate.length - 3} 笔
						</p>
					)}
				</div>
			)}
		</div>
	);
}

interface EquityCurveChartProps {
	consecutiveStreaks: ConsecutiveStreak[];
	dataPoints: EquityDataPoint[];
	isLoading: boolean;
}

export function EquityCurveChart({
	consecutiveStreaks,
	dataPoints,
	isLoading,
}: EquityCurveChartProps) {
	if (isLoading) {
		return <Skeleton className="h-56 w-full rounded-xl" />;
	}

	if (dataPoints.length === 0) {
		return (
			<div className="flex h-56 items-center justify-center rounded-xl border text-muted-foreground text-sm">
				该时间段内暂无交易
			</div>
		);
	}

	const lossStreaks = consecutiveStreaks.filter((s) => s.type === "loss");

	return (
		<ResponsiveContainer height={224} width="100%">
			<LineChart
				data={dataPoints}
				margin={{ bottom: 0, left: 0, right: 8, top: 4 }}
			>
				<CartesianGrid strokeDasharray="3 3" vertical={false} />
				<XAxis
					dataKey="date"
					tick={{ fontSize: 11 }}
					tickFormatter={(v: string) => v.slice(5)}
					tickLine={false}
				/>
				<YAxis
					tick={{ fontSize: 11 }}
					tickFormatter={(v: number) => `${v.toFixed(0)}`}
					tickLine={false}
					width={55}
				/>
				<Tooltip content={<CustomTooltip />} />
				{lossStreaks.map((s) => (
					<ReferenceArea
						fill="#fef2f2"
						fillOpacity={0.8}
						key={s.startDate}
						x1={s.startDate}
						x2={s.endDate}
					/>
				))}
				<Line
					dataKey="cumulativePnl"
					dot={false}
					stroke="#22c55e"
					strokeWidth={2}
					type="monotone"
				/>
			</LineChart>
		</ResponsiveContainer>
	);
}

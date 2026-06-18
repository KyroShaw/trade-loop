import type { TradePlan } from "@trade-loop/api/routers/trade-plan";

const STATUS_LABELS: Record<TradePlan["status"], string> = {
	active: "进行中",
	cancelled: "已取消",
	completed: "已完成",
};

const STATUS_CLASSES: Record<TradePlan["status"], string> = {
	active: "bg-green-100 text-green-800",
	cancelled: "bg-gray-100 text-gray-600",
	completed: "bg-blue-100 text-blue-800",
};

interface PlanStatusBadgeProps {
	status: TradePlan["status"];
}

export function PlanStatusBadge({ status }: PlanStatusBadgeProps) {
	return (
		<span
			className={`rounded-full px-2 py-0.5 font-medium text-xs ${STATUS_CLASSES[status]}`}
		>
			{STATUS_LABELS[status]}
		</span>
	);
}

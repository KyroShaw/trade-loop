import { createFileRoute } from "@tanstack/react-router";

import { ApiKeySection } from "@/features/settings/api-key-section";
import { RiskThresholdsSection } from "@/features/settings/risk-thresholds-section";

export const Route = createFileRoute("/_auth/settings")({
	component: SettingsPage,
});

function SettingsPage() {
	return (
		<div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
			<h1 className="font-bold text-2xl">设置</h1>
			<ApiKeySection />
			<RiskThresholdsSection />
		</div>
	);
}

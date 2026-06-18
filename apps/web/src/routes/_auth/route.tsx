import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { RiskAlertModal } from "@/features/risk-alert/risk-alert-modal";
import { authClient } from "@/lib/auth-client";

export const Route = createFileRoute("/_auth")({
	component: AuthLayout,
	beforeLoad: async () => {
		const session = await authClient.getSession();
		if (!session.data) {
			throw redirect({
				to: "/login",
			});
		}
		return { session };
	},
});

function AuthLayout() {
	return (
		<>
			<Outlet />
			<RiskAlertModal />
		</>
	);
}

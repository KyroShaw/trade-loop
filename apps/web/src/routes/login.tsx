import { createFileRoute, redirect } from "@tanstack/react-router";

import { LoginForm } from "@/features/auth/login-form";
import { authClient } from "@/lib/auth-client";

export const Route = createFileRoute("/login")({
	beforeLoad: async () => {
		const session = await authClient.getSession();
		if (session.data) {
			throw redirect({ to: "/" });
		}
	},
	component: LoginPage,
});

function LoginPage() {
	return (
		<div className="flex min-h-screen items-center justify-center">
			<div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">
				<div className="mb-6 text-center">
					<h1 className="font-bold text-2xl">trade-loop</h1>
					<p className="mt-1 text-muted-foreground text-sm">个人交易助手</p>
				</div>
				<LoginForm />
			</div>
		</div>
	);
}

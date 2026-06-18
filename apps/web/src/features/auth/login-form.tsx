import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@trade-loop/ui/components/button";
import { Input } from "@trade-loop/ui/components/input";
import { Label } from "@trade-loop/ui/components/label";
import { useState } from "react";
import z from "zod";

import { authClient } from "@/lib/auth-client";

const loginSchema = z.object({
	email: z.string().email("请输入有效的邮箱地址"),
	password: z.string().min(1, "请输入密码"),
});

export function LoginForm() {
	const navigate = useNavigate();
	const [errorMessage, setErrorMessage] = useState<string | null>(null);

	const form = useForm({
		defaultValues: { email: "", password: "" },
		onSubmit: async ({ value }) => {
			setErrorMessage(null);
			await authClient.signIn.email(
				{ email: value.email, password: value.password },
				{
					onSuccess: () => {
						navigate({ to: "/" });
					},
					onError: () => {
						setErrorMessage("邮箱或密码错误");
					},
				}
			);
		},
		validators: {
			onSubmit: loginSchema,
		},
	});

	return (
		<form.Subscribe
			selector={(state) => ({ isSubmitting: state.isSubmitting })}
		>
			{({ isSubmitting }) => (
				<form
					aria-busy={isSubmitting}
					className="space-y-4"
					onSubmit={(e) => {
						e.preventDefault();
						e.stopPropagation();
						form.handleSubmit();
					}}
				>
					{errorMessage && (
						<p className="text-destructive text-sm" role="alert">
							{errorMessage}
						</p>
					)}

					<form.Field name="email">
						{(field) => (
							<div className="space-y-2">
								<Label htmlFor={field.name}>邮箱</Label>
								<Input
									autoComplete="email"
									id={field.name}
									name={field.name}
									onBlur={field.handleBlur}
									onChange={(e) => field.handleChange(e.target.value)}
									type="email"
									value={field.state.value}
								/>
								{field.state.meta.errors.map((error) => (
									<p className="text-destructive text-sm" key={error?.message}>
										{error?.message}
									</p>
								))}
							</div>
						)}
					</form.Field>

					<form.Field name="password">
						{(field) => (
							<div className="space-y-2">
								<Label htmlFor={field.name}>密码</Label>
								<Input
									autoComplete="current-password"
									id={field.name}
									name={field.name}
									onBlur={field.handleBlur}
									onChange={(e) => field.handleChange(e.target.value)}
									type="password"
									value={field.state.value}
								/>
								{field.state.meta.errors.map((error) => (
									<p className="text-destructive text-sm" key={error?.message}>
										{error?.message}
									</p>
								))}
							</div>
						)}
					</form.Field>

					<Button
						aria-busy={isSubmitting}
						className="w-full"
						disabled={isSubmitting}
						type="submit"
					>
						{isSubmitting ? "登录中..." : "登录"}
					</Button>
				</form>
			)}
		</form.Subscribe>
	);
}

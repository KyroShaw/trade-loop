import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import type { TradePlan } from "@trade-loop/api/routers/trade-plan";
import { Button } from "@trade-loop/ui/components/button";
import { Input } from "@trade-loop/ui/components/input";
import { Label } from "@trade-loop/ui/components/label";
import { useState } from "react";
import { z } from "zod";

import { DirectionSelector } from "@/features/trade-plan/direction-selector";
import { RiskCalculatorDisplay } from "@/features/trade-plan/risk-calculator-display";
import { StopLossWarning } from "@/features/trade-plan/stop-loss-warning";
import { trpc } from "@/utils/trpc";

const searchSchema = z.object({
	symbol: z.string().optional(),
});

export const Route = createFileRoute("/_auth/trade-plans/new")({
	validateSearch: searchSchema,
	component: TradePlansNewPage,
});

const formSchema = z.object({
	direction: z.enum(["long", "short", "dca"]),
	entryPrice: z.number().nullable(),
	entryReason: z.string().min(10, "请填写开仓理由（至少 10 个字符）"),
	notes: z.string().nullable(),
	positionAmount: z.number().nullable(),
	stopLossPrice: z.number().nullable(),
	symbol: z.string().min(1, "请输入币种"),
	takeProfitPrice: z.number().nullable(),
});

function parsePrice(raw: string): number | null {
	const n = Number(raw);
	return raw.trim() === "" || Number.isNaN(n) ? null : n;
}

function TradePlansNewPage() {
	const { symbol: prefilledSymbol } = Route.useSearch();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [stopLossBlurred, setStopLossBlurred] = useState(false);

	const createMutation = useMutation(trpc.tradePlan.create.mutationOptions({}));

	const form = useForm({
		defaultValues: {
			direction: "long" as "long" | "short" | "dca",
			entryPrice: null as number | null,
			entryReason: "",
			notes: null as string | null,
			positionAmount: null as number | null,
			stopLossPrice: null as number | null,
			symbol: prefilledSymbol ?? "",
			takeProfitPrice: null as number | null,
		},
		onSubmit: async ({ value }) => {
			setSubmitError(null);
			try {
				await createMutation.mutateAsync({
					direction: value.direction as TradePlan["direction"],
					entryPrice: value.entryPrice,
					entryReason: value.entryReason,
					notes: value.notes,
					positionAmount: value.positionAmount,
					stopLossPrice: value.stopLossPrice,
					symbol: value.symbol,
					takeProfitPrice: value.takeProfitPrice,
				});
				await queryClient.invalidateQueries({
					queryKey: trpc.tradePlan.list.queryKey(),
				});
				navigate({ to: "/trade-plans" });
			} catch {
				setSubmitError("创建失败，请稍后重试");
			}
		},
		validators: { onSubmit: formSchema },
	});

	return (
		<div className="mx-auto max-w-4xl px-4 py-6">
			<div className="mb-6 flex items-center gap-3">
				<Link
					className="text-muted-foreground text-sm hover:text-foreground"
					to="/trade-plans"
				>
					← 返回
				</Link>
				<h1 className="font-bold text-2xl">创建交易计划</h1>
			</div>

			<form.Subscribe selector={(s) => ({ isSubmitting: s.isSubmitting })}>
				{({ isSubmitting }) => (
					<form
						className="grid grid-cols-1 gap-6 md:grid-cols-[3fr_2fr]"
						onSubmit={(e) => {
							e.preventDefault();
							e.stopPropagation();
							form.handleSubmit();
						}}
					>
						{/* 左列 */}
						<div className="space-y-5">
							<form.Field name="symbol">
								{(field) => (
									<div className="space-y-2">
										<Label htmlFor="symbol">币种</Label>
										<Input
											id="symbol"
											name={field.name}
											onBlur={field.handleBlur}
											onChange={(e) =>
												field.handleChange(e.target.value.toUpperCase())
											}
											readOnly={Boolean(prefilledSymbol)}
											value={field.state.value}
										/>
										{field.state.meta.errors.map((err) => (
											<p className="text-destructive text-sm" key={String(err)}>
												{String(err)}
											</p>
										))}
									</div>
								)}
							</form.Field>

							<form.Field name="direction">
								{(field) => (
									<div className="space-y-2">
										<Label>方向</Label>
										<DirectionSelector
											onChange={field.handleChange}
											value={field.state.value}
										/>
									</div>
								)}
							</form.Field>

							<form.Field name="entryReason">
								{(field) => (
									<div className="space-y-2">
										<Label htmlFor="entryReason">开仓理由（必填）</Label>
										<textarea
											className="min-h-[120px] w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
											id="entryReason"
											name={field.name}
											onBlur={field.handleBlur}
											onChange={(e) => field.handleChange(e.target.value)}
											placeholder="为什么做这笔交易？"
											value={field.state.value}
										/>
										{field.state.meta.errors.map((err) => (
											<p className="text-destructive text-sm" key={String(err)}>
												{String(err)}
											</p>
										))}
									</div>
								)}
							</form.Field>

							<form.Field name="notes">
								{(field) => (
									<div className="space-y-2">
										<Label htmlFor="notes">备注（选填）</Label>
										<textarea
											className="min-h-[80px] w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
											id="notes"
											name={field.name}
											onBlur={field.handleBlur}
											onChange={(e) =>
												field.handleChange(e.target.value || null)
											}
											value={field.state.value ?? ""}
										/>
									</div>
								)}
							</form.Field>
						</div>

						{/* 右列 */}
						<div className="space-y-4">
							<form.Field name="entryPrice">
								{(field) => (
									<div className="space-y-2">
										<Label htmlFor="entryPrice">入场价</Label>
										<Input
											id="entryPrice"
											name={field.name}
											onBlur={field.handleBlur}
											onChange={(e) =>
												field.handleChange(parsePrice(e.target.value))
											}
											placeholder="0.00"
											type="number"
											value={field.state.value ?? ""}
										/>
									</div>
								)}
							</form.Field>

							<form.Field name="takeProfitPrice">
								{(field) => (
									<div className="space-y-2">
										<Label htmlFor="takeProfitPrice">止盈价</Label>
										<Input
											id="takeProfitPrice"
											name={field.name}
											onBlur={field.handleBlur}
											onChange={(e) =>
												field.handleChange(parsePrice(e.target.value))
											}
											placeholder="0.00"
											type="number"
											value={field.state.value ?? ""}
										/>
									</div>
								)}
							</form.Field>

							<form.Field name="stopLossPrice">
								{(field) => (
									<div className="space-y-2">
										<Label htmlFor="stopLossPrice">止损价</Label>
										<Input
											id="stopLossPrice"
											name={field.name}
											onBlur={() => {
												field.handleBlur();
												setStopLossBlurred(true);
											}}
											onChange={(e) =>
												field.handleChange(parsePrice(e.target.value))
											}
											placeholder="0.00（选填）"
											type="number"
											value={field.state.value ?? ""}
										/>
									</div>
								)}
							</form.Field>

							<form.Field name="positionAmount">
								{(field) => (
									<div className="space-y-2">
										<Label htmlFor="positionAmount">仓位（USDT）</Label>
										<Input
											id="positionAmount"
											name={field.name}
											onBlur={field.handleBlur}
											onChange={(e) =>
												field.handleChange(parsePrice(e.target.value))
											}
											placeholder="0.00"
											type="number"
											value={field.state.value ?? ""}
										/>
									</div>
								)}
							</form.Field>

							<form.Subscribe
								selector={(s) => ({
									entryPrice: s.values.entryPrice,
									positionAmount: s.values.positionAmount,
									stopLossPrice: s.values.stopLossPrice,
								})}
							>
								{({ entryPrice, positionAmount, stopLossPrice }) => (
									<>
										<StopLossWarning
											show={stopLossBlurred && stopLossPrice === null}
										/>
										<RiskCalculatorDisplay
											entryPrice={entryPrice}
											positionAmount={positionAmount}
											stopLossPrice={stopLossPrice}
										/>
									</>
								)}
							</form.Subscribe>
						</div>

						<div className="flex justify-end gap-3 md:col-span-2">
							{submitError && (
								<p className="self-center text-destructive text-sm">
									{submitError}
								</p>
							)}
							<Button
								aria-busy={isSubmitting}
								disabled={isSubmitting}
								type="submit"
							>
								{isSubmitting ? "创建中..." : "确认创建"}
							</Button>
						</div>
					</form>
				)}
			</form.Subscribe>
		</div>
	);
}

import { createHmac } from "node:crypto";
import { TRPCError } from "@trpc/server";

const SPOT_BASE = "https://api.binance.com";
const FUTURES_BASE = "https://fapi.binance.com";

function signQuery(queryString: string, apiSecret: string): string {
	return createHmac("sha256", apiSecret).update(queryString).digest("hex");
}

function buildSignedUrl(
	baseUrl: string,
	path: string,
	params: Record<string, unknown>,
	apiSecret: string
): string {
	const qs = new URLSearchParams(
		Object.entries(params).map(([k, v]) => [k, String(v)])
	).toString();
	const signature = signQuery(qs, apiSecret);
	return `${baseUrl}${path}?${qs}&signature=${signature}`;
}

const RETRY_DELAYS = [100, 200, 400];

export async function binanceRequest<T>(opts: {
	apiKey: string;
	apiSecret: string;
	endpoint: string;
	market: "spot" | "futures";
	params: Record<string, unknown>;
}): Promise<T> {
	const base = opts.market === "futures" ? FUTURES_BASE : SPOT_BASE;
	const paramsWithTimestamp = { ...opts.params, timestamp: Date.now() };
	const url = buildSignedUrl(
		base,
		opts.endpoint,
		paramsWithTimestamp,
		opts.apiSecret
	);

	let lastError: Error | null = null;
	const delays = [...RETRY_DELAYS];

	const attemptRequest = async (): Promise<Response> =>
		fetch(url, {
			headers: { "X-MBX-APIKEY": opts.apiKey },
			signal: AbortSignal.timeout(15_000),
		});

	for (let attempt = 0; attempt <= delays.length; attempt++) {
		let res: Response;
		try {
			res = await attemptRequest();
		} catch (err) {
			lastError = err instanceof Error ? err : new Error(String(err));
			const delay = delays[attempt];
			if (delay !== undefined) {
				await new Promise<void>((resolve) => setTimeout(resolve, delay));
			}
			continue;
		}

		if (res.status === 401) {
			throw new TRPCError({
				code: "UNAUTHORIZED",
				message: "Binance API Key 无效，请检查配置",
			});
		}

		if (res.status === 429) {
			const delay = delays[attempt];
			if (delay !== undefined) {
				await new Promise<void>((resolve) => setTimeout(resolve, delay));
				continue;
			}
			throw new TRPCError({
				code: "TOO_MANY_REQUESTS",
				message: "同步受限，请稍后重试",
			});
		}

		if (!res.ok) {
			throw new TRPCError({
				code: "INTERNAL_SERVER_ERROR",
				message: `Binance API 错误: ${res.status}`,
			});
		}

		return res.json() as Promise<T>;
	}

	throw new TRPCError({
		code: "INTERNAL_SERVER_ERROR",
		message: lastError?.message ?? "Binance 请求失败",
	});
}

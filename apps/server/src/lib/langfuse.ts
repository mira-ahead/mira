import { LangfuseSpanProcessor } from "@langfuse/otel";
import {
	setLangfuseTracerProvider,
	startActiveObservation,
} from "@langfuse/tracing";
import { LangfuseVercelAiSdkIntegration } from "@langfuse/vercel-ai-sdk";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { BasicTracerProvider } from "@opentelemetry/sdk-trace-base";
import { registerTelemetry } from "ai";

import { ENV } from "../env.server";

const { LANGFUSE_PUBLIC_KEY: publicKey, LANGFUSE_SECRET_KEY: secretKey } = ENV;

const processor =
	publicKey && secretKey
		? new LangfuseSpanProcessor({
				publicKey,
				secretKey,
				baseUrl: ENV.LANGFUSE_BASE_URL,
				environment: ENV.NODE_ENV,
				exportMode: "immediate",
			})
		: undefined;

if (processor) {
	context.setGlobalContextManager(
		new AsyncLocalStorageContextManager().enable(),
	);
	const provider = new BasicTracerProvider({ spanProcessors: [processor] });
	setLangfuseTracerProvider(provider);
	registerTelemetry(
		new LangfuseVercelAiSdkIntegration({
			tracer: provider.getTracer("mira-server"),
		}),
	);
}

export async function flushTraces() {
	await processor
		?.forceFlush()
		.catch((error) => console.warn("Langfuse flush failed", error));
}

export const observeHandoff = <T>(
	name: string,
	metadata: Record<string, string>,
	run: () => Promise<T>,
	describe?: (result: T) => Record<string, string>,
): Promise<T> =>
	processor
		? startActiveObservation(
				name,
				async (span) => {
					span.update({ metadata });
					const result = await run();
					if (describe) span.update({ metadata: describe(result) });
					return result;
				},
				{ asType: "agent" },
			)
		: run();

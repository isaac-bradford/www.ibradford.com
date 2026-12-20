import {
	CreateWebWorkerMLCEngine,
	type ChatCompletionMessageParam,
	type InitProgressReport,
	type WebWorkerMLCEngine,
} from "@mlc-ai/web-llm";

import { SYSTEM_PROMPT } from "./system-prompt.ts";

/* ==================== Constants ==================== */
const MODEL_ID = "Hermes-3-Llama-3.2-3B-q4f16_1-MLC";
const MAX_HISTORY_MESSAGES = 16;
const FALLBACK_REPLY = "DATA INSUFFICIENT. SHALL WE PLAY A GAME?";
const ENGINE_NOT_STARTED_ERROR = "WOPR engine has not been started";

/* ==================== State ==================== */
let enginePromise: Promise<WebWorkerMLCEngine> | null = null;
let ready = false;
let loadPercent = 0;
let progressListener: ((percent: number) => void) | null = null;

/* ==================== Progress & Lifecycle ==================== */
const handleInitProgress = (report: InitProgressReport): void => {
	const percent = Math.round(Math.min(1, Math.max(0, report.progress)) * 100);
	loadPercent = Math.max(loadPercent, percent);
	progressListener?.(loadPercent);
};

export const isEngineReady = (): boolean => ready;

export const startEngine = (): Promise<WebWorkerMLCEngine> => {
	ready = false;
	loadPercent = 0;

	const pending = CreateWebWorkerMLCEngine(
		new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
		MODEL_ID,
		{ initProgressCallback: handleInitProgress },
	).then((engine) => {
		ready = true;
		loadPercent = 100;
		return engine;
	});

	// Prevent unhandled rejection warnings if initialization fails during the intro sequence
	pending.catch(() => {});
	enginePromise = pending;
	return pending;
};

export const waitForEngine = async (
	onProgress: (percent: number) => void,
): Promise<WebWorkerMLCEngine> => {
	if (!enginePromise) {
		throw new Error(ENGINE_NOT_STARTED_ERROR);
	}

	progressListener = onProgress;
	onProgress(loadPercent);
	try {
		return await enginePromise;
	} finally {
		progressListener = null;
	}
};

/* ==================== Chat Completion ==================== */
export const getReply = async (
	history: readonly ChatCompletionMessageParam[],
	onChunk: (chunk: string) => void,
): Promise<string> => {
	if (!enginePromise) {
		throw new Error(ENGINE_NOT_STARTED_ERROR);
	}

	const engine = await enginePromise;
	// Always prepend the system prompt and bound recent turns
	const contextMessages: ChatCompletionMessageParam[] = [
		{ role: "system", content: SYSTEM_PROMPT },
		...history.slice(-MAX_HISTORY_MESSAGES),
	];

	const stream = await engine.chat.completions.create({
		messages: contextMessages,
		temperature: 0.4,
		top_p: 0.85,
		max_tokens: 140,
		frequency_penalty: 0.2,
		presence_penalty: 0.1,
		stream: true,
	});

	let reply = "";
	for await (const chunk of stream) {
		const raw = chunk.choices[0]?.delta.content ?? "";
		if (!raw) continue;

		// Strip leading whitespace before the first visible character
		const text = (reply ? raw : raw.trimStart()).toUpperCase();
		if (!text) continue;

		reply += text;
		onChunk(text);
	}

	reply = reply.trimEnd();
	if (!reply) {
		onChunk(FALLBACK_REPLY);
		return FALLBACK_REPLY;
	}
	return reply;
};

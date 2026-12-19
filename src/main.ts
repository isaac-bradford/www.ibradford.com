import {
	CreateWebWorkerMLCEngine,
	WebWorkerMLCEngine,
	type ChatCompletionMessageParam,
	type InitProgressReport,
} from "@mlc-ai/web-llm";

import { SYSTEM_PROMPT } from "./system-prompt.ts";

import {
	type ScreenLine,
	type Screen,
	SCREEN_1,
	SCREEN_2_HEADER,
	SCREEN_2_FLASH,
	SCREEN_2_BODY,
	SCREEN_3,
	SCREEN_4,
	SCREEN_5,
	SCREEN_6,
	CUTAWAY_BURSTS,
} from "./screen-templates.ts";

// Types
type Status = "AUTH" | "CONNECTING" | "CHAT";

// Helpers
const requireElement = <T extends Element>(selector: string): T => {
	const element = document.querySelector<T>(selector);
	if (!element) {
		throw new Error(`Missing required DOM element: ${selector}`);
	}
	return element;
};

// HTML Elements
const body = document.body;
const terminal = requireElement<HTMLElement>("#terminal");
const output = requireElement<HTMLDivElement>("#output");
const form = requireElement<HTMLFormElement>("#prompt-form");
const promptLabel = requireElement<HTMLLabelElement>("#prompt-label");
const typedText = requireElement<HTMLSpanElement>("#typed-text");
const promptInput = requireElement<HTMLInputElement>("#prompt-input");

// Constants
const PASSWORD = "Joshua";
const INVALID_PASSWORD_MESSAGE = "IDENTIFICATION NOT RECOGNIZED BY SYSTEM";
const PASSWORD_HINTS = ["NAME", "TITLE OF WEBPAGE", "Joshua"];
const GREETING = "GREETINGS PROFESSOR FALKEN.";
const LINK_PROGRESS_PREFIX = "ESTABLISHING LINK TO WOPR";
const LINK_FAILED_MESSAGE = "UNABLE TO ESTABLISH LINK TO WOPR.";
const FALLBACK_REPLY = "DATA INSUFFICIENT. SHALL WE PLAY A GAME?";
const MODEL_ID = "Hermes-3-Llama-3.2-3B-q4f16_1-MLC";
const MAX_HISTORY_MESSAGES = 16;
const CHARS_PER_SECOND = 20;
const TEXT_OUTPUT_RATE = 1000 / CHARS_PER_SECOND;
const PAUSE_TIME = 500;
const RESUME_REGEX =
	/(?<![\p{L}\p{N}])(?:isaac(?:['’]?s)?|r[eé]sum[eé]s?|cv|i?bradford)(?![\p{L}\p{N}])/iu;

// Variables
let mode: Status = "AUTH";
let enginePromise: Promise<WebWorkerMLCEngine>;
let isEngineReady = false;
let loadPercent = 0;
let progressLine: HTMLParagraphElement | null = null;

const messages: ChatCompletionMessageParam[] = [];

let attemptCount = 0;
let isLocked = false;

// Focus
body.addEventListener("click", () => promptInput.focus());

// Visible input - real input element is hidden for easier custom caret alignment
promptInput.addEventListener("input", () => {
	typedText.textContent = promptInput.value;
});

// Prompt form submission
form.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (isLocked) return;

	const formData = new FormData(form);
	const promptData = String(formData.get("prompt-input") ?? "").trim();

	isLocked = true;
	form.reset();
	typedText.textContent = "";

	if (RESUME_REGEX.test(promptData)) {
		window.location.href = "/resume";
		return;
	}

	if (mode === "AUTH") {
		if (promptData === PASSWORD) {
			mode = "CONNECTING";
			enginePromise = runWorker();

			promptInput.readOnly = true;
			promptLabel.hidden = true;

			createLine(output).textContent = `LOGON: ${PASSWORD}`;
			await sleep(PAUSE_TIME);

			await logon(enginePromise);

			promptInput.readOnly = false;
		} else {
			form.hidden = true;
			await addLogonAttempt(promptData);
			await sleep(PAUSE_TIME);
			form.hidden = false;
		}
	} else if (mode === "CHAT") {
		if (promptData !== "" && promptData !== null) {
			form.hidden = true;

			const userMessageDiv = document.createElement("div");
			userMessageDiv.className = "message";
			output.append(userMessageDiv);

			messages.push({ role: "user", content: promptData });
			createLine(userMessageDiv).textContent = promptData;

			const assistantMessageDiv = document.createElement("div");
			assistantMessageDiv.className = "message";
			output.append(assistantMessageDiv);

			let reply = "SYSTEM ERROR. PLEASE TRY AGAIN.";
			try {
				reply = await getReply(messages);
				messages.push({ role: "assistant", content: reply });
			} catch (error) {
				console.error("WebLLM error:", error);
			}
			const line = createLine(assistantMessageDiv);
			await typeLine(reply, line);

			form.hidden = false;
		}
	}

	terminal.scrollTop = terminal.scrollHeight;
	isLocked = false;
	promptInput.focus();
});

// Timer
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const typeLine = async (text: string, element: HTMLElement) => {
	for (const char of text) {
		element.textContent += char;
		terminal.scrollTop = terminal.scrollHeight;
		await sleep(TEXT_OUTPUT_RATE);
	}
};

// Create new paragraph and append it to element
const createLine = (element: HTMLElement) => {
	const p = document.createElement("p");
	element.append(p);
	return p;
};

// Authentication and output
const addLogonAttempt = async (promptInput: string) => {
	const hintIndex = Math.min(attemptCount++, PASSWORD_HINTS.length - 1);
	const hint = PASSWORD_HINTS[hintIndex];

	const logonAttempt = document.createElement("div");
	logonAttempt.className = "message";
	output.append(logonAttempt);

	createLine(logonAttempt).textContent = `LOGON: ${promptInput}`;

	const lines = [INVALID_PASSWORD_MESSAGE, `HINT: ${hint}`];

	for (const text of lines) {
		const line = createLine(logonAttempt);
		await typeLine(text, line);
	}
};

// Render a single screen line
const buildLine = (line: ScreenLine) => {
	const p = document.createElement("p");

	if (line.length === 0 || (line.length === 1 && line[0] === "")) {
		p.textContent = "\u00A0"; // No-break space
		return p;
	}

	for (const seg of line) {
		if (typeof seg === "string") {
			p.append(seg);
		} else {
			const span = document.createElement("span");
			span.className = "crt-invert";
			span.textContent = seg.text;
			p.append(span);
		}
	}

	return p;
};

const renderScreen = (lines: Screen) => {
	output.replaceChildren(...lines.map(buildLine));
};

// Load LLM and screens
const logon = async (enginePromise: Promise<WebWorkerMLCEngine>) => {
	// Finish the ~2.4s post-Enter pause while keeping the caret on the blank line
	await sleep(1900);
	form.hidden = true;

	// 00:04.6 – 00:05.3: Screen clears to black
	output.classList.add("transition-screen");
	output.replaceChildren();
	terminal.classList.remove("logon-screen");
	await sleep(700);

	// 00:05.3 – 00:05.8: Screen 1 + blank flash
	renderScreen(SCREEN_1);
	await sleep(300);
	output.replaceChildren();
	await sleep(200);

	// 00:05.8 – 00:06.4: Screen 2 (brief flash, then rapid line-by-line paint)
	renderScreen(SCREEN_2_FLASH);
	await sleep(120);

	renderScreen(SCREEN_2_HEADER);
	for (const line of SCREEN_2_BODY) {
		output.append(buildLine(line));
		await sleep(50);
	}
	await sleep(90);

	// 00:06.5 – 00:06.8: Screen 3 + blank flash
	renderScreen(SCREEN_3);
	await sleep(200);
	output.replaceChildren();
	await sleep(100);

	// 00:06.8 – 00:07.5: Screen 4 & Screen 5
	renderScreen(SCREEN_4);
	await sleep(400);
	renderScreen(SCREEN_5);
	await sleep(200);

	// 00:07.5 – 00:11.6: Cutaway relay bursts
	for (const step of CUTAWAY_BURSTS) {
		if (step.screen) {
			renderScreen(step.screen);
		} else {
			output.replaceChildren();
		}
		await sleep(step.ms);
	}

	// 00:11.7 – 00:12.5: Screen 6 (NORAD)
	renderScreen(SCREEN_6);
	await sleep(800);

	// 00:12.5 – 00:17.2: WOPR blackout, then live load progress if still initializing
	output.replaceChildren();
	output.classList.remove("transition-screen");

	if (!isEngineReady) {
		const progressBlock = document.createElement("div");
		progressBlock.className = "message";
		output.append(progressBlock);

		progressLine = createLine(progressBlock);
		progressLine.textContent = formatProgressText(loadPercent);

		try {
			await enginePromise;
		} catch (error) {
			progressLine.textContent = LINK_FAILED_MESSAGE;
			progressLine = null;
			throw error;
		}

		progressLine.textContent = formatProgressText(100);
		await sleep(250);
		progressLine = null;
		output.replaceChildren();
	} else {
		await enginePromise;
	}
	await sleep(2000);

	// 00:18.4 – 00:20.2: Greeting
	const greeting = document.createElement("div");
	greeting.className = "message";
	output.append(greeting);

	const greetingLine = createLine(greeting);
	messages.push(
		{ role: "user", content: `LOGON: ${PASSWORD}` },
		{ role: "assistant", content: GREETING },
	);
	await typeLine(GREETING, greetingLine);

	// Drop to fresh prompt line ready for interactive chat
	await sleep(250);
	mode = "CHAT";
	form.hidden = false;
};

const formatProgressText = (percent: number): string =>
	`${LINK_PROGRESS_PREFIX} (${percent}%)`;

const handleInitProgress = (report: InitProgressReport): void => {
	const percent = Math.round(Math.min(1, Math.max(0, report.progress)) * 100);
	loadPercent = Math.max(loadPercent, percent);
	if (progressLine) {
		progressLine.textContent = formatProgressText(loadPercent);
	}
};

const runWorker = (): Promise<WebWorkerMLCEngine> => {
	isEngineReady = false;
	loadPercent = 0;

	return CreateWebWorkerMLCEngine(
		new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
		MODEL_ID,
		{ initProgressCallback: handleInitProgress },
	).then((engine) => {
		isEngineReady = true;
		loadPercent = 100;
		return engine;
	});
};

const getReply = async (history: readonly ChatCompletionMessageParam[]) => {
	const engine = await enginePromise;
	// Always prepend the system prompt and bound recent turns
	const contextMessages: ChatCompletionMessageParam[] = [
		{ role: "system", content: SYSTEM_PROMPT },
		...history.slice(-MAX_HISTORY_MESSAGES),
	];

	const chunks = await engine.chat.completions.create({
		messages: contextMessages,
		temperature: 0.4,
		top_p: 0.85,
		max_tokens: 140,
		frequency_penalty: 0.2,
		presence_penalty: 0.1,
		stream: true,
	});

	let reply = "";
	for await (const chunk of chunks) {
		reply += chunk.choices[0]?.delta.content || "";
	}

	return reply.trim().toUpperCase() || FALLBACK_REPLY;
};

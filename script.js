import { CreateWebWorkerMLCEngine } from "@mlc-ai/web-llm";

import { SYSTEM_PROMPT } from "./system-prompt.js";

import {
	SCREEN_1,
	SCREEN_2_HEADER,
	SCREEN_2_FLASH,
	SCREEN_2_BODY,
	SCREEN_3,
	SCREEN_4,
	SCREEN_5,
	SCREEN_6,
	CUTAWAY_BURSTS,
} from "./screen-templates.js";

// HTML Elements
const body = document.body;
const terminal = document.getElementById("terminal");
const output = document.getElementById("output");
const form = document.getElementById("prompt-form");
const promptLabel = document.getElementById("prompt-label");
const typedText = document.getElementById("typed-text");
const promptInput = document.getElementById("prompt-input");

// Constants
const STATUS = Object.freeze({
	AUTH: "AUTH",
	CONNECTING: "CONNECTING",
	CHAT: "CHAT",
});
const PASSWORD = "Joshua";
const INVALID_PASSWORD_MESSAGE = "IDENTIFICATION NOT RECOGNIZED BY SYSTEM";
const PASSWORD_HINTS = ["NAME", "TITLE OF WEBPAGE", "Joshua"];
const GREETING = "GREETINGS PROFESSOR FALKEN.";
const MODEL_ID = "Hermes-3-Llama-3.2-3B-q4f16_1-MLC";
const MAX_HISTORY_MESSAGES = 16;
const CHARS_PER_SECOND = 20;
const TEXT_OUTPUT_RATE = 1000 / CHARS_PER_SECOND;
const PAUSE_TIME = 500;
const RESUME_REGEX =
	/(?<![\p{L}\p{N}])(?:isaac(?:['’]?s)?|r[eé]sum[eé]s?|cv|i?bradford)(?![\p{L}\p{N}])/iu;

// Variables
let mode = STATUS.AUTH;
let enginePromise = null;
let messages = [{ role: "system", content: SYSTEM_PROMPT }];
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

	if (mode === STATUS.AUTH) {
		if (promptData === PASSWORD) {
			mode = STATUS.CONNECTING;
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
	} else if (mode === STATUS.CHAT) {
		if (promptData !== "" && promptData !== null) {
			form.hidden = true;

			const sentMessage = document.createElement("div");
			sentMessage.className = "message";
			output.append(sentMessage);

			messages.push({ role: "user", content: promptData });
			createLine(sentMessage).textContent = promptData;

			const receivedMessage = document.createElement("div");
			receivedMessage.className = "message";
			output.append(receivedMessage);

			let reply = "SYSTEM ERROR. PLEASE TRY AGAIN.";
			try {
				reply = await getReply(messages);
				messages.push({ role: "assistant", content: reply });
			} catch (error) {
				console.error("WebLLM error:", error);
			}
			const line = createLine(receivedMessage);
			await typeLine(reply, line);

			form.hidden = false;
		}
	}

	terminal.scrollTop = terminal.scrollHeight;
	isLocked = false;
	promptInput.focus();
});

// Timer
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const typeLine = async (text, element) => {
	for (const char of text) {
		element.textContent += char;
		terminal.scrollTop = terminal.scrollHeight;
		await sleep(TEXT_OUTPUT_RATE);
	}
};

// Create new paragraph and append it to element
const createLine = (element) => {
	const p = document.createElement("p");
	element.append(p);
	return p;
};

// Authentication and output
const addLogonAttempt = async (promptInput) => {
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
const buildLine = (line) => {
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

const renderScreen = (lines) => {
	output.replaceChildren(...lines.map(buildLine));
};

// Load LLM and screens
const logon = async (enginePromise) => {
	// Finish the ~2.4s post-Enter pause while keeping the caret on the blank line
	await sleep(1900);
	form.hidden = true;

	// 00:04.6 – 00:05.3: Screen clears to black
	output.classList.add("transition-screen");
	output.replaceChildren();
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

	// 00:12.5 – 00:17.2: WOPR blackout (placeholder for WebLLM readiness later)
	output.replaceChildren();
	output.classList.remove("transition-screen");
	await Promise.all([sleep(2000), enginePromise]);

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
	mode = STATUS.CHAT;
	form.hidden = false;
};

const runWorker = () =>
	CreateWebWorkerMLCEngine(
		new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
		MODEL_ID,
	);

const getReply = async (history) => {
	const engine = await enginePromise;
	// Always keep the system prompt at index 0 and bound recent turns
	const contextMessages = [
		history[0],
		...history.slice(1).slice(-MAX_HISTORY_MESSAGES),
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

	return (
		reply.trim().toUpperCase() || "DATA INSUFFICIENT. SHALL WE PLAY A GAME?"
	);
};

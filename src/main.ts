import type { ChatCompletionMessageParam } from "@mlc-ai/web-llm";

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
import {
	getReply,
	isEngineReady,
	startEngine,
	waitForEngine,
} from "./engine.ts";

/* ==================== Types ==================== */
type Status = "AUTH" | "CONNECTING" | "CHAT";
type Role = "user" | "system";

/* ==================== Helpers ==================== */
const requireElement = <T extends Element>(selector: string): T => {
	const element = document.querySelector<T>(selector);
	if (!element) {
		throw new Error(`Missing required DOM element: ${selector}`);
	}
	return element;
};

/* ==================== Constants ==================== */
const PASSWORD = "Joshua";
const INVALID_PASSWORD_MESSAGE = "IDENTIFICATION NOT RECOGNIZED BY SYSTEM";
const PASSWORD_HINTS = ["NAME", "TITLE OF WEBPAGE", "Joshua"];
const GREETING = "GREETINGS PROFESSOR FALKEN.";
const LINK_PROGRESS_PREFIX = "ESTABLISHING LINK TO WOPR";
const LINK_FAILED_MESSAGE = "UNABLE TO ESTABLISH LINK TO WOPR.";
const SYSTEM_ERROR_MESSAGE = "SYSTEM ERROR. PLEASE TRY AGAIN.";
const WEBGPU_NOTICE =
	"NOTICE: WEBGPU NOT DETECTED. INTERACTIVE CHAT WILL NOT FUNCTION.";
const MOBILE_NOTICE =
	"NOTICE: THE WOPR TERMINAL IS BEST EXPERIENCED ON A DESKTOP DISPLAY.";
const RESUME_PATH = "/resume";
const GITHUB_REPO_URL = "https://github.com/isaac-bradford/www.ibradford.com";
const ENABLE_WEBGPU_BASE_URL = "https://enablegpu.com/";
const GITHUB_ACTION_LABEL = "VIEW GITHUB";
const RESUME_ACTION_LABEL = "VIEW RESUME";
const ENABLE_WEBGPU_ACTION_LABEL = "HOW TO ENABLE WEBGPU";
const MOBILE_QUERY =
	"(max-width: 768px), (pointer: coarse) and (not (any-pointer: fine))";
const CHARS_PER_SECOND = 20;
const TEXT_OUTPUT_RATE = 1000 / CHARS_PER_SECOND;
const PAUSE_TIME = 500;
const RESUME_REGEX = /(?<![\p{L}\p{N}])r[eé]sum[eé]s?(?![\p{L}\p{N}])/iu;
const GITHUB_REGEX =
	/(?<![\p{L}\p{N}])(?:git(?:\s*hub)?|source[\s-]*code|repo(?:sitory)?)(?![\p{L}\p{N}])/iu;
const PROMPT_REDIRECTS = [
	{ regex: RESUME_REGEX, url: RESUME_PATH },
	{ regex: GITHUB_REGEX, url: GITHUB_REPO_URL },
] as const;
const GAMES_LIST_REGEX =
	/\b(?:(?:list(?:ed|ing)?|show|tell|give|what|which|available|your(?:\s+(?:other|available))?)\b.*\bgames|games?\s+list)\b/i;
const GAMES_LIST_TEXT =
	"FALKEN'S MAZE, BLACK JACK, GIN RUMMY, HEARTS, BRIDGE, CHECKERS, CHESS, POKER, FIGHTER COMBAT, GUERRILLA ENGAGEMENT, DESERT WARFARE, AIR-TO-GROUND ACTIONS, THEATERWIDE TACTICAL WARFARE, THEATERWIDE BIOTOXIC AND CHEMICAL WARFARE, GITHUB SOURCE CODE, ISAAC'S RESUME, AND GLOBAL THERMONUCLEAR WAR. WHICH SHALL WE PLAY?";

/* ==================== HTML Elements ==================== */
const body = document.body;
const terminal = requireElement<HTMLElement>("#terminal");
const output = requireElement<HTMLDivElement>("#output");
const form = requireElement<HTMLFormElement>("#prompt-form");
const promptLabel = requireElement<HTMLLabelElement>("#prompt-label");
const typedText = requireElement<HTMLSpanElement>("#typed-text");
const blockCaret = requireElement<HTMLSpanElement>(".block-caret");
const promptInput = requireElement<HTMLInputElement>("#prompt-input");

/* ==================== State ==================== */
let mode: Status = "AUTH";
let attemptCount = 0;
let isLocked = false;
const messages: ChatCompletionMessageParam[] = [];

/* ==================== Character Sound ==================== */
const audioCtx = new AudioContext();
let charBuffer: AudioBuffer | null = null;
let activeVoice: {
	source: AudioBufferSourceNode;
	gain: GainNode;
	startedAt: number;
} | null = null;

fetch("/audio/char.wav")
	.then((res) => res.arrayBuffer())
	.then((data) => audioCtx.decodeAudioData(data))
	.then((buffer) => {
		charBuffer = buffer;
	})
	.catch(() => {});

const AUDIO_LOOKAHEAD_SECONDS = 0.015;
const FADE_IN_SECONDS = 0.004;
const FADE_OUT_SECONDS = 0.008;
const VOICE_GAP_SECONDS = 0.002;
const STOP_MARGIN_SECONDS = 0.025;

const playCharSound = (): void => {
	if (!charBuffer) return;
	if (audioCtx.state === "suspended") void audioCtx.resume();

	const t = audioCtx.currentTime + AUDIO_LOOKAHEAD_SECONDS;
	let startAt = t;

	if (activeVoice) {
		if (t <= activeVoice.startedAt) return;
		const currentGain = Math.min(
			1,
			(t - activeVoice.startedAt) / FADE_IN_SECONDS,
		);
		const { gain } = activeVoice.gain;
		gain.cancelScheduledValues(t);
		gain.setValueAtTime(currentGain, t);
		gain.linearRampToValueAtTime(0, t + FADE_OUT_SECONDS);
		try {
			activeVoice.source.stop(t + FADE_OUT_SECONDS + STOP_MARGIN_SECONDS);
		} catch {
			// Ignore if source already stopped
		}
		startAt = t + FADE_OUT_SECONDS + VOICE_GAP_SECONDS;
	}

	const source = audioCtx.createBufferSource();
	const gain = audioCtx.createGain();
	source.buffer = charBuffer;
	gain.gain.setValueAtTime(0, startAt);
	gain.gain.linearRampToValueAtTime(1, startAt + FADE_IN_SECONDS);
	source.connect(gain).connect(audioCtx.destination);
	source.start(startAt);

	const voice = { source, gain, startedAt: startAt };
	activeVoice = voice;
	source.onended = () => {
		if (activeVoice === voice) activeVoice = null;
		source.disconnect();
		gain.disconnect();
	};
};

/* ==================== Terminal DOM & Typing Helpers ==================== */
const sleep = (ms: number): Promise<void> =>
	new Promise((resolve) => setTimeout(resolve, ms));

const createMessage = (): HTMLDivElement => {
	const div = document.createElement("div");
	div.className = "message";
	output.append(div);
	return div;
};

const createLine = (
	container: HTMLElement,
	role?: Role,
): HTMLParagraphElement => {
	const p = document.createElement("p");
	if (role) p.className = role;
	container.append(p);
	return p;
};

const typeLine = async (text: string, element: HTMLElement): Promise<void> => {
	for (const char of text) {
		element.textContent += char;
		terminal.scrollTop = terminal.scrollHeight;
		playCharSound();
		await sleep(TEXT_OUTPUT_RATE);
	}
};

const formatProgressText = (percent: number): string =>
	`${LINK_PROGRESS_PREFIX} (${percent}%)`;

const getEnableWebGpuGuide = (): string | null => {
	const ua = navigator.userAgent;
	if (
		/iPhone|iPad|iPod/.test(ua) ||
		(/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
	) {
		return "ios";
	}
	if (/Android/.test(ua) && !/Firefox/.test(ua)) {
		return "android";
	}
	if (/Firefox/.test(ua)) {
		return "firefox";
	}
	if (/Edg\//.test(ua)) {
		return "edge";
	}
	if (/OPR\//.test(ua)) {
		return "opera";
	}
	if ("brave" in navigator && Boolean(navigator.brave)) {
		return "brave";
	}
	if (/Linux/.test(ua) && !/Android/.test(ua)) {
		return "linux";
	}
	if (/Chrome/.test(ua)) {
		return "chrome";
	}
	if (/Safari/.test(ua)) {
		return "safari";
	}
	return null;
};

const getEnableWebGpuUrl = (): string => {
	const guide = getEnableWebGpuGuide();
	return guide
		? `${ENABLE_WEBGPU_BASE_URL}guides/${guide}/`
		: ENABLE_WEBGPU_BASE_URL;
};

const appendTerminalActions = (
	container: HTMLElement,
	includeWebGpuGuide = !hasWebGPU(),
): void => {
	const actions = document.createElement("div");
	actions.className = "terminal-actions";

	const links = [
		{ label: GITHUB_ACTION_LABEL, href: GITHUB_REPO_URL },
		{ label: RESUME_ACTION_LABEL, href: RESUME_PATH },
		...(includeWebGpuGuide
			? [{ label: ENABLE_WEBGPU_ACTION_LABEL, href: getEnableWebGpuUrl() }]
			: []),
	];

	for (const { label, href } of links) {
		const link = document.createElement("a");
		link.className = "terminal-action";
		link.href = href;
		link.textContent = label;
		link.target = "_blank";
		link.rel = "noopener noreferrer";

		actions.append(link);
	}

	container.append(actions);
};

const hasWebGPU = (): boolean => "gpu" in navigator && Boolean(navigator.gpu);

const isMobileViewport = (): boolean => window.matchMedia(MOBILE_QUERY).matches;

const showCompatibilityNotice = (): void => {
	const mobile = isMobileViewport();
	const webgpu = hasWebGPU();

	const notice = createMessage();
	const notices: string[] = [];
	if (!webgpu) notices.push(WEBGPU_NOTICE);
	if (mobile) notices.push(MOBILE_NOTICE);

	if (notices.length > 0) {
		createLine(notice).textContent = notices.join("\n");
	}
	appendTerminalActions(notice, !webgpu);
};

/* ==================== Authentication Output ==================== */
const addLogonAttempt = async (attempt: string): Promise<void> => {
	const hintIndex = Math.min(attemptCount++, PASSWORD_HINTS.length - 1);
	const hint = PASSWORD_HINTS[hintIndex] ?? PASSWORD;

	const logonAttempt = createMessage();
	createLine(logonAttempt, "user").textContent = `LOGON: ${attempt}`;

	const lines = [INVALID_PASSWORD_MESSAGE, `HINT: ${hint}`];
	for (const text of lines) {
		const line = createLine(logonAttempt, "system");
		await typeLine(text, line);
	}
};

/* ==================== Screen Rendering & Logon Sequence ==================== */
const buildLine = (line: ScreenLine): HTMLParagraphElement => {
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

const renderScreen = (lines: Screen): void => {
	output.replaceChildren(...lines.map(buildLine));
	playCharSound();
};

const runLogonSequence = async (): Promise<void> => {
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
		playCharSound();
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

	// 00:12.5 – 00:17.2: Blackout, then live load progress if still initializing
	output.replaceChildren();
	output.classList.remove("transition-screen");

	if (!isEngineReady()) {
		const progressBlock = createMessage();
		const progressLine = createLine(progressBlock);

		let latestPercent = 0;
		let hasTypedInitial = false;

		const engineWait = waitForEngine((percent) => {
			latestPercent = percent;
			if (hasTypedInitial) {
				progressLine.textContent = formatProgressText(percent);
			}
		});
		// Prevent unhandled rejection if initialization fails while typeLine is running
		engineWait.catch(() => {});

		await typeLine(formatProgressText(latestPercent), progressLine);
		hasTypedInitial = true;
		progressLine.textContent = formatProgressText(latestPercent);

		try {
			await engineWait;
		} catch (error) {
			progressLine.textContent = LINK_FAILED_MESSAGE;
			throw error;
		}

		progressLine.textContent = formatProgressText(100);
		await sleep(250);
		output.replaceChildren();
	}
	await sleep(2000);

	// 00:18.4 – 00:20.2: Greeting
	terminal.classList.add("chat-screen");
	const greeting = createMessage();
	const greetingLine = createLine(greeting, "system");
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

/* ==================== Submission Handlers ==================== */
const handleAuthSubmit = async (promptData: string): Promise<void> => {
	if (promptData !== PASSWORD) {
		form.hidden = true;
		try {
			await addLogonAttempt(promptData);
			await sleep(PAUSE_TIME);
		} finally {
			form.hidden = false;
		}
		return;
	}

	mode = "CONNECTING";
	startEngine();

	promptInput.readOnly = true;
	promptLabel.hidden = true;

	createLine(output).textContent = `LOGON: ${PASSWORD}`;
	await sleep(PAUSE_TIME);

	try {
		await runLogonSequence();
	} catch (error) {
		console.error("WebLLM initialization failed:", error);
		const target =
			output.lastElementChild instanceof HTMLElement
				? output.lastElementChild
				: createMessage();
		appendTerminalActions(target);
		mode = "AUTH";
		promptLabel.hidden = false;
		form.hidden = false;
	} finally {
		promptInput.readOnly = false;
	}
};

const handleChatSubmit = async (promptData: string): Promise<void> => {
	if (promptData === "") return;

	form.hidden = true;
	try {
		const currentMessage =
			output.lastElementChild instanceof HTMLDivElement &&
			output.lastElementChild.classList.contains("message")
				? output.lastElementChild
				: createMessage();
		messages.push({ role: "user", content: promptData });
		createLine(currentMessage, "user").textContent = promptData;

		const nextMessage = createMessage();
		const line = createLine(nextMessage, "system");

		if (GAMES_LIST_REGEX.test(promptData)) {
			messages.push({ role: "assistant", content: GAMES_LIST_TEXT });
			await typeLine(GAMES_LIST_TEXT, line);
			return;
		}

		let typing = Promise.resolve();
		let hasOutput = false;
		const enqueueChunk = (chunk: string): void => {
			hasOutput = true;
			typing = typing.then(() => typeLine(chunk, line));
		};

		try {
			const reply = await getReply(messages, enqueueChunk);
			messages.push({ role: "assistant", content: reply });
		} catch (error) {
			console.error("WebLLM error:", error);
			enqueueChunk(
				hasOutput ? `\n${SYSTEM_ERROR_MESSAGE}` : SYSTEM_ERROR_MESSAGE,
			);
		}

		await typing;
	} finally {
		form.hidden = false;
	}
};

/* ==================== Event Listeners ==================== */
body.addEventListener("click", (event) => {
	if ((event.target as Element | null)?.closest("a, button")) return;
	promptInput.focus();
});

// Visible input - real input element is hidden for easier caret alignment
const syncCaret = (): void => {
	const value = promptInput.value;
	const pos = promptInput.selectionStart ?? value.length;
	blockCaret.textContent = value.slice(pos, pos + 1);
	typedText.replaceChildren(
		value.slice(0, pos),
		blockCaret,
		value.slice(pos + 1),
	);
};

promptInput.addEventListener("input", syncCaret);
document.addEventListener("selectionchange", () => {
	if (document.activeElement === promptInput) syncCaret();
});

form.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (isLocked) return;

	const formData = new FormData(form);
	const promptData = String(formData.get("prompt-input") ?? "").trim();

	isLocked = true;
	form.reset();
	syncCaret();

	try {
		const redirect = PROMPT_REDIRECTS.find(({ regex }) =>
			regex.test(promptData),
		);
		if (redirect) {
			window.open(redirect.url, "_blank", "noopener,noreferrer");
			return;
		}

		if (mode === "AUTH") {
			await handleAuthSubmit(promptData);
		} else if (mode === "CHAT") {
			await handleChatSubmit(promptData);
		}
	} finally {
		terminal.scrollTop = terminal.scrollHeight;
		isLocked = false;
		promptInput.focus();
	}
});

/* ==================== Initialization ==================== */
showCompatibilityNotice();

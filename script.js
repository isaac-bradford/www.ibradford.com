// HTML Elements
const body = document.body;
const terminal = document.getElementById("terminal");
const output = document.getElementById("output");
const form = document.getElementById("prompt-form");
const input = document.getElementById("prompt-input");
const typedText = document.getElementById("typed-text");

// Constants
const PASSWORD = "Joshua";
const INVALID_PASSWORD_MESSAGE = "IDENTIFICATION NOT RECOGNIZED BY SYSTEM";
const PASSWORD_HINTS = ["TITLE", "TITLE OF WEBPAGE", "Joshua"];
const CHARS_PER_SECOND = 20;
const TEXT_OUTPUT_RATE = 1000 / CHARS_PER_SECOND;
const PAUSE_TIME = 500;

// Variables
let attemptCount = 0;

// Timer
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Focus
body.addEventListener("click", () => input.focus());

// Visible input - real input element is hidden for easier custom caret alignment
input.addEventListener("input", () => {
    typedText.textContent = input.value;
});

// Prompt form submission
form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const promptInput = String(formData.get("prompt-input") ?? "").trim();

    form.hidden = true;

    promptInput === PASSWORD ? logon() : await addLogonAttempt(promptInput);

    await sleep(PAUSE_TIME);

    form.reset();
    typedText.textContent = "";
    form.hidden = false;

    terminal.scrollTop = terminal.scrollHeight;
    input.focus();
});

const fixedRateOutput = async (text, element) => {
    for (const char of text) {
        element.textContent += char;
        terminal.scrollTop = terminal.scrollHeight;
        await sleep(TEXT_OUTPUT_RATE);
    }
}

// Create new paragraph and append it to element
const createLine = (element) => {
    const p = document.createElement("p");
    element.append(p);
    return p;
}

// Authentication and output
const addLogonAttempt = async (promptInput) => {
    const hintIndex = Math.min(attemptCount++, PASSWORD_HINTS.length - 1);
    const hint = PASSWORD_HINTS[hintIndex];

    const logonAttempt = document.createElement("div");
    logonAttempt.className = "logon-attempt";
    output.append(logonAttempt);

    const lines = [
        `LOGON: ${promptInput}`,
        INVALID_PASSWORD_MESSAGE,
        `HINT: ${hint}`,
    ];

    for (const text of lines) {
        const line = createLine(logonAttempt);
        await fixedRateOutput(text, line);
    }
};

// Load LLM and screens
const logon = () => {

}

const body = document.body;
const terminal = document.getElementById("terminal");
const output = document.getElementById("output");
const form = document.getElementById("prompt-form");
const input = document.getElementById("prompt-input");
const typedText = document.getElementById("typed-text");

const PASSWORD = "Joshua";
const INVALID_PASSWORD_MESSAGE = "IDENTIFICATION NOT RECOGNIZED BY SYSTEM";
const PASSWORD_HINTS = ["TITLE", "TITLE OF WEBPAGE", "Joshua"];

let attemptCount = 0;

input.addEventListener("input", () => {
    typedText.textContent = input.value;
});

form.addEventListener("submit", (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const promptInput = String(formData.get("prompt-input") ?? "").trim();

    promptInput === PASSWORD ? logon() : addLogonAttempt(promptInput);

    form.reset();
    typedText.textContent = "";

    terminal.scrollTop = terminal.scrollHeight;
});

const createLine = (text) => {
    const p = document.createElement("p");
    p.textContent = text;
    return p;
}

const addLogonAttempt = (promptInput) => {
    const hintIndex = Math.min(attemptCount++, PASSWORD_HINTS.length - 1);
    const hint = PASSWORD_HINTS[hintIndex];

    const logonAttempt = document.createElement("div");
    logonAttempt.className = "logon-attempt";

    logonAttempt.append(
        createLine(`LOGON: ${promptInput}`),
        createLine(INVALID_PASSWORD_MESSAGE),
        createLine(`HINT: ${hint}`)
    )

    output.append(logonAttempt);
};

const logon = () => {

}

body.addEventListener("click", () => input.focus());

const input = document.getElementById("prompt-input");
const typedText = document.getElementById("typed-text");
const body = document.body;

input.addEventListener("input", () => {
    typedText.textContent = input.value;
});

body.addEventListener("click", () => input.focus());
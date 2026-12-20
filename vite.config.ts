import { resolve } from "node:path";
import { defineConfig } from "vite";

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
	build: {
		rolldownOptions: {
			input: {
				main: resolve(import.meta.dirname, "index.html"),
				resume: resolve(import.meta.dirname, "resume.html"),
			},
		},
	},

	plugins: [cloudflare()],
});

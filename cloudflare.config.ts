import type { CloudflareConfig } from "cf/config";

export default {
	worker: {
		name: "www-ibradford-com",
		compatibilityDate: "2026-12-20",
		observability: {
			enabled: true,
		},
	},
} satisfies CloudflareConfig;

/** Shared types for the pi-smart-search extension. */

export const PRIVATE_PLATFORMS = [
	"xhs",
	"wechat",
	"zhihu",
	"weibo",
	"pan",
	"magnet",
	"ebook",
] as const;

export const BUILTIN_ENGINES = ["academic", "bilibili"] as const;

export type Action =
	| "search"
	| "fetch"
	| "research"
	| "deep"
	| "route"
	| "exa"
	| "exa-similar"
	| "zhipu"
	| "context7-library"
	| "context7-docs"
	| "map"
	| "doctor"
	| "providers"
	| "smoke"
	| "diagnose"
	| "model"
	| "agent-guide"
	| (typeof PRIVATE_PLATFORMS)[number]
	| (typeof BUILTIN_ENGINES)[number];

export type RequiredParam = "query" | "url" | "libraryId";

export interface RunArgs {
	action: Action;
	query?: string;
	url?: string;
	libraryId?: string;
	count?: number;
	timeoutSeconds?: number;
	budget?: "quick" | "standard" | "deep";
	fixture?: boolean;
	/** search only: comma-separated channel filter, e.g. "xai-responses,exa". */
	providers?: string;
	/** exa only: restrict discovery to these domains (primary-source checks). */
	includeDomains?: string[];
	/** exa only: drop these domains from discovery. */
	excludeDomains?: string[];
	/** exa only: earliest publish date, YYYY-MM-DD. */
	startPublishedDate?: string;
	/** research/deep: directory that receives the evidence trail. */
	evidenceDir?: string;
	/** smoke only: hit real providers instead of the offline mock. */
	live?: boolean;
}

export interface RunResult {
	ok: boolean;
	exitCode: number;
	argv: string[];
	text: string;
	raw: string;
	truncated: boolean;
	elapsedMs: number;
	error?: string;
}

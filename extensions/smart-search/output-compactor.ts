/** Compact CLI JSON output for the model window: keep identity fields, the
 * first sources, and a structural summary of everything else. Diagnostic
 * actions (route/doctor/providers) carry no `content` or `sources`, so a
 * field whitelist alone would return nothing useful; the structural pass
 * renders whatever the payload actually holds. The full payload is
 * persisted to disk by result-artifact when anything was dropped. */
export const MAX_MODEL_CHARS = 12_000;

const MAX_ARRAY_ITEMS = 20;

const MAX_ITEM_CHARS = 300;
const MAX_NESTED_ITEM_CHARS = 240;

/** Fields rendered by the dedicated passes below; the structural pass skips them. */
/** Verdict fields that must survive truncation: they answer "is this channel
 * healthy" and sit at the tail of a full doctor dump. */
const VERDICT_FIELDS = [
	"degraded",
	"degraded_reason",
	"retrieval_connection_verified",
	"minimum_profile_ok",
	"error_type",
];

const RENDERED_FIELDS = new Set([
	...VERDICT_FIELDS,
	"ok",
	"provider",
	"query",
	"content",
	"final_answer",
	"sources",
	"results",
	"citations",
	"error",
]);

/** Identity-ish keys first, so a provider row reads `provider=xhs state=ok ...`. */
const ITEM_KEY_ORDER = [
	"provider",
	"id",
	"name",
	"title",
	"state",
	"status",
	"capability",
	"operation",
	"configured",
	"consecutive_failures",
	"cooldown_remaining_seconds",
	"error_type",
	"error",
	"reason",
	"url",
	"link",
];

function stringifyError(error: unknown): string {
	return typeof error === "string" ? error : JSON.stringify(error);
}

function scalar(value: unknown): string | undefined {
	if (value === null || value === undefined) return undefined;
	if (typeof value === "string") return value.trim() ? value.trim() : undefined;
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	return undefined;
}

function summarizeItem(item: unknown, limit: number): string {
	if (item === null || item === undefined) return "";
	if (typeof item !== "object") return String(item).slice(0, limit);
	const record = item as Record<string, unknown>;
	const parts: string[] = [];
	const seen = new Set<string>();
	for (const key of ITEM_KEY_ORDER) {
		if (!(key in record)) continue;
		const text = scalar(record[key]);
		if (text === undefined) continue;
		parts.push(`${key}=${text}`);
		seen.add(key);
	}
	for (const [key, value] of Object.entries(record)) {
		if (seen.has(key)) continue;
		const text = scalar(value);
		if (text === undefined) continue;
		parts.push(`${key}=${text}`);
	}
	return parts.join(" ").slice(0, limit);
}

function renderArray(key: string, items: unknown[], indent: string, limit: number): string[] {
	if (!items.length) return [`${indent}${key}: []`];
	const lines = [`${indent}${key}(${items.length}):`];
	for (const item of items.slice(0, MAX_ARRAY_ITEMS)) {
		const summary = summarizeItem(item, limit);
		if (summary) lines.push(`${indent}- ${summary}`);
	}
	if (items.length > MAX_ARRAY_ITEMS) lines.push(`${indent}- … ${items.length - MAX_ARRAY_ITEMS} more`);
	return lines;
}

function renderObject(key: string, value: Record<string, unknown>, indent: string): string[] {
	const body: string[] = [];
	for (const [name, item] of Object.entries(value)) {
		const text = scalar(item);
		if (text !== undefined) {
			body.push(`${indent}  ${name}: ${text}`);
			continue;
		}
		if (Array.isArray(item)) {
			body.push(...renderArray(name, item, `${indent}  `, MAX_NESTED_ITEM_CHARS));
			continue;
		}
		if (item && typeof item === "object") {
			const inner = Object.entries(item as Record<string, unknown>).filter(
				([, nested]) => scalar(nested) !== undefined,
			);
			if (!inner.length) continue;
			body.push(`${indent}  ${name}:`);
			for (const [nestedKey, nestedValue] of inner) {
				body.push(`${indent}    ${nestedKey}: ${scalar(nestedValue)}`);
			}
		}
	}
	if (!body.length) return [];
	return [`${indent}${key}:`, ...body];
}

/** Render every top-level field the dedicated passes did not already cover. */
function renderStructure(doc: Record<string, unknown>): string[] {
	const lines: string[] = [];
	for (const [key, value] of Object.entries(doc)) {
		if (RENDERED_FIELDS.has(key)) continue;
		if (Array.isArray(value)) {
			lines.push(...renderArray(key, value, "", MAX_ITEM_CHARS));
			continue;
		}
		if (value && typeof value === "object") {
			lines.push(...renderObject(key, value as Record<string, unknown>, ""));
			continue;
		}
		const text = scalar(value);
		if (text !== undefined) lines.push(`${key}: ${text}`);
	}
	return lines;
}

export function compactCliOutput(raw: string, maxChars: number = MAX_MODEL_CHARS): string {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return raw.slice(0, maxChars);
	}
	const doc = (Array.isArray(parsed) ? parsed[0] : parsed) as Record<string, unknown> | undefined;
	if (!doc || typeof doc !== "object") return raw.slice(0, maxChars);

	const sources = (doc.sources ?? doc.results ?? doc.citations ?? []) as Array<Record<string, unknown>>;
	const lines: string[] = [];
	if (doc.ok !== undefined) lines.push(`ok: ${String(doc.ok)}`);
	// Verdict fields sit at the tail of the CLI payload, past the 12k cap on a
	// full doctor dump. Hoist them so the answer survives truncation.
	for (const key of VERDICT_FIELDS) {
		const text = scalar(doc[key]);
		if (text !== undefined) lines.push(`${key}: ${text}`);
	}
	if (doc.provider) lines.push(`provider: ${String(doc.provider)}`);
	if (doc.query) lines.push(`query: ${String(doc.query)}`);
	if (doc.content) lines.push(String(doc.content).slice(0, 6000));
	if (doc.final_answer && doc.final_answer !== doc.content) {
		lines.push(String(doc.final_answer).slice(0, 4000));
	}
	if (Array.isArray(sources) && sources.length) {
		lines.push(`sources(${sources.length}):`);
		for (const source of sources.slice(0, 12)) {
			const url = source.url ?? source.link ?? "";
			const title = String(source.title ?? source.name ?? "").slice(0, 80);
			if (url || title) lines.push(`- ${url} ${title}`.trim());
		}
	}
	if (doc.error) lines.push(`error: ${stringifyError(doc.error)}`);
	lines.push(...renderStructure(doc));
	return lines.join("\n").slice(0, maxChars);
}

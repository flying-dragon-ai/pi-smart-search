import assert from "node:assert/strict";
import { test } from "node:test";
import { compactCliOutput } from "./output-compactor.ts";

test("keeps identity fields and trims sources", () => {
	const raw = JSON.stringify({
		ok: true,
		provider: "academic",
		query: "rag",
		content: "正文",
		sources: Array.from({ length: 20 }, (_, i) => ({ url: `https://x/${i}`, title: `t${i}` })),
	});
	const out = compactCliOutput(raw);
	assert.match(out, /ok: true/);
	assert.match(out, /provider: academic/);
	assert.match(out, /sources\(20\):/);
	assert.equal(out.split("\n").filter((line) => line.startsWith("- ")).length, 12);
});

test("falls back to raw slice for non-JSON output", () => {
	assert.equal(compactCliOutput("plain text output"), "plain text output");
});

test("surfaces the error field", () => {
	const raw = JSON.stringify({ ok: false, error: { code: "rate_limited", message: "HTTP 429" } });
	assert.match(compactCliOutput(raw), /error: .*rate_limited/);
});

test("respects a custom max length", () => {
	const raw = "x".repeat(500);
	assert.equal(compactCliOutput(raw, 10).length, 10);
});

test("final_answer is shown when distinct from content", () => {
	const raw = JSON.stringify({ content: "a", final_answer: "b" });
	const out = compactCliOutput(raw);
	assert.match(out, /b/);
});

test("renders provider rows for diagnostic payloads with no content", () => {
	const raw = JSON.stringify({
		ok: true,
		enabled: true,
		providers: [
			{ provider: "exa", state: "ok", consecutive_failures: 0, configured: true },
			{ provider: "zhipu", state: "cooldown", consecutive_failures: 2, cooldown_remaining_seconds: 900 },
		],
		private_search: { xhs: { configured: true, mode: "live" }, wechat: { configured: false } },
	});
	const out = compactCliOutput(raw);
	assert.match(out, /providers\(2\):/);
	assert.match(out, /provider=exa state=ok/);
	assert.match(out, /provider=zhipu state=cooldown/);
	assert.match(out, /cooldown_remaining_seconds=900/);
	assert.match(out, /private_search:/);
	assert.match(out, /xhs:/);
	assert.match(out, /mode: live/);
});

test("renders route decisions instead of dropping them", () => {
	const raw = JSON.stringify({
		ok: true,
		query: "q",
		confidence: 0.35,
		reasons: ["rules found no supplemental capability need"],
		available_channels: [{ id: "context7:search", provider: "context7", capability: "docs_search" }],
	});
	const out = compactCliOutput(raw);
	assert.match(out, /confidence: 0.35/);
	assert.match(out, /reasons\(1\):/);
	assert.match(out, /available_channels\(1\):/);
	assert.match(out, /provider=context7/);
});

test("does not repeat content or sources in the structural pass", () => {
	const raw = JSON.stringify({
		ok: true,
		content: "UNIQUE_BODY",
		sources: [{ url: "https://x/1", title: "t1" }],
	});
	const out = compactCliOutput(raw);
	assert.equal(out.split("UNIQUE_BODY").length - 1, 1);
	assert.equal(out.split("https://x/1").length - 1, 1);
});

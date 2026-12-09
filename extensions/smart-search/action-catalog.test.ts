import assert from "node:assert/strict";
import { test } from "node:test";
import { ACTION_ENUM_DESCRIPTION, ACTIONS, buildArgv, requiredParamFor } from "./action-catalog.ts";

test("actions are unique — no duplicate enum entries", () => {
	assert.equal(new Set(ACTIONS).size, ACTIONS.length);
});

test("enum description covers every action", () => {
	for (const action of ACTIONS) {
		assert.ok(
			ACTION_ENUM_DESCRIPTION.includes(`${action}=`),
			`enum description misses ${action}`,
		);
	}
});

test("public actions build the documented argv", () => {
	assert.deepEqual(buildArgv({ action: "search", query: "MBTI" }), [
		"search",
		"MBTI",
		"--format",
		"json",
		"--timeout",
		"120",
	]);
	assert.deepEqual(buildArgv({ action: "fetch", url: "https://example.com" }), [
		"fetch",
		"https://example.com",
		"--format",
		"json",
		"--timeout",
		"120",
	]);
	assert.deepEqual(buildArgv({ action: "doctor" }), ["doctor", "--format", "json"]);
	assert.deepEqual(buildArgv({ action: "providers" }), ["providers", "status", "--format", "json"]);
	assert.deepEqual(buildArgv({ action: "exa", query: "k", count: 3 }), [
		"exa-search",
		"k",
		"--num-results",
		"3",
		"--format",
		"json",
	]);
});

test("private actions route to private-search with their platform", () => {
	for (const platform of ["xhs", "wechat", "zhihu", "weibo", "pan", "magnet", "ebook", "academic", "bilibili"]) {
		assert.deepEqual(buildArgv({ action: platform as never, query: "MBTI", count: 5 }), [
			"private-search",
			platform,
			"MBTI",
			"--count",
			"5",
			"--format",
			"json",
		]);
	}
});

test("fixture flag is opt-in and only reaches private-search", () => {
	assert.deepEqual(buildArgv({ action: "xhs", query: "q", fixture: true }).slice(-1), ["--fixture"]);
	assert.ok(!buildArgv({ action: "xhs", query: "q" }).includes("--fixture"));
	assert.ok(!buildArgv({ action: "search", query: "q", fixture: true }).includes("--fixture"));
});

test("missing required params throw a clear error", () => {
	assert.throws(() => buildArgv({ action: "search" }), /query is required/);
	assert.throws(() => buildArgv({ action: "fetch" }), /url is required/);
	assert.throws(() => buildArgv({ action: "context7-docs", query: "x" }), /libraryId is required/);
	assert.throws(() => buildArgv({ action: "academic" }), /query is required/);
});

test("queries longer than 4000 chars are rejected", () => {
	assert.throws(() => buildArgv({ action: "search", query: "x".repeat(4001) }), /exceeds 4000/);
});

test("required-param map matches the spec table", () => {
	assert.equal(requiredParamFor("search"), "query");
	assert.equal(requiredParamFor("fetch"), "url");
	assert.equal(requiredParamFor("context7-docs"), "libraryId");
	assert.equal(requiredParamFor("doctor"), undefined);
	assert.equal(requiredParamFor("pan"), "query");
});

test("timeout override flows into timeout-aware actions only", () => {
	assert.deepEqual(buildArgv({ action: "search", query: "q", timeoutSeconds: 30 })[5], "30");
	assert.deepEqual(buildArgv({ action: "fetch", url: "https://e.com", timeoutSeconds: 30 }).slice(-2), [
		"--timeout",
		"30",
	]);
	assert.deepEqual(buildArgv({ action: "map", url: "https://e.com", timeoutSeconds: 30 }).slice(-2), [
		"--timeout",
		"30",
	]);
	const argv = buildArgv({ action: "xhs", query: "q", timeoutSeconds: 30 });
	assert.ok(!argv.includes("--timeout"), "private-search CLI takes no --timeout flag");
});

test("research budget defaults to quick and accepts an override", () => {
	assert.deepEqual(buildArgv({ action: "research", query: "q" }).slice(0, 4), [
		"research",
		"q",
		"--budget",
		"quick",
	]);
	assert.equal(buildArgv({ action: "research", query: "q", budget: "deep" })[3], "deep");
});

test("search pins channels with --providers and omits it when blank", () => {
	assert.deepEqual(buildArgv({ action: "search", query: "q", providers: "xai-responses,exa" }), [
		"search",
		"q",
		"--providers",
		"xai-responses,exa",
		"--format",
		"json",
		"--timeout",
		"120",
	]);
	assert.ok(!buildArgv({ action: "search", query: "q", providers: "   " }).includes("--providers"));
});

test("exa domain filters are nargs-style, one argv slot per domain", () => {
	assert.deepEqual(
		buildArgv({
			action: "exa",
			query: "q",
			count: 3,
			includeDomains: ["sec.gov", "  ", "europa.eu"],
			excludeDomains: ["medium.com"],
			startPublishedDate: "2026-01-01",
		}),
		[
			"exa-search",
			"q",
			"--num-results",
			"3",
			"--include-domains",
			"sec.gov",
			"europa.eu",
			"--exclude-domains",
			"medium.com",
			"--start-published-date",
			"2026-01-01",
			"--format",
			"json",
		],
	);
	assert.ok(!buildArgv({ action: "exa", query: "q", includeDomains: [] }).includes("--include-domains"));
	assert.throws(
		() => buildArgv({ action: "exa", query: "q", includeDomains: Array.from({ length: 51 }, (_, i) => `d${i}.com`) }),
		/at most 50 domains/,
	);
});

test("research and deep forward the evidence directory", () => {
	assert.deepEqual(buildArgv({ action: "research", query: "q", evidenceDir: "evidence/r1" }).slice(0, 6), [
		"research",
		"q",
		"--budget",
		"quick",
		"--evidence-dir",
		"evidence/r1",
	]);
	assert.deepEqual(buildArgv({ action: "deep", query: "q" }).slice(0, 4), ["deep", "q", "--budget", "standard"]);
	assert.ok(!buildArgv({ action: "research", query: "q" }).includes("--evidence-dir"));
});

test("diagnostic actions build their documented argv", () => {
	assert.deepEqual(buildArgv({ action: "smoke" }), ["smoke", "--mock", "--format", "json"]);
	assert.deepEqual(buildArgv({ action: "smoke", live: true }), ["smoke", "--live", "--format", "json"]);
	assert.deepEqual(buildArgv({ action: "model" }), ["model", "current", "--format", "json"]);
	assert.deepEqual(buildArgv({ action: "agent-guide" }), ["agent-guide"]);
	assert.deepEqual(buildArgv({ action: "diagnose", timeoutSeconds: 45 }), [
		"diagnose",
		"openai-compatible",
		"--timeout",
		"45",
		"--format",
		"json",
	]);
	assert.deepEqual(buildArgv({ action: "exa-similar", url: "https://e.com/a", count: 4 }), [
		"exa-similar",
		"https://e.com/a",
		"--num-results",
		"4",
		"--format",
		"json",
	]);
});

test("every action maps to a CLI subcommand the fork actually exposes", () => {
	// Guards against adding an action whose argv head is not a real subcommand.
	const heads = new Set(ACTIONS.map((action) => buildArgv({ action, query: "q", url: "https://e.com", libraryId: "/a/b" })[0]));
	for (const head of heads) {
		assert.ok(
			[
				"search",
				"fetch",
				"research",
				"deep",
				"route",
				"exa-search",
				"exa-similar",
				"zhipu-search",
				"context7-library",
				"context7-docs",
				"map",
				"doctor",
				"providers",
				"smoke",
				"diagnose",
				"model",
				"agent-guide",
				"private-search",
			].includes(head),
			`unknown CLI subcommand: ${head}`,
		);
	}
});

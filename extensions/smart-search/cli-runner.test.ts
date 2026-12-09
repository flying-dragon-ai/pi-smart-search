import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanStderr, jsonError } from "./cli-runner.ts";

const NODE_WARNING = [
	"(node:5100) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///D:/x/bin/smart-search.js is not specified and it doesn't parse as CommonJS.",
	"Reparsing as ES module because module syntax was detected. This incurs a performance overhead.",
	'To eliminate this warning, add "type": "module" to \\\\?\\D:\\x\\package.json.',
	"(Use `node --trace-warnings ...` to show where the warning was created)",
].join("\n");

test("cleanStderr drops the Node module-type warning block", () => {
	assert.equal(cleanStderr(NODE_WARNING), "");
	assert.equal(cleanStderr(`${NODE_WARNING}\nTraceback: boom`), "Traceback: boom");
});

test("cleanStderr keeps unrelated stderr intact", () => {
	const real = "smart-search: error: unknown argument --nope";
	assert.equal(cleanStderr(real), real);
});

test("jsonError prefers the CLI's own error object", () => {
	assert.equal(
		jsonError('{"ok":false,"error":{"code":"auth_required","message":"WECHAT_API_URL is not configured"}}'),
		"auth_required: WECHAT_API_URL is not configured",
	);
	assert.equal(jsonError('{"ok":false,"error":"plain string"}'), "plain string");
	assert.equal(jsonError('[{"ok":false,"error":{"code":"upstream","message":"refused"}}]'), "upstream: refused");
});

test("jsonError returns undefined when the payload carries no error", () => {
	assert.equal(jsonError('{"ok":true,"content":"fine"}'), undefined);
	assert.equal(jsonError("not json at all"), undefined);
	assert.equal(jsonError(""), undefined);
});

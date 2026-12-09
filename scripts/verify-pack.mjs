// Pre-publish gate: pack the tarball, install it into a throwaway project, then
// load the *installed* extension through jiti and assert the published surface.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const REPO = "D:/codingProjects/GITHUB/pi-smart-search";
const WEB = "C:/Users/Administrator/AppData/Roaming/npm/node_modules/@agegr/pi-web/node_modules";
const require = createRequire(import.meta.url);
// Windows resolves npm through npm.cmd; a bare "npm" spawn is ENOENT.
const NPM = process.platform === "win32" ? "npm.cmd" : "npm";

function entryOf(name) {
	const pkg = JSON.parse(readFileSync(join(WEB, name, "package.json"), "utf8"));
	let entry = pkg.main ?? "index.js";
	if (pkg.exports?.["."]) {
		const e = pkg.exports["."];
		entry = (typeof e === "string" ? e : e.default ?? e.import ?? e.require) ?? entry;
	}
	return join(WEB, name, entry);
}

const alias = {};
for (const t of ["@earendil-works/pi-coding-agent", "@earendil-works/pi-ai", "@earendil-works/pi-tui", "typebox"]) {
	const e = entryOf(t);
	if (existsSync(e)) alias[t] = e;
}

const version = JSON.parse(readFileSync(join(REPO, "package.json"), "utf8")).version;
const work = mkdtempSync(join(tmpdir(), "pss-pack-"));
let failed = 0;
const check = (ok, label, detail = "") => {
	console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? " — " + detail : ""}`);
	if (!ok) failed++;
};

try {
	const packed = execFileSync(NPM, ["pack", "--silent"], { cwd: REPO, encoding: "utf8", shell: true }).trim().split("\n").pop();
	const tarball = join(REPO, packed);
	check(existsSync(tarball), "tarball produced", packed);

	execFileSync(NPM, ["init", "-y", "--silent"], { cwd: work, stdio: "ignore", shell: true });
	execFileSync(NPM, ["install", "--silent", "--no-audit", "--no-fund", tarball], { cwd: work, stdio: "ignore", shell: true });

	const installed = join(work, "node_modules", "pi-smart-search");
	check(existsSync(join(installed, "extensions", "smart-search", "index.ts")), "extension entry shipped");
	check(existsSync(join(installed, "skills", "pi-smart-search", "SKILL.md")), "skill shipped");
	check(!existsSync(join(installed, "scripts", "smoke.mjs")), "dev-only scripts excluded");

	const pkg = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
	check(pkg.version === version, "installed version matches", pkg.version);
	check(pkg.pi?.extensions?.[0] === "./extensions/smart-search/index.ts", "pi.extensions manifest");

	const { createJiti } = await import("file://" + join(WEB, "jiti/lib/jiti.mjs"));
	const jiti = createJiti(join(WEB, "@earendil-works/pi-coding-agent/package.json"), {
		alias,
		fsCache: false,
		moduleCache: false,
	});
	const mod = await jiti.import(pathToFileURL(join(installed, "extensions", "smart-search", "index.ts")).href);

	const tools = [];
	const commands = [];
	mod.default({
		registerTool: (t) => tools.push(t),
		registerCommand: (name) => commands.push(name),
		on: () => {},
	});
	check(tools.length === 1 && tools[0].name === "pi_smart_search", "registers pi_smart_search");
	check(commands.includes("smart-search"), "registers /smart-search command");

	const catalog = await jiti.import(pathToFileURL(join(installed, "extensions", "smart-search", "action-catalog.ts")).href);
	check(catalog.ACTIONS.length === 26, "26 actions in the published catalog", String(catalog.ACTIONS.length));

	const argv = catalog.buildArgv({ action: "exa", query: "q", includeDomains: ["sec.gov", "europa.eu"] });
	check(
		JSON.stringify(argv) === JSON.stringify(["exa-search", "q", "--num-results", "8", "--include-domains", "sec.gov", "europa.eu", "--format", "json"]),
		"domain filter survives packaging",
		argv.join(" "),
	);

	const schema = tools[0].parameters;
	const props = Object.keys(schema.properties ?? {});
	for (const key of ["providers", "includeDomains", "excludeDomains", "startPublishedDate", "evidenceDir", "live"]) {
		check(props.includes(key), `schema exposes ${key}`);
	}
} finally {
	rmSync(work, { recursive: true, force: true });
	for (const f of ["pi-smart-search-0.3.0.tgz"]) {
		rmSync(join(REPO, f), { force: true });
	}
}

console.log(failed ? `\nPACK VERIFY FAILED (${failed})` : "\nPACK VERIFY PASS");
process.exit(failed ? 1 : 0);

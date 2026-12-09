/** Persist the full CLI output next to the project so nothing is lost to the
 * model context window. Returns the artifact path. */
import { mkdir, readdir, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Compaction drops fields on almost every call, so nearly every call writes an
 * artifact. Keep the newest slice and drop the rest instead of growing forever. */
const MAX_ARTIFACTS = 200;

async function pruneArtifacts(dir: string): Promise<void> {
	const names = await readdir(dir).catch(() => [] as string[]);
	if (names.length <= MAX_ARTIFACTS) return;
	const entries = await Promise.all(
		names.map(async (name) => {
			const path = join(dir, name);
			const info = await stat(path).catch(() => undefined);
			return info?.isFile() ? { path, mtimeMs: info.mtimeMs } : undefined;
		}),
	);
	const files = entries.filter((entry): entry is { path: string; mtimeMs: number } => entry !== undefined);
	files.sort((a, b) => b.mtimeMs - a.mtimeMs);
	await Promise.all(files.slice(MAX_ARTIFACTS).map((entry) => unlink(entry.path).catch(() => undefined)));
}

export async function persistRawOutput(
	cwd: string,
	action: string,
	raw: string,
	fallback: string,
): Promise<string> {
	const dir = join(cwd, ".pi", "smart-search");
	await mkdir(dir, { recursive: true });
	const fullPath = join(dir, `${Date.now()}-${action}.txt`);
	await writeFile(fullPath, raw || fallback, "utf8");
	await pruneArtifacts(dir);
	return fullPath;
}

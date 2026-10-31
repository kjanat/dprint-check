import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { platform } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import * as actions from "#lib/actions";
import { ENVIRONMENT } from "#lib/contracts";
import { resolveRuntimePlatform } from "#lib/platform";
import { parseRepository } from "#lib/repository";
import * as tool from "#lib/tool";
import { useTestContext } from "#test/helpers";

const context = useTestContext();

test("installs each repository and exact tag independently, then reuses its own tool-cache", async t => {
	const root = await context.temporaryDirectory("dprint-check-install-");
	context.setEnvironment(ENVIRONMENT.runnerToolCache, join(root, "tool-cache"));
	context.setEnvironment(ENVIRONMENT.dprintInstallDirectory, join(root, "install"));
	context.setEnvironment(ENVIRONMENT.actionsResultsUrl, undefined);
	const extension = platform() === "win32" ? ".exe" : "";
	const binaryName = `dprint${extension}`;
	// a kprint archive holds only kprint, a dprint archive only dprint
	const extracted = join(root, "extracted");
	const extractedKprint = join(root, "extracted-kprint");
	await mkdir(extracted);
	await mkdir(extractedKprint);
	await writeFile(join(extracted, binaryName), "test binary");
	await writeFile(join(extractedKprint, `kprint${extension}`), "test binary");
	const archive = join(root, "archive.zip");
	const archiveContent = "test archive";
	await writeFile(archive, archiveContent);
	const checksum = createHash("sha256").update(archiveContent).digest("hex");
	const target = await resolveRuntimePlatform();
	const requests: string[] = [];
	const downloads: string[] = [];
	t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
		const url = String(input);
		requests.push(url);
		const match = url.match(/^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)\/releases\/tags\/(.+)$/u);
		const repository = match?.[1];
		const tag = match?.[2];
		assert.ok(repository !== undefined && tag !== undefined);
		// the fork's releases have kprint's ZIPs and dprint's, upstream's only dprint's
		const binaries = repository === "dprint/dprint" ? ["dprint"] : ["dprint", "kprint"];
		return Response.json({
			tag_name: decodeURIComponent(tag),
			assets: binaries.map(binary => ({
				name: `${binary}-${target.cacheKey}.zip`,
				browser_download_url:
					`https://github.com/${repository}/releases/download/${tag}/${binary}-${target.cacheKey}.zip`,
				digest: `sha256:${checksum}`,
			})),
		});
	});
	const actionsMock = {
		cache: false,
		exports: { ...actions, addPath: () => {}, debug: () => {}, info: () => {}, setOutput: () => {} },
	};
	t.mock.module("#lib/actions", actionsMock);
	const execMock = {
		cache: false,
		exports: { execFileAsync: async () => ({ stdout: "dprint 0.56.1\n", stderr: "" }) },
	};
	t.mock.module("#lib/exec", execMock);
	const toolMock = {
		cache: false,
		exports: {
			...tool,
			downloadTool: async (url: string) => {
				downloads.push(url);
				return archive;
			},
			extractZip: async () => downloads.at(-1)?.includes("/kprint-") === true ? extractedKprint : extracted,
		},
	};
	t.mock.module("#lib/tool", toolMock);
	const { installDprint } = await import("#lib/install");
	const tag = "v0.56.1-fork.1";
	const fork = await installDprint(tag, true, "");
	const upstream = await installDprint(tag, true, "", parseRepository("dprint/dprint"));
	const caseTag = await installDprint(tag.toUpperCase(), true, "");
	const slashTag = await installDprint("fork/preview+1", true, "");
	for (const installed of [fork, upstream, caseTag, slashTag]) assert.strictEqual(installed.cacheHit, false);
	assert.strictEqual(new Set([fork.location, upstream.location, caseTag.location, slashTag.location]).size, 4);
	assert.deepStrictEqual(downloads, [
		`https://github.com/kjanat/kprint/releases/download/${tag}/kprint-${target.cacheKey}.zip`,
		`https://github.com/dprint/dprint/releases/download/${tag}/dprint-${target.cacheKey}.zip`,
		`https://github.com/kjanat/kprint/releases/download/${tag.toUpperCase()}/kprint-${target.cacheKey}.zip`,
		`https://github.com/kjanat/kprint/releases/download/fork%2Fpreview%2B1/kprint-${target.cacheKey}.zip`,
	]);
	// kprint is installed as itself and as dprint, upstream's dprint only as dprint
	assert.ok(fork.location.endsWith(`kprint${extension}`));
	assert.strictEqual(await readFile(join(dirname(fork.location), binaryName), "utf8"), "test binary");
	assert.ok(upstream.location.endsWith(binaryName));
	assert.strictEqual(existsSync(join(dirname(upstream.location), `kprint${extension}`)), false);
	for (
		const { repository, requested } of [
			{ repository: "kjanat/kprint", requested: tag },
			{ repository: "dprint/dprint", requested: tag },
			{ repository: "kjanat/kprint", requested: tag.toUpperCase() },
			{ repository: "kjanat/kprint", requested: "fork/preview+1" },
		]
	) {
		const cached = await installDprint(requested, true, "", parseRepository(repository));
		assert.strictEqual(cached.cacheHit, true);
		assert.strictEqual(await readFile(cached.location, "utf8"), "test binary");
	}
	assert.strictEqual(downloads.length, 4);
	assert.strictEqual(requests.length, 4);
	const uncached = await installDprint(tag, false, "");
	assert.strictEqual(uncached.cacheHit, false);
	assert.strictEqual(downloads.length, 5);
});

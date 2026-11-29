#!/usr/bin/env node
// ul: the UL stack (Unkernel + Localhost). Boots Linux, compiled to
// WebAssembly, in this Node process; serves an app directory from it with
// busybox httpd; forwards the guest's port to the host's localhost; and opens
// it in a kiosk browser. Closing the browser powers the machine off.
//
//   ul [APP_DIR] [--port 8080] [--host 127.0.0.1] [--distro alpine] [--mem 256]
//      [--apks DIR] [--no-net] [--window] [--browser PATH|none]
//
// --apks DIR installs httpd from busybox-extras .apk files in DIR (made by
// scripts/fetch-apks.mjs) instead of from the network; with --no-net the
// guest then has no network at all.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { parseArgs } from "node:util";
import { createKernel, directBackend, fetchDistro, nodeFs } from "unkernel";

const { values: opt, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		port: { type: "string", default: "8080" },
		host: { type: "string", default: "127.0.0.1" },
		mem: { type: "string", default: "256" },
		apks: { type: "string" },
		"no-net": { type: "boolean", default: false },
		distro: { type: "string", default: "alpine" },
		window: { type: "boolean", default: false },
		browser: { type: "string" },
		help: { type: "boolean", short: "h" },
	},
});
if (opt.help) {
	console.log("usage: ul [APP_DIR] [--port 8080] [--host 127.0.0.1] [--distro alpine] [--mem 256] [--apks DIR] [--no-net] [--window] [--browser PATH|none]");
	process.exit(0);
}
const port = Number(opt.port);
const appDir = resolve(positionals[0] ?? new URL("examples/hello", import.meta.url).pathname);
const url = `http://localhost:${port}/`;
const t0 = performance.now();
const log = (m) => console.log(`[ul ${((performance.now() - t0) / 1000).toFixed(1).padStart(5)}s] ${m}`);

log(`booting ${opt.distro}`);
const vm = await createKernel({
	distro: await fetchDistro(opt.distro),
	memoryMiB: Number(opt.mem),
	...(opt["no-net"] ? {} : { net: directBackend() }),
});
vm.exited.then(({ kind }) => {
	if (stop.done) return;
	console.error(`ul: the machine stopped on its own (${kind})`);
	process.exit(1);
});
await vm.mount("/app", nodeFs(appDir), { readOnly: true });
log(`mounted ${appDir} at /app`);
const sh = (cmd) => vm.exec("sh", ["-c", cmd]);
if ((await sh("command -v httpd")).exitCode !== 0) {
	let cmd = "sudo apk add -q busybox-extras";
	if (opt.apks) {
		await vm.mount("/apks", nodeFs(resolve(opt.apks)), { readOnly: true });
		cmd = "sudo apk add -q --no-network --no-cache /apks/*.apk";
	}
	log(`installing busybox httpd (${cmd.replace("sudo ", "")})`);
	const r = await sh(cmd);
	if (r.exitCode !== 0) throw new Error(`apk: ${r.stderr}`);
}
const httpd = await vm.spawn("httpd", ["-f", "-p", `127.0.0.1:${port}`, "-h", "/app"], { pty: false });

const host = net.createServer();
host.on("connection", (sock) => {
	vm.connect(port).then((g) => {
		Readable.fromWeb(g.readable).on("error", () => sock.destroy()).pipe(sock);
		Readable.toWeb(sock).pipeTo(g.writable).catch(() => g.close());
		sock.on("close", () => g.close());
	}, () => sock.destroy());
});
for (let i = 0; ; i++) {
	const ok = await vm.fetch(url).then((r) => r.ok, () => false);
	if (ok) break;
	if (i === 50) throw new Error("httpd did not answer");
	await new Promise((r) => setTimeout(r, 100));
}
// Listening only now: a connection accepted before httpd answers would wait.
await new Promise((ok, fail) => host.once("error", fail).listen(port, opt.host, ok)).catch((e) => {
	console.error(`ul: cannot listen on ${opt.host}:${port}: ${e.code}`);
	process.exit(1);
});
log(`serving ${url} from the guest`);

let browser = null;
let profile = null;
async function stop(why) {
	if (stop.done) return;
	stop.done = true;
	log(`${why}: powering off`);
	browser?.kill();
	host.close();
	httpd.kill?.();
	await vm.exec("sudo", ["poweroff"]).catch(() => {});
	const { kind } = await vm.exited;
	if (profile) rmSync(profile, { recursive: true, force: true });
	log(`machine ${kind}`);
	process.exit(0);
}
process.on("SIGINT", () => stop("interrupted"));
process.on("SIGTERM", () => stop("terminated"));

const chrome = opt.browser ?? [
	"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
	"/Applications/Chromium.app/Contents/MacOS/Chromium",
	"/usr/bin/google-chrome",
	"/usr/bin/chromium",
	"/usr/bin/chromium-browser",
].find(existsSync);
if (!chrome || chrome === "none") {
	log(`no browser: open ${url} yourself, Ctrl-C to stop`);
} else {
	profile = mkdtempSync(join(tmpdir(), "ul-"));
	const args = [`--app=${url}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check"];
	if (!opt.window) args.unshift("--kiosk");
	log(`opening ${opt.window ? "an app window" : "kiosk mode (Cmd-Q or Alt-F4 to leave)"}`);
	browser = spawn(chrome, args, { stdio: "ignore" });
	browser.on("exit", () => stop("browser closed"));
}

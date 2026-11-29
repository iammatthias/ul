#!/usr/bin/env node
// fetch-apks.mjs DIR: downloads busybox-extras (httpd) for the guest's Alpine
// into DIR, from inside the guest (apk fetch, over the host's network), so
// that `ul --apks DIR --no-net` can install it with no network at run time.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createKernel, directBackend, fetchDistro, nodeFs } from "unkernel";

const out = resolve(process.argv[2] ?? "apks");
mkdirSync(out, { recursive: true });
const vm = await createKernel({ distro: await fetchDistro("alpine"), memoryMiB: 256, net: directBackend() });
await vm.mount("/out", nodeFs(out));
const r = await vm.exec("sh", ["-c", "apk fetch -q -o /out busybox-extras && ls /out"]);
await vm.exec("sudo", ["poweroff"]).catch(() => {});
await vm.exited;
if (r.exitCode !== 0) {
	console.error(`fetch-apks: ${r.stderr}`);
	process.exit(1);
}
console.log(`fetch-apks: ${r.stdout.trim().split("\n").join(", ")} in ${out}`);

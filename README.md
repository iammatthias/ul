# UL stack

Unkernel + localhost. Bring your own HTTP server.

Your server runs on Linux, compiled to WebAssembly, inside Node. Your UI is a browser in kiosk mode pointed at localhost. That's the stack. [ulstack.com](https://ulstack.com) and its examples run on it.

`ul` boots Alpine on [unkernel](https://github.com/pithings/unkernel) inside Node, mounts a directory into the guest, serves it with the guest's busybox httpd, forwards the guest's port to the host, and opens it in Chrome in kiosk mode. Quitting the browser powers the machine off.

```sh
npm install
node ul.mjs                          # examples/hello, in kiosk mode (Cmd-Q or Alt-F4 to leave)
node ul.mjs examples/pomodoro --window
node ul.mjs ./my-site --port 3000
node ul.mjs site --browser none      # just serve; Ctrl-C to stop
```

Needs Node 24 or later (JSPI). The first run downloads the Alpine image (4 MiB) into `~/.cache/unkernel`. Alpine's busybox has no httpd, so each boot installs `busybox-extras` (about 2 s over the host's network). `npm run fetch-apks` saves it to `apks/`, and then `--apks apks --no-net` installs it with no network at all.

## Sites

Each one is served by `ul` from its own guest.

| Site | Code |
| --- | --- |
| [ulstack.com](https://ulstack.com) | [`site/`](https://github.com/iammatthias/ul/tree/main/site) |
| [hello.ulstack.com](https://hello.ulstack.com) | [`examples/hello/`](https://github.com/iammatthias/ul/tree/main/examples/hello) |
| [pomodoro.ulstack.com](https://pomodoro.ulstack.com) | [`examples/pomodoro/`](https://github.com/iammatthias/ul/tree/main/examples/pomodoro) |

The stack itself is [`ul.mjs`](https://github.com/iammatthias/ul/blob/main/ul.mjs), with [`Dockerfile`](https://github.com/iammatthias/ul/blob/main/Dockerfile) and [`compose.yaml`](https://github.com/iammatthias/ul/blob/main/compose.yaml) for serving.

## Serving it

`compose.yaml` runs each directory in its own guest, in a container, on `127.0.0.1:8101` to `8103`. The guests have no network, and the image fetches Alpine and busybox-extras when it is built.

```sh
docker compose up -d --build
```

Each one takes about 100 MiB of memory.

## License

MIT

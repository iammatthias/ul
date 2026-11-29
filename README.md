# UL stack

Unkernel + Localhost. Like LAMP, minus everything.

`ul` boots Linux (compiled to WebAssembly, via [unkernel](https://github.com/pithings/unkernel)) inside Node, serves `app/` from it with busybox httpd, forwards the guest's port to `localhost`, and opens it in your browser in kiosk mode. Quitting the browser powers the machine off.

```sh
npm install
node ul.mjs                 # kiosk mode (Cmd-Q or Alt-F4 to leave)
node ul.mjs --window        # an app window instead
node ul.mjs ./site --port 3000
node ul.mjs --browser none  # just serve; Ctrl-C to stop
```

Needs Node 24 or later (JSPI). The first run downloads the Alpine image (4 MiB) into `~/.cache/unkernel`; each boot installs `busybox-extras` for httpd (about 2 s, over the host's network).

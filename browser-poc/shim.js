/*
	LDtk browser PoC — platform shim (issue chimerakang/andvari#16)

	Replaces the Electron/Node runtime expected by the compiled LDtk renderer
	(app/assets/js/renderer.js) with browser implementations:

	- an in-memory filesystem (preloaded with fixture files fetched over HTTP)
	- node modules: fs, os, path, process, buffer, zlib (pako-backed), timers…
	- electron: ipcRenderer (channels served locally), clipboard, shell

	This is the prototype of the future Andvari PlatformAdapter (#18): every
	function here is a real implementation against browser state, not an empty
	mock — writes persist in memory, watchers fire on writes, zlib really
	deflates via pako.
*/
(function () {
	"use strict";

	// ------------------------------------------------------------------ paths
	function normPath(p) {
		if (p == null) return null;
		p = String(p).replace(/\\/g, "/");
		if (!p.startsWith("/")) p = "/" + p;
		var out = [];
		p.split("/").forEach(function (seg) {
			if (seg === "" || seg === ".") return;
			if (seg === "..") { out.pop(); return; }
			out.push(seg);
		});
		return "/" + out.join("/");
	}
	function parentOf(p) {
		var i = p.lastIndexOf("/");
		return i <= 0 ? "/" : p.substring(0, i);
	}

	// ------------------------------------------------------------------ Buffer
	var td = new TextDecoder("utf-8");
	var te = new TextEncoder();
	class ShimBuffer extends Uint8Array {
		toString(enc) {
			enc = (enc || "utf8").toLowerCase();
			if (enc === "utf8" || enc === "utf-8") return td.decode(this);
			if (enc === "base64") {
				var bin = "";
				for (var i = 0; i < this.length; i++) bin += String.fromCharCode(this[i]);
				return btoa(bin);
			}
			if (enc === "hex") {
				var h = "";
				for (var j = 0; j < this.length; j++) h += this[j].toString(16).padStart(2, "0");
				return h;
			}
			if (enc === "latin1" || enc === "binary") {
				var s = "";
				for (var k = 0; k < this.length; k++) s += String.fromCharCode(this[k]);
				return s;
			}
			return td.decode(this);
		}
		static from(src, a, b) {
			if (typeof src === "string") {
				var enc = (a || "utf8").toLowerCase();
				if (enc === "base64") {
					var bin = atob(src);
					var u = new ShimBuffer(bin.length);
					for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
					return u;
				}
				if (enc === "hex") {
					var uh = new ShimBuffer(src.length / 2);
					for (var j = 0; j < uh.length; j++) uh[j] = parseInt(src.substr(j * 2, 2), 16);
					return uh;
				}
				if (enc === "latin1" || enc === "binary") {
					var ul = new ShimBuffer(src.length);
					for (var k = 0; k < src.length; k++) ul[k] = src.charCodeAt(k) & 0xff;
					return ul;
				}
				var bytes = te.encode(src);
				var ub = new ShimBuffer(bytes.length);
				ub.set(bytes);
				return ub;
			}
			if (src instanceof ArrayBuffer)
				return new ShimBuffer(src.slice(0), a, b);
			// Uint8Array / Array / haxe Bytes data
			var n = new ShimBuffer(src.length != null ? src.length : 0);
			n.set(src);
			return n;
		}
		static alloc(n) { return new ShimBuffer(n); }
		static isBuffer(x) { return x instanceof Uint8Array; }
		static concat(list) {
			var total = list.reduce(function (s, b) { return s + b.length; }, 0);
			var out = new ShimBuffer(total), off = 0;
			list.forEach(function (b) { out.set(b, off); off += b.length; });
			return out;
		}
	}

	function toBytes(data) {
		if (data instanceof Uint8Array) return ShimBuffer.from(data);
		if (data instanceof ArrayBuffer) return ShimBuffer.from(new Uint8Array(data));
		return ShimBuffer.from(String(data));
	}

	// --------------------------------------------------------- in-memory FS
	var files = new Map();   // normPath -> Uint8Array
	var dirs = new Set(["/"]);
	var watchers = [];       // {path, cb}
	var mtimes = new Map();

	function mkdirs(p) {
		p = normPath(p);
		var cur = "";
		p.split("/").forEach(function (seg) {
			if (seg === "") return;
			cur += "/" + seg;
			dirs.add(cur);
		});
	}
	var fsListeners = []; // (event:"write"|"delete"|"rename", path, extra) — adapter 掛載點

	function notifyFS(event, p, extra) {
		fsListeners.forEach(function (l) {
			try { l(event, p, extra); } catch (e) { console.error("[shim] fs listener:", e); }
		});
	}
	function writeFile(p, data) {
		p = normPath(p);
		mkdirs(parentOf(p));
		files.set(p, toBytes(data));
		mtimes.set(p, Date.now());
		notifyFS("write", p);
		watchers.forEach(function (w) {
			if (w.path === p)
				setTimeout(function () { try { w.cb("change", p.split("/").pop()); } catch (e) { console.error(e); } }, 0);
		});
	}
	function enoent(p) {
		var e = new Error("ENOENT: no such file or directory '" + p + "'");
		e.code = "ENOENT";
		return e;
	}
	function statFor(p) {
		p = normPath(p);
		var isFile = files.has(p);
		var isDir = dirs.has(p);
		if (!isFile && !isDir) throw enoent(p);
		var mt = new Date(mtimes.get(p) || 0);
		return {
			isDirectory: function () { return isDir; },
			isFile: function () { return isFile; },
			isSymbolicLink: function () { return false; },
			size: isFile ? files.get(p).length : 0,
			mtime: mt, ctime: mt, atime: mt, mtimeMs: mt.getTime()
		};
	}

	var fdTable = new Map(); // fd -> {path, pos, write:bool, buf:Array<number>|null}
	var nextFd = 10;

	var fsShim = {
		constants: { F_OK: 0, X_OK: 1, W_OK: 2, R_OK: 4 },
		existsSync: function (p) { p = normPath(p); return files.has(p) || dirs.has(p); },
		statSync: statFor,
		lstatSync: statFor,
		fstatSync: function (fd) { return statFor(fdTable.get(fd).path); },
		accessSync: function (p) { if (!fsShim.existsSync(p)) throw enoent(p); },
		realpathSync: function (p) { return normPath(p); },
		readFileSync: function (p) {
			p = normPath(p);
			if (!files.has(p)) throw enoent(p);
			return ShimBuffer.from(files.get(p));
		},
		readFile: function (p, cb) {
			setTimeout(function () {
				try { cb(null, fsShim.readFileSync(p)); } catch (e) { cb(e, null); }
			}, 0);
		},
		writeFileSync: function (p, data) { writeFile(p, data); },
		appendFileSync: function (p, data) {
			p = normPath(p);
			var prev = files.get(p) || new Uint8Array(0);
			writeFile(p, ShimBuffer.concat([ShimBuffer.from(prev), toBytes(data)]));
		},
		copyFileSync: function (src, dst) { writeFile(dst, fsShim.readFileSync(src)); },
		renameSync: function (a, b) {
			a = normPath(a); b = normPath(b);
			if (files.has(a)) { files.set(b, files.get(a)); mtimes.set(b, Date.now()); files.delete(a); notifyFS("rename", a, b); return; }
			if (dirs.has(a)) {
				Array.from(dirs).forEach(function (d) {
					if (d === a || d.startsWith(a + "/")) { dirs.delete(d); dirs.add(b + d.substring(a.length)); }
				});
				Array.from(files.keys()).forEach(function (f) {
					if (f.startsWith(a + "/")) { files.set(b + f.substring(a.length), files.get(f)); files.delete(f); }
				});
				return;
			}
			throw enoent(a);
		},
		unlinkSync: function (p) {
			p = normPath(p);
			if (!files.has(p)) throw enoent(p);
			files.delete(p); mtimes.delete(p);
			notifyFS("delete", p);
		},
		mkdirSync: function (p, opts) { mkdirs(p); },
		rmdirSync: function (p, opts) {
			p = normPath(p);
			Array.from(dirs).forEach(function (d) { if (d === p || d.startsWith(p + "/")) dirs.delete(d); });
			Array.from(files.keys()).forEach(function (f) { if (f.startsWith(p + "/")) { files.delete(f); mtimes.delete(f); } });
		},
		readdirSync: function (p) {
			p = normPath(p);
			if (!dirs.has(p)) throw enoent(p);
			var prefix = p === "/" ? "/" : p + "/";
			var names = new Set();
			files.forEach(function (_, f) {
				if (f.startsWith(prefix)) {
					var rest = f.substring(prefix.length);
					names.add(rest.split("/")[0]);
				}
			});
			dirs.forEach(function (d) {
				if (d !== p && d.startsWith(prefix)) {
					var rest = d.substring(prefix.length);
					names.add(rest.split("/")[0]);
				}
			});
			return Array.from(names);
		},
		openSync: function (p, flags) {
			p = normPath(p);
			var write = /[wa]/.test(flags || "r");
			if (!write && !files.has(p)) throw enoent(p);
			var fd = nextFd++;
			var init = (flags || "").indexOf("a") >= 0 && files.has(p) ? Array.from(files.get(p)) : [];
			fdTable.set(fd, { path: p, pos: 0, write: write, buf: write ? init : null });
			if (write && (flags || "").indexOf("a") < 0) writeFile(p, new Uint8Array(0));
			return fd;
		},
		writeSync: function (fd, data, offset, length, position) {
			var f = fdTable.get(fd);
			var bytes = typeof data === "string" ? te.encode(data) : new Uint8Array(data.buffer || data, 0, data.length);
			if (offset != null && length != null) bytes = bytes.subarray(offset, offset + length);
			for (var i = 0; i < bytes.length; i++) f.buf.push(bytes[i]);
			writeFile(f.path, new Uint8Array(f.buf));
			return bytes.length;
		},
		readSync: function (fd, buffer, offset, length, position) {
			var f = fdTable.get(fd);
			var data = files.get(f.path) || new Uint8Array(0);
			var pos = position != null && position >= 0 ? position : f.pos;
			var n = Math.min(length, data.length - pos);
			if (n <= 0) return 0;
			for (var i = 0; i < n; i++) buffer[offset + i] = data[pos + i];
			if (position == null || position < 0) f.pos += n;
			return n;
		},
		fsyncSync: function (fd) { },
		closeSync: function (fd) { fdTable.delete(fd); },
		watch: function (p, arg1, arg2) {
			var cb = typeof arg1 === "function" ? arg1 : arg2;
			var w = { path: normPath(p), cb: cb };
			watchers.push(w);
			return {
				on: function () { },
				close: function () {
					var i = watchers.indexOf(w);
					if (i >= 0) watchers.splice(i, 1);
				}
			};
		}
	};

	// ------------------------------------------------------------- process/os
	var processShim = {
		platform: "browser",
		arch: "wasm",
		env: {},
		argv: [],
		versions: { node: "0.0.0-browser", electron: "0.0.0-browser" },
		cwd: function () { return "/"; },
		hrtime: function (prev) {
			var ms = performance.now();
			var s = Math.floor(ms / 1000);
			var ns = Math.round((ms - s * 1000) * 1e6);
			if (prev) {
				var ds = s - prev[0], dns = ns - prev[1];
				if (dns < 0) { ds--; dns += 1e9; }
				return [ds, dns];
			}
			return [s, ns];
		},
		nextTick: function (fn) { Promise.resolve().then(fn); },
		on: function () { }
	};

	var osShim = {
		platform: function () { return "browser"; },
		homedir: function () { return "/home"; },
		tmpdir: function () { return "/tmp"; },
		EOL: "\n"
	};

	var pathShim = {
		sep: "/",
		normalize: normPath,
		resolve: function () { return normPath(Array.prototype.join.call(arguments, "/")); },
		join: function () { return normPath(Array.prototype.join.call(arguments, "/")); },
		dirname: parentOf,
		basename: function (p) { return normPath(p).split("/").pop(); },
		extname: function (p) {
			var b = pathShim.basename(p), i = b.lastIndexOf(".");
			return i <= 0 ? "" : b.substring(i);
		},
		isAbsolute: function (p) { return /^([a-zA-Z]:[\\/]|\/)/.test(p); }
	};

	// ------------------------------------------------------------------ zlib
	var zlibShim = {
		deflateSync: function (b) { return ShimBuffer.from(pako.deflate(b)); },
		inflateSync: function (b) { return ShimBuffer.from(pako.inflate(b)); },
		inflateRawSync: function (b) { return ShimBuffer.from(pako.inflateRaw(b)); },
		deflateRawSync: function (b) { return ShimBuffer.from(pako.deflateRaw(b)); },
		gzipSync: function (b) { return ShimBuffer.from(pako.gzip(b)); },
		gunzipSync: function (b) { return ShimBuffer.from(pako.ungzip(b)); }
	};

	// --------------------------------------------------------------- electron
	var ipcListeners = new Map(); // channel -> [cb]

	var syncChannels = {
		getScreenWidth: function () { return window.screen.width; },
		getScreenHeight: function () { return window.screen.height; },
		getZoom: function () { return 1; },
		getPixelRatio: function () { return window.devicePixelRatio || 1; },
		getRawArgs: function () { return []; },
		getAppResourceDir: function () { return "/appRes"; },
		// 注意：LDtk 的 isInAppDir 以 FilePath.fromFile(exeDir).directory 當前綴，
		// 太淺的路徑（如 "/app"）會退化成 "/" 而吞掉所有路徑。
		getExeDir: function () { return "/opt/ldtk/bin"; },
		getLogDir: function () { return "/userData/logs"; },
		getUserDataDir: function () { return "/userData"; },
		isFullScreen: function () { return document.fullscreenElement != null; },
		isDevToolsOpened: function () { return false; },
		isThrottlingEnabled: function () { return false; },
		locate: function () { return false; }
	};

	var invokeChannels = {
		appReady: function () { console.info("[shim] appReady"); },
		setWindowTitle: function (t) { document.title = t; },
		setFullScreen: function (flag) {
			try {
				if (flag) document.documentElement.requestFullscreen().catch(function () { });
				else if (document.fullscreenElement) document.exitFullscreen().catch(function () { });
			} catch (e) { }
		},
		reloadWindow: function () { window.location.reload(); },
		exitApp: function () { console.warn("[shim] exitApp ignored in browser"); },
		openDevTools: function () { }, closeDevTools: function () { }, toggleDevTools: function () { },
		minimize: function () { }, showWindow: function () { }, hideWindow: function () { },
		disableThrottling: function () { }, enableThrottling: function () { },
		fatalError: function (msg) { console.error("[shim] fatalError:", msg); },
		showError: function (title, msg) { console.error("[shim] error:", title, msg); },
		checkOnly: function () { }, download: function () { }, checkAndInstall: function () { },
		quitAndInstall: function () { }
	};

	var ipcRenderer = {
		on: function (channel, cb) {
			if (!ipcListeners.has(channel)) ipcListeners.set(channel, []);
			ipcListeners.get(channel).push(cb);
			return ipcRenderer;
		},
		once: function (channel, cb) { return ipcRenderer.on(channel, cb); },
		removeAllListeners: function (channel) { ipcListeners.delete(channel); },
		send: function (channel) { console.info("[shim] ipc send:", channel); },
		sendSync: function (channel) {
			var h = syncChannels[channel];
			if (h) return h.apply(null, Array.prototype.slice.call(arguments, 1));
			console.warn("[shim] unhandled ipc sendSync:", channel);
			return null;
		},
		invoke: function (channel) {
			var h = invokeChannels[channel];
			if (h) return Promise.resolve(h.apply(null, Array.prototype.slice.call(arguments, 1)));
			console.warn("[shim] unhandled ipc invoke:", channel);
			return Promise.resolve(null);
		}
	};

	var clipboardText = "";
	var clipboardShim = {
		readText: function () { return clipboardText; },
		writeText: function (t) {
			clipboardText = String(t == null ? "" : t);
			if (navigator.clipboard && navigator.clipboard.writeText)
				navigator.clipboard.writeText(clipboardText).catch(function () { });
		},
		write: function (data) { if (data && data.text != null) clipboardShim.writeText(data.text); },
		readImage: function () { return { isEmpty: function () { return true; } }; }
	};

	var shellShim = {
		openExternal: function (url) { window.open(url, "_blank", "noopener"); },
		openPath: function (p) { console.info("[shim] shell.openPath:", p); },
		showItemInFolder: function (p) { console.info("[shim] shell.showItemInFolder:", p); }
	};

	var electronShim = {
		ipcRenderer: ipcRenderer,
		clipboard: clipboardShim,
		shell: shellShim
	};

	var autoUpdaterShim = {
		autoUpdater: {
			on: function () { return this; },
			checkForUpdates: function () { return Promise.resolve(null); },
			downloadUpdate: function () { return Promise.resolve(null); },
			quitAndInstall: function () { }
		}
	};

	var childProcessShim = {
		spawn: function (cmd) { throw new Error("child_process.spawn is not available in the browser (" + cmd + ")"); },
		spawnSync: function (cmd) { return { error: new Error("child_process unavailable in browser"), status: 1, stdout: "", stderr: "" }; }
	};

	var httpsShim = {
		get: function (url, cb) {
			console.warn("[shim] https.get ignored in browser:", url && url.href || url);
			return { on: function () { return this; }, end: function () { } };
		}
	};

	var timersShim = {
		setTimeout: window.setTimeout.bind(window),
		clearTimeout: window.clearTimeout.bind(window),
		setInterval: window.setInterval.bind(window),
		clearInterval: window.clearInterval.bind(window),
		setImmediate: function (fn) { return window.setTimeout(fn, 0); },
		clearImmediate: function (id) { window.clearTimeout(id); }
	};

	// ------------------------------------------------------------- require()
	var modules = {
		"fs": fsShim,
		"os": osShim,
		"path": pathShim,
		"zlib": zlibShim,
		"process": processShim,
		"timers": timersShim,
		"buffer": { Buffer: ShimBuffer },
		"electron": electronShim,
		"electron-updater": autoUpdaterShim,
		"child_process": childProcessShim,
		"https": httpsShim
	};

	window.require = function (name) {
		if (Object.prototype.hasOwnProperty.call(modules, name)) return modules[name];
		if (name === "sortablejs") return window.Sortable;
		if (name === "codemirror") return window.CodeMirror;
		if (name === "simple-color-picker") return window.SimpleColorPicker;
		if (name.indexOf("codemirror/") === 0) return {}; // addons self-register on the global
		if (/jquery/.test(name)) return window.jQuery;
		console.warn("[shim] require(): unknown module", name);
		return {};
	};

	window.process = processShim;
	window.global = window;
	window.Buffer = ShimBuffer;

	// ------------------------------------------- fixture preload + boot glue
	window.__shimFS = { files: files, dirs: dirs, writeFile: writeFile, mkdirs: mkdirs, listeners: fsListeners };

	// Preload a list of {url, path} entries into the memory FS, then run cb.
	window.__shimPreload = function (entries, cb) {
		mkdirs("/userData/logs");
		mkdirs("/userData/settings");
		mkdirs("/appRes/samples");
		mkdirs("/app");
		var left = entries.length;
		if (left === 0) return cb();
		entries.forEach(function (e) {
			fetch(e.url).then(function (r) {
				if (!r.ok) throw new Error("HTTP " + r.status + " for " + e.url);
				return r.arrayBuffer();
			}).then(function (ab) {
				writeFile(e.path, new Uint8Array(ab));
				if (--left === 0) cb();
			}).catch(function (err) {
				console.error("[shim] preload failed:", e.url, err);
				if (--left === 0) cb();
			});
		});
	};
})();

/*
	Andvari Workspace 後端 adapter（issue chimerakang/andvari#18 的雛形）。

	把 shim 的 in-memory FS 掛到 Andvari Workspace API（#17）：
	- 開機：ListWorkspaceFiles + ReadWorkspaceFile 逐檔載入 /workspace/ 下
	- 編輯：/workspace/ 下的 write/delete/rename 以 debounce 批次
	  WriteWorkspaceFiles（原子、base_revision 樂觀鎖）寫回伺服器
	- revision 衝突（HTTP 409 / Aborted）→ 顯示明確錯誤並停止 autosave，
	  絕不靜默覆蓋

	啟用方式：URL query 帶 ?project=hersir&workspace=topdown_demo&token=...
	（server 預設同源；跨源需自帶 ?server=）。未帶 workspace 參數時整個
	adapter 不啟用，PoC 退回純記憶體模式。
*/
(function () {
	"use strict";

	var q = new URLSearchParams(window.location.search);
	var cfg = {
		server: q.get("server") || "",
		project: q.get("project"),
		workspace: q.get("workspace"),
		token: q.get("token") || window.localStorage.getItem("andvari_token") || ""
	};
	window.__workspaceCfg = cfg;
	if (!cfg.project || !cfg.workspace) return; // 未啟用

	if (q.get("token")) window.localStorage.setItem("andvari_token", q.get("token"));

	var RPC = cfg.server + "/andvari.v1.AndvariService/";
	var ROOT = "/workspace/";
	var revision = "0";
	var conflicted = false;

	function rpc(method, body) {
		return fetch(RPC + method, {
			method: "POST",
			headers: {
				"Authorization": "Bearer " + cfg.token,
				"Content-Type": "application/json"
			},
			body: JSON.stringify(body)
		}).then(function (r) {
			return r.json().then(function (json) {
				if (!r.ok) {
					var err = new Error(method + ": " + (json.message || r.status));
					err.code = json.code;
					err.status = r.status;
					throw err;
				}
				return json;
			});
		});
	}

	function b64FromBytes(bytes) {
		var bin = "";
		for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
		return btoa(bin);
	}
	function bytesFromB64(b64) {
		var bin = atob(b64);
		var out = new Uint8Array(bin.length);
		for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
		return out;
	}

	function banner(msg, color) {
		var el = document.getElementById("wsBanner");
		if (!el) {
			el = document.createElement("div");
			el.id = "wsBanner";
			el.style.cssText = "position:fixed;bottom:0;right:0;z-index:99999;font:12px system-ui;padding:4px 10px;border-radius:6px 0 0 0;color:#fff;opacity:.92";
			document.body.appendChild(el);
		}
		el.style.background = color || "#2b5f9e";
		el.textContent = msg;
	}

	// ── 載入 ───────────────────────────────────────────────
	// 回傳 Promise<projectPath|null>；boot glue 等它完成再啟動 renderer。
	window.__workspaceLoad = function () {
		banner("workspace 載入中…");
		return rpc("ListWorkspaceFiles", { project: cfg.project, workspace: cfg.workspace })
			.then(function (list) {
				revision = list.revision || "0";
				var files = list.files || [];
				return Promise.all(files.map(function (f) {
					return rpc("ReadWorkspaceFile", { project: cfg.project, workspace: cfg.workspace, path: f.path })
						.then(function (resp) {
							window.__shimFS.writeQuiet(ROOT + f.path, bytesFromB64(resp.data || ""));
						});
				})).then(function () {
					var projectFile = null;
					files.forEach(function (f) { if (f.path.endsWith(".ldtk") && !projectFile) projectFile = ROOT + f.path; });
					banner("workspace r" + revision + " 已載入（" + files.length + " 檔）", "#2e7d32");
					return projectFile;
				});
			})
			.catch(function (err) {
				console.error("[workspace] load failed:", err);
				banner("workspace 載入失敗：" + err.message, "#b71c1c");
				return null;
			});
	};

	// ── 寫回（debounce 原子批次）─────────────────────────────
	var dirty = new Map(); // wsPath -> {op:"write"} | {op:"delete"} | {op:"move", to}
	var timer = null;

	function wsPath(p) {
		return p.indexOf(ROOT) === 0 ? p.substring(ROOT.length) : null;
	}

	function queue(path, entry) {
		if (conflicted) return;
		dirty.set(path, entry);
		if (timer) clearTimeout(timer);
		timer = setTimeout(flush, 800);
	}

	function flush() {
		timer = null;
		if (!dirty.size || conflicted) return;
		var ops = [];
		dirty.forEach(function (entry, path) {
			if (entry.op === "write") {
				var data = window.__shimFS.files.get(ROOT + path);
				if (!data) return;
				ops.push({ type: "WORKSPACE_OP_TYPE_WRITE", path: path, data: b64FromBytes(data) });
			} else if (entry.op === "delete") {
				ops.push({ type: "WORKSPACE_OP_TYPE_DELETE", path: path });
			} else if (entry.op === "move") {
				ops.push({ type: "WORKSPACE_OP_TYPE_MOVE", path: path, toPath: entry.to });
			}
		});
		var flushed = new Map(dirty);
		dirty.clear();
		if (!ops.length) return;
		banner("autosave 中…（r" + revision + "）");
		rpc("WriteWorkspaceFiles", {
			project: cfg.project, workspace: cfg.workspace,
			baseRevision: revision, ops: ops
		}).then(function (resp) {
			revision = resp.revision;
			banner("已儲存 → r" + revision, "#2e7d32");
		}).catch(function (err) {
			if (err.code === "aborted" || err.status === 409) {
				conflicted = true;
				console.error("[workspace] revision conflict — autosave stopped:", err.message);
				banner("版本衝突：其他人已更新此 workspace，autosave 已停止（重新整理載入最新版）", "#b71c1c");
				return;
			}
			console.error("[workspace] autosave failed, will retry:", err);
			banner("儲存失敗，稍後重試：" + err.message, "#e65100");
			flushed.forEach(function (v, k) { if (!dirty.has(k)) dirty.set(k, v); });
			timer = setTimeout(flush, 3000);
		});
	}

	// writeQuiet：載入時寫檔但不觸發 autosave 迴圈。
	var loading = false;
	window.__shimFS.writeQuiet = function (p, data) {
		loading = true;
		try { window.__shimFS.writeFile(p, data); } finally { loading = false; }
	};

	window.__shimFS.listeners.push(function (event, p, extra) {
		if (loading) return;
		var rel = wsPath(p);
		if (rel == null) return;
		if (event === "write") queue(rel, { op: "write" });
		else if (event === "delete") queue(rel, { op: "delete" });
		else if (event === "rename") {
			var toRel = wsPath(extra);
			if (toRel != null) queue(rel, { op: "move", to: toRel });
			else queue(rel, { op: "delete" });
		}
	});
})();

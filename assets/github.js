// Reads and saves the collection. Each save is one commit to the repo below.
const GitHub = (() => {
  const OWNER = "MarcusRobles", REPO = "disney-pins", BRANCH = "main", KEY = "disney-pins-key";
  const api = `https://api.github.com/repos/${OWNER}/${REPO}`;
  let key = null;
  try { key = localStorage.getItem(KEY); } catch {}

  const fail = (message, code) => Object.assign(new Error(message), { code });
  async function call(path, { method = "GET", body, raw, using = key } = {}) {
    let r;
    try {
      r = await fetch(api + path, { method, cache: "no-store", body: body && JSON.stringify(body),
        headers: { Authorization: "Bearer " + using, Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" } });
    } catch { throw fail("GitHub could not be reached. Check your connection and try again.", 0); }
    if (r.ok) return raw ? r.text() : r.json();
    if (r.status === 401) { forget(); throw fail("Your GitHub key has expired or was removed. Connect this device again.", 401); }
    if (r.status === 429 || r.headers.get("x-ratelimit-remaining") === "0") throw fail("GitHub is limiting requests. Wait a few minutes and try again.", r.status);
    if (r.status === 403 || r.status === 404) throw fail(`This key cannot change ${REPO}. Check its repository access and that Contents is “Read and write”.`, r.status);
    throw fail(`GitHub could not save this (error ${r.status}). Try again.`, r.status);
  }
  function forget() { key = null; try { localStorage.removeItem(KEY); } catch {} }

  async function connect(value) {
    // Writing an unused blob proves the key can save, and changes nothing in the repo.
    await call("/git/blobs", { method: "POST", using: value, body: { content: "key check", encoding: "utf-8" } });
    key = value;
    try { localStorage.setItem(KEY, value); } catch {}
  }
  const read = async ref => JSON.parse(await call(`/contents/pins.json?ref=${ref}`, { raw: true }));

  async function load() {
    // The published copy is about a minute behind a save, so a connected device asks GitHub directly.
    if (key) try { return await read(BRANCH); } catch (e) { console.warn(e.message); }
    const r = await fetch("pins.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) throw fail("The collection did not load. Refresh to try again.");
    return r.json();
  }
  const base64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(",")[1]); f.onerror = no; f.readAsDataURL(blob); });

  // change(data) edits the newest data, so saves from two devices do not overwrite each other.
  // It returns the photo paths to delete, if any.
  async function save(message, change, files = {}) {
    const uploads = [];
    for (const [path, blob] of Object.entries(files)) {
      const { sha } = await call("/git/blobs", { method: "POST", body: { content: await base64(blob), encoding: "base64" } });
      uploads.push({ path, mode: "100644", type: "blob", sha });
    }
    for (let tries = 0; ; tries++) {
      const head = (await call(`/git/ref/heads/${BRANCH}`)).object.sha;
      const base = (await call(`/git/commits/${head}`)).tree.sha;
      const data = await read(head);
      const gone = (change(data) || []).filter(Boolean).map(path => ({ path, mode: "100644", type: "blob", sha: null }));
      const tree = await call("/git/trees", { method: "POST", body: { base_tree: base, tree: [...uploads, ...gone,
        { path: "pins.json", mode: "100644", type: "blob", content: JSON.stringify(data, null, 1) + "\n" }] } });
      const commit = await call("/git/commits", { method: "POST", body: { message, tree: tree.sha, parents: [head] } });
      try { await call(`/git/refs/heads/${BRANCH}`, { method: "PATCH", body: { sha: commit.sha } }); return data; }
      catch (e) { if (![409, 422].includes(e.code) || tries > 3) throw e; }
    }
  }
  return { connect, forget, load, save, REPO, get connected() { return !!key; },
    raw: path => `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${path}`,
    keyPage: `https://github.com/settings/personal-access-tokens/new?name=${REPO}&description=Add+pins+from+the+pin+site&target_name=${OWNER}&expires_in=365&contents=write` };
})();

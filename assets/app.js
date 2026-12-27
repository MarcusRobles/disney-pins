const $ = id => document.getElementById(id);
const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
const FELTS = { navy: "Navy", teal: "Teal", plum: "Plum", red: "Red", green: "Green", gold: "Gold" };
const TYPES = { text: "Text", number: "Number", yesno: "Yes or no" };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fold = s => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").replace(/[’‘]/g, "'").toLowerCase();
const count = n => n + (n === 1 ? " pin" : " pins");
const byName = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });

let data = null, filters = {}, sort = "new";
const fresh = {}; // photos saved in this visit, shown before GitHub publishes them
const board = id => data.boards.find(b => b.id === id);
const openBoard = () => data && board(location.hash.slice(1));
const value = (pin, f) => pin.fields?.[f.id] ?? "";
const small = path => path.replace("photos/", "photos/small/");
const nextColor = () => Object.keys(FELTS)[data.boards.length % 6];

function photo(path, alt = "") {
  const img = make("img");
  img.alt = alt; img.loading = "lazy"; img.decoding = "async";
  img.onerror = () => { img.onerror = null; img.src = GitHub.raw(path); };
  img.src = fresh[path] || path;
  return img;
}
function toast(text) { $("toast").textContent = text; clearTimeout(toast.t); toast.t = setTimeout(() => $("toast").textContent = "", 5000); }

/* ---------- page ---------- */
function draw() {
  if (!data) return;
  const here = openBoard(), q = $("search").value.trim();
  document.title = here ? here.name : "Our Disney pins";
  if (here) {
    const back = make("a", "back", "All boards"); back.href = "#";
    const edit = make("button", "link", "Edit board"); edit.type = "button"; edit.onclick = () => gate(() => boardForm(here));
    $("title").replaceChildren(back, make("h1", "", here.name), edit);
  } else $("title").replaceChildren(make("h1", "", "Our Disney pins"));
  $("search").placeholder = here ? "Search this board" : "Search pins";
  $("search").ariaLabel = $("search").placeholder;

  $("boardsBox").hidden = !!here || !!q || !data.boards.length;
  $("boards").replaceChildren(...data.boards.map(b => {
    const mine = data.pins.filter(p => p.board === b.id), shown = mine.filter(p => p.photo).slice(-6).reverse();
    const felt = make("span", "felt mini " + b.color);
    for (let i = 0; i < 6; i++) felt.append(make("span", shown[i] ? "slot full" : "slot", shown[i] && photo(small(shown[i].photo))));
    const a = make("a", "", felt, make("b", "", b.name), make("span", "note", mine.length ? count(mine.length) : "No pins yet"));
    a.href = "#" + b.id;
    return make("li", "", a);
  }));

  const inView = data.pins.filter(p => !here || p.board === here.id);
  drawFilters(inView);
  const words = fold(q).split(/\s+/).filter(Boolean);
  const active = data.fields.filter(f => filters[f.id]);
  const found = inView.filter(p => {
    const text = fold([p.name, board(p.board)?.name, ...data.fields.map(f => f.type === "yesno" ? (value(p, f) === "Yes" ? f.name : "") : value(p, f))].join(" "));
    return words.every(w => text.includes(w)) && active.every(f => filters[f.id] === "none" ? value(p, f) === "" : filters[f.id] === "=" + value(p, f));
  }).reverse(); // newest first
  if (sort === "name") found.sort((a, b) => byName(a.name, b.name));
  const by = data.fields.find(f => f.id === sort);
  if (by) found.sort((a, b) => (value(a, by) === "") - (value(b, by) === "") || byName(value(a, by), value(b, by)) || byName(a.name, b.name));

  const narrowed = q || active.length;
  $("pinsBox").className = here ? "felt big " + here.color : "";
  $("pinsHead").textContent = narrowed ? `${count(found.length)} found` : here ? count(found.length) : `All ${count(found.length)}`;
  $("pinsHead").hidden = !data.pins.length && !here;
  $("pins").replaceChildren(...found.map(p => {
    const b = make("button", "pin", make("span", "pic", p.photo ? photo(small(p.photo)) : make("span", "nophoto", "No photo")), make("b", "", p.name),
      make("span", "note", data.fields.slice(0, 2).filter(f => f.type !== "yesno").map(f => value(p, f)).filter(Boolean).join(", ")));
    b.type = "button"; b.onclick = () => view(p.id);
    return make("li", "", b);
  }));
  $("empty").textContent = found.length ? "" : narrowed ? "No pins match. Try a different word or clear a filter."
    : here ? "This board is empty. Add a pin to start it." : data.boards.length ? "Your boards are ready. Add your first pin." : "Add a board to start, such as one for a park, a movie or a trip.";
  $("connect").textContent = GitHub.connected ? "Disconnect this device" : "Connect this device to add pins";
}

function drawFilters(pins) {
  const pick = (label, options, now, set) => {
    const s = make("select", now && label !== "Sort" ? "on" : ""); s.ariaLabel = label;
    for (const [v, t] of options) s.append(new Option(t, v, false, v === now));
    s.onchange = () => { set(s.value); draw(); [...$("filters").children].find(e => e.ariaLabel === label)?.focus(); };
    return s;
  };
  const parts = [];
  for (const f of data.fields) {
    const all = [...new Set(pins.map(p => value(p, f)))], values = all.filter(v => v !== "").sort(byName);
    const ok = v => !v || (v === "none" ? all.includes("") : all.some(x => "=" + x === v));
    if (!ok(filters[f.id])) delete filters[f.id];
    if (!values.length) continue;
    if (f.type === "number") values.reverse();
    parts.push(pick(f.name, [["", f.name], ...values.map(v => ["=" + v, f.type === "yesno" ? `${f.name}: ${v}` : v]), ...(all.includes("") ? [["none", `${f.name}: blank`]] : [])],
      filters[f.id] || "", v => { if (v) filters[f.id] = v; else delete filters[f.id]; }));
  }
  if (sort !== "new" && sort !== "name" && !data.fields.some(f => f.id === sort)) sort = "new";
  if (pins.length > 1) parts.push(pick("Sort", [["new", "Newest first"], ["name", "Sort by name"], ...data.fields.map(f => [f.id, "Sort by " + f.name.toLowerCase()])], sort, v => sort = v));
  $("filters").replaceChildren(...parts);
}

function view(id) {
  const p = data.pins.find(p => p.id === id), dl = make("dl");
  for (const [k, v] of [["Board", board(p.board)?.name], ...data.fields.map(f => [f.name, value(p, f)])]) if (v) dl.append(make("div", "", make("dt", "", k), make("dd", "", v)));
  const edit = make("button", "btn main", "Edit pin"), close = make("button", "btn", "Close"), h = make("h2", "", p.name);
  h.id = "viewName"; edit.type = close.type = "button";
  edit.onclick = () => { $("pinView").close(); gate(() => pinForm(p)); };
  close.onclick = () => $("pinView").close();
  $("viewBody").replaceChildren(...(p.photo ? [photo(p.photo, "Photo of " + p.name)] : []), h, dl, make("div", "actions", edit, close));
  $("pinView").showModal();
}

/* ---------- saving ---------- */
let after = null;
function gate(next) { // changes need a connected device
  if (GitHub.connected) return next();
  after = next; $("key").value = ""; error($("connectForm"), ""); $("connectDialog").showModal();
}
const error = (form, text) => { const e = form.querySelector(".error"); e.textContent = text; if (text) e.scrollIntoView({ block: "nearest" }); };
async function busy(form, button, label, work) {
  const text = button.textContent, controls = [...form.elements].filter(e => !e.disabled), box = form.closest("dialog");
  error(form, ""); controls.forEach(e => e.disabled = true); button.textContent = label; box.dataset.busy = "1";
  try { await work(); return true; }
  catch (e) { console.warn(e); error(form, e.message); if (e.code === 401) gate(() => {}); return false; }
  finally { controls.forEach(e => e.disabled = false); button.textContent = text; delete box.dataset.busy; draw(); }
}
const gone = what => { throw new Error(`This ${what} was deleted on another device. Close this and refresh the page.`); };
const checkBoard = (d, name, id) => {
  if (!name) throw new Error("Give the board a name.");
  if (d.boards.some(b => b.id !== id && fold(b.name) === fold(name))) throw new Error(`You already have a board called ${name}.`);
};

/* ---------- pin form ---------- */
let editing = null, picked = null;
function drawPinFields(values) {
  $("pinFields").replaceChildren(...data.fields.map(f => {
    let input, list;
    if (f.type === "yesno") { input = make("select"); for (const v of ["", "Yes", "No"]) input.append(new Option(v || "Not set", v)); }
    else {
      input = make("input"); input.autocomplete = "off"; input.maxLength = 500;
      if (f.type === "number") input.inputMode = "decimal";
      else { // suggest values already used, so the same collection is spelled the same way
        list = make("datalist"); list.id = "used-" + f.id; input.setAttribute("list", list.id);
        for (const v of [...new Set(data.pins.map(p => value(p, f)).filter(Boolean))].sort(byName)) list.append(new Option(v));
      }
    }
    input.dataset.field = f.id; input.value = values[f.id] ?? "";
    return make("label", "", f.name, input, list);
  }));
}
const pinValues = () => Object.fromEntries([...$("pinFields").querySelectorAll("[data-field]")].map(e => [e.dataset.field, e.value.trim()]));
function setPhoto(src) {
  $("photoPreview").hidden = !src; if (src) $("photoPreview").src = src; else $("photoPreview").removeAttribute("src");
  $("photoText").textContent = src ? "Change photo" : "Add photo";
}
function pinForm(pin, keep) {
  editing = pin?.id || null; picked = null; $("photo").value = "";
  $("pinTitle").textContent = pin ? "Edit pin" : "Add a pin";
  $("pinName").value = pin?.name || "";
  $("pinBoard").replaceChildren(...data.boards.map(b => new Option(b.name, b.id)), new Option("New board…", "new"));
  $("pinBoard").value = pin?.board || keep?.board || openBoard()?.id || data.boards[0]?.id || "new";
  $("pinNewBoard").value = ""; $("newBoardBox").hidden = $("pinBoard").value !== "new";
  drawPinFields(pin?.fields || Object.fromEntries(data.fields.filter(f => f.type !== "yesno").map(f => [f.id, keep?.fields[f.id]])));
  setPhoto(pin?.photo && (fresh[pin.photo] || pin.photo));
  $("another").hidden = !!pin; $("deletePin").hidden = !pin;
  error($("pinForm"), "");
  if (!$("pinDialog").open) $("pinDialog").showModal();
  $("pinDialog").scrollTop = 0;
}
$("photoPreview").onerror = e => { const p = data?.pins.find(p => p.id === editing)?.photo; if (p && !picked && !e.target.src.startsWith("https://raw")) e.target.src = GitHub.raw(p); };
$("pinBoard").onchange = () => { $("newBoardBox").hidden = $("pinBoard").value !== "new"; if (!$("newBoardBox").hidden) $("pinNewBoard").focus(); };

// Redrawing the photo shrinks it and drops the location and camera details.
async function shrink(img, edge, quality) {
  const k = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight)), c = make("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("empty")), "image/jpeg", quality));
}
$("photo").onchange = async () => {
  const file = $("photo").files[0]; if (!file) return;
  const url = URL.createObjectURL(file), img = new Image();
  error($("pinForm"), "");
  const save = $("pinForm").querySelectorAll("[type=submit]"); save.forEach(b => b.disabled = true); // wait for the photo
  try {
    img.src = url; await img.decode();
    picked = { big: await shrink(img, 1400, .85), small: await shrink(img, 480, .8) };
    setPhoto(URL.createObjectURL(picked.big));
  } catch { $("photo").value = ""; error($("pinForm"), "That photo could not be opened here. Try a JPEG or PNG."); }
  finally { URL.revokeObjectURL(url); save.forEach(b => b.disabled = false); }
};
$("pinForm").onsubmit = async e => {
  e.preventDefault();
  const again = e.submitter === $("another"), button = again ? $("another") : e.target.querySelector("[type=submit]");
  const name = $("pinName").value.trim(), id = editing || newId(), fields = pinValues(), pic = picked;
  let boardId = $("pinBoard").value;
  const makes = boardId === "new" ? { id: newId(), name: $("pinNewBoard").value.trim(), color: nextColor() } : null;
  if (!name) { error(e.target, "Give the pin a name."); return $("pinName").focus(); }
  const bad = data.fields.find(f => f.type === "number" && fields[f.id] && !Number.isFinite(Number(fields[f.id])));
  if (bad) return error(e.target, `${bad.name} needs to be a number.`);
  const files = {}, path = pic && `photos/${id}-${Date.now().toString(36)}.jpg`;
  if (pic) { files[path] = pic.big; files[small(path)] = pic.small; }
  const ok = await busy(e.target, button, "Saving…", async () => {
    if (makes) { checkBoard(data, makes.name); boardId = makes.id; }
    const next = await GitHub.save(`${editing ? "Edit" : "Add"} pin: ${name}`, d => {
      if (makes) { checkBoard(d, makes.name); d.boards.push(makes); }
      if (!d.boards.some(b => b.id === boardId)) gone("board");
      let p = d.pins.find(p => p.id === id), old = [];
      if (!p) { if (editing) gone("pin"); d.pins.push(p = { id, added: new Date().toISOString().slice(0, 10) }); }
      if (pic && p.photo) old = [p.photo, small(p.photo)];
      Object.assign(p, { name, board: boardId, fields: Object.fromEntries(Object.entries({ ...p.fields, ...fields }).filter(([, v]) => v !== "")) });
      if (pic) p.photo = path;
      return old;
    }, files);
    if (pic) { fresh[path] = URL.createObjectURL(pic.big); fresh[small(path)] = URL.createObjectURL(pic.small); }
    data = next;
  });
  if (!ok) return;
  toast(`Saved ${name}.`);
  if (again) { pinForm(null, { board: boardId, fields }); $("pinName").focus(); } else $("pinDialog").close();
};
$("deletePin").onclick = async () => {
  const id = editing, name = data.pins.find(p => p.id === id)?.name;
  if (!confirm(`Delete ${name} and its photo from the site?`)) return;
  if (await busy($("pinForm"), $("deletePin"), "Deleting…", async () => {
    data = await GitHub.save(`Delete pin: ${name}`, d => {
      const p = d.pins.find(p => p.id === id); d.pins = d.pins.filter(x => x !== p);
      return p?.photo ? [p.photo, small(p.photo)] : [];
    });
  })) { $("pinDialog").close(); toast(`Deleted ${name}.`); }
};

/* ---------- board form ---------- */
let editingBoard = null;
$("swatches").append(...Object.entries(FELTS).map(([id, name]) => {
  const r = make("input"); r.type = "radio"; r.name = "color"; r.value = id;
  return make("label", "", r, make("span", "swatch " + id), name);
}));
function boardForm(b) {
  editingBoard = b?.id || null;
  $("boardTitle").textContent = b ? "Edit board" : "Add a board";
  $("boardName").value = b?.name || "";
  $("boardForm").elements.color.value = b?.color || nextColor();
  $("deleteBoard").hidden = !b; error($("boardForm"), "");
  $("boardDialog").showModal();
}
$("boardForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("boardName").value.trim(), color = e.target.elements.color.value, id = editingBoard || newId();
  if (await busy(e.target, e.target.querySelector("[type=submit]"), "Saving…", async () => {
    checkBoard(data, name, id);
    data = await GitHub.save(`${editingBoard ? "Edit" : "Add"} board: ${name}`, d => {
      checkBoard(d, name, id);
      let b = d.boards.find(b => b.id === id);
      if (!b) { if (editingBoard) gone("board"); d.boards.push(b = { id }); }
      Object.assign(b, { name, color });
    });
  })) { $("boardDialog").close(); toast(`Saved ${name}.`); }
};
$("deleteBoard").onclick = async () => {
  const b = board(editingBoard), full = "Move or delete this board’s pins first, then delete the board.";
  if (data.pins.some(p => p.board === b.id)) return error($("boardForm"), full);
  if (!confirm(`Delete the ${b.name} board?`)) return;
  if (await busy($("boardForm"), $("deleteBoard"), "Deleting…", async () => {
    data = await GitHub.save(`Delete board: ${b.name}`, d => {
      if (d.pins.some(p => p.board === b.id)) throw new Error(full);
      d.boards = d.boards.filter(x => x.id !== b.id);
    });
  })) { $("boardDialog").close(); location.hash = ""; toast(`Deleted ${b.name}.`); }
};

/* ---------- fields form ---------- */
let removed = [];
function fieldRow(f) {
  const name = make("input"), type = make("select"), x = make("button", "link danger", "Remove"), row = make("div", "fieldRow", name, type, x);
  row.dataset.id = f?.id || "f" + newId(); row.dataset.old = f ? "1" : "";
  name.value = f?.name || ""; name.ariaLabel = "Field name"; name.placeholder = "Such as Park"; name.maxLength = 40; name.autocomplete = "off";
  for (const [v, t] of Object.entries(TYPES)) type.append(new Option(t, v));
  type.value = f?.type || "text"; type.ariaLabel = "Kind of field";
  x.type = "button"; x.ariaLabel = "Remove " + (f?.name || "field");
  x.onclick = () => {
    const n = f ? data.pins.filter(p => value(p, f) !== "").length : 0;
    if (n && !confirm(`Remove ${f.name}? When you save, it is also deleted from ${count(n)}.`)) return;
    if (f) removed.push(f.id);
    row.remove();
  };
  return row;
}
function fieldsForm() { removed = []; $("fieldRows").replaceChildren(...data.fields.map(fieldRow)); error($("fieldsForm"), ""); $("fieldsDialog").showModal(); }
$("addField").onclick = () => { const r = fieldRow(); $("fieldRows").append(r); r.firstChild.focus(); };
$("fieldsForm").onsubmit = async e => {
  e.preventDefault();
  const rows = [...$("fieldRows").children].map(r => ({ id: r.dataset.id, name: r.children[0].value.trim(), type: r.children[1].value, old: r.dataset.old })).filter(r => r.name || r.old);
  const drop = [...removed];
  if (await busy(e.target, e.target.querySelector("[type=submit]"), "Saving…", async () => {
    if (rows.some(r => !r.name)) throw new Error("Give every field a name.");
    const names = ["pin name", "photo", "board", ...rows.map(r => fold(r.name))];
    if (new Set(names).size < names.length) throw new Error("Two fields have the same name. Pin name, photo and board are already built in.");
    for (const r of rows) {
      const n = r.type === "text" ? 0 : data.pins.filter(p => { const v = value(p, r); return v !== "" && (r.type === "number" ? !Number.isFinite(Number(v)) : !["Yes", "No"].includes(v)); }).length;
      if (n) throw new Error(`${r.name} cannot change to that kind, because ${count(n)} would not fit it.`);
    }
    data = await GitHub.save("Change pin fields", d => {
      const mine = new Set([...rows.map(r => r.id), ...drop]);
      d.fields = [...rows.map(({ id, name, type }) => ({ id, name, type })), ...d.fields.filter(f => !mine.has(f.id))];
      for (const p of d.pins) for (const id of drop) if (p.fields) delete p.fields[id];
    });
  })) {
    if ($("pinDialog").open) drawPinFields(pinValues());
    $("fieldsDialog").close(); toast("Saved fields.");
  }
};

/* ---------- connect ---------- */
$("keyLink").href = GitHub.keyPage; $("repoName").textContent = GitHub.REPO;
$("connectForm").onsubmit = async e => {
  e.preventDefault();
  const key = $("key").value.trim(), next = after;
  if (!key) return error(e.target, "Paste the key from GitHub first.");
  if (await busy(e.target, e.target.querySelector("[type=submit]"), "Connecting…", async () => {
    try { await GitHub.connect(key); } catch (x) { throw x.code === 401 ? new Error("GitHub did not accept that key. Copy it again and paste the whole thing.") : x; }
    data = await GitHub.load();
  })) { after = null; $("key").value = ""; $("connectDialog").close(); toast("This device is connected."); next?.(); }
};
$("connect").onclick = () => {
  if (!GitHub.connected) return gate(() => {});
  if (confirm("Disconnect this device? You can still look at the pins, and you can connect again with a key.")) { GitHub.forget(); draw(); }
};

/* ---------- wiring ---------- */
$("addPin").onclick = () => data && gate(() => pinForm());
$("addBoard").onclick = () => data && gate(() => boardForm());
$("editFields").onclick = $("fieldsFromPin").onclick = () => data && gate(fieldsForm);
for (const b of document.querySelectorAll("[data-close]")) b.onclick = () => b.closest("dialog").close();
for (const d of document.querySelectorAll("dialog")) d.addEventListener("cancel", e => { if (d.dataset.busy) e.preventDefault(); });
$("pinView").onclick = e => { if (e.target === $("pinView")) $("pinView").close(); };
$("search").oninput = draw;
addEventListener("hashchange", () => { $("search").value = ""; filters = {}; draw(); scrollTo(0, 0); });
GitHub.load().then(d => { data = d; draw(); }).catch(() => { $("empty").textContent = "The collection did not load. Refresh to try again."; });

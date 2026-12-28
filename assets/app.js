const $ = id => document.getElementById(id);
const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
// A board's color is one of these names or its own "#rrggbb".
const FELTS = { navy: ["Navy", "#1f4468"], teal: ["Teal", "#17625f"], plum: ["Plum", "#693057"], red: ["Red", "#982f3b"], green: ["Green", "#2f5d3f"], gold: ["Gold", "#80580f"] };
const hexOf = color => FELTS[color]?.[1] || (/^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : FELTS.navy[1]);
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function paint(el, color) { // felt color, with dark or white lettering, whichever is easier to read on it
  const hex = hexOf(color), [r, g, b] = rgbOf(hex).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  const dark = .2126 * r + .7152 * g + .0722 * b > .19;
  el.style.setProperty("--felt", hex); el.style.setProperty("--on", dark ? "#0d141d" : "#fff"); el.style.setProperty("--shade", dark ? "rgb(255 255 255/.35)" : "rgb(0 0 0/.22)");
  return el;
}
const TABS = ["#8f2438", "#6419ab", "#0b5c8a", "#1c6640", "#8a4a08", "#4a5468"]; // edition colors on the cards, in the order of the choices
const TYPES = { text: "Text", number: "Number", yesno: "Yes or no", tag: "Tag list", choice: "Pick one", link: "Web link" };
// data.choices holds the options of each "Pick one" field. Lists show the part before " - ", such as LE.
const choicesOf = (d, id) => (d.choices ??= {})[id] ??= [];
const brief = (f, v) => f.type === "choice" ? v.split(" - ")[0] : v;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fold = s => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").replace(/[’‘]/g, "'").toLowerCase();
const count = n => n + (n === 1 ? " pin" : " pins");
const byName = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });

let data = null, filters = {}, sort = "new", nextFilters = null;
const fresh = {}; // photos saved in this visit, shown before GitHub publishes them
const board = id => data.boards.find(b => b.id === id);
const openBoard = () => data && board(location.hash.slice(1));
// Tag fields store tag ids, and data.tags holds each field's list of names, so a rename reaches every pin.
const tagsOf = (d, id) => (d.tags ??= {})[id] ??= [];
const names = (pin, f) => (pin.fields?.[f.id] || []).map(id => tagsOf(data, f.id).find(t => t.id === id)?.name).filter(Boolean).sort(byName);
const value = (pin, f) => f.type === "tag" ? names(pin, f).join(", ") : pin.fields?.[f.id] ?? "";
const values = (pin, f) => f.type === "tag" && names(pin, f).length ? names(pin, f) : [value(pin, f)];
// "The Muppets", "muppets" and "Muppets!" all count as the same tag.
const tagKey = s => { const k = fold(s).replace(/&/g, " and ").trim().replace(/^the\s+/, "").replace(/[^\p{L}\p{N}]/gu, ""); return k || fold(s).trim(); };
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
    const back = make("a", "back", "All boards"); back.href = "#boards";
    const edit = make("button", "link", "Edit board"); edit.type = "button"; edit.onclick = () => gate(() => boardForm(here));
    $("title").replaceChildren(back, make("h1", "", here.name), edit);
  } else $("title").replaceChildren(make("h1", "", "Our Disney pins"));
  $("search").placeholder = here ? "Search this board" : "Search pins";
  $("search").ariaLabel = $("search").placeholder;

  // The homepage shows one view at a time, starting with the boards. Searching shows the matching pins.
  const show = here || q ? "pins" : ["dashboard", "pins"].find(v => location.hash === "#" + v) || "boards";
  $("views").hidden = !!here;
  for (const a of $("views").children) a.hash === "#" + show ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
  $("boardCount").textContent = data.boards.length; $("pinCount").textContent = data.pins.length;
  $("dash").hidden = show !== "dashboard"; $("boardsBox").hidden = show !== "boards"; $("pinsBox").hidden = show !== "pins";
  $("noBoards").hidden = data.boards.length > 0;
  drawDashboard();
  $("boards").replaceChildren(...data.boards.map(b => {
    const mine = data.pins.filter(p => p.board === b.id), shown = mine.filter(p => p.photo).slice(-6).reverse();
    const felt = paint(make("span", "felt mini"), b.color);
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
    const text = fold([p.name, board(p.board)?.name, ...data.fields.map(f => f.type === "link" ? "" : f.type === "yesno" ? (value(p, f) === "Yes" ? f.name : "") : value(p, f))].join(" "));
    return words.every(w => text.includes(w)) && active.every(f => filters[f.id] === "none" ? value(p, f) === "" : values(p, f).some(v => filters[f.id] === "=" + v));
  }).reverse(); // newest first
  if (sort === "name") found.sort((a, b) => byName(a.name, b.name));
  const by = data.fields.find(f => f.id === sort);
  if (by) found.sort((a, b) => (value(a, by) === "") - (value(b, by) === "") || byName(value(a, by), value(b, by)) || byName(a.name, b.name));

  const narrowed = q || active.length;
  $("pinsBox").className = here ? "felt big" : ""; if (here) paint($("pinsBox"), here.color);
  $("pinsHead").textContent = narrowed ? `${count(found.length)} found` : here ? count(found.length) : `All ${count(found.length)}`;
  $("pinsHead").hidden = !data.pins.length && !here;
  const editionField = data.fields.find(f => f.id === "edition") || data.fields.find(f => f.type === "choice");
  const yearField = data.fields.find(f => f.id === "year") || data.fields.find(f => fold(f.name) === "year");
  $("pins").replaceChildren(...found.map(p => {
    // A card: edition on the top right, the name in the middle, the year in the bottom corner.
    const kind = editionField && value(p, editionField), tab = kind && make("span", "edition", brief(editionField, kind));
    if (tab) { tab.title = kind; tab.style.setProperty("--tab", TABS[Math.max(0, choicesOf(data, editionField.id).indexOf(kind)) % TABS.length]); }
    const b = make("button", "pin", make("span", "pic", p.photo ? photo(small(p.photo)) : make("span", "nophoto", "No photo")), tab || null, make("b", "", p.name),
      make("span", "year", yearField ? value(p, yearField) : ""));
    b.type = "button"; b.onclick = () => view(p.id);
    return make("li", "", b);
  }));
  $("empty").textContent = found.length ? "" : narrowed ? "No pins match. Try a different word or clear a filter."
    : here ? "This board is empty. Add a pin to start it." : "No pins yet. Add your first one.";
  $("editTags").hidden = !data.fields.some(f => f.type === "tag");
  $("connect").textContent = GitHub.connected ? "Disconnect this device" : "Connect this device to add pins";
}

// One bar chart for each "Pick one" and tag field. A pin with two tags counts once under each.
const FEW = 6, opened = new Set();
function drawDashboard() {
  const charts = ["choice", "tag"].flatMap(type => data.fields.filter(f => f.type === type)).map(f => {
    const n = new Map((f.type === "choice" ? choicesOf(data, f.id) : tagsOf(data, f.id).map(t => t.name)).map(v => [v, 0]));
    let blank = 0;
    for (const p of data.pins) for (const v of values(p, f)) if (v === "") blank++; else n.set(v, (n.get(v) || 0) + 1);
    let rows = [...n];
    if (f.type === "tag") rows = rows.filter(r => r[1]).sort((a, b) => b[1] - a[1] || byName(a[0], b[0]));
    const all = rows.length, long = f.type === "tag" && all > FEW + 1;
    if (long && !opened.has(f.id)) rows = rows.slice(0, FEW);
    if (blank) rows.push(["Not set", blank, "none"]);
    const top = Math.max(1, ...n.values(), blank);
    const list = make("ul", "", ...rows.map(([name, k, pick = "=" + name]) => {
      const fill = make("span", "fill"), row = make(k ? "button" : "div", "bar", make("span", "", name), make("b", "", k), make("span", "track", fill));
      fill.style.width = k / top * 100 + "%";
      if (k) {
        row.type = "button"; row.ariaLabel = `${name}: ${count(k)}. Show them`;
        row.onclick = () => { nextFilters = { [f.id]: pick }; location.hash = "pins"; };
      }
      return make("li", "", row);
    }));
    const box = make("div", "chart", make("h3", "", "Pins by " + f.name.toLowerCase()), list);
    if (!rows.length) box.append(make("p", "note", "Nothing tagged yet."));
    if (long) {
      const more = make("button", "link", opened.has(f.id) ? "Show fewer" : `Show all ${all}`); more.type = "button"; more.setAttribute("aria-expanded", String(opened.has(f.id)));
      more.onclick = () => { opened.has(f.id) ? opened.delete(f.id) : opened.add(f.id); draw(); document.querySelector(`[data-chart="${f.id}"] .link`)?.focus({ preventScroll: true }); };
      box.append(more);
    }
    box.dataset.chart = f.id; return box;
  });
  $("charts").replaceChildren(...(data.pins.length ? charts : []));
  $("noCharts").hidden = data.pins.length > 0;
}

function drawFilters(pins) {
  const pick = (label, options, now, set) => {
    const s = make("select", now && label !== "Sort" ? "on" : ""); s.ariaLabel = label;
    for (const [v, t] of options) s.append(new Option(t, v, false, v === now));
    s.onchange = () => { set(s.value); draw(); [...$("filters").children].find(e => e.ariaLabel === label)?.focus(); };
    return s;
  };
  const parts = [], listed = data.fields.filter(f => f.type !== "link");
  for (const f of listed) {
    const all = [...new Set(pins.flatMap(p => values(p, f)))], used = all.filter(v => v !== "").sort(byName);
    const ok = v => !v || (v === "none" ? all.includes("") : all.some(x => "=" + x === v));
    if (!ok(filters[f.id])) delete filters[f.id];
    if (!used.length) continue;
    if (f.type === "number") used.reverse();
    parts.push(pick(f.name, [["", f.name], ...used.map(v => ["=" + v, f.type === "yesno" ? `${f.name}: ${v}` : v]), ...(all.includes("") ? [["none", `${f.name}: blank`]] : [])],
      filters[f.id] || "", v => { if (v) filters[f.id] = v; else delete filters[f.id]; }));
  }
  if (sort !== "new" && sort !== "name" && !listed.some(f => f.id === sort)) sort = "new";
  if (pins.length > 1) parts.push(pick("Sort", [["new", "Newest first"], ["name", "Sort by name"], ...listed.map(f => [f.id, "Sort by " + f.name.toLowerCase()])], sort, v => sort = v));
  if (Object.keys(filters).length) {
    const clear = make("button", "link", "Clear filters"); clear.type = "button"; clear.onclick = () => { filters = {}; draw(); };
    parts.push(clear);
  }
  $("filters").replaceChildren(...parts);
}

// A link field shows the site's name and opens in a new tab. Anything that is not a web address stays plain text.
function outLink(v) {
  let url; try { url = new URL(v); } catch { return v; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return v;
  const a = make("a", "", "Open on " + url.hostname.replace(/^www\./, "")); a.href = url.href; a.target = "_blank"; a.rel = "noopener noreferrer";
  return a;
}
function view(id) {
  const p = data.pins.find(p => p.id === id), dl = make("dl");
  for (const [k, v] of [["Board", board(p.board)?.name], ...data.fields.map(f => [f.name, f.type === "link" ? outLink(value(p, f)) : value(p, f)])]) if (v) dl.append(make("div", "", make("dt", "", k), make("dd", "", v)));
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
// How close a typed name is to a tag: 0 same, 1 the tag contains it, 2 likely typo, 3 it contains the tag.
function closeness(typed, name) {
  const a = tagKey(typed), b = tagKey(name);
  if (a === b) return 0;
  if (b.includes(a)) return 1;
  const digits = s => s.replace(/\D/g, "");
  if (a.length > 4 && digits(a) === digits(b) && Math.abs(a.length - b.length) < 3) {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
    if (row[b.length] <= (a.length > 7 ? 2 : 1)) return 2;
  }
  return b.length > 3 && a.includes(b) ? 3 : 9;
}
function tagPicker(f, start) {
  const box = make("div", "tagField"), label = make("label", "", f.name), chips = make("div", "chips"), input = make("input"), list = make("div", "options"), say = make("p", "note");
  const known = tagsOf(data, f.id), key = "tag-" + f.id;
  let chosen = (start || []).map(t => typeof t === "string" ? known.find(k => k.id === t) : t).filter(Boolean).map(t => ({ id: t.id, name: t.name })), options = [], at = -1;
  input.id = key; label.htmlFor = key; list.id = key + "-list"; list.hidden = true;
  Object.assign(input, { autocomplete: "off", autocapitalize: "words", spellcheck: false, maxLength: 80, placeholder: "Type to find or add a tag", enterKeyHint: "done" });
  for (const [k, v] of Object.entries({ role: "combobox", "aria-autocomplete": "list", "aria-controls": list.id, "aria-expanded": "false" })) input.setAttribute(k, v);
  list.setAttribute("role", "listbox"); list.ariaLabel = f.name + " tags"; say.setAttribute("role", "status");
  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const mark = n => { at = n; [...list.children].forEach((o, i) => o.setAttribute("aria-selected", i === n)); if (list.children[n]) { input.setAttribute("aria-activedescendant", list.children[n].id); list.children[n].scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant"); };
  function drawChips() {
    chips.replaceChildren(...chosen.map(t => { const x = make("button", "chip", t.name, make("span", "", "×")); x.type = "button"; x.ariaLabel = "Remove tag " + t.name; x.onclick = () => { chosen = chosen.filter(c => c !== t); drawChips(); input.focus(); }; return x; }));
    chips.hidden = !chosen.length;
  }
  function find() {
    const typed = input.value.trim(), left = known.filter(t => !chosen.some(c => c.id === t.id));
    const near = !typed ? left.map(tag => ({ tag, n: 1 })) : left.map(tag => ({ tag, n: closeness(typed, tag.name) })).filter(o => o.n < 9);
    near.sort((a, b) => a.n - b.n || byName(a.tag.name, b.tag.name));
    const same = [...known, ...chosen].some(t => typed && tagKey(t.name) === tagKey(typed));
    return { typed, near, same };
  }
  function show() {
    const { typed, near, same } = find();
    options = near.slice(0, 8).map(o => ({ ...o, text: o.tag.name }));
    if (typed && !same) options.push({ tag: { id: "t" + newId(), name: typed }, n: 9, text: `Add “${typed}” as a new tag` });
    list.replaceChildren(...options.map((o, i) => {
      const e = make("div", o.n === 9 ? "new" : "", o.text); e.id = `${key}-${i}`; e.setAttribute("role", "option");
      e.onpointerdown = ev => ev.preventDefault(); e.onclick = () => choose(o.tag); return e;
    }));
    say.textContent = typed && same && !near.some(o => o.n === 0) ? "That tag is already on this pin." : "";
    list.hidden = !options.length; input.setAttribute("aria-expanded", String(!!options.length));
    // Enter picks an existing tag that fits. For "Toy Story 2" beside "Toy Story" it adds the new one.
    mark(!typed ? -1 : options[0]?.n < 3 ? 0 : options.length - 1);
  }
  function choose(tag) { chosen.push({ id: tag.id, name: tag.name }); input.value = ""; say.textContent = ""; drawChips(); close(); input.focus(); }
  input.oninput = show; input.onfocus = () => { if (known.length) show(); }; input.onclick = () => { if (list.hidden && known.length) show(); }; 
  // Closing the list as a button is pressed would move that button from under the finger, so wait for the click.
  input.onblur = e => { if (e.relatedTarget && e.relatedTarget.tagName !== "BUTTON") close(); };
  box.shut = close;
  input.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key === "Enter" && (input.value.trim() || at >= 0 && !list.hidden)) { e.preventDefault(); if (list.hidden) show(); if (options[at]) choose(options[at].tag); }
    else if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); if (list.hidden) show(); else if (options.length) mark((at + (e.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1) + options.length) % options.length); }
    else if (e.key === "Escape" && !list.hidden) { e.preventDefault(); close(); }
    else if (e.key === "Backspace" && !input.value && chosen.length) { chosen.pop(); drawChips(); }
  };
  box.dataset.field = f.id;
  box.read = () => chosen;
  box.finish = () => { // text left in the box when the pin is saved
    const { typed, near, same } = find();
    if (!typed) return "";
    const exact = near.find(o => o.n === 0);
    if (exact || same) { if (exact) chosen.push({ id: exact.tag.id, name: exact.tag.name }); }
    else if (near.length) { input.focus(); show(); return `Is “${typed}” one of your ${f.name} tags? Pick it from the list, or tap “Add” to make it new.`; }
    else chosen.push({ id: "t" + newId(), name: typed });
    input.value = ""; drawChips(); close(); return "";
  };
  drawChips(); box.append(label, chips, input, list, say); return box;
}
// Swap picked tags for ids in the newest data, adding tags that are not there yet.
const fileTags = (d, fieldId, picked) => [...new Set(picked.map(t => {
  const list = tagsOf(d, fieldId);
  let tag = list.find(x => x.id === t.id) || list.find(x => tagKey(x.name) === tagKey(t.name));
  if (!tag) list.push(tag = { id: t.id, name: t.name });
  return tag.id;
}))];
function drawPinFields(values) {
  $("pinFields").replaceChildren(...data.fields.map(f => {
    if (f.type === "tag") return tagPicker(f, values[f.id]);
    let input, list;
    if (f.type === "yesno") { input = make("select"); for (const v of ["", "Yes", "No"]) input.append(new Option(v || "Not set", v)); }
    else if (f.type === "choice") {
      input = make("select"); input.append(new Option("Not set", ""));
      for (const v of new Set([...choicesOf(data, f.id), values[f.id]].filter(Boolean))) input.append(new Option(v, v));
    } else {
      input = make("input"); input.autocomplete = "off"; input.maxLength = 500;
      if (f.type === "number") input.inputMode = "decimal";
      else if (f.type === "link") { input.inputMode = "url"; input.placeholder = "https://"; }
      else { // suggest values already used, so the same collection is spelled the same way
        list = make("datalist"); list.id = "used-" + f.id; input.setAttribute("list", list.id);
        for (const v of [...new Set(data.pins.map(p => value(p, f)).filter(Boolean))].sort(byName)) list.append(new Option(v));
      }
    }
    input.dataset.field = f.id; input.value = values[f.id] ?? "";
    return make("label", "", f.name, input, list);
  }));
}
const pinValues = () => Object.fromEntries([...$("pinFields").querySelectorAll("[data-field]")].map(e => [e.dataset.field, e.read ? e.read() : e.value.trim()]));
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
  drawPinFields(pin?.fields || Object.fromEntries(data.fields.filter(f => f.type !== "yesno" && f.type !== "link").map(f => [f.id, keep?.fields[f.id]])));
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
$("pinForm").addEventListener("click", e => { for (const box of $("pinFields").querySelectorAll(".tagField")) if (!box.contains(e.target)) box.shut(); });
$("pinForm").onsubmit = async e => {
  e.preventDefault();
  const again = e.submitter === $("another"), button = again ? $("another") : e.target.querySelector("[type=submit]");
  const name = $("pinName").value.trim(), id = editing || newId(), pic = picked;
  let boardId = $("pinBoard").value;
  const makes = boardId === "new" ? { id: newId(), name: $("pinNewBoard").value.trim(), color: nextColor() } : null;
  if (!name) { error(e.target, "Give the pin a name."); return $("pinName").focus(); }
  for (const box of $("pinFields").querySelectorAll(".tagField")) { const ask = box.finish(); if (ask) return error(e.target, ask); }
  const fields = pinValues();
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
      const filed = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, Array.isArray(v) ? fileTags(d, k, v) : v]));
      Object.assign(p, { name, board: boardId, fields: Object.fromEntries(Object.entries({ ...p.fields, ...filed }).filter(([, v]) => v.length)) });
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
$("swatches").append(...Object.entries(FELTS).map(([id, [name]]) => {
  const r = make("input"); r.type = "radio"; r.name = "color"; r.value = id; r.onchange = () => setColor(id);
  return make("label", "", r, paint(make("span", "swatch"), id), name);
}));
const sliders = ["Red", "Green", "Blue"].map(name => {
  const s = make("input"), n = make("output"); s.type = "range"; s.min = 0; s.max = 255; s.step = 1; s.id = "mix" + name; n.htmlFor = s.id;
  s.oninput = () => setColor("#" + sliders.map(x => (+x.s.value).toString(16).padStart(2, "0")).join(""));
  $("sliders").append(make("label", "", make("span", "", name), s, n));
  return { s, n };
});
let mixed = "navy";
function setColor(color) {
  const hex = hexOf(color), rgb = rgbOf(hex), preset = Object.keys(FELTS).find(id => FELTS[id][1] === hex);
  mixed = preset || hex;
  for (const r of $("swatches").querySelectorAll("input")) r.checked = r.value === preset;
  sliders.forEach(({ s, n }, i) => {
    const end = v => `rgb(${rgb.map((c, j) => j === i ? v : c)})`;
    s.value = rgb[i]; n.value = rgb[i]; s.style.setProperty("--track", `linear-gradient(90deg,${end(0)},${end(255)})`);
  });
  paint($("colorPreview"), hex);
}
$("boardName").oninput = () => $("colorPreview").textContent = $("boardName").value.trim() || "Your board";
function boardForm(b) {
  editingBoard = b?.id || null;
  $("boardTitle").textContent = b ? "Edit board" : "Add a board";
  $("boardName").value = b?.name || "";
  $("boardName").oninput(); setColor(b?.color || nextColor());
  $("deleteBoard").hidden = !b; error($("boardForm"), "");
  $("boardDialog").showModal();
}
$("boardForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("boardName").value.trim(), color = mixed, id = editingBoard || newId();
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
  const name = make("input"), type = make("select"), x = make("button", "link danger", "Remove"), list = make("textarea"), row = make("div", "fieldRow", name, type, list, x);
  list.ariaLabel = "Choices, one on each line"; list.placeholder = "Choices, one on each line"; list.value = f ? choicesOf(data, f.id).join("\n") : ""; list.rows = Math.max(3, Math.min(8, list.value.split("\n").length));
  type.onchange = () => { list.hidden = type.value !== "choice"; };
  row.dataset.id = f?.id || "f" + newId(); row.dataset.old = f ? "1" : "";
  name.value = f?.name || ""; name.ariaLabel = "Field name"; name.placeholder = "Such as Park"; name.maxLength = 40; name.autocomplete = "off";
  for (const [v, t] of Object.entries(TYPES)) type.append(new Option(t, v));
  type.value = f?.type || "text"; type.onchange(); type.ariaLabel = "Kind of field";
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
  const rows = [...$("fieldRows").children].map(r => ({ id: r.dataset.id, name: r.children[0].value.trim(), type: r.children[1].value, choices: [...new Set(r.children[2].value.split("\n").map(v => v.trim()).filter(Boolean))], old: r.dataset.old })).filter(r => r.name || r.old);
  const drop = [...removed];
  if (await busy(e.target, e.target.querySelector("[type=submit]"), "Saving…", async () => {
    if (rows.some(r => !r.name)) throw new Error("Give every field a name.");
    const names = ["pin name", "photo", "board", ...rows.map(r => fold(r.name))];
    if (new Set(names).size < names.length) throw new Error("Two fields have the same name. Pin name, photo and board are already built in.");
    for (const r of rows) {
      const was = data.fields.find(f => f.id === r.id);
      if (was && was.type !== r.type && (was.type === "tag" || r.type === "tag")) {
        if (data.pins.some(p => value(p, was) !== "") || tagsOf(data, r.id).length) throw new Error(`${r.name} is already in use, so it cannot change to or from a tag list. Add a new field instead.`);
        continue;
      }
      if (r.type === "choice") {
        if (!r.choices.length) throw new Error(`Give ${r.name} at least one choice.`);
        const lost = was && data.pins.map(p => value(p, was)).find(v => v !== "" && !r.choices.includes(v));
        if (lost) throw new Error(`“${lost}” is still used on a pin. Keep it in the ${r.name} choices, or change that pin first.`);
        continue;
      }
      const n = r.type === "text" || r.type === "link" || r.type === "tag" ? 0 : data.pins.filter(p => { const v = value(p, r); return v !== "" && (r.type === "number" ? !Number.isFinite(Number(v)) : !["Yes", "No"].includes(v)); }).length;
      if (n) throw new Error(`${r.name} cannot change to that kind, because ${count(n)} would not fit it.`);
    }
    data = await GitHub.save("Change pin fields", d => {
      const mine = new Set([...rows.map(r => r.id), ...drop]);
      d.fields = [...rows.map(({ id, name, type }) => ({ id, name, type })), ...d.fields.filter(f => !mine.has(f.id))];
      for (const p of d.pins) for (const id of drop) if (p.fields) delete p.fields[id];
      for (const id of drop) { if (d.tags) delete d.tags[id]; if (d.choices) delete d.choices[id]; }
      for (const r of rows) if (r.type === "choice") { choicesOf(d, r.id); d.choices[r.id] = r.choices; } else if (d.choices) delete d.choices[r.id];
    });
  })) {
    if ($("pinDialog").open) drawPinFields(pinValues());
    $("fieldsDialog").close(); toast("Saved fields.");
  }
};

/* ---------- tags form ---------- */
let removedTags = [];
function tagRow(f, t) {
  const name = make("input"), n = t ? data.pins.filter(p => p.fields?.[f.id]?.includes(t.id)).length : 0, x = make("button", "link danger", "Remove"), row = make("div", "tagRow", name, make("span", "note", t ? count(n) : "New"), x);
  row.dataset.id = t?.id || "t" + newId(); row.dataset.old = t ? "1" : "";
  name.value = t?.name || ""; name.ariaLabel = "Tag name"; name.maxLength = 80; name.autocomplete = "off"; name.placeholder = "Such as Muppets";
  x.type = "button"; x.ariaLabel = "Remove " + (t?.name || "tag");
  x.onclick = () => { if (n && !confirm(`Remove ${t.name}? When you save, it also comes off ${count(n)}.`)) return; if (t) removedTags.push(t.id); row.remove(); };
  return row;
}
function tagsForm() {
  removedTags = [];
  $("tagLists").replaceChildren(...data.fields.filter(f => f.type === "tag").map(f => {
    const rows = make("div", "rows", ...[...tagsOf(data, f.id)].sort((a, b) => byName(a.name, b.name)).map(t => tagRow(f, t))), add = make("button", "btn", "Add a tag");
    add.type = "button"; add.onclick = () => { const r = tagRow(f); rows.append(r); r.firstChild.focus(); };
    const box = make("div", "tagList", make("h3", "", f.name), rows, add); box.dataset.id = f.id; return box;
  }));
  error($("tagsForm"), ""); $("tagsDialog").showModal();
}
$("tagsForm").onsubmit = async e => {
  e.preventDefault();
  const lists = [...$("tagLists").children].map(b => ({ id: b.dataset.id, rows: [...b.querySelectorAll(".tagRow")].map(r => ({ id: r.dataset.id, name: r.firstChild.value.trim(), old: r.dataset.old })).filter(r => r.name || r.old) }));
  if (lists.some(l => l.rows.some(r => !r.name))) return error(e.target, "Give every tag a name, or remove it.");
  for (const l of lists) for (const [i, r] of l.rows.entries()) {
    const twin = l.rows.slice(0, i).find(o => tagKey(o.name) === tagKey(r.name));
    if (twin && !confirm(`Combine “${r.name}” into “${twin.name}”? Pins with either one will have “${twin.name}”.`)) return;
  }
  const drop = new Set(removedTags);
  if (await busy(e.target, e.target.querySelector("[type=submit]"), "Saving…", async () => {
    data = await GitHub.save("Change tags", d => {
      for (const { id, rows } of lists) {
        if (!d.fields.some(f => f.id === id)) continue;
        const old = tagsOf(d, id), mine = new Set(rows.map(r => r.id)), kept = [], to = {};
        const all = [...rows.filter(r => !r.old || old.some(t => t.id === r.id)), ...old.filter(t => !mine.has(t.id) && !drop.has(t.id))];
        for (const t of all) {
          const twin = kept.find(k => tagKey(k.name) === tagKey(t.name));
          if (!twin) kept.push({ id: t.id, name: t.name });
          to[t.id] = (twin || t).id;
        }
        d.tags[id] = kept;
        for (const p of d.pins) if (p.fields?.[id]) { p.fields[id] = [...new Set(p.fields[id].map(t => to[t]).filter(Boolean))]; if (!p.fields[id].length) delete p.fields[id]; }
      }
    });
  })) { $("tagsDialog").close(); toast("Saved tags."); }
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
$("editTags").onclick = () => data && gate(tagsForm);
for (const b of document.querySelectorAll("[data-close]")) b.onclick = () => b.closest("dialog").close();
for (const d of document.querySelectorAll("dialog")) d.addEventListener("cancel", e => { if (d.dataset.busy) e.preventDefault(); });
$("pinView").onclick = e => { if (e.target === $("pinView")) $("pinView").close(); };
$("search").oninput = draw;
addEventListener("hashchange", () => { $("search").value = ""; filters = nextFilters || {}; nextFilters = null; draw(); scrollTo(0, 0); });
// Tapping the view you are already in still clears a search.
for (const a of $("views").children) a.addEventListener("click", () => { if ($("search").value) { $("search").value = ""; draw(); } });
GitHub.load().then(d => { data = d; draw(); }).catch(() => { $("empty").textContent = "The collection did not load. Refresh to try again."; });

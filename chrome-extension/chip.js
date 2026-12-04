/* NMC floating chips (extension v0.9.7). Every on-page NMC button lives in ONE dock per page:
     · the same look on every site — drawn inside a shadow root, so a page's own styles (Village's, Salesforce's) can't shrink or restyle it
     · a grip on each chip: drag the dock anywhere and it stays exactly where you let go
     · the spot is remembered per website (Bonzo, Village, Salesforce … each their own), in this extension's own storage
     · a shadow under it so it stands out from the page
   The scripts add their chips with __nmcDock.add(id, {...}); menus and panels open next to wherever the dock is via __nmcDock.place(el).
   Drag from the grip, or from anywhere on a chip once it has moved a few pixels (a plain click still clicks). */
(function(){
  if (window.__nmcDock) return;
  const CFG = { side: "right", color: "#A53222" };   /* NMC Beta: the build script moves its dock to the left and colours it purple */
  const HOST = location.hostname || "page", KEY = "chipPos", Z = 2147483646;
  const DEF = { h: CFG.side, x: 18, v: "bottom", y: 18 };
  let host = null, root = null, stack = null, pos = null;
  const items = new Map();
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  const GRIP = '<svg viewBox="0 0 8 14" aria-hidden="true"><circle cx="1.6" cy="1.8" r="1.4"/><circle cx="6.4" cy="1.8" r="1.4"/><circle cx="1.6" cy="7" r="1.4"/><circle cx="6.4" cy="7" r="1.4"/><circle cx="1.6" cy="12.2" r="1.4"/><circle cx="6.4" cy="12.2" r="1.4"/></svg>';
  const STYLE = `
    :host{all:initial}
    .stack{display:flex;flex-direction:column;gap:8px;align-items:flex-end}
    .stack.l{align-items:flex-start}
    .chip{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;height:38px;padding:0 16px 0 5px;border-radius:999px;background:var(--c);color:#fff;
      font:700 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.01em;white-space:nowrap;cursor:pointer;user-select:none;-webkit-user-select:none;
      box-shadow:0 6px 18px rgba(0,0,0,.30),0 2px 5px rgba(0,0,0,.22);transition:box-shadow .15s,opacity .15s}
    .chip:hover{box-shadow:0 9px 24px rgba(0,0,0,.36),0 3px 7px rgba(0,0,0,.24)}
    .chip:focus-visible{outline:2px solid #fff;outline-offset:-4px}
    .chip.alt{background:#fff;color:var(--c);box-shadow:inset 0 0 0 1.5px var(--c),0 6px 18px rgba(0,0,0,.26),0 2px 5px rgba(0,0,0,.18)}
    .chip.dim{opacity:.62}
    .chip.warn{background:#8F3223;color:#fff}
    .grip{display:inline-flex;align-items:center;justify-content:center;width:22px;height:28px;margin-right:7px;border-radius:999px;cursor:grab;opacity:.72;touch-action:none}
    .grip:hover{opacity:1;background:rgba(255,255,255,.18)}
    .alt .grip:hover{background:rgba(0,0,0,.06)}
    .grip svg{width:8px;height:14px;fill:currentColor;display:block}
    .stack.drag .chip,.stack.drag .grip{cursor:grabbing}
    .stack.drag .chip{box-shadow:0 14px 32px rgba(0,0,0,.38),0 4px 10px rgba(0,0,0,.25)}`;

  function build(){
    host = document.createElement("div"); host.className = "nmc-dock"; host.setAttribute("data-nmc", "dock");
    host.style.cssText = `all:initial;position:fixed;z-index:${Z};display:block`;
    root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${STYLE}</style><div class="stack" style="--c:${CFG.color}"></div>`;
    stack = root.querySelector(".stack");
    stack.addEventListener("pointerdown", down);
    stack.addEventListener("click", e => { if (justDragged){ e.stopPropagation(); e.preventDefault(); } }, true);
    (document.body || document.documentElement).appendChild(host); apply(); }
  function attach(){ if (!host) build(); else if (!host.isConnected) (document.body || document.documentElement).appendChild(host); }

  /* where it sits: distances from the nearest edges, so it stays put when the window is resized; never off-screen */
  function apply(){ if (!host) return; const p = pos || DEF;
    host.style.left = host.style.right = host.style.top = host.style.bottom = "auto";
    host.style[p.h === "left" ? "left" : "right"] = Math.max(0, p.x) + "px";
    host.style[p.v === "top" ? "top" : "bottom"] = Math.max(0, p.y) + "px";
    stack.classList.toggle("l", p.h === "left"); reorder();
    const r = host.getBoundingClientRect(), W = innerWidth, H = innerHeight;   /* window got smaller than where it was left → pull it back in */
    if (r.width && (r.right > W || r.bottom > H || r.left < 0 || r.top < 0)){
      const x = Math.min(Math.max(0, p.x), Math.max(0, W - r.width)), y = Math.min(Math.max(0, p.y), Math.max(0, H - r.height));
      host.style[p.h === "left" ? "left" : "right"] = x + "px"; host.style[p.v === "top" ? "top" : "bottom"] = y + "px"; } }
  function load(){ try { chrome.storage.local.get(KEY).then(s => { const m = s && s[KEY]; pos = (m && m[HOST]) || null; apply(); }).catch(() => {}); } catch (e) {} }
  async function store(p){ pos = p; try { const s = await chrome.storage.local.get(KEY); const m = Object.assign({}, s && s[KEY]); m[HOST] = p; await chrome.storage.local.set({ [KEY]: m }); } catch (e) {} }
  async function reset(){ pos = null; apply(); try { const s = await chrome.storage.local.get(KEY); const m = Object.assign({}, s && s[KEY]); delete m[HOST]; await chrome.storage.local.set({ [KEY]: m }); } catch (e) {} }
  try { chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch[KEY]){ const m = ch[KEY].newValue || {}; pos = m[HOST] || null; apply(); } }); } catch (e) {}
  addEventListener("resize", () => apply());
  load();

  /* dragging — from the grip straight away, from the rest of a chip after it moves 5px (so a click is still a click) */
  let drag = null, justDragged = false;
  function down(e){ if (e.button !== 0) return; const chip = e.target.closest(".chip"); if (!chip) return;
    const r = host.getBoundingClientRect(); drag = { sx: e.clientX, sy: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height, on: !!e.target.closest(".grip"), id: e.pointerId };
    if (drag.on){ e.preventDefault(); begin(); }
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true); }
  function begin(){ stack.classList.add("drag"); host.style.right = host.style.bottom = "auto"; host.style.left = drag.l + "px"; host.style.top = drag.t + "px"; }
  function move(e){ if (!drag) return; const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.on){ if (Math.hypot(dx, dy) < 5) return; drag.on = true; begin(); }
    e.preventDefault();
    host.style.left = Math.min(Math.max(0, drag.l + dx), innerWidth - drag.w) + "px"; host.style.top = Math.min(Math.max(0, drag.t + dy), innerHeight - drag.h) + "px"; }
  function up(){ removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
    const d = drag; drag = null; if (!d || !d.on) return;
    stack.classList.remove("drag"); justDragged = true; setTimeout(() => { justDragged = false; }, 0);
    const r = host.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const h = r.left + r.width / 2 > W / 2 ? "right" : "left", v = r.top + r.height / 2 > H / 2 ? "bottom" : "top";
    const p = { h, x: Math.round(h === "right" ? W - r.right : r.left), v, y: Math.round(v === "bottom" ? H - r.bottom : r.top) };
    pos = p; apply(); store(p);
    try { window.dispatchEvent(new CustomEvent("nmc:dock-moved")); } catch (e) {} }

  /* a chip: { label, title, onClick, order (higher = nearer the anchored edge), alt (outlined), cls (extra class names for finding it) } */
  function add(id, o){ attach(); let it = items.get(id);
    if (!it){ const b = document.createElement("button"); b.type = "button"; b.innerHTML = `<span class="grip" title="Drag to move">${GRIP}</span><span class="t"></span>`;
      b.addEventListener("click", e => { if (justDragged) return; const f = it.onClick; if (f) f(e); });
      const st = { alt: false, cls: "", dim: false, warn: false };
      it = { id, el: b, onClick: null, order: 0, get isConnected(){ return items.get(id) === it && !!host && host.isConnected; },
        get textContent(){ return b.querySelector(".t").textContent; },
        set(p){ p = p || {}; if ("label" in p) b.querySelector(".t").textContent = p.label;
          if ("title" in p) b.title = p.title || ""; if ("onClick" in p) it.onClick = p.onClick;
          for (const k of ["alt", "cls", "dim", "warn"]) if (k in p) st[k] = p[k];
          b.className = "chip" + (st.alt ? " alt" : "") + (st.cls ? " " + st.cls : "") + (st.dim ? " dim" : "") + (st.warn ? " warn" : ""); return it; },
        remove(){ if (items.get(id) !== it) return; items.delete(id); b.remove(); if (!items.size && host){ host.remove(); } } };
      items.set(id, it); }
    if ("order" in o) it.order = o.order || 0; it.set(o);
    if (!host.isConnected) attach(); apply(); return it; }
  /* the highest order sits nearest the edge the dock is anchored to (the NMC chip at the bottom, extras above it) */
  function reorder(){ if (!stack) return; const ordered = [...items.values()].sort((a, b) => a.order - b.order); const p = pos || DEF;
    const want = (p.v === "top" ? ordered.slice().reverse() : ordered).map(x => x.el);
    if (want.some((el, i) => stack.children[i] !== el)) want.forEach(el => stack.appendChild(el)); }   /* only touch the DOM when the order is wrong — moving a button mid-click would eat the click */

  /* open a menu / panel beside the dock, on whichever side has room */
  function place(el, gap){ gap = gap == null ? 10 : gap; el.style.left = el.style.right = el.style.top = el.style.bottom = "auto";
    const W = innerWidth, H = innerHeight;
    if (!host || !host.isConnected){ el.style[CFG.side] = "18px"; el.style.bottom = "66px"; return; }
    const r = host.getBoundingClientRect();
    if (r.left + r.width / 2 > W / 2) el.style.right = Math.max(8, W - r.right) + "px"; else el.style.left = Math.max(8, r.left) + "px";
    const up = r.top + r.height / 2 > H / 2, room = up ? r.top - gap - 8 : H - r.bottom - gap - 8;
    if (up) el.style.bottom = Math.max(8, H - r.top + gap) + "px"; else el.style.top = Math.max(8, r.bottom + gap) + "px";
    el.style.maxHeight = Math.max(160, Math.min(H * 0.8, room)) + "px"; if (!el.style.overflow) el.style.overflow = "auto"; }

  window.__nmcDock = { add, place, reset, moved: () => !!pos, get: id => items.get(id) || null, rect: () => host && host.isConnected ? host.getBoundingClientRect() : null, alive };
})();

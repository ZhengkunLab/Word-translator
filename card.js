// Chrome serializes this function when injecting it. Keep its dependencies local.
function showTranslation(word, standalone = false) {
  globalThis.closeWordTranslation?.();
  const listeners = new AbortController();
  const host = document.createElement("div");
  host.style.cssText = "all:initial!important;position:fixed!important;z-index:2147483647!important;display:block!important;margin:0!important;padding:0!important;border:0!important;";
  const root = host.attachShadow({mode: "closed"});
  const style = document.createElement("style");
  style.textContent = `
    * { box-sizing: border-box }
    article { width:min(316px, calc(100vw - 20px)); max-height:calc(100vh - 20px);
      overflow:auto; padding:16px 18px 19px; border:1px solid #cbded8;
      background:#fcfefb; border-radius:14px; box-shadow:0 6px 26px #172f2929;
      font:14px/1.5 system-ui,"Microsoft YaHei",sans-serif; color:#17362e;
      direction:ltr; text-align:left; overflow-wrap:anywhere; }
    header { display:flex; align-items:center; justify-content:space-between; gap:12px; }
    small { font:600 12px/1.4 system-ui,sans-serif; color:#28664f; }
    button { background:transparent; color:#52675d; border:0; cursor:pointer;
      border-radius:6px; width:26px; height:26px; font:21px/1 system-ui; }
    button:hover, button:focus-visible { background:#e1eee6; }
    h2 { margin:8px 0 10px; font:600 22px/1.3 Georgia,serif; }
    p { margin:0; border-top:1px solid #dbe6dc; padding-top:10px;
      font-size:16px; white-space:pre-wrap; } p.error { color:#8c4229; }
  `;
  const card = document.createElement("article");
  card.setAttribute("aria-label", "划词翻译");
  card.lang = "zh-CN";
  const header = document.createElement("header");
  const direction = document.createElement("small");
  direction.textContent = "英语 → 简体中文";
  const close = document.createElement("button");
  close.textContent = "×";
  close.type = "button";
  close.setAttribute("aria-label", "关闭翻译框");
  const source = document.createElement("h2");
  source.textContent = word.length > 160 ? word.slice(0, 160) + "…" : word;
  const result = document.createElement("p");
  result.setAttribute("role", "status");
  result.textContent = "正在翻译…";
  header.append(direction, close);
  card.append(header, source, result);
  root.append(style, card);

  const selection = window.getSelection();
  const range = selection?.rangeCount && !selection.isCollapsed
    ? selection.getRangeAt(0).cloneRange() : null;
  const input = document.activeElement;
  function position() {
    const anchor = range?.getBoundingClientRect() || input?.getBoundingClientRect();
    const padding = 10;
    const right = innerWidth - host.offsetWidth - padding;
    const bottom = innerHeight - host.offsetHeight - padding;
    const x = standalone ? padding : anchor?.left ?? right;
    let y = standalone ? padding : (anchor?.bottom ?? 0) + 8;
    if (!standalone && y > bottom && anchor) y = anchor.top - host.offsetHeight - 8;
    host.style.setProperty("left", Math.max(padding, Math.min(x, right)) + "px", "important");
    host.style.setProperty("top", Math.max(padding, Math.min(y, bottom)) + "px", "important");
  }
  function dismiss() {
    listeners.abort();
    host.remove();
    delete globalThis.closeWordTranslation;
    if (standalone) window.close();
  }
  globalThis.closeWordTranslation = dismiss;
  const options = { capture: true, signal: listeners.signal };
  close.addEventListener("click", dismiss);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") dismiss();
  }, options);
  if (!standalone) document.addEventListener("pointerdown", e => {
    if (!e.composedPath().includes(host)) dismiss();
  }, options);
  window.addEventListener("resize", position, options);
  document.addEventListener("scroll", position, options);
  document.documentElement.append(host);
  position();

  chrome.runtime.sendMessage({ type: "translate", word }).then(reply => {
    if (!host.isConnected) return;
    result.textContent = reply.error || reply.text;
    result.classList.toggle("error", Boolean(reply.error));
    position();
  }).catch(() => {
    if (!host.isConnected) return;
    result.textContent = "插件连接已中断，请刷新页面后重新选词。";
    result.className = "error";
    position();
  });
}

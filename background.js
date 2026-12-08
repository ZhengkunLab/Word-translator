importScripts("card.js");
const menuId = "translate-selection";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => chrome.contextMenus.create({
    id: menuId,
    title: "翻译为中文",
    contexts: ["selection"],
    documentUrlPatterns: ["https://*/*", "http://*/*"]
  }));
});

async function openTranslation(info, tab) {
  // 501 UTF-16 code units already exceed the provider's 500-byte limit.
  const word = info.selectionText.trim().slice(0, 501);
  if (!word) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
      func: showTranslation,
      args: [word]
    });
  } catch {
    // A restricted frame can still use a standalone extension window.
    const params = new URLSearchParams({ word });
    await chrome.windows.create({
      type: "popup", width: 400, height: 300,
      url: chrome.runtime.getURL("window.html") + "#" + params
    });
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === menuId && tab?.id != null && info.selectionText) {
    openTranslation(info, tab).catch(console.error);
  }
});

const dictionaryPages = new Map();

async function lookupWord(selection) {
  const word = selection.trim().replace(/^[“‘"(]+|[”’").,;:!?]+$/g, "").replace(/’/g, "'");
  if (!/^[a-z]+(?:[-'][a-z]+)*$/i.test(word)) return;
  const lower = word.toLowerCase();
  const letter = lower[0];
  if (!dictionaryPages.has(letter)) {
    const url = chrome.runtime.getURL("dictionary/" + letter + ".json");
    const page = fetch(url).then(response => {
      if (!response.ok) throw Error("Dictionary unavailable");
      return response.json();
    }).catch(() => {
      dictionaryPages.delete(letter);
      return {};
    });
    dictionaryPages.set(letter, page);
  }
  const entries = await dictionaryPages.get(letter);
  if (Object.hasOwn(entries, word)) return entries[word];
  if (Object.hasOwn(entries, lower)) return entries[lower];
}

async function translate(word) {
  if (!word || new TextEncoder().encode(word).length > 500) {
    return { error: "选区太长，请选一个单词或较短的句子（最多 500 字节）。" };
  }
  const definition = await lookupWord(word);
  if (definition) return { text: definition };
  const url = new URL("https://api.mymemory.translated.net/get");
  url.search = new URLSearchParams({ q: word, langpair: "en|zh-CN" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer"
    });
    if (response.status === 429) return { error: "今日翻译额度已用完，请稍后再试。" };
    if (!response.ok) throw Error();
    const result = await response.json();
    if (result.quotaFinished === true || Number(result.responseStatus) === 429) {
      return { error: "今日翻译额度已用完，请稍后再试。" };
    }
    const text = result.responseData?.translatedText;
    if (Number(result.responseStatus) !== 200 || typeof text !== "string" || !text.trim()) {
      return { error: "服务未返回译文，请重新选词再试。" };
    }
    return { text };
  } catch {
    return { error: "暂时无法连接翻译服务，请检查网络后重新翻译。" };
  } finally {
    clearTimeout(timer);
  }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message?.type !== "translate" ||
      typeof message.word !== "string") return;
  translate(message.word).then(reply);
  return true;
});

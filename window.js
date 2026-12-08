const word = new URLSearchParams(location.hash.slice(1)).get("word");
history.replaceState(null, "", location.pathname);
if (word) showTranslation(word, true);
else window.close();

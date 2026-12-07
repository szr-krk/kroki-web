(() => {
  const url = new URL(location.href);
  const token = url.searchParams.get("krokiShare");
  if (!token) return;

  async function openSharedFile() {
    const menu = window.KrokiMainMenu;
    try {
      if (!/^[a-f0-9-]{36}$/.test(token)) throw new Error("invalid-share");
      const root = new URL("./", url);
      const cache = await caches.open("kroki-share:" + root.pathname);
      const key = new URL("__kroki_share__/" + token, root).href;
      const response = await cache.match(key);
      if (!response || !await cache.delete(key)) throw new Error("share-unavailable");
      if (Date.now() - Number(response.headers.get("X-Kroki-Time")) > 600000) throw new Error("share-expired");
      const blob = await response.blob();
      if (blob.type === "image/svg+xml") {
        await menu.importKrokiSvgText(await blob.text());
      } else {
        await menu.importPhoto(new File([blob], "Fotoğraf", { type: blob.type }));
      }
    } catch {
      await menu.showShareError("Dosya açılamadı. Dosyalar veya Galeri’den yeniden Paylaş → Kroki’yi seçin.");
    } finally {
      const current = new URL(location.href);
      current.searchParams.delete("krokiShare");
      history.replaceState(history.state, "", current.href);
    }
  }

  void openSharedFile();
})();

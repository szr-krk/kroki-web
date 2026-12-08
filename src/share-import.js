(() => {
  const desktopTypes = new Map([
    ["svg", "image/svg+xml"], ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"],
    ["png", "image/png"], ["webp", "image/webp"], ["gif", "image/gif"],
    ["bmp", "image/bmp"], ["avif", "image/avif"]
  ]);

  async function openDesktopFile({ files }) {
    if (!files?.length) return;
    const menu = window.KrokiMainMenu;
    try {
      if (files.length !== 1) throw new Error("one-file-required");
      const file = await files[0].getFile();
      const extension = file.name.split(".").pop().toLowerCase();
      const type = desktopTypes.get(extension);
      const svg = type === "image/svg+xml";
      const maxBytes = (svg ? 16 : 24) * 1024 * 1024;
      const declared = file.type === "image/jpg" ? "image/jpeg" : file.type;
      if (!type || !file.size || file.size > maxBytes ||
          (declared && declared !== "application/octet-stream" && declared !== type)) {
        throw new Error("invalid-local-file");
      }
      // The existing editor validates Kroki SVG data and decodes photos locally.
      if (svg) await menu.importKrokiSvgText(await file.text());
      else await menu.importPhoto(new File([file], file.name, { type }));
    } catch {
      await menu.showShareError("Dosya açılamadı. Tek bir Kroki SVG’si veya desteklenen bir fotoğraf seçin.");
    }
  }

  if (typeof window.launchQueue?.setConsumer === "function") {
    window.launchQueue.setConsumer(openDesktopFile);
  }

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

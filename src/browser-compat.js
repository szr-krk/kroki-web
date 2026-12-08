(() => {
  const Kroki = window.Kroki = window.Kroki || {};
  const ua = navigator.userAgent || "";
  const isSafari = /AppleWebKit/i.test(ua) && /Apple/i.test(navigator.vendor || "")
    && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|OPiOS|Android/i.test(ua);
  const isAndroid = navigator.userAgentData?.platform === "Android" || /Android/i.test(ua);

  async function requestAppFullscreen() {
    if (isSafari) return;
    const root = document.documentElement;
    // Keep Android navigation visible across soft-keyboard transitions.
    if (isAndroid && root.requestFullscreen) {
      return root.requestFullscreen({ navigationUI: "show" });
    }
    const request = root.requestFullscreen || root.webkitRequestFullscreen
      || root.mozRequestFullScreen || root.msRequestFullscreen;
    return request?.call(root);
  }

  Kroki.Browser = Object.freeze({ isSafari, fullscreenEnabled: !isSafari, requestAppFullscreen });
})();

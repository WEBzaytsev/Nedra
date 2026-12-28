export const SERVER_SELECTION = "nedraServerSelection";

// The desktop shell reports these tokens in its error text.
export const serverFailure = (reason) => {
  const text = String(reason);
  if (text.includes("WebView2")) return "webviewUnavailable";
  if (text.includes("address_changed")) return "addressChanged";
  if (text.includes("revoked")) return "revoked";
  if (text.includes("was denied")) return "denied";
  if (text.includes("request expired")) return "expired";
  return "serverFailed";
};

export const validServerAddress = (value) => {
  if (
    [...value].some((char) => {
      const code = char.codePointAt(0);
      return code < 32 || (code >= 127 && code <= 159) || char === "\\";
    })
  )
    return false;
  try {
    const trimmed = value.trim();
    const url = new URL(trimmed);
    return (
      /^https:\/\//i.test(trimmed) &&
      url.protocol === "https:" &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      !value.includes("?") &&
      !value.includes("#")
    );
  } catch {
    return false;
  }
};

export const initialDesktopMode = (saved, selecting = false) => {
  if (selecting || !saved.selected) {
    return {
      screen: saved.origin && !selecting ? "server" : "choose",
      autoConnect: false,
    };
  }
  if (saved.origin) return { screen: "server", autoConnect: true };
  return { screen: "local", autoConnect: false };
};

export const statusMatchesOrigin = (payloadOrigin, expectedOrigin) => {
  if (!payloadOrigin || !expectedOrigin) return true;
  try {
    return new URL(payloadOrigin).origin === expectedOrigin;
  } catch {
    return false;
  }
};

const SESSION_MESSAGE = "nedra:extension-session";
const CONNECTED_MESSAGE = "nedra:extension-connected";
const DENIED_MESSAGE = "nedra:extension-denied";
const ACK_TIMEOUT_MS = 10_000;
const NONCE = /^[A-Za-z0-9_-]{43}$/;
const CLIENT = /^[A-Za-z0-9_-]{22,43}$/;
const BROWSERS = new Set([
  "Chrome",
  "Chromium",
  "Edge",
  "Brave",
  "Opera",
  "Vivaldi",
  "Firefox",
  "Browser",
]);

// The request travels in the address fragment, so it never reaches server logs.
export const parseHandoff = (hash) => {
  const params = new URLSearchParams(hash.slice(1));
  const [request, tab, browser, client] = ["request", "tab", "browser", "client"].map(
    (name) => params.get(name) ?? ""
  );
  if (!NONCE.test(request) || !NONCE.test(tab) || !BROWSERS.has(browser) || !CLIENT.test(client))
    return null;
  return { request, tab, browser, client };
};

export const denyHandoff = (request) =>
  window.postMessage({ type: DENIED_MESSAGE, request }, window.location.origin);

export const deliverToken = ({ request, redeem }) =>
  new Promise((resolve) => {
    const origin = window.location.origin;
    const onMessage = (event) => {
      if (
        event.source === window &&
        event.origin === origin &&
        event.data?.type === CONNECTED_MESSAGE &&
        event.data.request === request
      )
        finish(true);
    };
    const finish = (accepted) => {
      clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      resolve(accepted);
    };
    window.addEventListener("message", onMessage);
    const timeout = setTimeout(() => finish(false), ACK_TIMEOUT_MS);
    window.postMessage({ type: SESSION_MESSAGE, request, redeem }, origin);
  });

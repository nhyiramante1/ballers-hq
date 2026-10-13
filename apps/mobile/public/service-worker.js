/* Ballers HQ push worker. Deliberately no page interception or cache ownership. */

function appTarget(value) {
  if (typeof value !== "string" || /[\\\u0000-\u001f\u007f]/.test(value)) return "/app";
  if (value !== "/app" && !value.startsWith("/app/")) return "/app";
  try {
    const parsed = new URL(value, self.location.origin);
    for (const segment of parsed.pathname.split("/")) {
      const decoded = decodeURIComponent(segment);
      if (decoded === "." || decoded === ".." || /[\\/]/.test(decoded)) return "/app";
    }
    if (parsed.origin !== self.location.origin) return "/app";
    if (parsed.pathname !== "/app" && !parsed.pathname.startsWith("/app/")) return "/app";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/app";
  }
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    const parsed = event.data ? event.data.json() : {};
    payload = parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    payload = {};
  }
  const title = typeof payload.title === "string" && payload.title ? payload.title : "Ballers HQ";
  const body = typeof payload.body === "string" ? payload.body : "Open Ballers HQ for the latest match update.";
  const tag = typeof payload.tag === "string" ? payload.tag : undefined;
  event.waitUntil(self.registration.showNotification(title, {
    body,
    ...(tag ? { tag } : {}),
    data: { url: appTarget(payload.url) },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = appTarget(event.notification.data && event.notification.data.url);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const appWindow = windows.find((client) => {
      try {
        const url = new URL(client.url);
        return url.origin === self.location.origin &&
          (url.pathname === "/app" || url.pathname.startsWith("/app/"));
      } catch {
        return false;
      }
    });
    if (appWindow) {
      if ("navigate" in appWindow) await appWindow.navigate(target);
      return appWindow.focus();
    }
    return self.clients.openWindow(target);
  })());
});

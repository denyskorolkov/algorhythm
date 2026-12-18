// The service worker of the reminders. It lives at /algorithms/sw.js, so its scope is the section. It caches nothing:
// it shows a reminder the Routine Run relay pushed, and opens the page the reminder is about when it is pressed.

self.addEventListener("push", (event) => {
  let said = {};
  try { said = event.data ? event.data.json() : {}; } catch {}
  const text = (x) => (typeof x === "string" ? x : "");
  event.waitUntil(self.registration.showNotification(text(said.title) || "Algorhythm", {
    body: text(said.body),
    tag: text(said.tag) || "reminder",                      // one card a day: a newer list for the same day replaces it
    renotify: true,
    icon: "https://learn.routinerun.com/apple-touch-icon.png",
    data: { url: text(said.url) || self.registration.scope },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let url = new URL(self.registration.scope);
  try {
    const asked = new URL(event.notification.data?.url, self.registration.scope);
    if (asked.origin === self.location.origin) url = asked;     // only a page of this site: the relay checks the same, this is the second lock
  } catch {}
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const same = open.find((c) => c.url.split("#")[0] === url.href.split("#")[0]);
    if (!same) return self.clients.openWindow(url.href);
    await same.focus();
    if ("navigate" in same) return same.navigate(url.href);
  })());
});

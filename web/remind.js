/* ---------- reminders in this browser, for a browser with no Routine Run: Android, a computer ----------
   The page works out the days to remind on from what it keeps, and the Routine Run relay (api.routinerun.com) sends the push then.
   Safari in an iPhone tab has no push, so the button does not show there and Routine Run stays. A site added to the Home Screen has it.
   Nothing goes to the relay before the reader presses the button. Off until `reminders` is on in kb/site.toml. */
const RELAY = "https://api.routinerun.com", WORKER = "./sw.js", REMIND_AT = 10;   // one reminder a day at most, at 10:00 local time
const RM = { on: false, busy: false, said: "", gone: false, timer: 0 };
function canRemind() {
  return !!D.reminders && isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && Notification.permission !== "denied";
}

// The whole list, every time: one reminder for every day of the next 30 on which something comes due. It says all that is due by then.
function upcoming() {
  const known = knownNow(), day = today(), due = oldest(known).filter(exists).map((id) => [id, Math.max(known[id].due, day)]);
  const days = [...new Set(due.map(([, at]) => at))].filter((at) => at <= day + 30 && !(at === day && new Date().getHours() >= REMIND_AT));
  return days.slice(0, 30).map((at) => {
    const ids = due.filter(([, d]) => d <= at).map(([id]) => id), lcs = [...new Set(ids.map(groupOf))].filter((g) => byLc[g]);
    const one = lcs.length === 1 && ids.every((id) => groupOf(id) === lcs[0]) ? lcs[0] : "";
    const date = new Date(at * 864e5), stamp = date.toISOString().slice(0, 10);
    return {
      at: new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), REMIND_AT).getTime(),
      title: one ? txt("remind.one", { name: `${one}. ${byLc[one].title}` }) : txt("check.due", { n: ids.length }),
      body: lcs.length && !one ? lcs.slice(0, 3).map((n) => `${n}. ${byLc[n].title}`).join(", ") + (lcs.length > 3 ? ", …" : "") : txt("remind.quick"),
      url: `${D.site}/?lang=${U.lang}#check${one ? "-" + one : ""}`,
      tag: "day-" + stamp,
    };
  });
}

async function subscription() {
  const registration = await navigator.serviceWorker.getRegistration(WORKER);
  return registration && registration.pushManager.getSubscription();
}
async function remindSend(sub, list) {
  try {
    // text/plain, so the browser sends it without a preflight
    const r = await fetch(RELAY + "/v1/push/reminders", { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify({ subscription: sub.toJSON(), reminders: list.slice(0, 30) }) });
    return r.ok;
  } catch { return false; }
}
const keyBytes = (key) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (key.length % 4)) % 4)), (c) => c.charCodeAt(0));

async function remindOn() {
  // The first thing after the press: a browser asks for permission only in answer to one.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return Object.assign(RM, { busy: false, said: permission === "denied" ? txt("remind.denied") : "", gone: permission === "denied" });
  const key = await fetch(RELAY + "/v1/push/key").then((r) => (r.ok ? r.json() : null), () => null);
  if (!key?.key) return Object.assign(RM, { busy: false, said: txt("remind.off"), gone: true });
  try {
    const registration = await navigator.serviceWorker.register(WORKER);
    await navigator.serviceWorker.ready;
    const sub = (await registration.pushManager.getSubscription()) || (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key.key) }));
    const sent = await remindSend(sub, upcoming());
    return Object.assign(RM, { busy: false, on: sent, said: sent ? "" : txt("remind.failed") });
  } catch { return Object.assign(RM, { busy: false, said: txt("remind.failed") }); }
}
async function remindOff() {
  const sub = await subscription().catch(() => null);
  if (sub) { await remindSend(sub, []); await sub.unsubscribe().catch(() => {}); }
  Object.assign(RM, { busy: false, on: false, said: "" });
}
// After every answer that moves a date. A visit sends the list too, once the page knows reminders are on.
function remindLater() {
  if (!RM.on) return;
  clearTimeout(RM.timer);
  RM.timer = setTimeout(async () => { const sub = await subscription().catch(() => null); if (sub) remindSend(sub, upcoming()); }, 4000);
}

function drawRemind() {
  const box = $("remind");
  if (!box) return;
  box.hidden = !canRemind() && !RM.said;
  box.innerHTML = RM.on ? `<p class="small">${esc(txt("remind.is"))} · <button class="linkish" data-remind="off"${RM.busy ? " disabled" : ""}>${esc(txt("remind.stop"))}</button></p>`
    : `${canRemind() && !RM.gone ? `<p class="tools"><button class="btn" data-remind="on"${RM.busy ? " disabled" : ""}>${esc(txt("remind.on"))}</button></p><p class="small soft">${esc(txt("remind.note"))}</p>` : ""}${RM.said ? `<p class="small" role="status">${esc(RM.said)}</p>` : ""}`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-remind]");
  if (!b || RM.busy) return;
  RM.busy = true;
  const turn = b.dataset.remind === "on" ? remindOn() : remindOff();
  drawRemind();
  await turn;
  drawRemind();
});
// Is it on? The browser knows that by itself: nothing is asked of the relay.
if (canRemind() && Notification.permission === "granted") subscription().then((sub) => { if (sub) { RM.on = true; drawRemind(); remindLater(); } }, () => {});

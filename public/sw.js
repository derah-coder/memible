/*
 * Lets Memible open and practise without internet. Pages come from the internet when there is
 * some, so a new version shows straight away. Everything else is kept after its first use.
 */
const CACHE = "memible-v1"; // Change this if the Bible text is ever corrected.
const PATIENCE = 4000;
/** The newest page waits here until every file it needs is kept too. */
const NEXT = "/?next";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (cache) => {
        await cache.addAll(["/favicon.svg", "/manifest.webmanifest"]);
        const response = await fetch("/");
        if (response.ok) await cache.put(NEXT, response);
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("memible-") && name !== CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const isFont = (url) => /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
const isBuilt = (url) => url.origin === self.location.origin && url.pathname.startsWith("/assets/");
/** A verse being read. A player asks for it in parts, which can't be kept, so those pass by. */
const isVoice = (url, request) =>
  url.origin === self.location.origin &&
  url.pathname.startsWith("/voice/") &&
  !request.headers.has("range");
const isBible = (url) => url.origin === self.location.origin && url.pathname.startsWith("/bible/");

async function keep(request, response) {
  try {
    if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
  } catch {
    /* The phone is full. It still works, just not without internet. */
  }
  return response;
}

async function page(request) {
  const saved = () => caches.match("/", { cacheName: CACHE });
  const fresh = fetch(request).then((response) => {
    // Every address of the app is the same page, so one copy is enough.
    const isApp = new URL(request.url).pathname === "/";
    return isApp && !response.redirected ? keep(NEXT, response) : response;
  });
  fresh.catch(() => undefined); // Dealt with below, unless the saved page was quicker.
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE)).then(saved);
  try {
    return (await Promise.race([fresh, late])) ?? (await fresh);
  } catch {
    return (await saved()) ?? Response.error();
  }
}

async function savedFirst(request) {
  const saved = await caches.match(request, { cacheName: CACHE });
  return saved ?? keep(request, await fetch(request));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate" && url.origin === self.location.origin) {
    event.respondWith(page(request));
  } else if (isBuilt(url) || isBible(url) || isFont(url) || isVoice(url, request)) {
    event.respondWith(savedFirst(request));
  }
});

/**
 * The page says what it is made of. Keep those files and everything the newest page needs, and
 * only then switch to it, so what opens without internet is always complete.
 */
self.addEventListener("message", (event) => {
  const files = event.data?.files;
  if (!Array.isArray(files)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const next = await cache.match(NEXT);
      const html = next ? await next.clone().text() : "";
      const named = html.match(/\/assets\/[\w.-]+\.(js|css|woff2?)/g) ?? [];
      const wanted = [...files, ...named]
        .map((file) => new URL(file, self.location.origin))
        .filter((url) => isBuilt(url) || isFont(url));
      const hrefs = new Set(wanted.map(({ href }) => href));
      await Promise.all(
        [...hrefs].map(async (href) => {
          if (await cache.match(href)) return;
          const response = await fetch(href, { mode: "cors" });
          if (!response.ok) throw new Error(`Could not keep ${href}`);
          await cache.put(href, response);
        }),
      );
      if (!next) return;
      await cache.put("/", next);
      await cache.delete(NEXT);
      for (const { url } of await cache.keys()) {
        if (isBuilt(new URL(url)) && !hrefs.has(url)) await cache.delete(url);
      }
    })().catch(() => undefined),
  );
});

/*
 * The daily reminder. The message that arrives is empty: it only wakes this phone, and what to say
 * was left here by the app (src/lib/push.ts), so no verse ever goes through a server.
 */
const REMINDERS = "reminders";
const NOTES = "/reminder-notes";
/** How long after its time a note can still be shown. */
const LATE = 4 * 60 * 60 * 1000;
/** Nine in the evening, like TONIGHT in src/lib/reminder.ts. Not offered in the last two hours. */
const TONIGHT = 21;
const TOO_LATE = 19;

async function readNotes() {
  const kept = await caches.match(NOTES, { cacheName: REMINDERS });
  const notes = kept ? await kept.json() : undefined;
  return Array.isArray(notes) ? notes : undefined;
}

async function noteNow() {
  const notes = await readNotes().catch(() => undefined);
  // Phones take the permission away from an app that is woken and says nothing.
  if (!notes) return { title: "Your verses are ready", body: "Say one whenever you like." };
  const now = Date.now();
  const note = notes.filter(({ at }) => at <= now + 60_000 && at > now - LATE).pop();
  // They practised without internet, so the server couldn't know.
  return note ?? { title: "All done for today", body: "You already said your verses." };
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    noteNow().then(({ title, body, tonight }) => {
      const canWait = tonight && new Date().getHours() < TOO_LATE;
      return self.registration.showNotification(title, {
        body,
        tag: "reminder",
        icon: "/icon-192.png",
        badge: "/badge.png",
        data: { tonight, body },
        // iPhones don't show these.
        actions: canWait
          ? [
              { action: "say", title: "Say it now" },
              { action: "tonight", title: "Ask me tonight" },
            ]
          : [],
      });
    }),
  );
});

/** Puts one more note between the ones to come, and tells the server when to wake this phone. */
async function askTonight({ tonight, body }) {
  const at = new Date().setHours(TONIGHT, 0, 0, 0);
  const now = Date.now();
  const rest = ((await readNotes()) ?? []).filter((note) => note.at > now && note.at !== at);
  const notes = [{ at, title: tonight, body, extra: "tonight" }, ...rest];
  notes.sort((a, b) => a.at - b.at);
  await (await caches.open(REMINDERS)).put(NOTES, Response.json(notes));
  const address = (await self.registration.pushManager.getSubscription())?.endpoint;
  if (!address) return;
  await fetch("/reminders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address, times: notes.map((note) => note.at) }),
  });
}

/** Today is what opens, with the verse of the reminder in front. */
async function openApp() {
  const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const [app] = open.filter(({ url }) => new URL(url).pathname === "/");
  if (!app) return self.clients.openWindow("/");
  const shown = await app.focus();
  const view = new URL(app.url).searchParams.get("view");
  // Never away from a verse they are saying.
  if (!view || view === "practice") return shown;
  return (shown ?? app).navigate("/");
}

self.addEventListener("notificationclick", (event) => {
  const { action, notification } = event;
  notification.close();
  event.waitUntil(
    (action === "tonight" ? askTonight(notification.data ?? {}) : openApp()).catch(() => undefined),
  );
});

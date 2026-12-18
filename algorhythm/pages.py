"""Plain pages for search engines and links: one per problem and per pattern in every language, plus sitemap.xml, robots.txt and 404.html.

The page itself stays one file with #addresses, which search engines see as one address.
These pages carry the same words as text, and every one leads into the page at its own place.
"""
import html
import json

from . import axes, kb, path, terms, walks

SITE = kb._toml(kb.KB / "site.toml")
HOME = SITE["url"].rstrip("/")
esc = lambda s: html.escape(str(s), quote=True)


def beacon():
    """The Cloudflare counter, when a token is set: no cookies, and not for a reader who asked not to be tracked or a copy on the disk."""
    if not SITE.get("analytics"):
        return ""
    data = json.dumps({"token": SITE["analytics"], "spa": True})
    return ("<script>if(location.protocol==='https:'&&!navigator.globalPrivacyControl){const s=document.createElement('script');"
            f"s.defer=true;s.src='https://static.cloudflareinsights.com/beacon.min.js';s.dataset.cfBeacon={json.dumps(data)};document.head.append(s)}}</script>")


def head(langs):
    """What the page itself says about its address: the same page in every language, and the counter."""
    return (f'<link rel="canonical" href="{HOME}/">' + "".join(f'<link rel="alternate" hreflang="{l}" href="{app(l)}">' for l in langs)
            + f'<link rel="alternate" hreflang="x-default" href="{HOME}/"><meta property="og:type" content="website"><meta property="og:url" content="{HOME}/"><meta property="og:site_name" content="Algorhythm">'
            + f'<link rel="sitemap" type="application/xml" href="{HOME}/sitemap.xml">' + beacon())


def home(lang):
    return "" if lang == kb.MAIN_LANG else f"/{lang}"


def app(lang, place=""):
    """The address of the page itself, in this language, at one place."""
    return f"{HOME}/" + ("" if lang == kb.MAIN_LANG else f"?lang={lang}") + (f"#{place}" if place else "")


STYLE = """:root{color-scheme:light dark;--bg:light-dark(#fff,#16161a);--ink:light-dark(#111114,#f3f3ee);--soft:light-dark(#5b5b63,#b3b3ba);--line:light-dark(#dcdce0,#3a3a42);--wash:light-dark(#f3f3f5,#212127)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
main,header,footer{max-width:46em;margin:0 auto;padding:0 18px}header{display:flex;gap:18px;align-items:baseline;flex-wrap:wrap;padding-top:18px;padding-bottom:10px;border-bottom:1px solid var(--line)}
header b a{text-decoration:none;font-size:20px}a{color:inherit;text-underline-offset:3px}h1{font-size:clamp(28px,4vw,38px);line-height:1.1;margin:28px 0 8px}h2{font-size:22px;margin:30px 0 8px}
.soft{color:var(--soft)}.go{display:inline-block;margin:14px 0;padding:10px 18px;border-radius:999px;background:var(--ink);color:var(--bg);text-decoration:none;font-weight:600}
pre{background:var(--wash);padding:14px;border-radius:10px;overflow-x:auto;font:14px/1.5 ui-monospace,Menlo,monospace}code{font-family:ui-monospace,Menlo,monospace;font-size:.9em}
blockquote{margin:0;padding:12px 16px;border-left:4px solid var(--line);background:var(--wash);border-radius:0 10px 10px 0;white-space:pre-line}
details{border-top:1px dashed var(--line);padding:8px 0}summary{cursor:pointer;font-weight:600}dt{font-weight:650;margin-top:10px}dd{margin:0}
ul.list{padding-left:1.2em}footer{margin-top:40px;padding-top:18px;padding-bottom:30px;border-top:1px solid var(--line);font-size:14px}.fabout{margin:14px 0 0;display:grid;gap:12px}.fabout dt a{font-weight:650}.ic{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}img.ic{display:block;object-fit:contain}.flinks a,.fabout dt a{display:inline-flex;align-items:center;gap:10px}.fabout dd{padding-left:30px}.fabout dd{margin:2px 0 0;color:var(--soft)}nav.pn{display:flex;justify-content:space-between;gap:12px;margin-top:30px}"""


def page(lang, langs, where, title, about, body, words, index=True):
    """One plain page. `where` is its path without the language, the same in every language."""
    alt = "".join(f'<link rel="alternate" hreflang="{l}" href="{HOME}{home(l)}{where}">' for l in langs)
    alt += f'<link rel="alternate" hreflang="x-default" href="{HOME}{where}">'
    url = f"{HOME}{home(lang)}{where}"
    n = words["nav"]
    return f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(about)}">
{f'<link rel="canonical" href="{url}">{alt}' if index else '<meta name="robots" content="noindex">'}
<meta property="og:type" content="article"><meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(about)}"><meta property="og:url" content="{url}"><meta property="og:site_name" content="Algorhythm">
<link rel="icon" type="image/png" href="https://learn.routinerun.com/favicon.png"><link rel="apple-touch-icon" href="https://learn.routinerun.com/apple-touch-icon.png">
<style>{STYLE}</style>{beacon()}
</head>
<body>
<header><b><a href="{app(lang)}">Algorhythm</a></b><a href="{app(lang, 'learn')}">{esc(n['learn'])}</a><a href="{HOME}{home(lang)}/problems/">{esc(words['site']['problems'])}</a><a href="{HOME}{home(lang)}/patterns/">{esc(n['patterns'])}</a>
<span class="soft">{" ".join(f'<a href="{HOME}{home(l)}{where}" hreflang="{l}" lang="{l}">{esc(langs[l])}</a>' for l in langs if l != lang)}</span></header>
<main>
{body}
</main>
<footer><p class="soft">{esc(words['site']['about'])}</p><dl class="fabout"><div><dt><a href="https://learn.routinerun.com/{'' if lang == kb.MAIN_LANG else '?lang=' + lang}"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg><span>learn.routinerun.com</span></a></dt><dd>{esc(words['foot']['portal'])}</dd></div><div><dt><a href="https://routinerun.com/methodology"><img class="ic" src="https://learn.routinerun.com/routinerun.webp" alt="" width="20" height="20"><span>{esc(words['foot']['method'])}</span></a></dt><dd>{esc(words['foot']['methodnote'])}</dd></div><div><dt><a href="https://github.com/routinerun/algorithms"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg><span>{esc(words['foot']['github'])}</span></a></dt><dd>{esc(words['foot']['githubnote'])}</dd></div></dl></footer>
</body>
</html>
"""


def build(out, data=None):
    """Write every plain page into `out`; return their addresses for the sitemap."""
    words_all = kb.languages()
    langs = {l: words_all[l]["page"]["name"] for l in words_all}
    order, by = path.build(), {int(p["lc"]): p for p in kb.problems()}
    facts, found = axes.build()["facts"], terms.build()
    urls = [f"{HOME}/"] + [app(l) for l in langs if l != kb.MAIN_LANG]

    def put(lang, where, text):
        folder = out / home(lang).lstrip("/") / where.strip("/")
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(text, encoding="utf-8")
        urls.append(f"{HOME}{home(lang)}{where}")
    for lang in langs:
        w = words_all[lang]
        s, pw, ax = w["page"]["site"], w["patterns"], w["axes"]
        level = lambda p: w["page"]["learn"][p["level"]]
        link = lambda n: f'<a href="{HOME}{home(lang)}/problems/{by[n]["slug"]}/">{n}. {esc(by[n]["title"])}</a>'
        for i, n in enumerate(order):
            p, f, main = by[n], facts[str(n)], by[n]["main"]
            struct = f["struct"][0] if f["struct"] else "few"
            talk = [(w["page"]["talk"]["pattern"], f'{pw[main]["name"]}. {pw[main]["why"]}'), (w["page"]["talk"]["invariant"], pw[main]["invariant"])]
            if struct != "few":
                talk.append((w["page"]["talk"]["struct"], f'{ax["structs"][struct]["name"]}. {ax["structs"][struct]["when"]}'))
            talk.append((w["page"]["talk"]["time"], f'{f["time"]}. {w["page"]["talk"]["keeps"]} {ax["keeps"][str(n)]}'))
            mine = [t for t, row in found.items() if n in row["lcs"]]
            cost = lambda t: f" <code>{esc(found[t]['cost'])}</code>" if found[t]["cost"] else ""
            body = (f'<p class="soft">{esc(level(p))} · <a href="{HOME}{home(lang)}/patterns/{main}/">{esc(pw[main]["name"])}</a></p>'
                    f'<h1>{n}. {esc(p["title"])}</h1>'
                    f'<a class="go" href="{app(lang, f"{n}-pattern")}">{esc(s["learn"])}</a>'
                    f'<h2>{esc(s["statement"])}</h2><blockquote lang="en">{esc(p["text"])}</blockquote>'
                    f'<h2>{esc(s["why"])}</h2><p>{esc(w["problems"][str(n)])}</p>'
                    f'<p><b>{esc(pw[main]["name"])}:</b> {esc(pw[main]["gist"])}.</p><ol>{"".join(f"<li>{esc(x)}</li>" for x in pw[main]["how"])}</ol>'
                    f'<h2>{esc(w["page"]["talk"]["title"])}</h2><p class="soft">{esc(w["page"]["talk"]["note"])}</p>'
                    + "".join(f"<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>" for q, a in talk)
                    + f'<h2>{esc(s["code"])}</h2><pre><code>{esc(walks.code(str(n)))}</code></pre>'
                    + (f'<h2>{esc(w["page"]["terms"]["title"])}</h2><dl>' + "".join(
                        f'<dt>{esc(w["terms"][t]["name"])}{cost(t)}</dt><dd>{esc(w["terms"][t]["what"])} <b>{esc(w["page"]["terms"]["example"])}</b> {esc(w["terms"][t]["example"])}</dd>' for t in mine) + "</dl>" if mine else "")
                    + f'<nav class="pn"><span>{link(order[i - 1]) if i else ""}</span><span>{link(order[i + 1]) if i + 1 < len(order) else ""}</span></nav>')
            about = f'{pw[main]["name"]}. {w["problems"][str(n)]}'
            put(lang, f"/problems/{p['slug']}/", page(lang, langs, f"/problems/{p['slug']}/", f'{n}. {p["title"]}: {pw[main]["name"]} | Algorhythm', about, body, w["page"]))
        own = {pat: [n for n in order if by[n]["main"] == pat] for pat in pw}
        for pat, lcs in own.items():
            if not lcs:
                continue
            row = pw[pat]
            body = (f'<h1>{esc(row["name"])}</h1><p class="soft">{esc(row["gist"])}</p>'
                    f'<a class="go" href="{app(lang, f"p-{pat}")}">{esc(s["learn"])}</a>'
                    f'<ol>{"".join(f"<li>{esc(x)}</li>" for x in row["how"])}</ol><h2>{esc(s["why"])}</h2><p>{esc(row["why"])}</p>'
                    f'<h2>{esc(w["page"]["talk"]["invariant"])}</h2><p>{esc(row["invariant"])}</p>'
                    f'<h2>{esc(s["problems"])}</h2><ul class="list">{"".join(f"<li>{link(n)}</li>" for n in lcs)}</ul>')
            put(lang, f"/patterns/{pat}/", page(lang, langs, f"/patterns/{pat}/", f'{row["name"]}: {row["gist"]} | Algorhythm', f'{row["gist"]}. {row["why"]}', body, w["page"]))
        listed = [pat for pat in pw if own[pat]]
        put(lang, "/problems/", page(lang, langs, "/problems/", f'{s["problems"]} | Algorhythm', s["all"], f'<h1>{esc(s["problems"])}</h1><p>{esc(s["all"])}</p>' + "".join(
            f'<h2><a href="{HOME}{home(lang)}/patterns/{pat}/">{esc(pw[pat]["name"])}</a></h2><ul class="list">{"".join(f"<li>{link(n)}</li>" for n in own[pat])}</ul>' for pat in listed), w["page"]))
        put(lang, "/patterns/", page(lang, langs, "/patterns/", f'{w["page"]["nav"]["patterns"]} | Algorhythm', s["all"], f'<h1>{esc(w["page"]["nav"]["patterns"])}</h1><ul class="list">' + "".join(
            f'<li><a href="{HOME}{home(lang)}/patterns/{pat}/">{esc(pw[pat]["name"])}</a>: {esc(pw[pat]["gist"])}</li>' for pat in listed) + "</ul>", w["page"]))
        put(lang, "/privacy/", page(lang, langs, "/privacy/", f'{s["privacy"]} | Algorhythm', s["stays"],
                                    f'<h1>{esc(s["privacy"])}</h1>' + "".join(f"<p>{esc(x)}</p>" for x in (s["stays"], s["sent"], s["hashed"], s["sealed"], s["unclear"], *([s["remind"]] if SITE.get("reminders") else []), s["delete"])) + f'<p><a href="https://github.com/routinerun/learn-sync">{esc(s["open"])}</a></p>', w["page"]))
    main_words = words_all[kb.MAIN_LANG]["page"]
    (out / "404.html").write_text(page(kb.MAIN_LANG, langs, "/404.html", "Algorhythm", main_words["site"]["about"],
                                       f'<h1>{esc(main_words["site"]["missing"])}</h1><a class="go" href="{HOME}/">Algorhythm</a>', main_words, index=False), encoding="utf-8")
    (out / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                     + "".join(f"<url><loc>{esc(u)}</loc></url>\n" for u in urls) + "</urlset>\n", encoding="utf-8")
    (out / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {HOME}/sitemap.xml\n", encoding="utf-8")
    return urls

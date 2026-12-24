{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const k in props) { const v = props[k]; if (v == null || v === false) continue; if (k === "on") for (const e in v) n.addEventListener(e, v[e]); else if (k === "style") for (const s in v) n.style.setProperty(s, v[s]); else if (k in n && k !== "list") n[k] = v; else n.setAttribute(k, v); } n.append(...kids.filter(k => k != null && k !== false)); return n; };
const gem = { get(k) { try { return localStorage.getItem("bib-" + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem("bib-" + k, v); } catch {} } };
const ord = { bog: { en: "bog", set: "Læst", vil: "Vil læse", fler: "bøger", af: "forfatter" }, film: { en: "film", set: "Set", vil: "Vil se", fler: "film", af: "instruktør" }, serie: { en: "serie", set: "Set", vil: "Vil se", fler: "serier", af: "skaber" } };
const gaest = document.documentElement.hasAttribute("data-gaest");
const foerste = b => !b.af || !bib.some(x => x.type === "bog" && x.id !== b.id && x.af === b.af && !(parseInt(b.aar) < parseInt(x.aar))); // foreslå aldrig bog 3 i en serie før bog 1. Samme eller ukendt år: lad være
const tal = s => String(s).replace(".", ",");
const husket = f => { const m = new Map(); return s => { let v = m.get(s); if (v === undefined) m.set(s, v = f(s)); return v; }; };
const norm = husket(s => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/æ/g, "ae").replace(/ø/g, "o").replace(/å/g, "a").replace(/[^a-z0-9]+/g, " ").trim());
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const kort = husket(t => { const m = t.match(/^(.{3,}?)(?::\s|\s[-–]\s|\s\()(.+)$/); return m ? [m[1], m[2].replace(/\)$/, "")] : [t, ""]; });
const delt = t => { const m = t.match(/^(Mission: Impossible)(?: [-–] (.+))?$/); if (m) return [m[1], m[2] || ""]; const [f, u] = kort(t); return [f, u.includes("(") && !u.includes(")") ? u + ")" : u]; }; // som kort, men til visning
const sig = t => { $("besked").textContent = t; };

let bib = [], hentet = "", bunke = [], retter = [], db = null, sample = null, sampleKlar = false, sogeweb = false;
let sted = "dor", aaben = null, sider = [], opslag = 0, fraSted = "rum";

// ---------- samlingen ----------
// Samme titel? Film i en serie ("Spider-Man: ...") skelnes på undertitel og årstal.
const samme = (a, b) => { if (a.type !== b.type) return false; const n = norm(a.t), m = norm(b.t); if (n === m) return true; const k = norm(kort(a.t)[0]), q = norm(kort(b.t)[0]); if (k !== q) return false; const aar = x => String(x.aar || "").slice(0, 4); return a.type === "film" ? !!aar(a) && aar(a) === aar(b) : a.type === "bog" || n === k || m === q; };
const kendt = f => bib.some(b => samme(b, f));
// Titler, der er på vej til loggen, vises med det samme. Er en titel meldt set, afløser den posten på vil se-listen.
const alle = () => { const set = bunke.filter(b => b.maal === "set"); return (retter.length ? bib.map(medRet) : bib).filter(b => b.st === "laest" || !set.some(x => samme(x, b))).concat(bunke.filter(b => b.maal === "set" ? !bib.some(x => x.st === "laest" && samme(x, b)) : !kendt(b)).map(b => b.maal === "set" ? { ...b, st: "laest", venter: true } : b)); };
const find = id => alle().find(b => b.id === id);
const GENRER = [[/sci( |$|ence)/, "Sci-fi"], [/fantasy|eventyr/, "Fantasy og eventyr"], [/superhel/, "Superhelte"], [/animation/, "Animation"], [/krimi|thriller|gyser|action|western/, "Krimi og spænding"], [/komedie|sitcom/, "Komedie"], [/doku|rejse|fakta|underhold/, "Dokumentar og rejser"], [/drama/, "Drama"]];
const gruppe = b => { const k = norm(b.kat); if (b.type === "bog") { if (/fantasy|sci/.test(k)) return "Fantasy og sci-fi"; if (/fiktion/.test(k)) return "Fiktion"; if (/psyk|philos|filos|spirit|produktiv/.test(k)) return "Psykologi og tanker"; if (/financ/.test(k)) return "Penge og investering"; if (/data|teknik|teknologi/.test(k)) return "Data og teknik"; return "Andet"; }
  let hylde = "Drama", plads = 1e9; for (const [m, navn] of GENRER) { const i = k.search(m); if (i >= 0 && i < plads) { plads = i; hylde = navn; } } return hylde; }; // den genre, der er nævnt først, afgør hylden
const RK = ["Fiktion", "Fantasy og sci-fi", "Psykologi og tanker", "Penge og investering", "Data og teknik", "Andet", "Sci-fi", "Fantasy og eventyr", "Superhelte", "Animation", "Krimi og spænding", "Drama", "Komedie", "Dokumentar og rejser"];

// ---------- skift mellem stederne ----------
// Biografen har tre steder: salen (bio), hylderne (film) og "I aften" (sofa). Hylderne og lænestolen deler kode med biblioteket, men viser hver sit.
const lag = { dor: $("dor"), rum: $("rum"), reol: $("reol"), pult: $("pult"), stol: $("stol"), bio: $("bio"), film: $("reol"), sofa: $("stol") }, ude = { reol: "rum", stol: "rum", bio: "rum", film: "bio", sofa: "bio" }, iBio = s => s === "bio" || ude[s] === "bio";
const NAVN = { rum: "Rummet", reol: "Reolerne", stol: "Lænestolen", bio: "Biografen", film: "Biografen", sofa: "Biografen" };
function vis(s) { for (const n of new Set(Object.values(lag))) n.classList.toggle("aktiv", n === lag[s]); $("laerred").classList.toggle("aktiv", s === "bio" || s === "film"); }
let rejse = 0; // et nyt skridt afløser det forrige, også midt i turen gennem reolen
async function til(s, o = {}) {
  if (s === sted) return; const fra = sted, n = ++rejse, nu = () => n === rejse; sted = s; vis(null);
  if (s === "reol" || s === "film") skiftHylder(s, fra, o.soeg);
  if (s === "stol" || s === "sofa") stolKlar();
  if (s === "pult") { if (!aaben) aabn(standard(), { stille: true }); fraSted = fra === "pult" ? fraSted : fra; $("tilbage").textContent = NAVN[fraSted] || "Rummet"; }
  maal(s); synk();
  if (iBio(s)) return iBiografen(s, fra, nu);
  const biograf = iBio(fra); if (biograf) { Kino.bort(s === "pult" ? 520 : 950); Rum.shelf(false); $("biobog").classList.remove("ud"); if (s !== "pult") valgt = ""; }
  if (s === "reol") { setTimeout(() => nu() && vis("reol"), Rum.calm ? 0 : 620); await Rum.go("reol", 1150); if (nu()) Rum.shelf(true); }
  else { const p = Rum.go(s, biograf && s === "pult" ? 10 : fra === "reol" && s === "pult" ? 1250 : 1600); setTimeout(() => nu() && vis(s), Rum.calm ? 0 : biograf && s === "pult" ? 420 : 900); await p; if (s === "pult" && nu()) await lukOp(); }
}
function maal(s) { // hvor meget af skærmen dækker knapperne?
  if (iBio(s)) laerredPlads(); const n = lag[s]?.querySelector(".bund"); if (s === "pult" || s === "stol") Rum.inset({ top: s === "pult" ? 14 : 0, bottom: Math.max(0, (n?.offsetHeight || 0) - (s === "pult" ? 40 : 30)) }); else Rum.inset({ top: 0, bottom: 0 }); }
addEventListener("resize", () => { if (iBio(sted) && Kino.foran && !Kino.spiller) Kino.plads(sted, true); maal(sted); if (paaHylder()) tegnHylder(); });
document.addEventListener("click", e => { const k = e.target.closest("[data-til]"); if (k) til(k.dataset.til); });
const paaHylder = () => sted === "reol" || sted === "film";
$("tilbage").onclick = () => til(fraSted === "pult" ? "rum" : fraSted);
Rum.onTap = t => { if (sted === "dor") { if (gaar) Rum.skip(); else if (!$("indad").disabled) ind(); } else if (sted === "rum" && t !== "rum") til(t); };
Rum.onSwipe = d => blad(d);

// ---------- telefonens tilbageknap ----------
// Hvert skridt ind i biblioteket får sit eget punkt i browserens historik. Så går tilbageknappen ét skridt ud og ikke helt væk.
let dybde = 0, afventer = 0, synkUr = 0;
function veje() { // vejene ud, den yderste først
  if (sted === "dor" || sted === "rum") return $("seddel").open ? [() => $("seddel").close()] : [];
  const v = [() => til("rum")], her = sted === "pult" ? fraSted : sted; if (ude[her] === "bio") v.push(() => til("bio"));
  if ((her === "reol" || her === "film") && !$("sog").hidden) v.push(() => { luksog(); tegnHylder(true); });
  if ((sted === "stol" || sted === "sofa") && $("aften").hidden) { if (!$("runde").hidden) v.push(gaest ? () => { stolKlar(); maal(sted); } : slutRunde); else if (!rundeSlut) v.push(() => { stolKlar(); maal(sted); }); }
  if (sted === "pult" && her !== "rum") v.push(() => til(her));
  if ($("seddel").open) v.push(() => $("seddel").close());
  return v;
}
function dybere(n) { while (dybde < n) history.pushState({ bib: ++dybde }, ""); }
function synk() { // gør historikken lige så dyb som stedet. Skridt ind noteres straks, så et hurtigt tryk på tilbage ikke når før
  clearTimeout(synkUr); if (!afventer) try { dybere(veje().length); } catch (e) { console.warn(e); }
  synkUr = setTimeout(() => {
  if (afventer) return; const n = veje().length;
  try {
    dybere(n);
    if (dybde > n) { const d = history.state?.bib || 0; if (d <= n) { dybde = d; if (d < n) synk(); return; } dybde = d; afventer = setTimeout(() => { afventer = 0; dybde = history.state?.bib || 0; }, 1000); history.go(n - d); }
  } catch (e) { console.warn(e); }
}, 80); }
addEventListener("popstate", e => {
  dybde = e.state?.bib || 0; if (afventer) { clearTimeout(afventer); afventer = 0; return synk(); }
  for (let v = veje(); v.length > dybde; v = veje()) { v.at(-1)(); if (veje().length >= v.length) break; } synk();
});
{ const o = new MutationObserver(synk); o.observe($("seddel"), { attributeFilter: ["open"] }); for (const i of ["sog", "aften"]) o.observe($(i), { attributeFilter: ["hidden"] }); }

// ---------- døren ----------
let gaar = false; const usendt = [];
async function ind() { if (gaar) return; gaar = true; vis(null); sig("Døren går op"); const idag = new Date().toDateString(); await Rum.enter(gem.get("inde") === idag); gem.set("inde", idag); gaar = false; sted = "rum"; vis("rum"); sig("Du står i biblioteket"); setTimeout(() => Kino.hent(), 900); }
$("indad").onclick = ind;
async function hentAlt() {
  const knap = $("indad"), bar = $("ladlinje").firstElementChild; knap.disabled = true; knap.textContent = "Tænder lysene"; $("ladlinje").hidden = false;
  try {
    const [m, d] = await Promise.all(["data/scene.json", "data/bibliotek.json"].map(u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.json(); }))), cv = gaest ? {} : fetch("data/cover.json").then(r => r.ok ? r.json() : {}).catch(() => ({}));
    bib = d.poster; hentet = d.hentet; cover = await cv; bar.style.width = "15%"; tael();
    const rum3d = await Rum.load(m); $("slor").classList.add("vaek"); vis("dor");
    if (rum3d) await Rum.rest(p => { bar.style.width = 15 + 85 * p + "%"; }); else udenRum();
    if (document.fonts) await Promise.race([Promise.all(["400 40px 'EB Garamond'", "600 40px 'EB Garamond'", "italic 400 40px 'EB Garamond'", ...(gaest ? [] : ["600 40px Oswald"])].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 4000))]).catch(() => {});
    const s0 = standard(); await Promise.race([klargoer(s0), vent(2500)]); aabn(s0, { stille: true, note: true }); $("ladlinje").style.visibility = "hidden"; knap.textContent = "Træd ind"; knap.disabled = false;
  } catch (e) { console.warn(e); $("slor").classList.add("vaek"); vis("dor"); $("ladlinje").hidden = true; knap.textContent = "Kunne ikke hente alt. Prøv igen"; knap.disabled = false; knap.onclick = () => { knap.onclick = ind; hentAlt(); }; }
}
function udenRum() { $("scene").style.backgroundImage = "url(img/over.jpg)"; $("gl").hidden = true; $("tekst").className = ""; const o = new MutationObserver(() => { $("tekst").className = sted === "pult" && lag.pult.classList.contains("aktiv") ? "vist" : "sr"; }); o.observe(lag.pult, { attributes: true }); $("tekst").className = "sr"; }
const antal = t => alle().filter(b => b.type === t && b.st === "laest").length;
function tael() { $("n-reol").textContent = `${antal("bog")} bøger`; $("n-film").textContent = `${antal("film")} film, ${antal("serie")} serier`; $("n-pult").textContent = aaben && kas(aaben) ? "Den åbne kassette" : paaNote ? "En af mine noter" : "Den åbne bog"; }

// ---------- biografen ----------
let paa = null, valgt = "", skiftUr = 0, rundeSlut = false, aftenens = []; // titlen på lærredet, og den kassette, man selv har valgt
const FILMEN = "film-interstellar"; // står på lærredet i filmen med turen, så skiftet til salen ikke ses
const favoritter = () => alle().filter(b => b.type !== "bog" && b.s >= 10 && cover[b.id]?.m);
async function iBiografen(s, fra, nu) {
  if (!iBio(fra)) {
    if (!valgt) paaLaerred(find(FILMEN) || favoritter()[0] || alle().find(kas)); if (fra === "pult") { Kino.plads(s, true); Kino.frem(480); } else { Kino.plads("bio", true); await turen(nu); if (!nu()) return; }
    setTimeout(() => nu() && Rum.shelf(true), 700);
  }
  const ms = Kino.plads(s); laerredTekst(); await vent(ms ? ms * .62 : Rum.calm ? 0 : 240); if (!nu()) return; laerredPlads(); vis(s); skift(); if (s === "bio") sig("Du er i biografen");
}
async function turen(nu) { // hele turen første gang hver dag, derefter en kort
  const idag = new Date().toDateString(), kort = gem.get("bio") === idag; $("biobog").classList.add("ud"); sig("Reolen glider til side"); Kino.hent(); Rum.go("reol", kort ? 850 : 1300); await vent(Rum.calm ? 0 : kort ? 480 : 850); if (!nu()) return; await Kino.tur(kort); $("biobog").classList.remove("ud"); if (nu()) gem.set("bio", idag);
}
function laerredPlads() { // tekst og knap ligger præcis oven på lærredet, og hylderne begynder lige under det
  const r = Kino.sidst; if (!r) return; ["left", "top", "width", "height"].forEach((k, i) => $("laerred").style[k] = r.rekt[i] + "px"); const smal = sted === "film" && !Kino.bred; $("reol").classList.toggle("smal", smal); $("reol").style.setProperty("--zone", smal ? r.zone + "px" : "0px"); $("reol").style.left = sted === "film" && Kino.bred ? r.kol + "px" : "";
}
function laerredTekst() { const b = paa; if (!b) return; const [t, u] = delt(b.t), n = b.n?.find(n => n.q || n.t), egen = b.p || n?.q || n?.t, st = { laest: ord[b.type].set, igang: "I gang", vil: "På din liste", droppet: "Droppet", bunke: "På vej til din liste", ny: "Nyt forslag" }[b.st];
  $("laerred").setAttribute("aria-label", `${b.t}${b.s != null ? `, ${tal(b.s)} af 10` : ""}. Åbn kassetten`); $("laerred").classList.toggle("salen", sted !== "film");
  $("laerred").replaceChildren(el("b", {}, t, u && el("small", {}, " " + u)), (egen || b.r) && el("span", { className: "n" + (egen ? " egen" : "") }, egen || b.r), el("span", { className: "s" }, el("span", {}, b.s != null ? `${tal(b.s)} af 10` : `${st}${b.fs ? `, forventet ${tal(b.fs)}` : ""}`), el("span", { className: "k" }, "Åbn kassetten"))); }
async function paaLaerred(b) { if (!b) return; paa = b; laerredTekst(); const c = cover[b.id] || {}, i = c.m ? await hentBillede(motUrl(b)) : c.p ? await hentBillede(covUrl(b)) : null; if (paa === b) Kino.vis(i?.src, { hel: !c.m, farve: c.f || kasfarve(b) }); }
function skift() { clearTimeout(skiftUr); if (sted !== "bio" || valgt || Rum.calm) return; skiftUr = setTimeout(async () => { if (sted !== "bio" || valgt) return; if (!document.hidden) { if (!aftenens.length) aftenens = favoritter().map(b => [Math.random(), b]).sort((a, b) => a[0] - b[0]).slice(0, 8).map(x => x[1]); const b = aftenens.shift(); aftenens.push(b); await paaLaerred(b.id === paa?.id ? aftenens[0] : b); } skift(); }, 8000); } // i salen skifter lærredet mellem hans 10'ere, til han selv vælger
async function aabnKassette(b) { await Promise.race([klargoer(b), vent(900)]); aabn(b, { stille: true, lukket: true }); await til("pult"); }
$("laerred").onclick = () => { if (paa && iBio(sted)) { valgt = paa.id; aabnKassette(paa); } };
Kino.onTap = t => { if (sted === "bio" && t) til(t); };
$("hyldeud").onclick = () => til(ude[sted] || "rum");
$("biorunde").onclick = () => { til("sofa"); startRunde("film"); };

// ---------- hylderne ----------
let fane = "bog", filter = "laest", soger = "", hylderum = "reol"; const hyldevalg = { reol: ["bog", "laest"], film: ["film", "laest"] }; // biblioteket og biografen husker hver sin hylde
function skiftHylder(s, fra, soeg) { const nyt = s !== hylderum; if (nyt) { if (!soeg) luksog(); hylderum = s; } [fane, filter] = hyldevalg[s]; const f = () => { $("reol").classList.toggle("film", s === "film"); if (s === "reol") { $("reol").classList.remove("smal"); $("reol").style.left = ""; } tegnHylder(nyt); }; ude[fra] && lag[fra] === $("reol") && !Rum.calm ? setTimeout(() => sted === s && f(), 460) : f(); }
const herinde = b => (b.type === "bog") === (hylderum === "reol");
let andre = 0; // så mange træf er der i det andet rum
const FILTRE = t => gaest ? [["laest", "Alle"], ["ti", "10 af 10"]] : [["laest", ord[t].set], t !== "film" && ["igang", "I gang"], ["vil", ord[t].vil], ["ti", "10 af 10"], ["alle", "Alt"]].filter(Boolean);
const passer = { laest: b => b.st === "laest", igang: b => b.st === "igang", vil: b => b.st === "vil" || b.st === "bunke", ti: b => b.s >= 10, alle: () => true };
function sektioner() {
  if (soger) { const q = norm(soger).split(" "), f = alle().map(b => { const navn = " " + norm([b.t, b.af].join(" ")) + " ", alt = navn + norm([b.kat, b.r, b.p, ...(b.n || []).map(n => n.q || n.t || n.h)].join(" ")); // helt ord i titel eller navn, så starten af et ord, så midt i et ord og til sidst resten af teksten
      return [b, Math.max(...q.map(o => navn.includes(` ${o} `) ? 0 : navn.includes(" " + o) ? 1 : navn.includes(o) ? 2 : alt.includes(o) ? 3 : 9))]; }).filter(x => x[1] < 9).sort((x, y) => x[1] - y[1]);
    andre = f.filter(x => !herinde(x[0])).length; return (hylderum === "reol" ? ["bog"] : ["film", "serie"]).map(t => [t, f.filter(x => x[0].type === t)]).filter(s => s[1].length).sort((x, y) => x[1][0][1] - y[1][0][1]).map(([t, l]) => [ord[t].fler[0].toUpperCase() + ord[t].fler.slice(1), l.map(x => x[0])]); }
  andre = 0; const l = alle().filter(b => b.type === fane && passer[filter](b)), g = new Map(); for (const b of l) { const k = gruppe(b); g.has(k) ? g.get(k).push(b) : g.set(k, [b]); }
  for (const v of g.values()) v.sort((a, b) => (b.s ?? b.fs ?? 0) - (a.s ?? a.fs ?? 0) || a.t.localeCompare(b.t, "da"));
  return [...g].sort((a, b) => RK.indexOf(a[0]) - RK.indexOf(b[0]));
}
const maalKort = (() => { const c = document.createElement("canvas").getContext("2d"); return t => { c.font = "600 14.5px 'EB Garamond',Georgia,serif"; return c.measureText(t).width; }; })();
let filmserier = new Map(); // har flere titler samme fornavn, står undertitlen på ryggen
function rygnavn(b) { const [t, u] = delt(b.t); return b.type === "bog" || !u || (filmserier.get(b.type + t) || 0) < 2 ? t : /^(part|vol|chapter|del)\b/i.test(u) ? b.t : u.replace(/\s*\(.*\)$/, ""); }
const egne = b => b.type === "bog" && !!(b.p || b.n?.length) && (b.st === "laest" || b.st === "igang" || b.s != null); // har bogen hans egne ord? Pointen ved en ulæst bog er kun grunden til at læse den
function ryg(b, R, forrige) {
  const h = hash(b.id), t = rygnavn(b), hoj = Math.round(R.bog * (.90 + (h >> 5) % 11 / 100)), plads = hoj * .64, l = maalKort(t), lang = l > plads * 1.75, br = Math.round(l > plads * .9 ? 38 + h % 4 : 30 + h % 7);
  let i = (h >> 9) % 14; if (i === forrige) i = (i + 5) % 14;
  const p = b.s ?? null; return { i, br, hoj, knap: el("button", { className: "bog" + (egne(b) ? " egen" : "") + (i === 5 || i === 10 ? " lys" : "") + (lang ? " lang" : ""), "aria-label": `${b.t}${b.af ? ", " + b.af : ""}${p != null ? `, ${tal(p)} af 10` : ""}${egne(b) ? ", med mine noter" : ""}`, style: { width: br + "px", height: hoj + "px", "background-position": `${i / 13 * 100}% 0` }, on: { click: e => tag(e.currentTarget, b) } }, el("span", { className: "t" }, el("span", {}, t)), p >= 10 && el("span", { className: "p", "aria-hidden": "true" })) };
}
const maalOsw = husket(t => { const c = maaler; c.font = "600 13px Oswald,'Arial Narrow',sans-serif"; return c.measureText(t.toUpperCase()).width + t.length * .4; });
const naer = "IntersectionObserver" in window ? new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { naer.unobserve(e.target); visCover(e.target); } }, { root: $("hylder"), rootMargin: "500px 0px" }) : null; // plakaterne hentes først, når hylden er i nærheden
function kassette(b, R, front = false) { // film og serier står i kassetter med deres eget cover. Serier er lidt tykkere
  const c = cover[b.id] || {}, h = hash(b.id), t = rygnavn(b), plads = c.p ? .62 : .78, hoj = Math.round(R.bog * .955), br = front ? Math.round(hoj * .70) : (b.type === "serie" ? 35 : 30) + h % 3 * 3 + (maalOsw(t) > hoj * plads ? 5 : 0), lang = maalOsw(t) > hoj * plads * 1.6;
  const k = el("button", { className: "bog kas" + (front ? " front" : "") + (lang ? " lang" : "") + (c.p ? "" : " enkel"), "aria-label": `${b.t}${b.s != null ? `, ${tal(b.s)} af 10` : ""}`, "aria-pressed": String(b.id === valgt), style: { width: br + "px", height: hoj + "px", "--f": c.f || kasfarve(b), "--x": (c.x ?? 50) + "%" }, on: { click: e => tag(e.currentTarget, b) } }, !front && el("span", { className: "t" }, el("span", {}, t)), !front && b.s >= 10 && el("span", { className: "p", "aria-hidden": "true" }));
  if (c.p) { k.dataset.cov = covUrl(b); naer ? naer.observe(k) : visCover(k); } return { i: -1, br, hoj, knap: k };
}
const dag = Math.floor(Date.now() / 864e5); // hvilke kassetter der står med forsiden ud, skifter fra dag til dag
function forsider(l, W) { const m = l.filter(b => cover[b.id]?.p), top = m.filter(b => (b.s ?? b.fs ?? 0) >= (m[0].s ?? m[0].fs ?? 0) - .5), n = Math.min(W < 480 ? 1 : 2, top.length, Math.floor(l.length / 3)); return Array.from({ length: n }, (_, i) => top[(dag * n + i) % top.length]).filter((b, i, a) => a.indexOf(b) === i); }
function tegnHylder(top = false) {
  hyldevalg[hylderum] = [fane, filter];
  const boks = $("hylder"), W = Math.min(boks.clientWidth || innerWidth, 760), raek = W < 480 ? 292 : 316, R = { raek, bog: raek * .26 / .345 * 1.03 }, skab = el("div", { className: "reolskab" + (soger ? " soger" : ""), style: { "--raekke": raek + "px", "--gesims": Math.round(raek * .34 / .345 * .62) + "px", "--kant": Math.round(raek * .087) + "px" } }, el("div", { className: "gesims" }));
  filmserier = new Map(); for (const b of alle()) { const k = b.type + delt(b.t)[0]; filmserier.set(k, (filmserier.get(k) || 0) + 1); }
  const rul = boks.scrollTop, S = sektioner(), plads = W - 20; let nr = 0;
  const raekke = navn => { const r = el("div", { className: "raekke", style: { "--forsk": -(nr++ * 173) % 700 + "px" } }, navn && el("h2", {}, navn[0], el("span", {}, " " + navn[1]))); skab.append(r); return r; };
  for (const [navn, l0] of S) { let r = raekke([navn, l0.length]), x = 0, f = -1, sidste = null, l = l0; if (l0[0].type !== "bog") { const ud = soger || !l0.some(b => cover[b.id]?.p) ? [] : forsider(l0, W); for (const b of ud) { const y = kassette(b, R, true); r.append(y.knap); x += y.br + 8; } l = l0.filter(b => !ud.includes(b)); }
    l.forEach((b, n) => { const y = b.type === "bog" ? ryg(b, R, f) : kassette(b, R); if (x + y.br > plads) { r = raekke(); x = 0; } r.append(y.knap); x += y.br + 1; f = y.i; sidste = y; if (b.type === "bog" && n === l.length - 1 && x > y.br * 2 && plads - x > y.hoj * .16) { y.knap.classList.add("skaev"); y.knap.style.marginLeft = Math.round(y.hoj * Math.sin(7 * Math.PI / 180)) + "px"; } }); }
  if (!S.length) { const r = raekke(); r.append(el("p", { className: "tom" }, soger ? `Ingen ${hylderum === "reol" ? "bøger" : "film eller serier"} passer på »${soger}«.` : filter === "vil" ? `Der er ingen ${ord[fane].fler} på din liste endnu. Find en ${fane === "bog" ? "i lænestolen" : "under I aften"}.` : "Hylden er tom.")); }
  if (skab.querySelectorAll(".raekke").length < 3) for (let i = skab.querySelectorAll(".raekke").length; i < 3; i++) raekke();
  boks.replaceChildren(el("p", { className: "sendestatus" }), soger && andre ? el("p", { className: "andetrum" }, `${andre} træf ${hylderum === "reol" ? "i biografen" : "i biblioteket"} `, el("button", { type: "button", on: { click: () => til(hylderum === "reol" ? "film" : "reol", { soeg: true }) } }, "Vis")) : "", skab, el("div", { className: "sokkel" }, fane !== "bog" && !soger && el("button", { type: "button", className: "stille guld", on: { click: () => { const t = fane; til("sofa"); startRunde(t); } } }, `Mangler der ${ord[fane].fler}? Tag en hurtigrunde`), el("p", {}, `Fra min log pr. ${hentet}`), fane === "serie" && el("p", {}, "Billeder fra ", el("a", { href: "https://www.tvmaze.com", target: "_blank", rel: "noopener" }, "TVmaze"), " og Cinemeta"), fane !== "bog" && bib.some(b => b.type === "film" && cover[b.id]?.p) && el("p", {}, "Billeder fra Cinemeta og TMDB"))); boks.scrollTop = top ? 0 : rul; visStatus();
  document.querySelectorAll("[data-fane]").forEach(k => { k.setAttribute("aria-selected", !soger && k.dataset.fane === fane); k.tabIndex = k.dataset.fane === fane ? 0 : -1; });
  $("filtre").replaceChildren(...FILTRE(fane).map(([k, n]) => el("button", { className: "chip", "aria-pressed": String(filter === k), on: { click: () => { filter = k; tegnHylder(true); } } }, n)));
}
document.querySelectorAll("[data-fane]").forEach(k => k.onclick = () => { fane = k.dataset.fane; filter = "laest"; luksog(); tegnHylder(true); });
document.querySelector(".faner").addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const l = [...document.querySelectorAll("[data-fane]")], n = l[(l.findIndex(k => k.dataset.fane === fane) + d + l.length) % l.length]; n.click(); n.focus(); });
function luksog() { soger = ""; $("sog").value = ""; $("sog").hidden = true; $("filtre").hidden = false; $("sogknap").setAttribute("aria-expanded", "false"); $("sogknap").setAttribute("aria-label", "Søg"); ikon(false); }
function ikon(luk) { $("sogknap").innerHTML = luk ? '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' : '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>'; }
$("sogknap").onclick = () => { if ($("sog").hidden) { $("sog").hidden = false; $("filtre").hidden = true; $("sogknap").setAttribute("aria-expanded", "true"); $("sogknap").setAttribute("aria-label", "Luk søgning"); ikon(true); $("sog").focus(); } else { luksog(); tegnHylder(true); } };
// på en telefon går lærredet væk, mens man skriver, så der er plads til hylderne over tastaturet
$("sog").onfocus = () => { clearTimeout(tastUr); $("reol").classList.add("taster"); }; $("sog").onblur = () => { tastUr = setTimeout(() => { $("reol").classList.remove("taster"); if (sted === "film") { Kino.plads("film", true); laerredPlads(); } }, 260); }; let tastUr = 0;
$("sog").oninput = e => { soger = e.target.value.trim(); tegnHylder(true); };
const vent = ms => new Promise(r => setTimeout(r, ms));
async function tag(knap, b) {
  if (sted === "film" && b.id !== valgt) { valgt = b.id; $("sog").blur(); document.querySelectorAll(".kas[aria-pressed=true]").forEach(k => k.setAttribute("aria-pressed", "false")); knap.setAttribute("aria-pressed", "true"); paaLaerred(b); return sig(`${b.t} er på lærredet`); } // andet tryk åbner kassetten
  knap.classList.add("ud"); await Promise.all([Promise.race([klargoer(b), vent(900)]), vent(Rum.calm ? 0 : 260)]); aabn(b, { stille: true, lukket: true }); await til("pult"); knap.classList.remove("ud"); }

// ---------- billeder: covers, skiver og kobberstik ----------
let cover = {}; // id → { f: ryggens farve, x: plakatens stribe på ryggen, p: har plakat, m: har motiv, mx: motivets midte }
// Billederne ligger i pakker, fordi et artifact højst må have 512 filer: cov/fp3.json er { titel: webp som base64 }, og cover.json siger, hvilken pakke et billede er i
const covUrl = b => `${cover[b.id]?.p}/${b.id}`, motUrl = b => `${cover[b.id]?.m}/${b.id}`, kas = b => b.type !== "bog";
const pakker = new Map();
function hentPakke(n) { if (!pakker.has(n)) pakker.set(n, fetch(`cov/${n}.json`).then(r => { if (!r.ok) throw Error(n); return r.json(); }).then(o => new Map(Object.entries(o).map(([i, d]) => [i, URL.createObjectURL(new Blob([Uint8Array.from(atob(d), c => c.charCodeAt(0))], { type: "image/webp" }))]))).catch(() => { pakker.delete(n); return new Map(); })); return pakker.get(n); }
const billedUrl = u => { const [n, i] = u.split("/"); return hentPakke(n).then(m => m.get(i) || null); };
const visCover = k => billedUrl(k.dataset.cov).then(u => u && k.style.setProperty("--c", `url("${u}")`));
const KASFARVER = ["28,58,68", "66,48,30", "36,44,72", "40,60,44", "62,40,62", "50,52,58", "78,58,26", "24,64,60"], kasfarve = b => KASFARVER[hash(b.id) % KASFARVER.length];
const billeder = new Map(), stik = new Map();
const hentBillede = u => { if (!billeder.has(u)) { const p = new Promise(ok => { const i = new Image(); i.onload = () => { p.klar = i; ok(i); }; i.onerror = () => { billeder.delete(u); ok(null); }; billedUrl(u).then(s => s ? i.src = s : i.onerror()); }); billeder.set(u, p); while (billeder.size > 24) billeder.delete(billeder.keys().next().value); } return billeder.get(u); };
const klar = u => billeder.get(u)?.klar || null;
async function klargoer(b) { const c = cover[b.id]; if (!c) return; await Promise.all([c.p && hentBillede(covUrl(b)), c.m && hentBillede(motUrl(b))]); }
const harStik = b => !!(cover[b.id]?.m && klar(motUrl(b)));
function faaStik(b, W, H) { const k = `${b.id} ${W} ${H = Math.round(H / 10) * 10}`; if (!stik.has(k)) { stik.set(k, kobberstik(klar(motUrl(b)), W, H)); if (stik.size > 12) stik.delete(stik.keys().next().value); } return stik.get(k); }
const utegnet = b => { const c = cover[b.id]; return !!c && (!!c.m && !klar(motUrl(b)) || !!c.p && !klar(covUrl(b))); };
// Billedet bliver til streger som i et kobberstik: tre lag skravering, der bliver tykkere, jo mørkere der er, og en kontur.
function kobberstik(im, bredest, hojest) {
  const f = Math.min(bredest / im.naturalWidth, hojest / im.naturalHeight), W = Math.round(im.naturalWidth * f), H = Math.round(im.naturalHeight * f), k = document.createElement("canvas"); k.width = W; k.height = H; const g = k.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H), n = W * H, a = new Float32Array(n), hist = new Uint32Array(256); for (let i = 0; i < n; i++) hist[Math.round(a[i] = .299 * d.data[i * 4] + .587 * d.data[i * 4 + 1] + .114 * d.data[i * 4 + 2])]++;
  let lo = 0, hi = 255; for (let c = 0; lo < 254 && (c += hist[lo]) < n * .01;) lo++; for (let c = 0; hi > lo + 1 && (c += hist[hi]) < n * .01;) hi--; for (let i = 0; i < n; i++) a[i] = Math.min(1, Math.max(0, (a[i] - lo) / (hi - lo)));
  const slor = r => { let x = a, y = new Float32Array(n); for (let o = 0; o < 2; o++) { const t = new Float32Array(n); for (let j = 0; j < H; j++) { let s = 0; const q = j * W; for (let i = -r; i <= r; i++) s += x[q + Math.min(W - 1, Math.max(0, i))]; for (let i = 0; i < W; i++) { t[q + i] = s / (2 * r + 1); s += x[q + Math.min(W - 1, i + r + 1)] - x[q + Math.max(0, i - r)]; } }
    y = new Float32Array(n); for (let i = 0; i < W; i++) { let s = 0; for (let j = -r; j <= r; j++) s += t[Math.min(H - 1, Math.max(0, j)) * W + i]; for (let j = 0; j < H; j++) { y[j * W + i] = s / (2 * r + 1); s += t[Math.min(H - 1, j + r + 1) * W + i] - t[Math.max(0, j - r) * W + i]; } } x = y; } return y; };
  const bred = slor(Math.round(W / 34)), form = slor(Math.max(2, Math.round(W / 110))), fin = slor(1), P = 5.4, lag = [[8, P, 16, 0, .10, 1, .80], [-38, P, 12, 1, .48, 1.05, .62], [62, P * 1.02, 9, 2, .70, 1.1, .55]].map(([v, p, w, fa, ...r]) => [Math.sin(v * Math.PI / 180), Math.cos(v * Math.PI / 180), p, w, fa, ...r]);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const m = Math.min(1, Math.max(0, .5 + (a[i] - bred[i]) * 1.25 + (bred[i] - .5) * .85)), moerk = (1 - m) ** .9; let o = 0;
    for (const [s, c, p, w, fa, l0, l1, mx] of lag) { const b = Math.min(1, Math.max(0, (moerk - l0) / (l1 - l0))) * mx; if (b > .03) { const u = x * s + y * c + form[i] * w + 3 * Math.sin(x / 95 + fa), v = (.5 + .5 * Math.cos(2 * Math.PI * u / p) - 1 + b) * 2.6 + .12; if (v > o) o = v; } }
    if (x && y && x < W - 1 && y < H - 1) { const e = (Math.hypot(fin[i + 1] - fin[i - 1], fin[i + W] - fin[i - W]) * 128 - 8) / 26 * .85; if (e > o) o = e; }
    const q = i * 4; d.data[q] = 44; d.data[q + 1] = 24; d.data[q + 2] = 11; d.data[q + 3] = Math.min(1, Math.max(0, o)) * 235; }
  g.putImageData(d, 0, 0); return k;
}
function tegnStik(g, k, x, y) { g.drawImage(k, x, y); g.strokeStyle = BL; g.lineWidth = 2; g.strokeRect(x - 4, y - 4, k.width + 8, k.height + 8); g.strokeStyle = BL2; g.lineWidth = 1; g.strokeRect(x - 10, y - 10, k.width + 20, k.height + 20); }
const OSW = px => `600 ${px}px Oswald,"Arial Narrow",sans-serif`;
function spred(g, t, x, y, l) { const b = [...t].map(c => g.measureText(c).width), W = b.reduce((a, c) => a + c + l, -l); let q = x - W / 2; g.textAlign = "left"; [...t].forEach((c, i) => { g.fillText(c, q, y); q += b[i] + l; }); } // bogstaver med luft imellem
const fyld = (g, i, W, H, fx = 50, fy = 50) => { const f = Math.max(W / i.naturalWidth, H / i.naturalHeight), w = i.naturalWidth * f, h = i.naturalHeight * f; g.drawImage(i, (W - w) * fx / 100, (H - h) * fy / 100, w, h); };
function flade(W, H, b) { const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), f = (cover[b.id]?.f || kasfarve(b)).split(","), l = g.createLinearGradient(0, 0, W * .3, H); l.addColorStop(0, `rgb(${f.map(x => Math.min(255, x * 1.5))})`); l.addColorStop(1, `rgb(${f.map(x => Math.round(x * .55))})`); g.fillStyle = l; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = "high"; return [c, g]; }
function plakat(b, W, H) { // coveret. Har titlen ingen plakat, bliver det et enkelt cover med titlen
  const [c, g] = flade(W, H, b), i = klar(covUrl(b)); if (i) { fyld(g, i, W, H, 50, 42); return c; }
  const [t, u] = delt(b.t), x = W / 2; let px = W * .17, l; do { px -= 4; g.font = OSW(px); l = linjer(g, t.toUpperCase(), W * .80); } while (px > W * .06 && (l.length > 5 || l.some(s => g.measureText(s).width > W * .80)));
  g.fillStyle = "rgba(255,240,215,.94)"; g.textAlign = "center"; let y = H * .46 - (l.length - 1) * px * .58; for (const s of l) { g.fillText(s, x, y); y += px * 1.16; } g.fillRect(x - W * .09, y - px * .55, W * .18, 3); y += px * .15 + W * .03;
  g.font = OSW(W * .042); g.fillStyle = "rgba(255,240,215,.72)"; for (const s of [...(u ? linjer(g, u, W * .74).slice(0, 3) : []), b.af, b.aar].filter(Boolean)) { g.fillText(s, x, y, W * .84); y += W * .064; } return c;
}
function skive(b) { const N = 1024, [c, g] = flade(N, N, b), i = klar(motUrl(b)), p = klar(covUrl(b)), [t] = delt(b.t); if (i) fyld(g, i, N, N, cover[b.id].mx ?? 50, 50); else if (p) fyld(g, p, N, N, 50, 25);
  const l = g.createLinearGradient(0, N * .60, 0, N * .80); l.addColorStop(0, "rgba(16,9,5,0)"); l.addColorStop(1, "rgba(16,9,5,.72)"); g.fillStyle = l; g.fillRect(0, N * .60, N, N * .40); g.fillStyle = "rgba(255,246,230,.96)"; let px = 74; do { px -= 3; g.font = OSW(px); } while (px > 26 && g.measureText(t.toUpperCase()).width + t.length * px * .07 > N * .62); spred(g, t.toUpperCase(), N / 2, N * .80, px * .07);
  g.font = OSW(34); g.fillStyle = "rgba(255,246,230,.8)"; spred(g, String(b.aar || "").replace("–", " - "), N / 2, N * .865, 4); return c; }

// ---------- siderne i bogen ----------
const SW = 1040, SH = 1451, BL = "rgba(44,24,11,.93)", BL2 = "rgba(92,62,36,.92)", VIN = "rgba(116,28,20,.92)";
const F = (px, st = "") => `${st} ${px}px "EB Garamond",Georgia,serif`.trim();
function linjer(c, t, br, forste = br, n1 = 0) { const ud = []; let l = ""; for (const o of t.split(/\s+/)) { const p = l ? l + " " + o : o; if (c.measureText(p).width > (ud.length < n1 ? forste : br) && l) { ud.push(l); l = o; } else l = p; } if (l) ud.push(l); return ud; }
const maaler = document.createElement("canvas").getContext("2d");
const pointenavn = b => b.st === "laest" ? "Min pointe" : b.st === "droppet" ? "Derfor lagde du den væk" : "Dit fokus";
function byg(b) { // → [{op:[…], tekst}] pr. side, venstre først
  if (kas(b)) return bygHaefte(b); const c = maaler, o = ord[b.type], ud = [], ill = harStik(b), L = (nr) => nr % 2 ? 104 : 96, BR = 840, TOP = 128, BUND = SH - 150, [t, under] = delt(b.t);
  // titelblad
  { const p = { op: [], tekst: [] }, x = L(0) + BR / 2; let px = ill ? 104 : 112, l; do { px -= 6; c.font = F(px, "600"); l = linjer(c, t, BR); } while (px > 64 && (l.length > 4 || l.some(s => c.measureText(s).width > BR)));
    c.font = F(48, "italic"); const u = under ? linjer(c, under, BR - 60).slice(0, 4) : []; let y = Math.max(ill ? 292 : 300, (ill ? 290 : 560) - (l.length * px * 1.04 + u.length * 56) / 2);
    c.font = F(50); const af = b.af ? linjer(c, b.af, BR).slice(0, 2) : []; af.forEach((s, i) => p.op.push([s, x, 190 + i * 58, F(50), BL2, "center"]));
    y = Math.max(y, (ill ? 296 : 330) + (af.length - 1) * 58); for (const s of l) { p.op.push([s, x, y, F(px, "600"), BL, "center"]); y += px * 1.04; } y += 14; for (const s of u) { p.op.push([s, x, y, F(48, "italic"), BL2, "center"]); y += 56; }
    const linje = [b.kat, b.aar].filter(Boolean).join(", "); c.font = F(42); const ll = linje ? linjer(c, linje, BR).slice(0, 2) : [];
    if (ill) { y -= u.length ? 0 : 8; for (const s of ll) { p.op.push([s, x, y, F(42), BL2, "center"]); y += 50; } const k = faaStik(b, 660, Math.min(560, 1072 - y)); y += Math.max(6, (1072 - y - k.height) * .42); p.op.push(["stik", k, x - k.width / 2, y]); }
    else { y += 34; p.op.push(["pynt", x, y]); y += 96; for (const s of ll) { p.op.push([s, x, y, F(42), BL2, "center"]); y += 52; } }
    const st = { laest: o.set, igang: "I gang", vil: "På din liste", droppet: "Droppet", bunke: "På vej til din liste", ny: "Nyt forslag" }[b.st]; if (b.s != null) { p.op.push([`${tal(b.s)} af 10`, x, 1190, F(84, "600"), VIN, "center"]); p.op.push([[st, b.laest].filter(Boolean).join(" "), x, 1258, F(42), BL2, "center"]); } else { p.op.push([st, x, 1190, F(60, "600"), VIN, "center"]); if (b.fs) p.op.push([`Forventet ${tal(b.fs)} af 10`, x, 1258, F(42), BL2, "center"]); }
    p.tekst.push(["h2", b.t], ["p", [b.af, linje, st, b.s != null ? `${tal(b.s)} af 10` : b.fs ? `forventet ${tal(b.fs)} af 10` : ""].filter(Boolean).join(". ")]); ud.push(p); }
  let p = { op: [], tekst: [] }, y = TOP; const ny = () => { ud.push(p); p = { op: [], tekst: [] }; y = TOP; }, x0 = () => L(ud.length);
  const afsnit = (tx, { px = 50, st = "", farve = BL, ind = 0, lh = 1.32, efter = 34, hojre = false } = {}) => { c.font = F(px, st); const br = BR - ind; for (const s of linjer(c, tx, br)) { if (y + px > BUND) ny(); p.op.push([s, hojre ? x0() + BR : x0() + ind, y + px * .8, F(px, st), farve, hojre ? "right" : "left"]); y += px * lh; } y += efter; };
  if (b.r) { // anfang
    const forst = b.r[0], rest = b.r.slice(1), px = 52, lh = 69; c.font = F(218, "400"); const dw = c.measureText(forst).width + 9; p.op.push([forst, x0() - 4, y + lh * 2 + 44, F(218), VIN, "left"]); c.font = F(px); linjer(c, rest, BR, BR - dw, 3).forEach((s, i) => { if (y + px > BUND) ny(); p.op.push([s, x0() + (i < 3 ? dw : 0), y + 42, F(px), BL, "left"]); y += lh; }); y = Math.max(y, TOP + lh * 3) + 40; p.tekst.push(["p", b.r]); }
  else if (!b.p && !b.n?.length) { afsnit("Jeg har ikke skrevet noget om den endnu.", { st: "italic", farve: BL2 }); p.tekst.push(["p", "Jeg har ikke skrevet noget om den endnu."]); }
  if (b.p) { if (y > BUND - 330) ny(); else y += 22; const h = pointenavn(b); (p.egne ??= []).push(b.p); afsnit(h, { px: 56, st: "600", farve: VIN, efter: 16 }); afsnit(b.p, { px: 52 }); p.tekst.push(["h3", h], ["p", b.p]); }
  if (b.n?.length) {
    if (b.r || b.p) ny();
    afsnit("Citater og tanker", { px: 62, st: "600", farve: VIN, efter: 26 }); p.tekst.push(["h3", "Citater og tanker"]);
    for (const n of b.n) {
      if (n.h) { if (y > BUND - 260) ny(); afsnit(n.h, { px: 50, st: "600", efter: 12 }); p.tekst.push(["h3", n.h]); }
      if (n.q) { if (y > BUND - 190 && y > TOP) ny(); (p.egne ??= []).push(n.q); afsnit(n.q, { px: 48, st: "italic", ind: 40, efter: n.af ? 6 : 32 }); if (n.af) afsnit(n.af, { px: 40, farve: BL2, hojre: true, efter: 34 }); p.tekst.push(["blockquote", n.q + (n.af ? " (" + n.af + ")" : "")]); }
      if (n.t) { if (y > BUND - 130 && y > TOP) ny(); (p.egne ??= []).push(n.t); afsnit(n.t, { px: 48, efter: 34 }); p.tekst.push(["p", n.t]); }
    } }
  ud.push(p); if (ud.length % 2) ud.push({ op: [], tekst: [] });
  const s = egne(b) ? ud.findIndex(p => p.egne) : -1; if (s > 0) { const l = `Mine noter står på side ${s + 1}`; ud[0].op.push([l, L(0) + BR / 2, 1322, F(38, "italic"), BL2, "center"]); ud[0].tekst.push(["p", l]); }
  return ud;
}
function bygHaefte(b) { // hæftet i kassetten: coveret forrest, så billede, resumé og score, så pointe og noter
  const c = maaler, o = ord[b.type], X = 96, BR = 848, M = SW / 2, ud = [{ op: [["plakat"]], tekst: [] }], [t, under] = delt(b.t); let p = { op: [], tekst: [] }, y = 118, BUND = 1180;
  const ny = () => { ud.push(p); p = { op: [], tekst: [] }; y = 128; BUND = SH - 150; }, midt = (s, f, fv) => p.op.push([s, M, y, f, fv, "center"]);
  const afsnit = (tx, { px = 48, st = "", farve = BL, ind = 0, efter = 32, hojre = false } = {}) => { c.font = F(px, st); for (const s of linjer(c, tx, BR - ind)) { if (y + px > BUND) ny(); p.op.push([s, hojre ? X + BR : X + ind, y + px * .8, F(px, st), farve, hojre ? "right" : "left"]); y += px * 1.32; } y += efter; };
  let px = 104, l; do { px -= 6; c.font = F(px, "600"); l = linjer(c, t, BR); } while (px > 60 && (l.length > 2 || l.some(s => c.measureText(s).width > BR))); y += px * .5; for (const s of l) { midt(s, F(px, "600"), BL); y += px * 1.02; } y -= px * .28;
  c.font = F(48, "italic"); if (under) for (const s of linjer(c, under, BR).slice(0, 2)) { midt(s, F(48, "italic"), BL2); y += 56; }
  const linje = [b.af, [b.kat, b.aar].filter(Boolean).join(", ")].filter(Boolean); c.font = F(42); for (const s of linje.flatMap(q => linjer(c, q, BR).slice(0, 2))) { midt(s, F(42), BL2); y += 52; }
  if (harStik(b)) { c.font = F(46); const plads = b.r ? linjer(c, b.r, BR).length * 46 * 1.32 : 60, k = faaStik(b, 848, Math.max(250, Math.min(500, BUND - y - plads - 50))); y += 2; p.op.push(["stik", k, M - k.width / 2, y]); y += k.height + 44; } else { y += 12; p.op.push(["pynt", M, y]); y += 56; }
  const st = { laest: o.set, igang: "I gang", vil: "På din liste", droppet: "Droppet", bunke: "På vej til din liste", ny: "Nyt forslag" }[b.st], bund = b.s != null ? [`${tal(b.s)} af 10`, [st, b.laest].filter(Boolean).join(" ")] : [st, b.fs ? `Forventet ${tal(b.fs)} af 10` : ""];
  p.op.push([bund[0], M, 1306, F(b.s != null ? 80 : 58, "600"), VIN, "center"]); if (bund[1]) p.op.push([bund[1], M, 1368, F(40), BL2, "center"]);
  p.tekst.push(["h2", b.t], ["p", [...linje, ...bund].filter(Boolean).join(". ")]);
  if (b.r) { p.tekst.push(["p", b.r]); let q = 50; do { q -= 2; c.font = F(q); } while (q > 40 && linjer(c, b.r, BR).length * q * 1.32 > BUND - y); afsnit(b.r, { px: q }); } else { p.tekst.push(["p", "Intet resumé endnu."]); afsnit(b.st === "bunke" || b.st === "ny" ? "Der er ingen beskrivelse endnu." : "Loggen har ikke noget resumé her endnu.", { st: "italic", farve: BL2 }); }
  if (b.p || b.n?.length) ny();
  if (b.p) { const h = pointenavn(b); afsnit(h, { px: 56, st: "600", farve: VIN, efter: 16 }); afsnit(b.p, { px: 50 }); p.tekst.push(["h3", h], ["p", b.p]); }
  if (b.n?.length) { if (y > BUND - 330) ny(); else if (b.p) y += 22; afsnit("Citater og tanker", { px: 60, st: "600", farve: VIN, efter: 24 }); p.tekst.push(["h3", "Citater og tanker"]);
    for (const n of b.n) { if (n.h) { if (y > BUND - 260) ny(); afsnit(n.h, { st: "600", efter: 12 }); p.tekst.push(["h3", n.h]); } if (n.q) { if (y > BUND - 190 && y > 128) ny(); afsnit(n.q, { st: "italic", ind: 40, efter: n.af ? 6 : 32 }); if (n.af) afsnit(n.af, { px: 40, farve: BL2, hojre: true, efter: 34 }); p.tekst.push(["blockquote", n.q + (n.af ? " (" + n.af + ")" : "")]); } if (n.t) { if (y > BUND - 130 && y > 128) ny(); afsnit(n.t); p.tekst.push(["p", n.t]); } } }
  if (p.op.length) ud.push(p); return ud;
}
function tegn(nr) { const c = document.createElement("canvas"); c.width = SW; c.height = SH; const g = c.getContext("2d"), p = sider[nr], k = kas(aaben); if (!p) return c; if (p.op[0]?.[0] === "plakat") return plakat(aaben, SW, SH); if (k) { g.fillStyle = "rgb(240,226,200)"; g.fillRect(0, 0, SW, SH); } for (const o of p.op) { if (o[0] === "stik") { tegnStik(g, o[1], Math.round(o[2]), Math.round(o[3])); continue; } if (o[0] === "pynt") { g.fillStyle = VIN; g.beginPath(); g.moveTo(o[1], o[2] - 17); g.lineTo(o[1] + 11, o[2]); g.lineTo(o[1], o[2] + 17); g.lineTo(o[1] - 11, o[2]); g.fill(); g.fillStyle = BL2; g.fillRect(o[1] - 190, o[2] - 1.5, 160, 3); g.fillRect(o[1] + 30, o[2] - 1.5, 160, 3); continue; } g.font = o[3]; g.fillStyle = o[4]; g.textAlign = o[5]; g.fillText(o[0], o[1], o[2]); }
  if (!k && nr > 0 && p.op.length) { const [t] = delt(aaben.t), x = (nr % 2 ? 104 : 96) + 420; let px = 38; do { g.font = F(px, "italic"); px -= 2; } while (px > 26 && g.measureText(t).width > 800); g.fillStyle = BL2; g.textAlign = "center"; g.fillText(t, x, 84); }
  if (p.op.length && nr > (k ? 1 : 0)) { g.font = F(38); g.fillStyle = BL2; g.textAlign = "center"; g.fillText(String(k ? nr : nr + 1), k ? SW / 2 : (nr % 2 ? 104 : 96) + 420, SH - 78); } return c; }
function kashoved() { const n = sider.length - 1, bred = Rum.wide(), hoejre = !bred && Rum.side === "R" && !Rum.lukket;
  $("sidetal").textContent = hoejre ? "Skiven" : opslag === 0 ? "Coveret" : n === 1 ? "Hæftet" : `Hæftet, side ${opslag} af ${n}`; $("forrige").style.visibility = hoejre || opslag > 0 ? "" : "hidden"; $("naeste").style.visibility = opslag < n || !bred && !hoejre ? "" : "hidden"; }
function sidehoved() { knapper(); if (kas(aaben)) return kashoved(); const antal = sider.length, sidste = !sider[antal - 1].op.length ? antal - 1 : antal, nr = opslag * 2 + (Rum.side === "L" ? 0 : 1);
  $("sidetal").textContent = Rum.wide() ? `Opslag ${opslag + 1} af ${antal / 2}` : `Side ${Math.min(nr + 1, sidste)} af ${sidste}`; $("forrige").style.visibility = (Rum.wide() ? opslag > 0 : nr > 0) ? "" : "hidden"; $("naeste").style.visibility = (Rum.wide() ? opslag + 1 < antal / 2 : nr + 1 < sidste) ? "" : "hidden";
}
function knapper() {
  $("mere").textContent = aaben.st === "ny" ? "Sæt på min liste" : "Mere som denne";
  $("ret").hidden = gaest || !bib.some(b => b.id === aaben.id) || bunke.some(b => b.maal === "set" && samme(b, aaben)); $("fjern").hidden = !(aaben.st === "bunke" || aaben.venter); $("harset").hidden = !["ny", "vil", "bunke", "igang"].includes(aaben.st); $("harset").textContent = SETORD(aaben.type); $("pultscore").replaceChildren(); $("pultknapper").hidden = false; maal(sted);
  $("tekst").replaceChildren(...sider.flatMap(p => p.tekst.map(([t, s]) => el(t, {}, s)))); }
let vender = false;
function visOpslag(lukket = false) { if (kas(aaben)) Rum.kasse({ front: plakat(aaben, 780, 1022), left: tegn(opslag), disc: skive(aaben) }, { lukket, papir: opslag > 0 }); else Rum.pages(tegn(opslag * 2), tegn(opslag * 2 + 1)); }
async function lukOp() { if (!Rum.lukket || vender) return; vender = true; const b = aaben; try { await vent(Rum.calm ? 0 : 380); if (aaben === b) await Rum.aabn(); } finally { vender = false; if (sted === "pult") sidehoved(); } }
let paaNote = false; // ligger bogen åben på en af hans noter?
function aabn(b, { stille, note, lukket = sted === "pult" } = {}) { aaben = b; sider = byg(b); opslag = 0; paaNote = false; lukket = lukket && kas(b); let side = lukket ? "R" : "L";
  if (note) { const l = sider.map((p, i) => p.egne?.some(t => t === b.p || vaegt({ t }) || b.n?.some(n => n.q === t)) ? i : -1).filter(i => i > 0), i = l[Math.floor(Math.random() * l.length)]; if (i) { opslag = i >> 1; side = i % 2 ? "R" : "L"; paaNote = true; } } else gem.set("sidst", b.id);
  Rum.look(side); visOpslag(lukket); sidehoved(); tael(); if (!stille) sig(`${b.t} ligger på pulten`); if (lukket && sted === "pult") lukOp();
  if (utegnet(b)) klargoer(b).then(() => { if (aaben === b && !vender) { const n = opslag; sider = byg(b); opslag = Math.min(n, sider.length - 1); visOpslag(Rum.lukket); sidehoved(); if (Rum.lukket && sted === "pult") lukOp(); } }); }
async function bladKas(d) { // på en smal skærm kommer skiven efter hæftet
  if (Rum.lukket) return lukOp(); const n = opslag + d, sidste = sider.length - 1; vender = true;
  try { if (!Rum.wide() && Rum.side === "R") { if (d < 0) await Rum.look("L"); } else if (n > sidste) { if (!Rum.wide()) await Rum.look("R"); } else if (n >= 0) { opslag = n; await Rum.vend(d, tegn(n), n > 0); } } finally { vender = false; sidehoved(); }
}
async function blad(d) {
  if (vender || sted !== "pult") return; if (kas(aaben)) return bladKas(d); const antal = sider.length, bred = Rum.wide(), sidste = !sider[antal - 1].op.length ? antal - 1 : antal; vender = true;
  try { if (!bred && d > 0 && Rum.side === "L" && opslag * 2 + 1 < sidste) await Rum.look("R"); else if (!bred && d < 0 && Rum.side === "R") await Rum.look("L"); else { const n = opslag + d; if (n >= 0 && n < antal / 2) { opslag = n; await Rum.turn(d, tegn(n * 2), tegn(n * 2 + 1)); } } } finally { vender = false; sidehoved(); }
}
$("forrige").onclick = () => blad(-1); $("naeste").onclick = () => blad(1);
addEventListener("keydown", e => { if (sted !== "pult" || $("seddel").open) return; if (e.key === "ArrowRight") blad(1); if (e.key === "ArrowLeft") blad(-1); if (e.key === "Escape") til(fraSted); });
addEventListener("keydown", e => { if (e.key === "Escape" && (iBio(sted) || sted === "reol" || sted === "stol") && !$("seddel").open) veje().at(-1)(); });
function standard() { // når man kommer ind, ligger en af hans egne noter på pulten, og ikke den samme som sidst
  const l = bib.filter(b => egne(b) && (b.st === "igang" || b.s >= 8) && b.n?.some(vaegt)), u = l.filter(b => b.id !== gem.get("note")), b = u[Math.floor(Math.random() * u.length)] || l[0]; if (b) gem.set("note", b.id); return b || find(gem.get("sidst")) || bib[0]; }
const vaegt = n => (n.t ?? "").length >= 90; // "Burde genlæses." er ikke en note, man vil mødes af

// ---------- min liste ----------
// Titlen gemmes først i sidens egen database. Derefter startes opgaven, der skriver den ind i repoet.
const OPGAVE = "", SERVER = "Claude Code Remote";
let mcp = null, mcpKlar = false, sender = false, ur = 0, fejl = "", nyligt = ""; const fjernet = new Set();
const nyId = f => `bunke-${f.type}-${norm(f.t).replace(/ /g, "-").slice(0, 60)}`;
const iBunken = f => bunke.some(b => b.id === nyId(f));
const husk = () => { gem.set("bunke", JSON.stringify(bunke)); gem.set("retter", JSON.stringify(retter)); tael(); };
const venter = () => bunke.concat(retter);
const pakke = (f, o) => ({ id: nyId(f), type: f.type, t: f.t, dk: f.dk || "", af: f.af || "", aar: String(f.aar || ""), om: f.om || "", r: f.r || "", kat: f.kat || "", fs: f.fs ?? null, fra: f.fra || "", st: "bunke", maal: "", s: null, sendt: 0, tid: Date.now(), ...o });
async function gemTitel(p) {
  fjernet.delete(p.id); bunke = [p, ...bunke.filter(b => b.id !== p.id)]; husk(); if (db) await db.doc("bunke/" + p.id).set(p); else usendt.push(p);
  fejl = ""; clearTimeout(ur); ur = 0; if (runde) { visStatus(); return p; } // en hurtigrunde sendes samlet, når den er slut
  if (gem.get("maasende")) { ur = setTimeout(send, 7000); visStatus(); } else send(); return p; // flere titler i træk sendes samlet
}
const laeg = f => gemTitel(pakke(f)), meldSet = (f, score) => gemTitel(pakke(f, { maal: "set", s: score }));
async function fjern(b) { fjernet.add(b.id); bunke = bunke.filter(x => x.id !== b.id); husk(); if (db) await db.doc("bunke/" + b.id).delete(); visStatus(); }
const maerk = (l, sendt) => { const id = new Set(l.map(b => b.id)); bunke = bunke.map(b => id.has(b.id) ? { ...b, sendt } : b); retter = retter.map(b => id.has(b.id) ? { ...b, sendt } : b); husk(); return db ? Promise.all(l.map(b => db.doc("bunke/" + b.id).update({ sendt }).catch(e => console.warn(e)))) : null; };
async function send() {
  clearTimeout(ur); ur = 0; if (sender) return; const l = venter().filter(b => !b.sendt || Date.now() - b.sendt > 18e5); if (!l.length) return visStatus();
  if (!mcp && !mcpKlar) { ur = setTimeout(send, 2500); return visStatus(); }
  if (!mcp || !db) { fejl = "server_not_connected"; return visStatus(); }
  sender = true; fejl = ""; visStatus();
  try { await maerk(l, Date.now()); await mcp.callTool(SERVER, "fire_trigger", { trigger_id: OPGAVE, text: `Biblioteket har lagt ${l.length} ${l.length === 1 ? "ny titel eller rettelse" : "nye titler eller rettelser"} i bunken.` }); gem.set("maasende", "1"); }
  catch (e) { console.warn(e); fejl = e?.code || "ukendt"; await maerk(l, 0); }
  sender = false; visStatus();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) return; if (runde) { gemIkke(true); if (venter().some(b => !b.sendt)) send(); } else if (ur) send(); });
function visStatus() {
  const v = venter(), n = v.length, u = v.filter(b => !b.sendt).length, gl = v.some(b => b.sendt && Date.now() - b.sendt > 18e5), en = bunke.length ? ["titel", "titler"] : ["rettelse", "rettelser"], ti = k => k === 1 ? "1 " + en[0] : `${k} ${en[1]}`; let t = "", k = "", gor = null; const skaev = retter.find(r => r.sendt && strid(r).length), post = skaev && bib.find(b => b.id === skaev.post);
  if (sender || ur) t = "Sender til din log";
  else if (u && ["approval_required", "not_granted", "consent_required", "not_in_manifest"].includes(fejl)) { t = `${ti(u)} er gemt, men siden har ikke fået lov til at sende.`; k = "Prøv igen"; }
  else if (u && ["server_not_connected", "server_not_found", "blocked_by_policy", "needs_reauth", "capability_disabled"].includes(fejl)) { t = `${ti(u)} er gemt, men kan ikke sendes herfra. ${u === 1 ? "Den" : "De"} kommer i din log søndag aften.`; k = "Prøv igen"; }
  else if (u && fejl) { t = `${ti(u)} er gemt, men kom måske ikke afsted.`; k = "Send igen"; }
  else if (u) { t = `${ti(u)} venter på at blive sendt til din log.`; k = "Send nu"; }
  else if (skaev) { const navn = kort(skaev.t)[0]; if (post) { t = `Din log er ændret et andet sted, siden du rettede ${navn}.`; k = "Se rettelsen"; gor = () => { aabn(post); til("pult"); retSeddel(post); }; } else { t = `${navn} står ikke længere i din log, så rettelsen kan ikke skrives ind.`; k = "Fjern rettelsen"; gor = () => fortrydRet({ id: skaev.post }); } }
  else if (gl) { t = `${ti(n)} er stadig ikke nået frem til din log.`; k = "Send igen"; }
  else if (n) t = `${ti(n)} er på vej til din log. Det tager et par minutter.`;
  else if (nyligt) t = `${nyligt} står nu i din log.`;
  document.querySelectorAll(".sendestatus").forEach(p => { p.hidden = !t; p.replaceChildren(t, ...(k ? [" ", el("button", { type: "button", on: { click: () => (gor || send)() } }, k)] : [])); }); maal(sted);
}
$("fjern").onclick = async () => { const b = aaben; try { await fjern(b); aaben = bib.find(x => samme(x, b)) || { ...b, st: "ny", maal: "", s: null, venter: false }; sider = byg(aaben); Rum.pages(tegn(opslag * 2), tegn(opslag * 2 + 1)); sidehoved(); sig(`${b.t} er fjernet igen`); } catch { sig("Blev ikke fjernet. Prøv igen"); } };
const bunkeknap = f => { const paa = "Sat på din liste", k = el("button", {}, iBunken(f) ? paa : "Sæt på min liste"); k.disabled = iBunken(f); k.onclick = async () => { k.disabled = true; k.textContent = paa; try { await laeg(f); sig(`${f.t} er sat på din liste`); } catch (e) { console.warn(e); bunke = bunke.filter(b => b.id !== nyId(f)); husk(); k.disabled = false; k.textContent = "Blev ikke gemt. Prøv igen"; } }; return k; };
const SETORD = t => t === "bog" ? "Har læst" : "Har set";
function scorevalg(f, { luk, efter }) { // spørger kun om en score og gemmer så titlen som set
  const boks = el("div", { className: "score", role: "group", "aria-label": `Din score til ${f.t}` }), knap = (t, g, mere = {}) => el("button", { type: "button", ...mere, on: { click: g } }, t);
  const spoerg = (besked = "") => { boks.replaceChildren(el("p", {}, besked || "Hvilken score giver du?"), el("div", { className: "tal" }, ...Array.from({ length: 10 }, (_, i) => knap(String(i + 1), () => gemmer(i + 1), { "aria-label": `${i + 1} af 10` }))), el("div", { className: "to" }, knap("Uden score", () => gemmer(null)), knap("Fortryd", luk))); };
  const gemmer = async n => { boks.replaceChildren(el("p", {}, "Gemmer")); try { const p = await meldSet(f, n), ord1 = f.type === "bog" ? "Læst" : "Set"; sig(`${f.t} er noteret som ${ord1.toLowerCase()}`); if (efter) return efter(p); boks.replaceChildren(el("p", {}, `${ord1}${n ? `, ${n} af 10` : ""}`), el("div", { className: "to" }, knap("Fortryd", async () => { try { await fjern(p); luk(); } catch { sig("Blev ikke fortrudt. Prøv igen"); } }))); } catch (e) { console.warn(e); bunke = bunke.filter(b => b.id !== nyId(f)); husk(); spoerg("Det blev ikke gemt. Prøv igen:"); } maal(sted); };
  spoerg(); return boks;
}
const harSet = f => { const k = el("button", { type: "button" }, SETORD(f.type)); k.onclick = () => { const rk = k.parentElement, v = scorevalg(f, { luk: () => { v.remove(); rk.hidden = false; maal(sted); } }); rk.hidden = true; rk.after(v); maal(sted); v.querySelector(".tal button").focus({ preventScroll: true }); v.scrollIntoView({ block: "nearest" }); }; return k; };
$("harset").onclick = () => { $("pultknapper").hidden = true; $("pultscore").replaceChildren(scorevalg(aaben, { luk: () => sidehoved(), efter: p => { aaben = find(p.id) || { ...p, st: "laest", venter: true }; sider = byg(aaben); opslag = 0; Rum.look("L"); Rum.pages(tegn(0), tegn(1)); sidehoved(); } })); maal(sted); };
function modtag(alt) { // titler og rettelser, der er forsvundet fra bunken, er skrevet ind i repoet
  const ny = alt.filter(b => b.maal !== "ret"), nyRet = alt.filter(b => b.maal === "ret" && b.post && b.ret), rid = new Set(nyRet.map(r => r.id)), faerdig = retter.filter(r => r.sendt && !rid.has(r.id) && !fjernet.has(r.id));
  for (const r of faerdig) if (setNu.has(r.id)) bib = bib.map(b => b.id === r.post ? ret(b, r.ret) : b); // ellers er den allerede med i de data, siden hentede
  retter = nyRet; for (const r of nyRet) setNu.add(r.id);
  if (faerdig.length) { nyligt = faerdig.length === 1 ? `Rettelsen til ${kort(faerdig[0].t)[0]}` : `${faerdig.length} rettelser`; sig(`${nyligt} står nu i din log`); }
  const her = new Set(ny.map(b => b.id)), vaek = bunke.filter(b => b.sendt && !her.has(b.id) && !fjernet.has(b.id));
  for (const b of vaek) {
    if (b.maal === "set") { bib = bib.filter(x => x.st === "laest" || !samme(x, b)); if (!kendt(b)) bib.push({ ...b, id: b.id.replace(/^bunke-/, ""), st: "laest", maal: "" }); }
    else if (!kendt(b)) bib.push({ ...b, id: b.id.replace(/^bunke-/, ""), st: "vil" });
  }
  if (vaek.length) { nyligt = vaek.length === 1 ? kort(vaek[0].t)[0] : `${vaek.length} titler`; if (aaben && vaek.some(b => b.id === aaben.id)) { aaben = find(aaben.id.replace(/^bunke-/, "")) || { ...aaben, st: aaben.venter ? "laest" : "vil", venter: false }; sider = byg(aaben); if (!vender) Rum.pages(tegn(opslag * 2), tegn(opslag * 2 + 1)); } sig(`${nyligt} står nu i din log`); }
  bunke = ny; husk(); visStatus(); if (aaben && (faerdig.length || retFor(aaben)) && !vender && !note.open) nySide(aaben); if (paaHylder()) tegnHylder(); if (sted === "pult" && aaben) sidehoved();
}

// ---------- rettelser ----------
// En rettelse til en titel, der allerede står i loggen, ligger i samme bunke som nye titler (maal "ret").
// "fra" er alle de værdier, feltet har haft, siden loggen sidst blev læst. Så kan scriptet finde det rigtige sted, også hvis der bliver rettet to gange i træk.
const enkel = s => { for (;;) { const n = s.replace(/[*_]{1,2}([^*_]+)[*_]{1,2}/g, "$1"); if (n === s) return s; s = n; } };
const pudset = (v, n = 4000) => enkel(String(v ?? "").replace(/<\/?[a-z!][^>]*>/gi, "").replace(/\s+/g, " ").replace(/\*\*/g, "").trim()).replace(/^(?:[#>]+\s*|-{3,}\s*)+/, "").slice(0, n).trim();
const pudsnote = n => { const u = v => pudset(v).replace(/^[—–-]+\s*/, ""), a = u(n.af || "").slice(0, 200).trim(); return n.q != null ? { q: u(n.q), ...(a ? { af: a } : {}) } : n.h != null ? { h: pudset(n.h) } : { t: pudset(n.t) }; };
const noteord = n => n.q ?? n.h ?? n.t ?? "", vaerdi = n => (n.q != null ? "q" : n.h != null ? "h" : "t") + "|" + noteord(n) + "|" + (n.af || "");
const bar = n => { const { spor, ny, ...r } = n; return r; };
function ret(b, R, spor = false) {
  const u = { ...b }; for (const k of ["af", "aar", "r", "p"]) if (R[k]) { if (R[k].til) u[k] = R[k].til; else delete u[k]; }
  if (typeof R.s?.til === "number") u.s = R.s.til;
  let n = [...(b.n || [])];
  for (const o of R.n || []) { const fra = o.fra.map(vaerdi), i = n.findIndex(x => fra.includes(vaerdi(x))), til = o.til && { ...o.til, spor: [...o.fra, o.til], ny: !!o.ny }; if (i >= 0) n.splice(i, 1, ...(til ? [til] : [])); else if (til && !n.some(x => vaerdi(x) === vaerdi(til))) n.push(til); }
  if (!spor) n = n.map(bar); if (n.length) u.n = n; else delete u.n; return u;
}
const retId = b => "ret-" + b.id, retFor = b => retter.find(r => r.post === b.id);
const medRet = b => { const r = retFor(b); return r ? ret(b, r.ret) : b; };
// er loggen ændret et andet sted, siden rettelsen blev skrevet, skal Daniel afgøre, hvad der gælder
const strid = r => { const b = bib.find(x => x.id === r.post); if (!b) return bib.length ? ["titel"] : []; const l = ["af", "aar", "r", "p"].filter(k => r.ret[k] && (b[k] || "") !== r.ret[k].til && !r.ret[k].fra.includes(b[k] || "")), n = (b.n || []).map(vaerdi);
  return (r.ret.n || []).some(o => o.til && !o.ny && !n.includes(vaerdi(o.til)) && !o.fra.some(f => n.includes(vaerdi(f)))) ? [...l, "n"] : l; };
const setNu = new Set(); // rettelser, der har ligget i bunken, mens siden har været åben
let kladder = {}; try { kladder = JSON.parse(gem.get("kladder") || "{}"); } catch {} // det, der er skrevet på sedlen, men ikke gemt
const glemKladde = id => { delete kladder[id]; gem.set("kladder", JSON.stringify(kladder)); };
async function gemRet(b, R) {
  const d = { id: retId(b), maal: "ret", post: b.id, type: b.type, t: b.t, ret: R, sendt: 0, tid: Date.now() }; fjernet.delete(d.id); setNu.add(d.id); retter = [d, ...retter.filter(r => r.id !== d.id)]; husk();
  if (db) await db.doc("bunke/" + d.id).set(d); else usendt.push(d);
  fejl = ""; clearTimeout(ur); ur = 0; if (gem.get("maasende")) { ur = setTimeout(send, 7000); visStatus(); } else send();
}
async function fortrydRet(b) { const id = retId(b); fjernet.add(id); retter = retter.filter(r => r.id !== id); husk(); if (db) await db.doc("bunke/" + id).delete(); visStatus(); }
function nySide(b) { aaben = find(b.id) || b; sider = byg(aaben); opslag = Math.min(opslag, (kas(aaben) ? sider.length : sider.length / 2) - 1); visOpslag(); sidehoved(); }
const kanScore = b => ["laest", "droppet"].includes(b.st);
function retSeddel(b0) {
  const log = bib.find(x => x.id === b0.id); if (!log) return; const gl = retFor(log)?.ret || {}, nu = ret(log, gl, true), krop = $("s-krop");
  const U = { s: nu.s ?? null, p: nu.p || "", r: nu.r || "", af: nu.af || "", aar: nu.aar || "", n: (nu.n || []).map(n => ({ kilde: n, ...bar(n), af: n.af || "" })) }, KORT = { af: 200, aar: 120, r: 2000, p: 2000 };
  const uenig = retFor(log) ? strid(retFor(log)) : [], kladde = kladder[log.id];
  if (kladde) { Object.assign(U, kladde.f); for (const { v, x } of kladde.n) { const m = v && U.n.find(y => y.kilde && vaerdi(y.kilde) === v); if (m) Object.assign(m, x); else if (!x.slet) U.n.push({ ...x }); } }
  const gemKladde = () => { const f = {}, n = []; for (const k of ["af", "aar", "r", "p"]) if (U[k] !== (nu[k] || "")) f[k] = U[k]; if (U.s !== (nu.s ?? null)) f.s = U.s;
    for (const { kilde, ...x } of U.n) if (kilde ? x.slet || vaerdi(x) !== vaerdi(kilde) : noteord(x).trim()) n.push({ v: kilde ? vaerdi(kilde) : null, x }); if (n.length || Object.keys(f).length) { kladder[log.id] = { f, n }; gem.set("kladder", JSON.stringify(kladder)); } else if (kladder[log.id]) glemKladde(log.id); };
  const aendringer = () => { // null, når intet er anderledes end det, der allerede er gemt eller på vej
    const R = {}; let nyt = uenig.length > 0;
    for (const k of ["af", "aar", "r", "p"]) { const v = pudset(U[k], KORT[k]), foer = nu[k] || ""; if (v !== foer || uenig.includes(k)) { R[k] = { fra: [...new Set([...(gl[k]?.fra || []), log[k] || "", foer])], til: v }; nyt = true; } else if (gl[k]) R[k] = gl[k]; }
    if (U.s != null && U.s !== (nu.s ?? null)) { R.s = { til: U.s }; nyt = true; } else if (gl.s) R.s = gl.s;
    const n = (gl.n || []).filter(o => !o.til);
    for (const x of U.n) {
      const k = x.kilde, til = pudsnote(x), tom = x.slet || !noteord(til), alene = k?.spor && uenig.includes("n") && !(log.n || []).some(y => k.spor.some(z => vaerdi(z) === vaerdi(y)));
      if (!k || alene) { if (!tom) { n.push({ fra: [], til, ny: true }); nyt = true; } continue; }
      if (tom || vaerdi(til) !== vaerdi(k)) { n.push({ fra: k.spor || [bar(k)], til: tom ? null : til, ny: !!k.ny }); nyt = true; } else if (k.spor) n.push({ fra: k.spor.slice(0, -1), til: k.spor.at(-1), ny: !!k.ny });
    }
    if (n.length) R.n = n; return nyt ? R : null;
  };
  const gemknap = el("button", { type: "submit", className: "knap" }, "Gem"), status = el("p", { className: "om", role: "status" });
  const tjek = () => { gemknap.disabled = !aendringer(); gemKladde(); };
  const voks = f => { f.style.height = "auto"; f.style.height = f.scrollHeight + "px"; };
  const felt = (vaerdi0, saet, mere = {}) => { const f = el("textarea", { rows: 1, value: vaerdi0, spellcheck: true, lang: "da", ...mere, on: { input: () => { saet(f.value); voks(f); tjek(); } } }); return f; };
  const linje = (navn, k) => el("label", { className: "linjefelt" }, el("span", {}, navn), el("input", { type: "text", value: U[k], autocomplete: "off", on: { input: e => { U[k] = e.target.value; tjek(); } } }));
  const noteliste = el("div", { className: "noter" });
  const tegnNoter = fokus => {
    noteliste.replaceChildren(...U.n.map((x, i) => { if (x.slet) return el("p", { className: "slettet" }, x.q != null ? "Citatet bliver slettet. " : "Noten bliver slettet. ", el("button", { type: "button", on: { click: () => { x.slet = false; tegnNoter(i); } } }, "Fortryd"));
      const q = x.q != null, navn = q ? "Citat" : x.h != null ? "Overskrift" : "Tanke";
      return el("div", { className: "note" + (q ? " citat" : x.h != null ? " overskrift" : "") }, felt(noteord(x), v => { x[q ? "q" : x.h != null ? "h" : "t"] = v; }, { "aria-label": navn, placeholder: q ? "Skriv citatet" : "Skriv din tanke" }), el("button", { type: "button", className: "ikon", "aria-label": `Slet ${navn.toLowerCase()}`, on: { click: () => { if (x.kilde) x.slet = true; else U.n.splice(i, 1); tegnNoter(); } } }, kryds()),
        q && el("input", { type: "text", value: x.af, placeholder: "Hvem siger det?", "aria-label": "Hvem siger det?", autocomplete: "off", on: { input: e => { x.af = e.target.value; tjek(); } } })); }));
    noteliste.querySelectorAll("textarea").forEach(voks); tjek(); if (fokus != null) noteliste.children[fokus]?.querySelector("textarea")?.focus();
  };
  const kryds = () => { const s = el("span", { "aria-hidden": "true" }); s.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'; return s; };
  const ny = (navn, x) => el("button", { type: "button", on: { click: () => { U.n.push(x()); tegnNoter(U.n.length - 1); } } }, navn);
  const scorer = el("div", { className: "tal", role: "group", "aria-label": "Din score" }), tegnScore = () => scorer.replaceChildren(...Array.from({ length: 10 }, (_, i) => el("button", { type: "button", "aria-pressed": String(U.s === i + 1), "aria-label": `${i + 1} af 10`, on: { click: () => { U.s = i + 1; tegnScore(); tjek(); scorer.children[i].focus({ preventScroll: true }); } } }, String(i + 1)))); tegnScore();
  const h = (t, ...k) => [el("h3", {}, t), ...k];
  const pointe = felt(U.p, v => { U.p = v; }, { "aria-label": pointenavn(log), placeholder: "Det vigtigste, du tog med dig" }), resume = felt(U.r, v => { U.r = v; }, { "aria-label": "Resumé", placeholder: "Hvad handler den om?" });
  const form = el("form", { className: "retform", on: { keydown: e => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); e.target.blur(); } }, submit: async e => { e.preventDefault(); const R = aendringer(); if (!R) return; gemknap.disabled = true; status.textContent = "Gemmer"; const foer = retter;
    try { await gemRet(log, R); glemKladde(log.id); note.close(); nySide(log); sig(`${log.t} er rettet`); } catch (x) { console.warn(x); retter = foer; husk(); gemknap.disabled = false; status.textContent = "Det blev ikke gemt. Prøv igen."; } } } },
    uenig.length > 0 && el("p", { className: "om" }, "Loggen er ændret et andet sted, siden du rettede her. Gemmer du, gælder det, der står på sedlen."), kladde && el("p", { className: "om" }, "Det, du var i gang med at skrive, står her endnu."),
    ...(kanScore(log) ? h("Din score", scorer) : []), ...h(pointenavn(log), pointe), ...h("Citater og tanker", noteliste, el("div", { className: "to" }, ny("Tilføj en tanke", () => ({ t: "", af: "" })), ny("Tilføj et citat", () => ({ q: "", af: "" })))), ...h("Resumé", resume),
    ...h("Oplysninger", linje(ord[log.type].af[0].toUpperCase() + ord[log.type].af.slice(1), "af"), linje("Udgivet", "aar")),
    el("div", { className: "gemlinje" }, status, retFor(log) && el("button", { type: "button", className: "stille", on: { click: async () => { try { await fortrydRet(log); glemKladde(log.id); note.close(); nySide(log); sig("Rettelsen er fortrudt"); } catch (x) { console.warn(x); status.textContent = "Blev ikke fortrudt. Prøv igen."; } } } }, "Fortryd rettelsen"), gemknap));
  aktuel = ""; stop?.abort(); $("s-titel").textContent = `Ret ${kort(log.t)[0]}`; krop.replaceChildren(form); if (!note.open) note.showModal(); [pointe, resume].forEach(voks); tegnNoter(); $("s-luk").focus({ preventScroll: true }); krop.scrollTop = 0;
}
$("ret").onclick = () => retSeddel(aaben);

// ---------- forslag ----------
// Hele smagen, ikke kun toppen: alt med score, samlet efter score med det bedste først. Listen er samtidig det, der ikke må foreslås igen.
const snavn = b => b.t + (b.type === "bog" && b.af ? ` (${b.af})` : "");
function smag(t) {
  const l = alle().filter(b => b.type === t && b.s != null).sort((a, b) => b.s - a.s), g = new Map(); if (!l.length) return "ingen endnu"; for (const b of l) g.has(b.s) ? g.get(b.s).push(snavn(b)) : g.set(b.s, [snavn(b)]);
  const snit = l.reduce((a, b) => a + b.s, 0) / l.length, lav = Math.floor(snit - 1.5), d = alle().filter(b => b.type === t && b.st === "droppet" && b.s == null).map(snavn);
  return `\n${[...g].map(([s, n]) => `${tal(s)}: ${n.join("; ")}`).join("\n")}${d.length ? `\nDroppet undervejs: ${d.join("; ")}` : ""}\n(Snittet er ${tal(snit.toFixed(1))}, så ${lav} og derunder er lavt for netop denne person.)`;
}
const udenScore = t => alle().filter(b => (!t || b.type === t) && b.s == null && b.st !== "droppet").map(b => b.t).join("; ");
const VAEGTNING = "De højeste scorer er rettesnoren: find det, de har til fælles i stemning, fortællemåde og tema. De laveste er kun et hint om, hvad der plejer at skuffe, så udeluk ikke en hel genre på grund af dem.";
const rens = (l, type) => (Array.isArray(l) ? l : []).filter(x => x && typeof x.titel === "string" && x.titel.trim()).map(x => ({ type: ord[x.type] ? x.type : type, hvor: String(x.hvor || "").trim().slice(0, 120), om: String(x.om || "").slice(0, 400), t: String(x.titel).trim().slice(0, 160), af: String(x.ophav || "").slice(0, 120), aar: String(x.aar || "").slice(0, 12), dk: norm(x.dansk_titel) !== norm(x.titel) ? String(x.dansk_titel || "").slice(0, 120) : "", fs: x.forventet > 0 && x.forventet <= 10 ? Math.round(x.forventet * 2) / 2 : null, r: [x.om, x.hvorfor].filter(Boolean).map(String).join(" ").slice(0, 600), kat: String(x.genre || "").slice(0, 40), url: /^https:\/\//.test(x.kilde || "") ? x.kilde : "", st: "ny" })).filter(f => !alle().some(b => samme(b, f)));
function naerListe(b, n = 2) { const g = gruppe(b), k = norm(b.kat); return alle().filter(x => x.type === b.type && x.id !== b.id && (x.st === "vil" || x.st === "bunke")).map(x => [x, (b.af && x.af && norm(x.af) === norm(b.af) ? 6 : 0) + (norm(x.kat) === k ? 1.5 : 0) + (gruppe(x) === g ? 2 : 0) + (x.fs || 7) * .25]).filter(x => x[1] > 3.4).sort((a, c) => c[1] - a[1]).slice(0, n).map(x => x[0]); }
const FELTER = t => `"titel" er den titel, den er mest kendt under, og "dansk_titel" den danske, hvis den findes. "aar" er udgivelsesåret med 4 cifre. "genre" er ${t === "bog" ? "præcis en af: Fiktion, Fantasy, Psykologi/adfærd, Finance, Data/teknik, Andet" : "1-2 ord på dansk"}. "forventet" er et ærligt bud på læserens score fra 0 til 10 ud fra scorerne ovenfor.`;
const fejltekst = e => ({ not_granted: "Du sagde nej til, at siden må spørge Claude. Luk og åbn siden for at vælge om.", rate_limited: "Claude har travlt lige nu. Prøv igen om lidt." }[e?.code] || "Forslagene kom ikke igennem. Prøv igen.");
const note = $("seddel"); $("s-luk").onclick = () => note.close(); let stop = null; note.addEventListener("close", () => { stop?.abort(); stop = null; });
note.addEventListener("click", e => { if (e.target === note) note.close(); });
function post(f, knapper) { return el("li", {}, el("h4", {}, f.t), el("p", { className: "om" }, [f.af, f.aar, f.dk && `på dansk: ${f.dk}`].filter(Boolean).join(", ")), f.r && el("p", {}, f.r), f.hvor && el("p", { className: "om" }, f.hvor), el("div", { className: "to" }, ...knapper)); }
const slaaOp = f => el("button", { on: { click: async () => { note.close(); const b = find(f.id) || find(nyId(f)) || { ...f, id: nyId(f) }; if (sted === "pult") { aaben = b; sider = byg(b); opslag = 0; gem.set("sidst", b.id); vender = true; await Rum.turn(1, tegn(0), tegn(1)); vender = false; sidehoved(); tael(); } else { aabn(b); til("pult"); } } } }, "Slå op");
let aktuel = "", givet = false;
async function mereSom(b) {
  $("s-titel").textContent = `Mere som ${kort(b.t)[0]}`; const krop = $("s-krop"), egne = el("div"), nye = el("div"), o = ord[b.type]; krop.scrollTop = 0;
  const visEgne = l => egne.replaceChildren(...(l.length ? [el("h3", {}, "Ligger allerede på din liste"), el("ul", {}, ...l.map(x => post(x, [slaaOp(x), harSet(x)])))] : []));
  const paaListen = alle().filter(x => x.type === b.type && x.id !== b.id && (x.st === "vil" || x.st === "bunke"));
  const hentEgne = async () => { // den egentlige lighed vurderes af Claude, ellers bruges forfatter og genre
    if (!sample || !paaListen.length) return visEgne(naerListe(b));
    try { const sv = await sample.json(`En læser holder af denne ${o.en}: ${b.t}${b.af ? " af " + b.af : ""}. ${b.r || ""}\n\nVælg de 1-2 fra listen herunder, der minder mest om den i stemning, tema eller fortællemåde. Vælg ingen, hvis intet reelt ligner. Listen (id | titel | ophav | genre | om):\n${paaListen.map(x => [x.id, x.t, x.af || "", x.kat || "", (x.r || "").slice(0, 140)].join(" | ")).join("\n")}\n\n"hvorfor" er 1 kort sætning på dansk om, hvad de har til fælles, uden spoilere. Svar kun med JSON: {"valg":[{"id":"","hvorfor":""}]}`, { modelTier: "default" });
      const l = (Array.isArray(sv?.valg) ? sv.valg : []).map(v => { const x = paaListen.find(y => y.id === v?.id); return x && { ...x, r: String(v.hvorfor || x.r || "").slice(0, 300) }; }).filter(Boolean).slice(0, 2); givet = true; if (aktuel === b.id) visEgne(l);
    } catch (e) { console.warn(e); if (aktuel === b.id) visEgne(naerListe(b)); } };
  aktuel = b.id;
  krop.replaceChildren(el("p", { className: "sendestatus" }), egne, nye); visStatus(); if (!note.open) note.showModal();
  const hent = async () => {
    if (!sample) { nye.replaceChildren(el("h3", {}, "Nyt til dig"), el("p", { className: "om" }, sampleKlar ? "Nye forslag kræver, at siden er åbnet i Claude." : "Forbinder stadig. Prøv igen om et øjeblik."), sampleKlar ? "" : el("div", { className: "to" }, el("button", { on: { click: hent } }, "Prøv igen"))); return; }
    nye.replaceChildren(el("h3", {}, "Nyt til dig"), el("p", { className: "venter", role: "status" }, `Leder efter ${ord[b.type].fler}, du ikke har på hylden`)); stop?.abort(); const s = stop = new AbortController();
    const spm = `Du er en belæst dansk bibliotekar. Find 3 ${o.fler}, som en læser vil holde af, fordi vedkommende er glad for denne ${o.en}:\n\n${b.t}${b.af ? " af " + b.af : ""}${b.aar ? " (" + b.aar + ")" : ""}. Genre: ${b.kat || "ukendt"}.${b.s != null ? ` Læserens score: ${tal(b.s)} af 10.` : ""}\n${b.r || ""}\n\nLæserens scorer til ${o.fler}: ${smag(b.type)}\n\n${VAEGTNING}\n\nForeslå aldrig noget, der står på listen ovenfor, og heller ikke disse, som læseren kender i forvejen: ${udenScore(b.type)}\n\nKrav: Titlerne skal findes i virkeligheden${sogeweb ? ", så tjek titel, " + o.af + " og år på nettet" : ""}. Vælg tre forskellige retninger, ikke kun de mest oplagte bestsellere. "om" er 1 kort sætning på dansk om tema og handling. "hvorfor" er 1 kort sætning på dansk om, hvad de har til fælles med netop denne ${o.en}, uden at afsløre slutningen. ${FELTER(b.type)}\n\nSvar kun med JSON: {"nye":[{"titel":"","dansk_titel":"","ophav":"","aar":"","genre":"","om":"","hvorfor":"","forventet":8,"kilde":"https-adresse eller tom"}]}`;
    try { const sv = await sample.json(spm, { modelTier: "default", signal: s.signal, ...(sogeweb ? { webSearch: true } : {}) }); givet = true; if (s.signal.aborted) return; const l = rens(sv?.nye, b.type).slice(0, 3).map(f => ({ ...f, fra: b.t })); if (!l.length) throw Error("tom");
      nye.replaceChildren(el("h3", {}, "Nyt til dig"), el("ul", {}, ...l.map(f => post(f, [bunkeknap(f), harSet(f), slaaOp(f), f.url && el("a", { href: f.url, target: "_blank", rel: "noopener" }, "Læs om den")]))), el("div", { className: "to" }, el("button", { on: { click: hent } }, "Find tre andre"))); sig(`Tre forslag: ${l.map(f => f.t).join(", ")}`);
    } catch (e) { if (s.signal.aborted) return; console.warn(e); nye.replaceChildren(el("h3", {}, "Nyt til dig"), el("p", { className: "om" }, fejltekst(e)), el("div", { className: "to" }, el("button", { on: { click: hent } }, "Prøv igen"))); }
  };
  const foerst = hentEgne(); if (sample && !givet) { nye.replaceChildren(el("h3", {}, "Nyt til dig"), el("p", { className: "venter" }, `Leder efter ${o.fler}, du ikke har på hylden`)); await foerst; } // spørg kun om lov én gang
  if (aktuel === b.id && note.open) hent();
}
$("mere").onclick = async () => { if (aaben.st !== "ny") return mereSom(aaben); const k = $("mere"); k.disabled = true; try { aaben = await laeg(aaben); sider = byg(aaben); Rum.pages(tegn(opslag * 2), tegn(opslag * 2 + 1)); sig(`${aaben.t} er sat på din liste`); } catch { sig("Blev ikke gemt"); } k.disabled = false; sidehoved(); };

// ---------- lænestolen ----------
let senest = null;
$("senest").onclick = () => { $("s-titel").textContent = senest.titel; $("s-krop").replaceChildren(el("p", { className: "sendestatus" }), senest.svar); visStatus(); note.showModal(); };
async function soegFrit(tekst, type, fravalgt = []) { // et ønske med egne ord, slået op på nettet
  $("s-titel").textContent = tekst[0].toUpperCase() + tekst.slice(1); const krop = $("s-krop"), svar = el("div"); aktuel = ""; stop?.abort(); const s = stop = new AbortController(); krop.scrollTop = 0;
  svar.append(el("p", { className: "venter", role: "status" }, sogeweb ? "Leder på din liste og på nettet. Det kan tage et minut." : "Leder på din liste og efter nyt")); krop.replaceChildren(el("p", { className: "sendestatus" }), svar); visStatus(); if (!note.open) note.showModal();
  const igen = (navn, f) => el("div", { className: "to" }, el("button", { type: "button", on: { click: f } }, navn));
  if (!sample) return svar.replaceChildren(el("p", { className: "om" }, sampleKlar ? "Søgning kræver, at siden er åbnet i Claude." : "Forbinder stadig. Prøv igen om et øjeblik."), igen("Prøv igen", () => soegFrit(tekst, type, fravalgt)));
  const nu = new Date(), dato = nu.toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" }), paaListen = alle().filter(b => ["vil", "bunke", "igang"].includes(b.st));
  const spm = `Du er en belæst dansk bibliotekar og filmkender. I dag er det ${dato}, så "i år" er ${nu.getFullYear()}.\n\nEt ønske fra en dansk voksen: "${tekst.replace(/"/g, "'")}"\n\nMedie: det, ønsket nævner. Nævner det intet, så ${ord[type].en}.\n\nFind op til 3 nye titler, der opfylder alle krav i ønsket, også årstal, målgruppe, længde, sprog og højtid. Hellere færre end en, der ikke passer.${sogeweb ? " Slå op på nettet: tjek at titlen findes, at året passer, og hvor den kan ses eller fås i Danmark nu." : ""} Find også op til 2 titler fra listen herunder, men kun hvis de virkelig passer til ønsket.\n\nListen (id | type | titel | ophav | genre | om):\n${paaListen.map(b => [b.id, b.type, b.t, b.af || "", b.kat || "", (b.r || "").slice(0, 80)].join(" | ")).join("\n")}\n\nScorer til film: ${smag("film")}\n\nScorer til serier: ${smag("serie")}\n\nScorer til bøger: ${smag("bog")}\n\n${VAEGTNING} Ønsket går altid forud for smagen. Alt med score kendes allerede, så foreslå det aldrig som nyt, og heller ikke disse: ${alle().filter(b => b.s == null && b.st === "laest").map(b => b.t).join("; ") || "ingen"}${fravalgt.length ? "\nLige vist, så find andre: " + fravalgt.join("; ") : ""}\n\n"om" er 1 kort sætning på dansk om tema og handling. "hvorfor" er 1 kort sætning på dansk om, hvordan den passer til ønsket. Ingen spoilere. "hvor" er en kort linje om, hvor den kan ses eller fås i Danmark nu, f.eks. "Kan ses i biografen" eller "Kan ses på Netflix", og tom, hvis du ikke har fundet det. "titel" er den titel, den er mest kendt under, og "dansk_titel" den danske, hvis den findes. "aar" er udgivelsesåret med 4 cifre. "genre" er for bøger præcis en af: Fiktion, Fantasy, Psykologi/adfærd, Finance, Data/teknik, Andet, og ellers 1-2 ord på dansk. "forventet" er et ærligt bud på scoren fra 0 til 10 ud fra scorerne. "note" er 1 kort sætning, hvis færre end 3 passer, ellers tom.\n\nSvar kun med JSON: {"fra_listen":[{"id":"","hvorfor":""}],"nye":[{"type":"bog, film eller serie","titel":"","dansk_titel":"","ophav":"","aar":"","genre":"","om":"","hvorfor":"","hvor":"","forventet":8,"kilde":"https-adresse eller tom"}],"note":""}`;
  try {
    const sv = await sample.json(spm, { modelTier: "default", signal: s.signal, ...(sogeweb ? { webSearch: true } : {}) }); givet = true; if (s.signal.aborted) return;
    const egne = (Array.isArray(sv?.fra_listen) ? sv.fra_listen : []).map(v => { const b = paaListen.find(x => x.id === v?.id); return b && { ...b, r: String(v.hvorfor || b.r || "").slice(0, 300) }; }).filter(Boolean).slice(0, 2), nye = rens(sv?.nye, type).slice(0, 3).map(f => ({ ...f, fra: tekst.slice(0, 120) })), bem = String(sv?.note || "").slice(0, 240), set = fravalgt.concat(nye.map(f => f.t));
    svar.replaceChildren(...[egne.length && el("h3", {}, "Ligger allerede på din liste"), egne.length && el("ul", {}, ...egne.map(b => post(b, [slaaOp(b), harSet(b)]))), nye.length && el("h3", {}, "Nyt til dig"), nye.length && el("ul", {}, ...nye.map(f => post(f, [bunkeknap(f), harSet(f), slaaOp(f), f.url && el("a", { href: f.url, target: "_blank", rel: "noopener" }, "Læs om den")]))), (bem || !(egne.length || nye.length)) && el("p", { className: "om" }, bem || "Jeg fandt ikke noget, der passer. Prøv at beskrive det lidt bredere."), igen(nye.length ? "Find flere" : "Prøv igen", () => soegFrit(tekst, type, set))].filter(Boolean));
    if (egne.length + nye.length) { senest = { titel: $("s-titel").textContent, svar }; $("senest").hidden = false; maal(sted); }
    sig(`${egne.length + nye.length} forslag: ${egne.concat(nye).map(f => f.t).join(", ")}`);
  } catch (e) { if (s.signal.aborted) return; console.warn(e); svar.replaceChildren(el("p", { className: "om" }, fejltekst(e)), igen("Prøv igen", () => soegFrit(tekst, type, fravalgt))); }
}
const TYPER = [["bog", "Bog"], ["film", "Film"], ["serie", "Serie"]], HUMOR = [["let", "Noget let"], ["spaendende", "Spændende"], ["tanke", "Tankevækkende"], ["magisk", "Magisk"], ["alt", "Overrask mig"]];
const PAS = { let: /komedie|sitcom|humor|animation|rejse/, spaendende: /krimi|thriller|action|gyser|sci/, tanke: /psyk|philos|filos|drama|dokument|fakta|financ|andet/, magisk: /fantasy|sci|superhel|magi/, alt: /./ };
const valgr = (navn, l, v) => l.map(([k, n], i) => el("label", { className: "chip" }, el("input", { type: "radio", name: navn, value: k, checked: k === v || (!v && !i) }), n));
$("humor").append(...valgr("humor", HUMOR, "alt"));
let vist = [];
function stolKlar() { const f = $("aften"); if (sted !== f.dataset.sted) { const bio = sted === "sofa"; f.dataset.sted = sted; $("stol").classList.toggle("ibio", bio); $("typer").replaceChildren(...valgr("type", bio ? TYPER.slice(1) : TYPER.slice(0, 1), bio ? "film" : "bog")); $("typer").parentElement.hidden = !bio; $("a-titel").textContent = bio ? "Hvad har du lyst til at se?" : "Har vi samme smag?"; $("find").textContent = bio ? "Find noget til i aften" : "Find en bog til mig"; $("a-ud").textContent = NAVN[ude[sted]]; $("a-ud").dataset.til = ude[sted]; }
  f.hidden = false; $("fund").hidden = true; $("runde").hidden = true; vist = []; }
function lokal(type, h) { if (gaest) { const l = alle().filter(b => b.s >= 8 && foerste(b) && !vist.includes(b.id) && PAS[h].test(norm(b.kat))); if (!l.length) return null; const b = l[Math.floor(Math.random() * l.length)]; return { b, hvorfor: b.r || "" }; } const l = alle().filter(b => b.type === type && ["vil", "bunke", "igang"].includes(b.st) && !vist.includes(b.id)); if (!l.length) return null; const p = l.map(b => [b, (PAS[h].test(norm(b.kat)) ? 4 : 0) + (b.fs || 7) * .4 + Math.random() * 2.2]).sort((a, b) => b[1] - a[1])[0][0]; return { b: p, hvorfor: p.r || "" }; }
async function aften() {
  const her = sted; rundeSlut = false; const f = new FormData($("aften")), type = f.get("type"), h = f.get("humor"), hn = HUMOR.find(x => x[0] === h)[1].toLowerCase(), o = ord[type], boks = $("fund"); $("aften").hidden = true; boks.hidden = false;
  boks.replaceChildren(el("p", { className: "venter", role: "status", style: { color: "var(--creme2)" } }, "Kigger på hylderne")); maal(her);
  const egne = alle().filter(b => b.type === type && ["vil", "bunke", "igang"].includes(b.st) && !vist.includes(b.id)); let r = null, besked = "";
  if (sample) { const time = new Date().getHours();
    const spm = `Hjælp en dansk læser med at vælge én ${o.en} til i aften. Stemning: ${h === "alt" ? "overrask mig" : hn}. Klokken er cirka ${time}.\n\n${egne.length ? `Vælg fra denne liste (id | titel | ophav | genre | forventet score | om):\n${egne.map(b => [b.id, b.t, b.af || "", b.kat || "", b.fs || "", (b.r || "").slice(0, 150)].join(" | ")).join("\n")}\n\nVælg kun noget uden for listen, hvis intet på den passer til stemningen.` : `Listen er tom, så foreslå en ${o.en}, der ikke er kendt i forvejen.`}\n\nLæserens scorer, som alle er set eller læst: ${smag(type)}\n${VAEGTNING}${vist.length ? "\nLige afvist: " + vist.map(i => find(i)?.t || i).join("; ") : ""}\n\n"hvorfor" er 2 korte sætninger på dansk til læseren selv (du-form) om, hvorfor netop den passer i aften. Ingen spoilere. Kun når du vælger noget uden for listen, udfylder du de øvrige felter, hvor "om" er 1 kort sætning om tema og handling. ${FELTER(type)}\nSvar kun med JSON: {"id":"id fra listen eller tom","titel":"","dansk_titel":"","ophav":"","aar":"","genre":"","om":"","hvorfor":"","forventet":8}`;
    try { const sv = await sample.json(spm, { modelTier: "default" }); const b = egne.find(x => x.id === sv?.id); if (b) r = { b, hvorfor: String(sv.hvorfor || b.r || "").slice(0, 500) }; else { const n = rens([sv], type)[0]; if (n) r = { b: { ...n, id: nyId(n) }, hvorfor: n.r }; } } catch (e) { console.warn(e); besked = fejltekst(e); } }
  r ||= lokal(type, h); if (sted !== her) return;
  const igen = el("button", { className: "knap ramme", on: { click: stolKlar } }, "Vælg om");
  if (!r) { boks.replaceChildren(el("h2", {}, "Det var alle i den stemning"), el("p", { className: "om" }, "Prøv en anden stemning."), el("div", { className: "ark" }, igen, el("button", { className: "knap ramme", on: { click: () => til(ude[her]) } }, NAVN[ude[her]]))); return maal(her); }
  const b = r.b; vist.push(b.id); if (her === "sofa") { valgt = b.id; paaLaerred(b); } boks.replaceChildren(el("h2", {}, b.t), el("p", { className: "om" }, [b.af, b.aar, b.st === "ny" ? "nyt forslag" : b.st === "bunke" ? "fra din liste" : `jeg gav den ${tal(b.s)} af 10`].filter(Boolean).join(", ")), r.hvorfor && el("p", { className: "hvorfor" }, r.hvorfor),
    el("div", { className: "ark" }, el("button", { className: "knap fyldt", on: { click: () => { aabn(b); til("pult"); } } }, kas(b) ? "Åbn kassetten" : "Slå op på pulten"), el("button", { className: "knap ramme", on: { click: aften } }, "En anden"), igen)); const hv = boks.querySelector(".hvorfor"); if (hv) (hv.onscroll = () => hv.classList.toggle("mere", hv.scrollHeight - hv.clientHeight - hv.scrollTop > 4))(); // teksten toner ud, når der er mere at rulle til
  maal(her); sig(`Forslag til i aften: ${b.t}`);
}
$("aften").onsubmit = e => { e.preventDefault(); const t = $("oenske").value.trim(); if (t) { $("oenske").blur(); soegFrit(t, new FormData($("aften")).get("type")); } else aften(); };

// ---------- hurtigrunden ----------
// Kendte titler én ad gangen fra data/kendte.json. Hvert svar gemmes med det samme, men sendes først til loggen, når runden er slut.
const rid = f => nyId(f).slice(6), VAEGT = [0, 1.5, 3.5, 6];
let kendte = null, runde = null, ikkeset = new Set(), ikkeHentet = false, ikkeUr = 0;
try { ikkeset = new Set(JSON.parse(gem.get("ikkeset") || "[]")); } catch {}
async function hentIkke() { if (ikkeHentet || !db) return; try { const s = await db.doc("runde/ikkeset").get(); if (s.exists) for (const i of s.data().ids || []) ikkeset.add(i); ikkeHentet = true; } catch (e) { console.warn(e); } }
async function gemIkke(nu) { // svaret "Ikke set" huskes, så titlen ikke kommer igen
  gem.set("ikkeset", JSON.stringify([...ikkeset])); clearTimeout(ikkeUr); ikkeUr = 0; if (!nu) { ikkeUr = setTimeout(() => gemIkke(true), 2500); return; }
  if (!ikkeHentet) await hentIkke(); if (ikkeHentet) try { await db.doc("runde/ikkeset").set({ ids: [...ikkeset] }); } catch (e) { console.warn(e); } }
$("r-tal").append(...Array.from({ length: 10 }, (_, i) => el("button", { type: "button", "aria-label": `Set, ${i + 1} af 10`, on: { click: () => svar("set", i + 1) } }, String(i + 1))));
$("r-ikke").onclick = () => svar("ikke"); $("r-vil").onclick = () => svar("vil"); $("r-uden").onclick = () => svar("set"); $("r-fortryd").onclick = fortryd; $("r-slut").onclick = slutRunde;
async function startRunde(type) {
  const r = runde = { type, log: [], svaret: new Set(), nej: new Set(), stat: new Map(), kandidater: {}, venter: [], foelg: "", nu: null, laas: 0 };
  $("aften").hidden = $("fund").hidden = true; $("runde").hidden = false; $("r-typer").replaceChildren(...valgr("rtype", [["film", "Film"], ["serie", "Serier"]], type)); rundeKnapper(false); $("r-bord").replaceChildren(rundeKort({ t: "Finder titlerne frem" })); maal(sted);
  try {
    if (!kendte) { const h = await fetch("data/kendte.json"); if (!h.ok) throw Error("kendte"); kendte = (await h.json()).map(([k, vaegt, serie, t, dk, af, aar, kat, om]) => ({ type: k === "f" ? "film" : "serie", vaegt, serie, t, dk, af, aar, kat, om, r: om })); for (const k of kendte) { const n = k.type + delt(k.t)[0]; fornavne.set(n, (fornavne.get(n) || 0) + 1); } }
    await Promise.race([hentIkke(), new Promise(f => setTimeout(f, 3000))]); if (runde === r) nytKort();
  } catch (e) { console.warn(e); if (runde === r) $("r-bord").replaceChildren(rundeKort({ t: "Titlerne kunne ikke hentes", om: "Luk biblioteket, og åbn det igen." })); }
}
$("r-typer").onchange = e => { runde.type = e.target.value; runde.foelg = ""; nytKort(); };
const fornavne = new Map(); // "Star Wars", "Captain America": står småt over undertitlen, så titlen er hurtig at kende
function rundeKort(k) {
  const [f, u] = delt(k.t), del = k.type && u && (fornavne.get(k.type + f) || 0) > 1 && !/^(part|vol|chapter|del)\b/i.test(u), t = del ? u : k.t;
  return el("article", { className: "kortet" + (t.length > 25 ? " langt" : "") }, el("p", { className: "k-top" }, el("span", {}, k.kat || ""), el("span", {}, k.aar || "")), el("h2", {}, del && el("small", {}, f), del && el("span", { className: "sr" }, ": "), t), (k.dk || k.af) && el("p", { className: "k-af" }, k.dk || k.af), k.om && el("p", { className: "k-om" }, k.om));
}
function rundeKnapper(til) { for (const id of ["r-ikke", "r-vil", "r-uden"]) $(id).disabled = !til; $("r-tal").querySelectorAll("button").forEach(b => b.disabled = !til); $("r-fortryd").disabled = !runde.log.length; const n = runde.log.filter(x => x.hvad === "set").length; $("r-antal").textContent = n ? `${n} noteret` : ""; }
const taelStat = (r, k, set, d) => { const g = k.type + gruppe(k), v = r.stat.get(g) || [0, 0]; r.stat.set(g, [v[0] + (set ? d : 0), v[1] + d]); };
function kandidater(r) { // det, du hverken har i loggen eller har sagt nej til. Det, du har set af en genre, afgør, hvor tit den kommer
  if (r.kandidater[r.type]) return r.kandidater[r.type]; const mine = alle().filter(b => b.type === r.type);
  return r.kandidater[r.type] = kendte.filter(k => { if (k.type !== r.type) return false; const b = mine.find(b => samme(b, k)); if (b || ikkeset.has(rid(k))) { if (!b || b.st === "laest") taelStat(r, k, !!b, 1); return false; } return true; });
}
function vaelg(r) {
  const set = new Set(), l = kandidater(r).filter(k => !r.svaret.has(k) && (!k.serie || (!set.has(k.serie) && set.add(k.serie)))); // kun den første, der mangler i hver filmserie
  const naeste = r.foelg && l.find(k => k.serie === r.foelg); if (naeste) return naeste;
  let bedst = null, top = -99; for (const k of l) { const [s, v] = r.stat.get(k.type + gruppe(k)) || [0, 0], n = VAEGT[k.vaegt] + 3 * (s + 1) / (v + 2) - (k.serie && r.nej.has(k.serie) ? 6 : 0) + Math.random() * 1.6; if (n > top) { top = n; bedst = k; } } return bedst;
}
function nytKort(k) {
  const r = runde; r.nu = k || vaelg(r); const bord = $("r-bord"), ud = [...bord.querySelectorAll(".ud")];
  if (r.nu) { bord.replaceChildren(rundeKort(r.nu), ...ud); sig(`${r.nu.t}, ${r.nu.aar}`); }
  else { const o = ord[r.type], kort1 = rundeKort({ t: `Du har været alle ${o.fler} igennem`, om: sample ? "Claude kan finde flere, som du sandsynligvis har set." : "Skift til den anden slags, eller tryk Færdig." }); if (sample) kort1.append(el("button", { type: "button", className: "k-flere", on: { click: findFlere } }, "Find 25 til")); bord.replaceChildren(kort1, ...ud); }
  rundeKnapper(!!r.nu);
}
function flyv(hvad, n) { const gl = $("r-bord").querySelector(".kortet:not(.ud)"); if (!gl || Rum.calm) return; const c = gl.cloneNode(true); c.classList.add("ud", hvad); c.setAttribute("aria-hidden", "true"); if (hvad !== "ikke") c.append(el("span", { className: "stempel" }, hvad === "vil" ? "Vil se" : n ? String(n) : "Set")); $("r-bord").append(c); setTimeout(() => c.remove(), 560); }
function svar(hvad, n = null) {
  const r = runde, k = r?.nu; if (!k || performance.now() < r.laas) return; r.laas = performance.now() + 240; // et dobbelttryk må ikke ramme næste titel
  const x = { k, hvad }; r.log.push(x); r.svaret.add(k); taelStat(r, k, hvad === "set", 1); r.foelg = hvad === "set" ? k.serie : ""; if (hvad !== "set" && k.serie) r.nej.add(k.serie); flyv(hvad, n);
  if (hvad === "ikke") { ikkeset.add(rid(k)); gemIkke(); }
  else { x.gemt = hvad === "vil" ? laeg({ ...k, fra: "Hurtigrunde" }) : meldSet(k, n); r.venter.push(x.gemt.catch(e => { console.warn(e); bunke = bunke.filter(b => b.id !== nyId(k)); husk(); r.log = r.log.filter(y => y !== x); r.svaret.delete(k); if (runde === r) { rundeKnapper(!!r.nu); $("r-antal").textContent = `${delt(k.t)[0]} blev ikke gemt`; } })); }
  nytKort();
}
async function fortryd() {
  const r = runde, x = r.log.pop(); if (!x) return; r.svaret.delete(x.k); taelStat(r, x.k, x.hvad === "set", -1); r.nej.delete(x.k.serie); r.foelg = "";
  if (r.type !== x.k.type) { r.type = x.k.type; $("r-typer").querySelectorAll("input").forEach(i => i.checked = i.value === r.type); } nytKort(x.k);
  if (x.hvad === "ikke") { ikkeset.delete(rid(x.k)); gemIkke(); } else try { await x.gemt; await fjern({ id: nyId(x.k) }); } catch (e) { console.warn(e); }
}
async function slutRunde() {
  const r = runde, set = r.log.filter(x => x.hvad === "set"), vil = r.log.filter(x => x.hvad === "vil"), antal = l => ["film", "serie"].map(t => [l.filter(x => x.k.type === t).length, t]).filter(x => x[0]).map(([n, t]) => `${n} ${n === 1 ? ord[t].en : ord[t].fler}`).join(" og ");
  gemIkke(true); $("runde").hidden = true;
  if (!set.length && !vil.length) { runde = null; return til("bio"); }
  rundeSlut = true; const boks = $("fund"), f = set.length ? set : vil; boks.hidden = false;
  boks.replaceChildren(el("h2", {}, set.length ? `${antal(set)} noteret som set` : `${antal(vil)} sat på din liste`), set.length && vil.length ? el("p", { className: "om" }, `Og ${antal(vil)} på din liste.`) : "", el("p", { className: "sendestatus" }),
    el("div", { className: "ark" }, el("button", { type: "button", className: "knap fyldt", on: { click: () => { hyldevalg.film = [f.at(-1).k.type, set.length ? "laest" : "vil"]; luksog(); til("film"); } } }, "Se dem på hylden"), el("button", { type: "button", className: "knap ramme", on: { click: () => startRunde(r.type) } }, "Tag en runde til"), el("button", { type: "button", className: "knap ramme", on: { click: () => til("bio") } }, "Biografen")));
  maal(sted); sig(`${set.length} noteret som set`); await Promise.allSettled(r.venter); if (runde === r) runde = null; send();
}
async function findFlere() {
  const r = runde, type = r.type, o = ord[type]; $("r-bord").replaceChildren(rundeKort({ t: `Claude finder flere ${o.fler}`, om: "Det tager et øjeblik." }));
  try {
    const sv = await sample.json(`Find 25 kendte ${o.fler}, som en dansk voksen med smagen herunder med stor sandsynlighed allerede har set. Bland årtier, lande og genrer, også danske. Kun titler, der findes i virkeligheden.\n\nScorer: ${smag(type)}\n\nNævn aldrig nogen af disse, de er allerede spurgt om: ${[...new Set(kendte.concat(alle()).filter(k => k.type === type).map(k => k.t))].join("; ")}\n\n"titel" er originaltitlen eller den internationale titel, den er mest kendt under, og "dansk_titel" den danske, hvis den findes. "ophav" er ${o.af}. "aar" er udgivelsesåret med 4 cifre. "genre" er 1-2 ord på dansk. "om" er 1 kort sætning på dansk om handlingen uden spoilere.\n\nSvar kun med JSON: {"nye":[{"titel":"","dansk_titel":"","ophav":"","aar":"","genre":"","om":""}]}`, { modelTier: "default" });
    const l = rens(sv?.nye, type).filter(f => f.type === type && !ikkeset.has(rid(f)) && !kendte.some(k => samme(k, f))).map(f => ({ ...f, r: f.om, vaegt: 2, serie: "" })); if (!l.length) throw Error("tom");
    kendte.push(...l); r.kandidater[type]?.push(...l); if (runde === r && r.type === type) nytKort();
  } catch (e) { console.warn(e); if (runde !== r || r.type !== type) return; const k = rundeKort({ t: "Der kom ikke flere titler", om: fejltekst(e) }); k.append(el("button", { type: "button", className: "k-flere", on: { click: findFlere } }, "Prøv igen")); $("r-bord").replaceChildren(k); }
}

// ---------- gæster ----------
// Besøgende ser kun læste bøger. I stedet for hurtigrunden kan de prøve, om de har samme smag. Intet bliver gemt eller sendt.
if (gaest) {
  document.documentElement.classList.add("gaest"); $("typer").closest("fieldset").hidden = true; for (const i of ["oenske", "r-typer", "r-uden", "r-fortryd"]) $(i).hidden = true;
  $("find").className = "knap ramme"; $("a-titel").after(el("div", { id: "proev" }, el("p", {}, "Giv fem af mine bøger en score, så finder vi ud af det."), el("button", { type: "button", className: "knap fyldt", on: { click: () => begynd() } }, "Tag testen"), el("p", { className: "eller" }, "Eller få en bog, der passer til dit humør")));
  // "Mere som denne" viser andre af mine egne bøger, højst én af samme forfatter
  $("mere").onclick = () => {
    const b = aaben, k = norm(b.kat), set = new Set(), l = bib.filter(x => x.id !== b.id && x.s >= 7 && (foerste(x) || x.af === b.af)).map(x => [x, (b.af && x.af === b.af ? 3 : 0) + (norm(x.kat) === k ? 1.5 : 0) + (gruppe(x) === gruppe(b) ? 2 : 0) + x.s * .3 + Math.random() * .8]).sort((x, y) => y[1] - x[1]).map(x => x[0]).filter(x => !set.has(x.af) && set.add(x.af)).slice(0, 3);
    $("s-titel").textContent = `Mere som ${delt(b.t)[0]}`; $("s-krop").replaceChildren(el("ul", {}, ...l.map(x => post({ ...x, hvor: `Jeg gav den ${tal(x.s)} af 10` }, [slaaOp(x)])))); $("s-krop").scrollTop = 0; note.showModal();
  };
  // De mest kendte først, så gæsten hurtigt møder noget, vedkommende har læst. Mangler en titel i loggen, springes den over.
  const KENDTE = ["Harry Potter and the Philosopher's Stone", "1984", "Da Vinci Mysteriet", "En mand der hedder Ove", "Animal Farm", "Atomvaner", "The Fellowship of the Ring", "Inferno", "Eragon", "The Hitchhiker's Guide to the Galaxy", "To Kill a Mockingbird", "Rig far, fattig far", "Harry Potter and the Goblet of Fire", "Brave New World", "Factfulness", "Fourth Wing", "Fahrenheit 451", "22.11.63", "Bjørneby", "Tænk"].map(norm);
  const RUNDE = 5, bland = l => l.map(b => [Math.random(), b]).sort((a, b) => a[0] - b[0]).map(x => x[1]), snit = l => l.reduce((a, b) => a + b, 0) / l.length;
  let koe = null, svarede = [], ulaest = new Set(), liste = [], nu = null, maalet = RUNDE;
  const kort = (b, mere) => { const k = rundeKort({ ...b, om: "" }); if (mere) k.append(...mere); return k; };
  const knapper = vist => { $("r-tal").hidden = vist; $("r-ikke").hidden = $("r-vil").hidden = vist; naeste.hidden = !vist; };
  const naeste = el("button", { type: "button", className: "knap fyldt", hidden: true, on: { click: () => svarede.length >= maalet ? facit() : frem() } }, "Næste bog"); $("r-ikke").parentElement.append(naeste);
  $("r-tal").replaceChildren(...Array.from({ length: 10 }, (_, i) => el("button", { type: "button", "aria-label": `Læst, ${i + 1} af 10`, on: { click: () => giv(i + 1) } }, String(i + 1))));
  $("r-ikke").textContent = "Ikke læst"; $("r-vil").textContent = "Vil læse"; $("r-slut").textContent = "Se resultatet";
  $("r-ikke").onclick = () => { ulaest.add(nu.id); flyt("ikke"); frem(); }; $("r-vil").onclick = () => { ulaest.add(nu.id); liste.push(nu); flyt("vil"); frem(); }; $("r-slut").onclick = () => svarede.length ? facit() : (stolKlar(), maal("stol"));
  function flyt(hvad) { const gl = $("r-bord").querySelector(".kortet:not(.ud)"); if (!gl || Rum.calm) return; const c = gl.cloneNode(true); c.classList.add("ud", hvad); c.setAttribute("aria-hidden", "true"); if (hvad === "vil") c.append(el("span", { className: "stempel" }, "Vil læse")); $("r-bord").append(c); setTimeout(() => c.remove(), 560); }
  function begynd(forfra = true) {
    if (forfra || !koe) { const med = bib.filter(b => b.s != null), k = med.filter(b => KENDTE.includes(norm(b.t))).sort((a, b) => KENDTE.indexOf(norm(a.t)) - KENDTE.indexOf(norm(b.t))); koe = [...bland(k.slice(0, 8)), ...bland(k.slice(8)), ...bland(med.filter(b => !k.includes(b)))]; svarede = []; ulaest = new Set(); liste = []; maalet = RUNDE; }
    $("aften").hidden = $("fund").hidden = true; $("runde").hidden = false; $("r-bord").replaceChildren(); frem(); }
  function frem() { nu = koe.shift(); if (!nu) return svarede.length ? facit() : (stolKlar(), maal("stol")); knapper(false); const ud = [...$("r-bord").querySelectorAll(".ud")]; $("r-bord").replaceChildren(kort(nu), ...ud); $("r-antal").textContent = svarede.length ? `${svarede.length} af ${maalet}` : "Har du læst den? Giv den en score"; $("r-slut").textContent = svarede.length ? "Se resultatet" : "Tilbage"; maal("stol"); sig(`${nu.t}${nu.af ? " af " + nu.af : ""}`); }
  function giv(n) {
    svarede.push({ b: nu, n }); const tanke = nu.n?.find(x => x.t)?.t, d = Math.abs(n - nu.s);
    const tal2 = (navn, v) => el("div", {}, el("b", {}, tal(v)), el("span", {}, navn));
    $("r-bord").replaceChildren(kort(nu, [el("div", { className: "mod" + (d <= 1 ? " enig" : "") }, tal2("Dig", n), tal2("Daniel", nu.s)), tanke && el("p", { className: "k-om" }, `»${tanke}«`)].filter(Boolean)));
    knapper(true); naeste.textContent = svarede.length >= maalet ? "Se, om vi har samme smag" : "Næste bog"; $("r-antal").textContent = `${svarede.length} af ${maalet}`; $("r-slut").textContent = "Se resultatet"; maal("stol"); sig(`Du gav ${n}. Daniel gav ${tal(nu.s)}.`); naeste.focus({ preventScroll: true });
  }
  function anbefal() { // en bog, gæsten ikke har læst, fra den hylde, gæsten selv gav mest
    const laest = new Set(svarede.map(x => x.b.id)), vurderet = [...svarede].sort((a, b) => b.n - a.n), fri = bib.filter(b => b.s >= 8 && foerste(b) && !laest.has(b.id) && !liste.includes(b));
    for (const v of vurderet) { if (v.n < 7) break; const l = fri.filter(b => gruppe(b) === gruppe(v.b) && b.af !== v.b.af); if (l.length) { const top = Math.max(...l.map(b => b.s)); return { b: bland(l.filter(b => b.s === top))[0], pga: v.b }; } }
    const top = bland(fri.filter(b => b.s >= 9))[0] || fri[0]; return top && { b: top };
  }
  function facit() {
    const d = snit(svarede.map(x => Math.abs(x.n - x.b.s))), efter = [...svarede].sort((a, b) => Math.abs(a.n - a.b.s) - Math.abs(b.n - b.b.s)), enig = efter[0], uenig = efter.at(-1), r = anbefal(), T = b => delt(b.t)[0];
    $("runde").hidden = true; const boks = $("fund"); boks.hidden = false;
    const afstand = d < .05 ? "Vi gav præcis det samme." : `Der er i snit ${tal(Math.round(d * 10) / 10)} point mellem os.`, uens = Math.abs(uenig.n - uenig.b.s) >= 2 ? ` Vi er mest uenige om ${T(uenig.b)}: Du gav ${uenig.n}, jeg gav ${tal(uenig.b.s)}.` : svarede.length > 1 ? ` Vi er mest enige om ${T(enig.b)}.` : "";
    boks.replaceChildren(...[el("h2", {}, d <= 1 ? "Vi har næsten samme smag" : d <= 1.8 ? "Vi er enige om det meste" : "Vi er uenige. Det bliver en god snak"), el("p", { className: "om" }, afstand + uens),
      r && el("p", { className: "hvorfor" }, `Læs ${T(r.b)}${r.b.af ? " af " + r.b.af : ""}. Jeg gav den ${tal(r.b.s)}${r.pga ? `, og du var glad for ${T(r.pga)}` : ""}.`), liste.length && el("p", { className: "om" }, `Din læseliste: ${liste.map(T).join(", ")}.`),
      el("div", { className: "ark" }, r && el("button", { type: "button", className: "knap fyldt", on: { click: () => { aabn(r.b); til("pult"); } } }, "Slå den op på pulten"), koe.length && el("button", { type: "button", className: "knap ramme", on: { click: () => { maalet = svarede.length + RUNDE; begynd(false); } } }, "Fem bøger til"), el("button", { type: "button", className: "knap ramme", on: { click: () => til("reol") } }, "Se alle bøgerne"))].filter(Boolean)); maal("stol"); sig($("fund").querySelector("h2").textContent);
  }
  window.bibGaest = { get nu() { return nu; } };
}

// ---------- forbindelser ----------
try { bunke = JSON.parse(gem.get("bunke") || "[]").filter(b => b && b.id && b.t); } catch { bunke = []; }
try { retter = JSON.parse(gem.get("retter") || "[]").filter(r => r && r.post && r.ret); } catch { retter = []; }
const brug = n => !gaest && window.claude?.use ? Promise.resolve(window.claude.use(n)).catch(() => null) : Promise.resolve(null);
dybde = history.state?.bib || 0; if (dybde) synk();
brug("sample").then(async s => { if (s) { sample = s; try { sogeweb = !!(await s.limits()).webSearch; } catch {} } sampleKlar = true; });
brug("db").then(d => { if (!d) return; db = d; usendt.splice(0).forEach(p => d.doc("bunke/" + p.id).set(p).catch(e => console.warn(e))); d.collection("bunke").onSnapshot(s => { if (s.metadata?.fromCache && !s.docs.length) return; modtag(s.docs.map(x => ({ ...x.data() })).filter(b => b.id && b.t).sort((a, b) => (b.tid || 0) - (a.tid || 0))); }, e => console.warn(e)); });
brug("mcp").then(m => { mcp = m; mcpKlar = true; if (ur) send(); });
hentAlt();
window.bibTest = { kobberstik, klargoer, get cover() { return cover; }, get sider() { return sider; }, get vender() { return vender; }, ret, pudsnote, pudset, vaerdi, get bib() { return bib; }, get retter() { return retter; }, modtag, til, aabn, find, blad, nytKort, svar, get runde() { return runde; }, get kendte() { return kendte; }, samme, get valgt() { return valgt; }, get paa() { return paa; }, get sted() { return sted; }, set sted(v) { sted = v; } };
}

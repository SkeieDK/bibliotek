// Biografen: turen gennem reolen er en film, salen er et billede, og lærredet er et billede lagt oven på salen.
// Findes i to udgaver: h (høj, telefon) og b (bred, computer). Begge er tegnet med bibliotek/biograf/biograf.py.
const Kino = (() => {
  const $ = id => document.getElementById(id), boks = $("kino"), sal = $("sal"), film = $("kinofilm"), stil = $("salbillede"), skaer = $("skaer"), lag = [...document.querySelectorAll("#dug i")];
  const LAERRED = { h: [.13855, .13546, .86145, .36454], b: [.27069, .04534, .72931, .50466] }, FORM = { h: 9 / 16, b: 16 / 9 }; // lærredets kanter i billedet: venstre, top, højre, bund
  const HYLDE = { h: [.385, .565], b: [.555, .865] }; // kassetterne under lærredet, fra top til bund
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches, vent = ms => new Promise(r => setTimeout(r, ms));
  let nu = "", sidst = null, basis = 0, foran = 0, slut = null, ur = 0; const hentet = {};
  const skriver = () => /search|text/.test(document.activeElement?.type || ""), udgave = () => nu && skriver() ? nu : innerWidth / innerHeight > 1.05 ? "b" : "h"; // et åbent tastatur gør ikke telefonen bred
  // Filmen hentes hel og afspilles fra hukommelsen, så den kører uden pauser og virker på iPhone
  function hent(u = udgave()) {
    return hentet[u] ??= { sal: new Promise(ok => { const i = new Image(); i.onload = () => ok(i.src); i.onerror = () => { delete hentet[u]; ok(null); }; i.src = `img/sal-${u}.jpg`; }),
      film: calm ? Promise.resolve(null) : fetch(`img/tur-${u}.mp4`).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).then(d => URL.createObjectURL(new Blob([d], { type: "video/mp4" }))).catch(e => { console.warn("turen", e); return null; }) };
  }
  function skiftUdgave() { const u = udgave(); if (u === nu) return; nu = u; sidst = null; film.removeAttribute("src"); film.className = ""; const [x0, y0, x1, y1] = LAERRED[u]; for (const n of [$("dug"), skaer]) { n.style.left = x0 * 100 + "%"; n.style.top = y0 * 100 + "%"; n.style.width = (x1 - x0) * 100 + "%"; n.style.height = (y1 - y0) * 100 + "%"; } hent(u).sal.then(s => { if (s && nu === u) stil.src = s; }); }
  // Hvor skal billedet ligge? I salen fylder det skærmen. Ved hylderne er man gået tættere på (telefon) eller har drejet hovedet (computer)
  function regn(s) {
    const W = innerWidth, H = innerHeight, a = FORM[nu], [x0, y0, x1, y1] = LAERRED[nu], top = parseFloat(getComputedStyle(boks).paddingTop) || 0; let b = Math.max(W, H * a), x = (W - b) / 2, y = Math.min(0, Math.max(H - b / a, 44 - y0 * b / a)), kol = W;
    if (s === "film" && nu === "h") { const w = Math.max(Math.min(W - 92, H * .27 * 1.775), W * .7229); b = w / (x1 - x0); x = (W - w) / 2 - x0 * b; y = top + 10 - y0 * b / a; }
    if (s === "film" && nu === "b") { const w = Math.min(b * (x1 - x0), W * .5 - 48); b = w / (x1 - x0); kol = w + 48; x = 24 - x0 * b; y = 0; }
    const h = b / a; return { b, x, y, kol, zone: Math.round(y + y1 * h + 10), rekt: [x + x0 * b, y + y0 * h, (x1 - x0) * b, (y1 - y0) * h] };
  }
  function plads(s, hurtigt) { // → hvor mange ms flytningen tager
    skiftUdgave(); const r = regn(s), foer = sidst, ens = foer && Math.abs(foer.b - r.b) + Math.abs(foer.x - r.x) + Math.abs(foer.y - r.y) < 1; basis = Math.max(regn("bio").b, regn("film").b); sidst = r;
    sal.style.transition = hurtigt || calm || !foer ? "none" : ""; sal.style.width = basis + "px"; sal.style.height = basis / FORM[nu] + "px"; sal.style.transform = `translate(${r.x}px,${r.y}px) scale(${r.b / basis})`; if (hurtigt) sal.offsetWidth;
    return ens || hurtigt || calm || !foer ? 0 : 950;
  }
  const frem = (ms = 500) => { clearTimeout(ur); foran = 1; boks.hidden = false; boks.style.transition = `opacity ${calm ? 0 : ms}ms ease`; boks.offsetWidth; boks.classList.add("frem"); return vent(calm ? 0 : ms); };
  const bort = (ms = 700) => { foran = 0; slut?.(); boks.style.transition = `opacity ${calm ? 0 : ms}ms ease`; boks.classList.remove("frem"); clearTimeout(ur); ur = setTimeout(() => { if (!foran) { boks.hidden = true; film.pause(); film.className = ""; } }, calm ? 0 : ms + 60); };
  async function tur(kort) { // ind gennem reolen. Kan filmen ikke spilles, toner salen bare frem
    skiftUdgave(); const u = nu, h = hent(u), src = await Promise.race([h.film, vent(kort ? 1200 : 4000).then(() => null)]); await Promise.race([h.sal, vent(2500)]);
    if (src && nu === u) try {
      if (film.getAttribute("src") !== src) film.src = src; film.muted = true; film.playbackRate = film.defaultPlaybackRate = kort ? 2.1 : 1; film.currentTime = kort ? .95 : 0; film.className = "spiller"; const faerdig = new Promise(ok => { slut = ok; film.onended = film.onerror = ok; });
      await film.play(); frem(450); await Promise.race([faerdig, vent(kort ? 4000 : 9000)]); film.className = "spillet"; slut = null; await vent(calm ? 0 : 380); film.pause(); if (foran) film.className = ""; return true;
    } catch (e) { console.warn("turen", e); film.className = ""; slut = null; }
    await frem(900); return false;
  }
  let oeverst = 0;
  function vis(src, { hel = false, farve = "20,30,40" } = {}) { // nyt billede på lærredet. Plakater vises hele med sig selv sløret bagved
    oeverst = 1 - oeverst; const n = lag[oeverst], b = src ? `url("${src}")` : "none"; n.style.setProperty("--b", b); n.style.setProperty("--f", farve); n.classList.toggle("hel", hel && !!src); n.classList.add("paa"); lag[1 - oeverst].classList.remove("paa"); skaer.style.backgroundImage = b;
  }
  const api = {
    hent, plads, frem, bort, tur, vis, spring() { slut?.(); }, get spiller() { return !!slut; }, get foran() { return !!foran; }, get sidst() { return sidst; }, get bred() { return nu === "b"; }, onTap: null,
    felt(x, y) { if (!sidst) return null; const h = sidst.b / FORM[nu], q = (y - sidst.y) / h, [a, b] = HYLDE[nu]; return q > b ? "sofa" : q > a ? "film" : null; },
  };
  boks.addEventListener("click", e => { if (slut) slut(); else api.onTap?.(api.felt(e.clientX, e.clientY)); });
  return api;
})();

// Rummet: hvert sted er et beregnet 3D-billede med dybdekort, så kameraet kan bevæge sig rigtigt i det.
const Rum = (() => {
  const canvas = document.getElementById("gl"), stage = document.getElementById("scene");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rad = d => d * Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const V = {
    add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(...a), norm: a => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
  };
  const basis = f => { const r = V.norm(V.cross(f, [0, 0, 1])); return { f, r, u: V.cross(r, f) }; };

  // ---------- WebGL ----------
  let gl = null, P = {}, tex = {}, scenes = {}, geo = {}, W = 1, H = 1, dpr = 1;
  const SCENE_V = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D uD; uniform ivec2 uG; uniform vec2 uZ; uniform vec3 uP,uF,uR,uU; uniform vec2 uT; uniform mat4 uM; uniform int uPart; uniform float uOpen;
  out vec2 vUv; out vec3 vP; out vec2 vLeaf; out float vTurn;
  void main(){
    ivec2 g=ivec2(gl_VertexID%uG.x,gl_VertexID/uG.x); vec4 t=texelFetch(uD,g,0);
    float q=(floor(t.r*255.+.5)*256.+floor(t.g*255.+.5))/65535.; float z=1./mix(1./uZ.y,1./uZ.x,q);
    vUv=vec2(g)/vec2(uG-1); vec2 n=vec2(vUv.x*2.-1.,1.-vUv.y*2.);
    vec3 p=uP+z*(uF+uR*n.x*uT.x+uU*n.y*uT.y);
    float b=floor(t.b*255.+.5); vLeaf=vec2(b>=199.?1.:0.,(b>100.&&b<230.)?1.:0.); vTurn=0.;
    if(uPart>0){ float s=uPart==1?-1.:1.; vec2 h=vec2(s*.806,-4.66+.19); float a=uOpen*1.72; vec2 d=p.xy-h; float c=cos(a),k=sin(a)*-s;
      p.xy=h+vec2(d.x*c-d.y*k,d.x*k+d.y*c); vTurn=a; }
    vP=p; gl_Position=uM*vec4(p,1.);
  }`;
  const SCENE_F = `#version 300 es
  precision highp float; precision highp int;
  in vec2 vUv; in vec3 vP; in vec2 vLeaf; in float vTurn; out vec4 o;
  uniform sampler2D uC; uniform float uA,uLum,uWarm,uCut; uniform int uPart,uDoor;
  void main(){
    if(vP.y<uCut) discard;
    if(uDoor==1){ if(uPart==0&&max(vLeaf.x,vLeaf.y)>.999) discard; if(uPart==1&&vLeaf.x<.999) discard; if(uPart==2&&vLeaf.y<.999) discard; }
    vec3 c=texture(uC,vUv).rgb;
    if(uDoor==1){ float d=length(vP-vec3(0.,-4.35,1.35)); float w=uWarm*exp(-max(0.,d-.4)*.62)*smoothstep(1.25,.25,abs(vP.x)/(1.+max(0.,-4.6-vP.y)*.75));
      if(uPart==0) c+=(c*vec3(2.1,1.15,.52)+vec3(.05,.024,.008))*w; else c*=mix(vec3(1.),vec3(1.25,.95,.7)*(.45+.55*cos(min(vTurn,1.35))),smoothstep(0.,.5,vTurn)); }
    o=vec4(c*uLum,uA);
  }`;
  const PAGE_V = `#version 300 es
  in vec3 aP; in vec2 aUv; in vec4 aQ; in float aS; uniform mat4 uM; out vec2 vUv; out vec4 vQ; out float vS;
  void main(){ vUv=aUv; vQ=aQ; vS=aS; gl_Position=uM*vec4(aP,1.); }`;
  const PAGE_F = `#version 300 es
  precision highp float; in vec2 vUv; in vec4 vQ; in float vS; out vec4 o;
  uniform sampler2D uInk,uC; uniform float uA,uPaper,uT,uFlip,uSh,uInkA;
  void main(){
    vec4 i=texture(uInk,vec2(uFlip>.5?1.-vUv.x:vUv.x,vUv.y))*uInkA;
    if(uPaper>.5){ vec3 p=mix(texture(uC,vQ.xy).rgb,texture(uC,vQ.zw).rgb,uT)*vS; i.rgb*=vS; o=vec4(p*(1.-i.a)+i.rgb,1.)*uA; }
    else { float s=uSh*(1.-smoothstep(.0,1.,vUv.x)); o=vec4(i.rgb,i.a+s*(1.-i.a))*uA; }
  }`;
  const DOT_V = `#version 300 es
  in vec4 aP; in float aA; uniform mat4 uM; uniform float uPx; out float vA;
  void main(){ gl_Position=uM*vec4(aP.xyz,1.); gl_PointSize=clamp(aP.w*uPx/gl_Position.w,1.,900.); vA=aA; }`;
  const DOT_F = `#version 300 es
  precision mediump float; in float vA; out vec4 o; uniform vec3 uCol; uniform float uSoft;
  void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-d),uSoft)*vA; o=vec4(uCol*a,0.); }`;

  // Kassetten til film og serier. "a" er det beregnede billede uden tryk, "l" er lyset på papir og skive: farve = a + l × tryk, så ethvert cover kan lægges i.
  const KASSE_V = `#version 300 es
  in vec3 aP; in vec3 aR; in vec2 aL; in float aS; uniform mat4 uM; out vec3 vR; out vec2 vL; out float vS;
  void main(){ vR=aR; vL=aL; vS=aS; gl_Position=uM*vec4(aP,1.); }`;
  const KASSE_F = `#version 300 es
  precision highp float; precision highp int; in vec3 vR; in vec2 vL; in float vS; out vec4 o;
  uniform sampler2D uA0,uL0,uA1,uL1,uT0,uT1,uT2; uniform vec3 uC,uF,uR,uU,uK; uniform vec2 uT,uMix,uSpin; uniform vec4 uCrop; uniform float uA,uZ,uSh,uGl; uniform int uDel;
  vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
  vec3 srgb(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c)); }
  vec2 paa(float z,vec2 m,vec2 s){ vec2 p=vL+(z-uZ)*(uK.xy-vL)/(uK.z-uZ); return vec2((p.x-m.x)/s.x+.5,.5-(p.y-m.y)/s.y); }
  void main(){
    vec3 d=vR-uC; float w=dot(d,uF); vec2 q=vec2(.5+dot(d,uR)/w/uT.x/2.,.5-dot(d,uU)/w/uT.y/2.),c=(q-uCrop.xy)/uCrop.zw;
    vec4 a0=texture(uA0,c),a1=texture(uA1,c); vec3 l0=lin(texture(uL0,c).rgb)*1.25,l1=lin(texture(uL1,c).rgb)*1.25;
    vec2 k=paa(.0336,vec2(.1215,0.),vec2(.1955))-.5; k=vec2(k.x*uSpin.x-k.y*uSpin.y,k.x*uSpin.y+k.y*uSpin.x)+.5;
    vec2 h=paa(.0314,vec2(-.1215,0.),vec2(.2,.279)); // papir i hæftet blanker mindre end coverets glittede side
    if(h.x>0.&&h.x<1.&&h.y>0.&&h.y<1.) a1.rgb=mix(a1.rgb,srgb(lin(a1.rgb)*uGl),1.);
    vec3 f=lin(texture(uT0,paa(.0527,vec2(.1215,-.011),vec2(.213,.279))).rgb),v=lin(texture(uT1,h).rgb),r=lin(texture(uT2,k).rgb);
    if(uDel==3){ o=vec4(vec3(.075,.205,.42)*vS,1.)*uA; return; }
    if(c.x<.002||c.y<.002||c.x>.998||c.y>.998) discard;
    vec3 lukket=lin(a0.rgb/max(a0.a,.004))+l0*f,aaben=lin(a1.rgb/max(a1.a,.004))+l1*(vL.x<0.?v*uSh:r);
    if(uDel==1) o=vec4(srgb(lukket)*vS,1.)*uA;
    else if(uDel==2||uDel==4) o=vec4(srgb(aaben)*vS,1.)*uA;
    else if(uDel==5) o=vec4(srgb(l1*vec3(.86,.76,.60))*vS,1.)*uA;
    else { float t=vL.x<.0125?uMix.x:uMix.y; o=mix(vec4(srgb(lukket)*a0.a,a0.a),vec4(srgb(aaben)*a1.a,a1.a),t)*uA; }
  }`;

  function program(v, f, attrs = []) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s.trim()); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const x = gl.getActiveUniform(p, i); u[x.name] = gl.getUniformLocation(p, x.name); }
    return { p, u };
  }
  function texture(src, { nearest = false, premul = false, mip = true } = {}) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); fill(t, src, premul);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mip && !nearest) { gl.generateMipmap(gl.TEXTURE_2D); const e = gl.getExtension("EXT_texture_filter_anisotropic"); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    return t;
  }
  function fill(t, src, premul) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }

  // ---------- indlæsning ----------
  let meta = null; const images = {};
  const imgTag = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error("Kunne ikke hente " + url)); i.src = url; });
  async function picture(url) { // rå billedpunkter: dybdekortet må ikke farvejusteres
    if (!window.createImageBitmap) return imgTag(url);
    const r = await fetch(url); if (!r.ok) throw Error("Kunne ikke hente " + url);
    const b = await r.blob(); try { return await createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" }); } catch { return imgTag(url); }
  }
  async function hent(v) {
    if (!images[v]) images[v] = await Promise.all([picture(`img/${v}.jpg`), picture(`img/${v}-dybde.png`), ...(v === "desk" ? ["lukket-a", "lukket-l", "aaben-a", "aaben-l"].map(n => imgTag(`img/kasse-${n}.webp`)) : [])]);
    if (gl) opret(v);
  }
  function opret(v) {
    const m = meta[v], [c, d, ...kb] = images[v], f = V.norm(V.sub(m.at, m.pos)), b = basis(f), tv = Math.tan(rad(m.fov / 2));
    const n = m.gw * m.gh, ix = new Uint32Array((m.gw - 1) * (m.gh - 1) * 6); let k = 0;
    for (let y = 0; y < m.gh - 1; y++) for (let x = 0; x < m.gw - 1; x++) { const a = y * m.gw + x; ix[k++] = a; ix[k++] = a + m.gw; ix[k++] = a + 1; ix[k++] = a + 1; ix[k++] = a + m.gw; ix[k++] = a + m.gw + 1; }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
    const s = scenes[v] = { m, b, tv, th: tv * m.asp, vao, count: k, n, c: texture(c), d: texture(d, { nearest: true }) };
    if (v === "hall") { // dørbladene får deres eget lille net
      const w = Math.ceil(.92 / 4.8 / s.th / 2 * m.gw), x0 = (m.gw >> 1) - w, x1 = (m.gw >> 1) + w, l = []; for (let y = Math.floor(m.gh * .2); y < Math.floor(m.gh * .9); y++) for (let x = x0; x < x1; x++) { const a = y * m.gw + x; l.push(a, a + m.gw, a + 1, a + 1, a + m.gw, a + m.gw + 1); }
      s.leaf = gl.createVertexArray(); gl.bindVertexArray(s.leaf); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(l), gl.STATIC_DRAW); gl.bindVertexArray(null); s.leafs = l.length; }
    if (v === "desk") { bygBog(); kasseTex = kb.map((b, i) => texture(b, { premul: i % 2 === 0 })); }
  }
  function start() {
    gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) return false;
    P.scene = program(SCENE_V, SCENE_F); P.page = program(PAGE_V, PAGE_F, ["aP", "aUv", "aQ", "aS"]); P.dot = program(DOT_V, DOT_F, ["aP", "aA"]); P.kasse = program(KASSE_V, KASSE_F, ["aP", "aR", "aL", "aS"]);
    geo.kasse = { vao: gl.createVertexArray(), b: gl.createBuffer() }; gl.bindVertexArray(geo.kasse.vao); gl.bindBuffer(gl.ARRAY_BUFFER, geo.kasse.b); gl.bufferData(gl.ARRAY_BUFFER, 36 * 6 * 40, gl.DYNAMIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 1, 32]].forEach(([i, n, off]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, off); });
    geo.dots = { vao: gl.createVertexArray(), b: gl.createBuffer() };
    gl.bindVertexArray(geo.dots.vao); gl.bindBuffer(gl.ARRAY_BUFFER, geo.dots.b); gl.bufferData(gl.ARRAY_BUFFER, 4 * 5 * 600, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16); gl.bindVertexArray(null);
    for (const v in images) opret(v);
    return true;
  }
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); scenes = {}; });
  canvas.addEventListener("webglcontextrestored", () => { start(); if (book.L) { ink.L = texture(book.L, { premul: true }); ink.R = texture(book.R, { premul: true }); } if (kasse) for (const k in kasse.src) kasse.tex[k] = texture(kasse.src[k]); });

  // ---------- den åbne bog på pulten ----------
  const PW = .215, PH = .30, K = 1.27, TILT = rad(27), N = 28, MY = 8;
  const BM = p => { const y = p[1] * K, z = p[2] * K; return [p[0] * K, -2.16 + y * Math.cos(TILT) - z * Math.sin(TILT), .875 + y * Math.sin(TILT) + z * Math.cos(TILT)]; };
  const hump = s => .030 * Math.sin(Math.min(1, s) ** .42 * Math.PI * .80) * (1 - .12 * s) + .012;
  const book = { L: null, R: null, turn: null }, ink = {};
  let ready = false;
  function deskUv(p) { const s = scenes.desk, d = V.sub(p, s.m.pos), w = V.dot(d, s.b.f); return [.5 + V.dot(d, s.b.r) / w / s.th / 2, .5 - V.dot(d, s.b.u) / w / s.tv / 2]; }
  function mesh() { const o = { vao: gl.createVertexArray(), b: gl.createBuffer(), data: new Float32Array((N + 1) * (MY + 1) * 10) }; gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.b); gl.bufferData(gl.ARRAY_BUFFER, o.data.byteLength, gl.DYNAMIC_DRAW);
    [[0, 3, 0], [1, 2, 12], [2, 4, 20], [3, 1, 36]].forEach(([i, n, off]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off); });
    const ix = new Uint16Array(N * MY * 6); let k = 0; for (let j = 0; j < MY; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; ix.set([a, a + 1, a + N + 2, a, a + N + 2, a + N + 1], k); k += 6; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); o.count = k; gl.bindVertexArray(null); return o; }
  function put(o, shape) { // shape(s, t) → [x, z, skygge]
    let k = 0; for (let j = 0; j <= MY; j++) for (let i = 0; i <= N; i++) {
      const s = i / N, y = (j / MY - .5) * PH, [x, z, sh] = shape(s), w = BM([x, y, z]), a = deskUv(BM([s * PW, y, hump(s)])), b = deskUv(BM([-s * PW, y, hump(s)]));
      o.data.set([w[0], w[1], w[2], s, 1 - j / MY, a[0], a[1], b[0], b[1], sh], k); k += 10;
    } gl.bindBuffer(gl.ARRAY_BUFFER, o.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o.data); }
  function bygBog() { geo.R = mesh(); geo.L = mesh(); geo.sheet = mesh(); put(geo.R, s => [s * PW, hump(s), 1]); put(geo.L, s => [-s * PW, hump(s), 1]); }
  function sheet(p) { // arket løftes i yderkanten og bukker blødt
    const w = Math.sin(Math.PI * p), xs = [0], zs = [0], th = []; for (let i = 0; i <= N; i++) { const s = i / N, q = clamp(p + .30 * w * (s - .62)); th.push(Math.PI * q); if (i) { const m = (th[i] + th[i - 1]) / 2; xs.push(xs[i - 1] + Math.cos(m) * PW / N); zs.push(zs[i - 1] + Math.sin(m) * PW / N); } }
    put(geo.sheet, s => { const i = Math.round(s * N); return [xs[i], zs[i] + hump(s) * Math.abs(Math.cos(Math.PI * p)) ** .7 + .0015, 1 - .34 * w * (1 - Math.abs(Math.cos(th[i]))) - .10 * w]; });
  }

  // ---------- kassetten på pulten ----------
  const KW = .217, KH = .153, KS = .013, KT = .013, KB = .026, KZ = .0314, KF = .0527, HX = -.2215; // bredde, halv højde, halv ryg, halv tykkelse, brættets top, arkets og forsidens højde, hæftets ryg
  const CROP = [.12, .21, .76, .61]; let kasse = null, kasseTex = null;
  const kamLokal = () => { const p = scenes.desk.m.pos, y = p[1] + 2.16, z = p[2] - .875; return [p[0] / K, (y * Math.cos(TILT) + z * Math.sin(TILT)) / K, (z * Math.cos(TILT) - y * Math.sin(TILT)) / K]; };
  function flade(ud, nu, hvile, s) { for (const i of [0, 1, 2, 0, 2, 3]) ud.push(...BM(nu[i]), ...BM(hvile[i]), hvile[i][0], hvile[i][1], s[i] ?? s); }
  function drawFlade(M, l, del, { alpha = 1, z = KZ, mix: mx = [1, 1], T1 = kasse.tex.left, skygge = 1, gl: glans = kasse.papir ? .3 : 1 } = {}) {
    const { p, u } = P.kasse, s = scenes.desk, a = kasse.spin; gl.useProgram(p); gl.bindVertexArray(geo.kasse.vao); gl.bindBuffer(gl.ARRAY_BUFFER, geo.kasse.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(l));
    [...kasseTex, kasse.tex.front, T1, kasse.tex.disc].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[["uA0", "uL0", "uA1", "uL1", "uT0", "uT1", "uT2"][i]], i); });
    gl.uniformMatrix4fv(u.uM, false, M); gl.uniform3fv(u.uC, s.m.pos); gl.uniform3fv(u.uF, s.b.f); gl.uniform3fv(u.uR, s.b.r); gl.uniform3fv(u.uU, s.b.u); gl.uniform3fv(u.uK, kamLokal()); gl.uniform2f(u.uT, s.th, s.tv); gl.uniform2f(u.uMix, ...mx); gl.uniform2f(u.uSpin, Math.cos(a), Math.sin(a)); gl.uniform4f(u.uCrop, ...CROP); gl.uniform1f(u.uA, alpha); gl.uniform1f(u.uZ, z); gl.uniform1f(u.uSh, skygge); gl.uniform1f(u.uGl, glans); gl.uniform1i(u.uDel, del);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, l.length / 9); gl.disable(gl.BLEND); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
  }
  function drawKasse(M, alpha) {
    if (!kasse || !kasseTex || !scenes.desk) return; const p = kasse.p, t = kasse.turn, l = [], fl = [[-.40, -.34, KZ], [.40, -.34, KZ], [.40, .34, KZ], [-.40, .34, KZ]]; gl.disable(gl.DEPTH_TEST);
    flade(l, fl, fl, 1); const w = t ? Math.sin(Math.PI * t.p) : 0; drawFlade(M, l, 0, { alpha, mix: [smooth(.86, 1, p), smooth(0, .16, p)], skygge: 1 - .30 * w * (t ? 1 - t.p * .6 : 0) });
    if (p > 0 && p < 1) { // låget drejer om ryggen: først op, så ud til venstre
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); const e = p * p * (3 - 2 * p), a = Math.PI * (.5 + .5 * smooth(.12, .96, p)), b = Math.PI * e, H = [KS + 2 * KT * Math.cos(a), KB + 2 * KT * Math.sin(a)], d = [Math.cos(b), Math.sin(b)], n = [Math.sin(b), -Math.cos(b)];
      const q = (s, h, y) => [H[0] + d[0] * s * KW + n[0] * h, y, H[1] + d[1] * s * KW + n[1] * h], ark = h => [q(0, h, -KH), q(1, h, -KH), q(1, h, KH), q(0, h, KH)], sky = Math.sin(b);
      const ydre = [], indre = [], kant = []; flade(ydre, ark(0), [[KS, -KH, KF], [KS + KW, -KH, KF], [KS + KW, KH, KF], [KS, KH, KF]], 1 - .45 * sky); flade(indre, ark(.0054), [[-KS, -KH, KZ], [-KS - KW, -KH, KZ], [-KS - KW, KH, KZ], [-KS, KH, KZ]], 1 - .38 * sky);
      for (const [s0, s1, y0, y1, k] of [[0, 1, -KH, -KH, .8], [0, 1, KH, KH, .55], [1, 1, -KH, KH, 1.1]]) flade(kant, [q(s0, 0, y0), q(s1, 0, y1), q(s1, KT, y1), q(s0, KT, y0)], [[0, 0, KZ], [0, 0, KZ], [0, 0, KZ], [0, 0, KZ]], k);
      const R = [[KS, -KH, KB], [H[0], -KH, H[1]], [H[0], KH, H[1]], [KS, KH, KB]]; flade(kant, R, R, .75);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); drawFlade(M, ydre, 1, { alpha, z: KF }); gl.cullFace(gl.FRONT); drawFlade(M, indre, 2, { alpha }); gl.disable(gl.CULL_FACE); drawFlade(M, kant, 3, { alpha });
    }
    if (t) { // hæftets blad vendes ud over kanten
      const N2 = 14, xs = [0], zs = [0], th = []; for (let i = 0; i <= N2; i++) { const s = i / N2, g = clamp(t.p + .26 * w * (s - .6)); th.push(Math.PI * g); if (i) { const m = (th[i] + th[i - 1]) / 2; xs.push(xs[i - 1] + Math.cos(m) * .2 / N2); zs.push(zs[i - 1] + Math.sin(m) * .2 / N2); } }
      const f = []; for (let i = 0; i < N2; i++) { const P0 = (j, y) => [HX + xs[j], y, KZ + zs[j]], R0 = (j, y) => [HX + j / N2 * .2, y, KZ], sh = j => 1 - .42 * w * (1 - Math.abs(Math.cos(th[j]))) - .08 * w; flade(f, [P0(i, -.1395), P0(i + 1, -.1395), P0(i + 1, .1395), P0(i, .1395)], [R0(i, -.1395), R0(i + 1, -.1395), R0(i + 1, .1395), R0(i, .1395)], [sh(i), sh(i + 1), sh(i + 1), sh(i)]); }
      const al = alpha * (1 - smooth(.62, .98, t.p)); gl.disable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); drawFlade(M, f, 5, { alpha: al }); gl.cullFace(gl.BACK); drawFlade(M, f, 4, { alpha: al, T1: t.T, gl: t.papir ? .3 : 1 }); gl.disable(gl.CULL_FACE);
    }
    gl.enable(gl.DEPTH_TEST);
  }
  const loeb = (ms, f) => new Promise(done => { const t0 = performance.now(), d = calm ? 20 : ms, s = () => { const q = clamp((performance.now() - t0) / d); f(q); if (q < 1) (document.hidden ? setTimeout : requestAnimationFrame)(s); else done(); }; s(); });

  // ---------- kamera ----------
  const VIEWS = { door: "hall", rum: "over", pult: "desk", stol: "chair", reol: "over" };
  let view = "door", side = "L", inset = { top: 0, bottom: 0 }, look = { x: 0, y: 0, tx: 0, ty: 0 }, move = null, door = { open: 0, run: null };
  const wide = () => W / H > 1.05;
  const smudge = { pos: [0, 0, 0], f: [0, 1, 0], tv: .5, sx: 0, sy: 0 };
  function pose(v) {
    const a = W / H, s = scenes[VIEWS[v]] || scenes.hall; if (!s) return smudge;
    const m = s.m, cover = Math.min(s.tv, s.th / a);
    if (v === "door") return { pos: m.pos, f: V.norm(V.add(s.b.f, [0, 0, a > 1 ? .06 : 0])), tv: cover * .95, sx: 0, sy: 0 };
    if (v === "rum") return { pos: m.pos, f: V.norm(V.add(s.b.f, [0, 0, a > 1 ? -.20 : 0])), tv: cover * .86, sx: 0, sy: 0 };
    if (v === "reol") { const p = V.add(m.pos, [-.42, 1.55, 0]); return { pos: p, f: V.norm(V.sub([-2.1, 3.64, 1.62], p)), tv: cover * .5, sx: 0, sy: 0 }; }
    if (v === "stol") { const sy = clamp((inset.bottom - inset.top) / H, 0, .5), tv = Math.min(s.tv * .90 / (1 + sy), s.th * .93 / a); return { pos: m.pos, f: V.norm(V.mix(s.b.f, V.norm(V.sub([.80, 1.2, .86], m.pos)), clamp((1.1 - a) / .5))), tv, sx: 0, sy: sy * .8 }; }
    // pulten: én side ad gangen på en smal skærm, hele opslaget på en bred
    const both = wide(), mb = kasse ? .1215 : PW * .5, ph = kasse ? .318 : PH, o = both ? 0 : side === "L" ? -mb * K : mb * K, pos = m.pos, c = BM([0, 0, .03]), d = V.sub([pos[0], c[1], c[2]], pos), l = V.len(d);
    const hw = (kasse ? both ? .485 : .250 : both ? PW * 2.16 : PW * 1.10) * K / 2, free = Math.max(.35, (H - inset.top - inset.bottom) / H), tv = Math.min(Math.max(hw / l / a, ph * K * .525 / l / free), s.tv * .8, s.th * .95 / a);
    return { pos, f: V.norm(d), tv, sx: (pos[0] - o) / l / tv / a, sy: (inset.bottom - inset.top) / H }; // siden forskydes i linsen, så den står lige
  }
  function blend(a, b, t) { return { pos: V.mix(a.pos, b.pos, t), f: V.norm(V.mix(a.f, b.f, t)), tv: mix(a.tv, b.tv, t), sx: mix(a.sx, b.sx, t), sy: mix(a.sy, b.sy, t) }; }
  function drej(f, yaw, pitch) { const b = basis(f), g = V.norm(V.add(b.f, b.r, Math.tan(yaw))), q = basis(g); return V.norm(V.add(g, q.u, Math.tan(pitch))); }
  function inden(c, f, s) { // holder synsfeltet sig inden for det beregnede billede?
    const b = basis(f), a = W / H; return [-1, 1].every(x => [-1, 1].every(y => { const d = V.add(V.add(b.f, b.r, (x - c.sx) * c.tv * a), b.u, (y - c.sy) * c.tv), w = V.dot(d, s.b.f); return w > 0 && Math.abs(V.dot(d, s.b.r) / w) < s.th * .985 && Math.abs(V.dot(d, s.b.u) / w) < s.tv * .985; })); }
  function graense(c, s, yaw, tegn, max, op) { if (!tegn) return 0; let lo = 0, hi = max; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; inden(c, op ? drej(c.f, yaw, tegn * m) : drej(c.f, tegn * m, 0), s) ? lo = m : hi = m; } return lo; }
  function matrix(c) {
    const b = basis(c.f), a = W / H, n = .04, f = 40, A = (f + n) / (f - n), B = -2 * f * n / (f - n), r0 = V.add(b.r.map(x => x / (c.tv * a)), b.f, c.sx), r1 = V.add(b.u.map(x => x / c.tv), b.f, c.sy), r2 = b.f.map(x => x * A);
    return new Float32Array([r0[0], r1[0], r2[0], b.f[0], r0[1], r1[1], r2[1], b.f[1], r0[2], r1[2], r2[2], b.f[2], -V.dot(r0, c.pos), -V.dot(r1, c.pos), -V.dot(b.f, c.pos) * A + B, -V.dot(b.f, c.pos)]);
  }

  // ---------- tegning ----------
  function drawScene(v, M, { alpha = 1, part = 0, warm = 0, cut = -99, lum = 1, open = 0 } = {}) {
    const s = scenes[v]; if (!s) return; const { p, u } = P.scene; gl.useProgram(p); const n = part ? s.leafs : s.count; gl.bindVertexArray(part ? s.leaf : s.vao);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.c); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s.d);
    gl.uniform1i(u.uC, 0); gl.uniform1i(u.uD, 1); gl.uniform2i(u.uG, s.m.gw, s.m.gh); gl.uniform2f(u.uZ, s.m.zn, s.m.zf); gl.uniform3fv(u.uP, s.m.pos); gl.uniform3fv(u.uF, s.b.f); gl.uniform3fv(u.uR, s.b.r); gl.uniform3fv(u.uU, s.b.u); gl.uniform2f(u.uT, s.th, s.tv);
    gl.uniformMatrix4fv(u.uM, false, M); gl.uniform1i(u.uPart, part); gl.uniform1f(u.uOpen, open); gl.uniform1f(u.uA, alpha); gl.uniform1f(u.uLum, lum); gl.uniform1f(u.uWarm, warm); gl.uniform1f(u.uCut, cut); gl.uniform1i(u.uDoor, v === "hall" && open + warm > 0 ? 1 : 0);
    if (alpha < 1) { gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); }
    gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  function drawPage(o, M, t, { alpha = 1, paper = 0, turn = 0, flip = 0, shade = 0, inkA = 1 } = {}) {
    const { p, u } = P.page; gl.useProgram(p); gl.bindVertexArray(o.vao); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, scenes.desk.c);
    gl.uniform1i(u.uInk, 0); gl.uniform1i(u.uC, 1); gl.uniformMatrix4fv(u.uM, false, M); gl.uniform1f(u.uA, alpha); gl.uniform1f(u.uPaper, paper); gl.uniform1f(u.uT, turn); gl.uniform1f(u.uFlip, flip); gl.uniform1f(u.uSh, shade); gl.uniform1f(u.uInkA, inkA);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawElements(gl.TRIANGLES, o.count, gl.UNSIGNED_SHORT, 0); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  function drawBook(M, alpha) {
    if (kasse) return drawKasse(M, alpha);
    if (!ink.L || !geo.L || !scenes.desk) return; gl.disable(gl.DEPTH_TEST);
    const t = book.turn, p = t ? t.p : 0, sh = t ? .5 * Math.sin(Math.PI * p) : 0;
    drawPage(geo.L, M, ink.L, { alpha, flip: 1, shade: sh * smooth(.35, 1, p) }); drawPage(geo.R, M, ink.R, { alpha, shade: sh * smooth(.65, 0, p) });
    if (t) { sheet(p); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); drawPage(geo.sheet, M, ink.F, { alpha, paper: 1, turn: p }); gl.cullFace(gl.FRONT); drawPage(geo.sheet, M, ink.B, { alpha, paper: 1, turn: p, flip: 1 }); gl.disable(gl.CULL_FACE); }
    gl.enable(gl.DEPTH_TEST);
  }
  function drawDots(M, tv, list, col, soft, depth = true) {
    if (!list.length) return; const { p, u } = P.dot; gl.useProgram(p); gl.bindVertexArray(geo.dots.vao); gl.bindBuffer(gl.ARRAY_BUFFER, geo.dots.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(list.flat()));
    gl.uniformMatrix4fv(u.uM, false, M); gl.uniform1f(u.uPx, canvas.height / 2 / tv); gl.uniform3fv(u.uCol, col); gl.uniform1f(u.uSoft, soft);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); if (!depth) gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.POINTS, 0, list.length); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const flakes = (n, b) => Array.from({ length: n }, () => ({ x: mix(b[0], b[1], rnd()), y: mix(b[2], b[3], rnd()), z: mix(b[4], b[5], rnd()), v: mix(.28, .55, rnd()), s: mix(.010, .022, rnd()), f: rnd() * 6.3, b }));
  const snowOut = flakes(260, [-2.6, 2.6, -8.7, -4.95, -.2, 4.6]), snowWin = flakes(170, [-.95, .95, 4.55, 5.2, .8, 6]), motes = flakes(46, [-1.5, 1.6, -1.8, 2.6, .8, 3.4]);
  function snow(list, t, k = 1) { return list.map(o => { const h = o.b[5] - o.b[4], z = o.b[4] + (((o.z - o.b[4] - t * o.v) % h) + h) % h; return [o.x + Math.sin(t * .7 + o.f) * .09, o.y, z, o.s, k * (.55 + .4 * Math.sin(o.f * 3))]; }); }
  const HANG = [[-.95, .9, 4.84], [.85, .2, 5.59], [-.35, 2, 6.09], [1.3, 1.9, 4.49], [-1.55, 2.1, 5.54], [.3, 1.1, 6.64], [-.62, -.35, 6.04], [1.75, .9, 6.34], [.02, 2.6, 4.69], [-1.35, .2, 6.74]];
  const flick = (t, i) => .82 + .12 * Math.sin(t * 7.3 + i * 2.1) * Math.sin(t * 3.1 + i) + .06 * Math.sin(t * 17 + i * 5);

  function frame(now) {
    requestAnimationFrame(frame); if (document.hidden || !gl || gl.isContextLost() || !ready || !awake()) return;
    const rolig = !move && !door.run && !grab && !book.turn && !(kasse && (kasse.anim || kasse.turn || kasse.fart)) && Math.abs(look.x - look.tx) + Math.abs(look.y - look.ty) < .002; if (rolig && (skip = !skip)) return; draw(now / 1000); // halv fart, når intet flytter sig
  }
  let shelfUp = false, skip = false; const awake = () => !(shelfUp && !move);
  function draw(t) {
    if (!scenes.hall) return; const time = calm ? 3 : t;
    if (kasse?.fart) { kasse.spin += kasse.fart; kasse.fart *= .985; if (Math.abs(kasse.fart) < .004) { const r = kasse.spin / (2 * Math.PI), m = (Math.ceil(r) - r) * 2 * Math.PI; kasse.fart = m > .012 ? Math.max(.004, m * .03) : 0; if (!kasse.fart) kasse.spin = 0; } } // skiven løber ud og lander med teksten vandret
    look.x += (look.tx - look.x) * .10; look.y += (look.ty - look.y) * .10;
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.022, .014, .010, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    let cam, base = view, over = null, fade = 0, open = door.open;
    if (door.run) { const r = door.run; r.p = clamp((t - (r.t0 ??= t)) / r.d); door.open = open = smooth(.02, .46, r.p) ** .9; const A = pose("door"), Mi = scenes.mid ? { pos: [0, -6.0, 1.5], f: V.norm([0, 1.55, -.05]), tv: Math.min(scenes.mid.tv, scenes.mid.th / (W / H)) * .92, sx: 0, sy: 0 } : A, B = pose("rum");
        const e = r.p, k = smooth(.10, .98, e); cam = k < .5 ? blend(A, Mi, k * 2) : blend(Mi, B, k * 2 - 1); // jævn fart gennem midterpunktet
        base = "door"; fade = smooth(.60, .80, e); if (r.p >= 1) { door.run = null; view = "rum"; r.done(); } }
    else if (move) { const m = move; m.p = clamp((t - (m.t0 ??= t)) / m.d); const e = smooth(0, 1, m.p); cam = blend(m.from, pose(m.to), e); base = m.view; if (VIEWS[m.to] !== VIEWS[m.view]) { over = m.to; fade = smooth(.38, .86, m.p); } if (m.p >= 1) { view = m.to; move = null; base = view; over = null; fade = 0; m.done(); } }
    else cam = pose(view);
    // se sig omkring
    const s = scenes[VIEWS[base]], a = W / H; if (s && !door.run) {
      const flad = base === "pult" || base === "reol", idle = calm ? 0 : base === "door" ? .35 : 1;
      const k = move ? 1 - Math.abs(smooth(0, 1, move.p)) : 1, lx = (look.x + idle * .13 * Math.sin(t * .31)) * k, ly = (look.y + idle * .12 * Math.sin(t * .23 + 1)) * k, b = basis(cam.f), sw = base === "pult" ? .003 : base === "door" ? .14 : .020;
      const X = clamp(lx, -1, 1), Y = clamp(ly, -1, 1), yaw = flad ? X * .010 : X * graense(cam, s, 0, Math.sign(X), .62), pitch = flad ? Y * .006 : Y * graense(cam, s, yaw, Math.sign(Y), .16, true);
      cam = { ...cam, pos: V.add(V.add(cam.pos, b.r, clamp(lx, -1, 1) * sw), b.u, clamp(ly, -1, 1) * sw * .5), f: drej(cam.f, yaw, pitch) };
    }
    api.cam = cam; const M = api.M = matrix(cam), lum = calm ? 1 : 1 + .012 * Math.sin(t * 6.1) * Math.sin(t * 2.3);
    if (base === "door") {
      if (cam.pos[1] < -4.5) drawScene("hall", M, { warm: open * .5 }); if (open > 0) { drawScene("hall", M, { part: 1, open }); drawScene("hall", M, { part: 2, open }); }
      if (open > .001) drawScene("mid", M, { cut: -4.24, lum: mix(.75, 1, open) });
      const v = 1 - smooth(-6.2, -5, cam.pos[1]); drawDots(M, cam.tv, snow(snowOut, time, v), [.62, .68, .8], 1.6);
      if (v > 0) drawDots(M, cam.tv, [-1.33, 1.33].map((x, i) => [x, -5.0, 2.16, 1.5, .17 * flick(time, i) * v]), [1, .62, .3], 2.6, false);
      if (fade > 0) { drawScene("over", M, { alpha: Math.min(fade, .9999) }); drawBook(M, fade); if (fade > .95) roomLight(M, cam, time, (fade - .95) * 20); }
    } else {
      drawScene(VIEWS[base], M, { lum }); if (VIEWS[base] === "over") { drawBook(M, 1); roomLight(M, cam, time, 1 - fade); } if (base === "pult") { drawBook(M, 1); candle(M, cam, time, 1); } if (base === "stol") lamp(M, cam, time, 1 - fade);
      if (over) { drawScene(VIEWS[over], M, { alpha: Math.min(fade, .9999) }); if (over === "pult") { drawBook(M, fade); candle(M, cam, time, fade); } if (VIEWS[over] === "over") { drawBook(M, fade); roomLight(M, cam, time, fade); } if (over === "stol") lamp(M, cam, time, fade); }
    }
  }
  function roomLight(M, cam, t, k) { if (k <= 0) return; drawDots(M, cam.tv, snow(snowWin, t, k * .8), [.62, .72, .9], 1.5); drawDots(M, cam.tv, HANG.map((h, i) => [...h, .62, .30 * k * flick(t, i)]), [1, .6, .27], 2.4, false); candle(M, cam, t, k);
    drawDots(M, cam.tv, motes.map(o => [o.x + Math.sin(t * .11 + o.f) * .25, o.y + Math.cos(t * .09 + o.f * 2) * .25, o.z + Math.sin(t * .07 + o.f * 3) * .2, .012, k * .16 * (.5 + .5 * Math.sin(t * .5 + o.f * 4))]), [1, .8, .5], 1.4); }
  const candle = (M, cam, t, k) => drawDots(M, cam.tv, [[.44, -1.97, 1.085, .34, .34 * k * flick(t, 3)]], [1, .62, .28], 2.6, false);
  const lamp = (M, cam, t, k) => { drawDots(M, cam.tv, snow(snowWin, t, k * .8), [.62, .72, .9], 1.5); drawDots(M, cam.tv, [[.42, 1.55, 1.08, 1.1, .12 * k]], [1, .7, .38], 2.2, false); };

  // ---------- størrelse og berøring ----------
  function size() { const r = stage.getBoundingClientRect(); W = r.width || 1; H = r.height || 1; dpr = Math.min(devicePixelRatio || 1, 2.5); const w = Math.round(W * dpr), h = Math.round(H * dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
  let grab = null;
  canvas.addEventListener("pointerdown", e => { grab = { x: e.clientX, y: e.clientY, lx: look.tx, ly: look.ty, far: 0, id: e.pointerId }; try { canvas.setPointerCapture(e.pointerId); } catch {} });
  canvas.addEventListener("pointermove", e => { if (!grab || grab.id !== e.pointerId) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.far = Math.max(grab.far, Math.hypot(dx, dy)); grab.dx = dx; if (view !== "pult") { look.tx = clamp(grab.lx - dx / (Math.min(W, 700) * .42), -1, 1); look.ty = clamp(grab.ly + dy / (H * .4), -1, 1); } });
  canvas.addEventListener("pointerup", e => { if (!grab) return; const g = grab; grab = null; if (g.far < 9) { if (!api.snur(e.clientX, e.clientY)) api.onTap?.(ram(e.clientX, e.clientY)); } else if (view === "pult" && Math.abs(g.dx || 0) > 36) api.onSwipe?.(g.dx < 0 ? 1 : -1); });
  canvas.addEventListener("pointercancel", () => { grab = null; });
  function ram(x, y) { // hvad ligger under fingeren?
    if (view !== "rum" || !api.cam) return view; const c = api.cam, b = basis(c.f), r = stage.getBoundingClientRect(), nx = (x - r.left) / W * 2 - 1, ny = 1 - (y - r.top) / H * 2, d = V.norm(V.add(V.add(b.f, b.r, (nx - c.sx) * c.tv * W / H), b.u, (ny - c.sy) * c.tv));
    if (d[2] < 0) { const k = (.82 - c.pos[2]) / d[2], p = V.add(c.pos, d, k); if (Math.abs(p[0]) < 1.15 && p[1] < -1.75) return "pult"; }
    const q = V.sub([.95, 1.25, .62], c.pos), h = V.dot(q, d); return V.len(V.sub(q, V.add([0, 0, 0], d, h))) < .62 ? "stol" : "reol";
  }

  const api = {
    cam: null, M: null, onTap: null, onSwipe: null, calm,
    get view() { return view; }, get side() { return side; }, wide,
    async load(m, step) { meta = m; if (!start()) return false; size(); addEventListener("resize", size); new ResizeObserver(size).observe(stage); await hent("hall"); ready = true; requestAnimationFrame(frame); return true; },
    async rest(step) { let n = 0; const list = ["mid", "over", "desk", "chair"]; await Promise.all(list.map(v => hent(v).then(() => step(++n / list.length)))); },
    inset(o) { inset = o; },
    enter(kort) { return new Promise(done => { door.run = { d: calm ? .02 : kort ? 2.2 : 6.2, done, p: 0 }; }); },
    skip() { if (door.run) door.run.d = .01; },
    go(to, ms = 1500) { if (!ready) { view = to; return Promise.resolve(); } shelfUp = false; look.tx = look.ty = 0; return new Promise(done => { const from = move || door.run ? api.cam : { ...pose(view) }; if (move) move.done(); door.run = null; move = { from, view, to, d: calm ? .02 : ms / 1000, p: 0, done }; }); },
    shelf(on) { shelfUp = on; },
    // ---- kassetten: forside, venstre ark og skive som billeder. lukket: ligger med coveret op, til aabn() kaldes
    kasse(src, { lukket = false, papir = false } = {}) { const gl0 = kasse; kasse = { src, papir, tex: {}, p: lukket ? 0 : 1, spin: 0, fart: 0, turn: null, anim: false }; if (gl) { for (const k in src) kasse.tex[k] = texture(src[k]); if (gl0) for (const k in gl0.tex) gl.deleteTexture(gl0.tex[k]); } },
    get lukket() { return !!kasse && kasse.p < 1; },
    async aabn() { const k = kasse; if (!k || k.p >= 1 || k.anim) return; k.anim = true; const from = pose("pult"); if (side !== "L") { side = "L"; if (view === "pult" && !wide() && !move) move = { from, view: "pult", to: "pult", d: calm ? .02 : 1.15, p: 0, done() {} }; } if (!calm) k.fart = .06; await loeb(1150, q => { k.p = q; }); k.p = 1; k.anim = false; },
    async vend(dir, left, papir = true) { const k = kasse; if (!k || !gl) return; k.p = 1; const gammel = k.tex.left, ny = texture(left); k.src.left = left; k.turn = { p: dir > 0 ? 0 : 1, T: dir > 0 ? gammel : ny, papir: dir > 0 ? k.papir : papir }; if (dir > 0) { k.tex.left = ny; k.papir = papir; } await loeb(800, q => { const e = q * q * (3 - 2 * q); k.turn.p = dir > 0 ? e : 1 - e; }); k.tex.left = ny; k.papir = papir; k.turn = null; gl.deleteTexture(gammel); },
    snur(x, y) { if (!kasse || kasse.p < 1 || calm || !api.cam || view !== "pult") return false; const r = stage.getBoundingClientRect(), c = BM([.1215, 0, .0336]), e = BM([.1215 + .098, 0, .0336]), M = api.M, pr = p => { const w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return [((M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w + 1) / 2 * W + r.left, (1 - (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w) / 2 * H + r.top]; }, a = pr(c), b = pr(e); if (Math.hypot(x - a[0], y - a[1]) > Math.hypot(b[0] - a[0], b[1] - a[1])) return false; kasse.fart = .22; return true; },
    pages(L, R) { if (kasse) { if (gl) for (const k in kasse.tex) gl.deleteTexture(kasse.tex[k]); kasse = null; } book.L = L; book.R = R; if (gl) { for (const k of ["L", "R"]) if (ink[k]) gl.deleteTexture(ink[k]); ink.L = texture(L, { premul: true }); ink.R = texture(R, { premul: true }); } },
    look(s) { if (s === side) return Promise.resolve(); if (view !== "pult" || wide()) { side = s; return Promise.resolve(); } const from = pose("pult"); side = s; return new Promise(done => { move = { from, view: "pult", to: "pult", d: calm ? .02 : .55, p: 0, done }; }); },
    async turn(dir, L, R) { // dir 1: frem, -1: tilbage
      const old = { L: ink.L, R: ink.R }, a = texture(L, { premul: true }), b = texture(R, { premul: true }); if (dir > 0) { ink.F = old.R; ink.B = a; ink.R = b; } else { ink.F = b; ink.B = old.L; ink.L = a; }
      const t = book.turn = { p: dir > 0 ? 0 : 1 }, from = pose("pult"); side = dir > 0 ? "L" : "R"; if (view === "pult" && !wide()) move = { from, view: "pult", to: "pult", d: calm ? .02 : .95, p: 0, done() {} };
      const t0 = performance.now(), d = calm ? 20 : 950; await new Promise(done => { const s = () => { const q = clamp((performance.now() - t0) / d), e = q * q * (3 - 2 * q); t.p = dir > 0 ? e : 1 - e; if (q < 1) (document.hidden ? setTimeout : requestAnimationFrame)(s); else done(); }; s(); });
      book.turn = null; ink.L = a; ink.R = b; book.L = L; book.R = R; for (const x of [old.L, old.R]) if (x && x !== a && x !== b) gl.deleteTexture(x);
    },
    test: { draw, size, kasseP(p, turn) { kasse.p = p; kasse.anim = p < 1; kasse.turn = turn == null ? null : { p: turn, T: kasse.tex.front }; }, set(o) { if ("view" in o) { view = o.view; move = null; door.run = null; } if ("open" in o) door.open = o.open; if ("side" in o) side = o.side; if ("look" in o) { look.x = look.tx = o.look[0]; look.y = look.ty = o.look[1]; } }, door(p) { door.run = { d: 1, t0: 0, done() {}, p: 0 }; draw(p); }, turnAt(p, L, R) { ink.F = ink.R; ink.B = texture(L, { premul: true }); book.turn = { p }; }, stop() { ready = false; }, go2(from, to, p) { view = from; const f = pose(from); move = { from: f, view: from, to, d: 1, t0: 0, p: 0, done() {} }; draw(p); move = null; view = from; } },
  };
  return api;
})();

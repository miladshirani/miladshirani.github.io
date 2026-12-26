/* A small discrete elastic rod: same energy as the finite element and network codes (L = EI = 1).
   Isotropic and naturally straight, so the twist is uniform and equals the end rotation minus the holonomy of the center line. */
(function (root) {
  "use strict";
  function Rod(n, o) {
    o = o || {}; var S = this; S.n = n; S.l = 1 / n; S.a = o.a || 0.025; S.GJ = 1 / 1.3; S.AE = (o.sf || 10) * 4 / (S.a * S.a);
    S.kc = 4e4 * Math.pow(0.02 / S.a, 1.5) * (o.kf || 20); S.T = 0; S.Phi = 0; S.damp = o.damp || 1; S.seed = 1;
    S.x = new Float64Array(3 * (n + 1)); S.v = new Float64Array(3 * (n + 1)); S.f = new Float64Array(3 * (n + 1)); S.t = new Float64Array(3 * n); S.len = new Float64Array(n);
    S.skip = Math.ceil(4 * S.a / S.l - 1e-9) + 1; S.pairs = new Int32Array(2 * n * n); S.wid = new Float64Array(n * n); S.np = 0; S.age = 1e9; S.psi = 0; S.kin = 0; S.reset();
    var l = S.l; S.m = 0.36 * (4 * S.AE / l * 1.3 + 16 / (l * l * l) + 2e6 * (S.kc * l * l / 100));     /* one mass for all nodes, set for a unit time step */
  }
  var P = Rod.prototype;
  P.rnd = function () { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647 - 0.5; };
  P.reset = function () { for (var i = 0; i <= this.n; i++) { this.x[3 * i] = this.x[3 * i + 1] = 0; this.x[3 * i + 2] = i * this.l; } this.v.fill(0); this.psi = 0; this.age = 1e9; this.kick(1); };
  P.kick = function (s) { var c = []; for (var m = 0; m < 12; m++) c.push(this.rnd()); for (var i = 2; i < this.n - 1; i++) { var u = i / this.n, b = Math.sin(Math.PI * u); for (m = 0; m < 6; m++) { this.x[3 * i] += s * 0.02 * this.a * c[2 * m] * b * Math.sin((m + 1) * Math.PI * u); this.x[3 * i + 1] += s * 0.02 * this.a * c[2 * m + 1] * b * Math.sin((m + 1) * Math.PI * u); } } };
  /* angle by which a frame carried without twist along the rod has turned at the end, unwrapped with the last value */
  P.holonomy = function () {
    var t = this.t, n = this.n, ux = 1, uy = 0, uz = 0, i, k = 0;
    ux = 1 - t[0] * t[0]; uy = -t[0] * t[1]; uz = -t[0] * t[2]; var q = 1 / Math.sqrt(ux * ux + uy * uy + uz * uz); ux *= q; uy *= q; uz *= q;
    for (i = 1; i < n; i++, k += 3) {
      var ax = t[k], ay = t[k + 1], az = t[k + 2], bx = t[k + 3], by = t[k + 4], bz = t[k + 5], c = ax * bx + ay * by + az * bz, d = (ux * bx + uy * by + uz * bz) / (1 + c);
      ux -= d * (ax + bx); uy -= d * (ay + by); uz -= d * (az + bz);
    }
    var ang = Math.atan2(uy, ux), p = this.psi; this.psi = ang + 2 * Math.PI * Math.round((p - ang) / (2 * Math.PI)); return this.psi;
  };
  P.neighbors = function () {
    /* strands further apart along the rod than 4a touch at one diameter.  Closer points only touch when the rod bends to a radius below 0.6a, which stops a tight kink from pulling through itself */
    var n = this.n, x = this.x, D = 2 * this.a, r = D + 0.7 * this.a, r2 = r * r, c = 0, p = this.pairs, w = this.wid;
    for (var i = 0; i <= n; i++) for (var j = i + 8; j <= n; ) { var dx = x[3 * i] - x[3 * j], dy = x[3 * i + 1] - x[3 * j + 1], dz = x[3 * i + 2] - x[3 * j + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 < r2) { w[c >> 1] = j - i < this.skip ? 0.36 * D * D : D * D; p[c++] = i; p[c++] = j; j++; } else j += Math.max(1, Math.floor((Math.sqrt(d2) - r) / (1.15 * this.l))); }
    this.np = c / 2; this.age = 0;
  };
  P.force = function (energy) {
    var n = this.n, l = this.l, x = this.x, f = this.f, t = this.t, L = this.len, AE = this.AE, i, k, E = 0; f.fill(0);
    for (i = 0, k = 0; i < n; i++, k += 3) {
      var ex = x[k + 3] - x[k], ey = x[k + 4] - x[k + 1], ez = x[k + 5] - x[k + 2], e2 = ex * ex + ey * ey + ez * ez, q = Math.sqrt(e2), g = 0.5 * (e2 / (l * l) - 1), s = AE * g / l;
      L[i] = q; t[k] = ex / q; t[k + 1] = ey / q; t[k + 2] = ez / q; f[k] += s * ex; f[k + 1] += s * ey; f[k + 2] += s * ez; f[k + 3] -= s * ex; f[k + 4] -= s * ey; f[k + 5] -= s * ez; if (energy) E += 0.5 * AE * g * g * l;
    }
    var Th = this.Phi - this.holonomy(), M = this.GJ * Th; this.M = M; this.Th = Th; if (energy) { E += 0.5 * this.GJ * Th * Th; this.Et = 0.5 * this.GJ * Th * Th; }
    for (i = 1, k = 3; i < n; i++, k += 3) {
      var ax = t[k - 3], ay = t[k - 2], az = t[k - 1], bx = t[k], by = t[k + 1], bz = t[k + 2], c = ax * bx + ay * by + az * bz, w = 1 + c, h = 4 / (l * w * w), p = 1 / L[i - 1], r = 1 / L[i];
      if (energy) E += 2 / l * (1 - c) / w;
      /* bending: energy (2/l)(1-c)/(1+c) with c the cosine between edges.  twist: moment times change of holonomy, kappa_b/2 per unit length */
      var m = -M / w, cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
      var gx = p * (h * (bx - c * ax) + m * cx), gy = p * (h * (by - c * ay) + m * cy), gz = p * (h * (bz - c * az) + m * cz);
      var qx = r * (h * (ax - c * bx) + m * cx), qy = r * (h * (ay - c * by) + m * cy), qz = r * (h * (az - c * bz) + m * cz);
      f[k - 3] -= gx; f[k - 2] -= gy; f[k - 1] -= gz; f[k] += gx - qx; f[k + 1] += gy - qy; f[k + 2] += gz - qz; f[k + 3] += qx; f[k + 4] += qy; f[k + 5] += qz;
    }
    if (this.age > 0.33 * this.a) this.neighbors();                                   /* the list is renewed before any strand can have closed its margin */
    var DD = 4 * this.a * this.a, K = 2 * this.kc * l * l, pr = this.pairs, Ec = 0;
    for (i = 0; i < 2 * this.np; i += 2) {
      var u = 3 * pr[i], y = 3 * pr[i + 1], dx = x[u] - x[y], dy = x[u + 1] - x[y + 1], dz = x[u + 2] - x[y + 2], d2 = dx * dx + dy * dy + dz * dz, D2 = this.wid[i >> 1];
      if (d2 < D2) { var b = 1 - d2 / D2, b4 = 3000 * b * b * b * b, z = K * b * 4 / D2 * (1 + 3 * Math.min(b4, 25));   /* stiffer once strands overlap deeply, so they cannot pass through each other */
        f[u] += z * dx; f[u + 1] += z * dy; f[u + 2] += z * dz; f[y] -= z * dx; f[y + 1] -= z * dy; f[y + 2] -= z * dz; if (energy) Ec += K * b * b * (1 + b4); }
    }
    /* the grips are long shafts on the axis: coils cannot slip over the ends */
    var zn = x[3 * n + 2], Kw = 20 * K * 4 / DD; for (i = 2; i < n - 1; i++) { k = 3 * i; if (x[k + 2] < 0 || x[k + 2] > zn) { var ro = Math.min(1, Math.min(i, n - i) * l / (4 * this.a)), R2 = DD * ro * ro, rr = x[k] * x[k] + x[k + 1] * x[k + 1]; if (rr < R2) { var bb = (1 - rr / R2) * Kw; f[k] += bb * x[k]; f[k + 1] += bb * x[k + 1]; } } }
    f[3 * n + 2] += this.T; if (this.hold) { this.R = -f[3 * n + 2]; f[3 * n + 2] = 0; } if (this.pins) for (i = 0; i < this.pins.length; i++) { k = 3 * this.pins[i]; f[k] = f[k + 1] = f[k + 2] = 0; } f[0] = f[1] = f[2] = 0; f[3] = f[4] = 0; f[3 * n - 3] = f[3 * n - 2] = 0; f[3 * n] = f[3 * n + 1] = 0;
    if (energy) { this.Ec = Ec; this.E = E + Ec - this.T * x[3 * n + 2]; } return this.E;
  };
  P.step = function (k) {
    var N = 3 * (this.n + 1), x = this.x, v = this.v, f = this.f, cap = 0.012 * this.a, im = 1 / this.m, d, i;
    while (k--) { this.force(false); d = 1 - this.damp * 6e-4; var s = 0, mx = 0, q; for (i = 0; i < N; i++) { q = d * (v[i] + im * f[i]); if (q > cap) q = cap; else if (q < -cap) q = -cap; v[i] = q; x[i] += q; q *= q; s += q; if (q > mx) mx = q; } this.kin = s; this.age += 1.75 * Math.sqrt(mx); }
  };
  P.residual = function () { var s = 0; for (var i = 0; i < this.f.length; i++) s = Math.max(s, Math.abs(this.f[i])); return s; };
  P.lateral = function () { var m = 0; for (var i = 0; i <= this.n; i++) m = Math.max(m, Math.hypot(this.x[3 * i], this.x[3 * i + 1])); return m; };
  P.writhe = function () { return this.psi / (2 * Math.PI); };
  root.Rod = Rod; if (typeof module !== "undefined") module.exports = Rod;
})(typeof window !== "undefined" ? window : globalThis);
/* Twist-and-tension toy: runs the live rod above, draws it with WebGL, and shows where the state sits on the map of shapes. */
(function () {
  "use strict";
  var box = document.getElementById("rodToy"); if (!box) return;
  var N = 140, TAU = 2 * Math.PI, $ = function (s) { return box.querySelector(s); };
  var cv = $(".rt-view"), map = $(".rt-map"), sTw = $("#rtTwist"), sTe = $("#rtTension"), oTw = $("#rtTwistOut"), oTe = $("#rtTensionOut"), name = $(".rt-name"), say = $(".rt-say"), rd = box.querySelectorAll(".rt-read b");
  var gl = cv.getContext("webgl", { antialias: true, alpha: false }); if (!gl) { box.classList.add("rt-off"); return; }
  var rod = new window.Rod(N), a = rod.a, want = { turns: 0, tt: 0.05 }, live = true, seen = false, view = 0, viewSet = false, drop = 0, snapView = true, quiet = 0, tick = 0;

  /* ---------- drawing ---------- */
  var VS = "attribute vec3 p,n;attribute vec3 q;uniform vec4 cam;varying vec3 vn;varying vec3 vq;varying float u;void main(){vn=n;vq=q;u=p.z;gl_Position=vec4((p.x-cam.x)*cam.z,(p.y-cam.y)*cam.w,-p.z*1.6,1.);}";
  var FS = "precision highp float;varying vec3 vn;varying vec3 vq;varying float u;uniform float rng;" +
    "vec3 inferno(float t){const vec3 c0=vec3(.0002189,.0016510,-.0194809),c1=vec3(.1065134,.5639564,3.9327124),c2=vec3(11.6024931,-3.9728540,-15.9423941),c3=vec3(-41.7039961,17.4363989,44.3541452),c4=vec3(77.1629357,-33.4023589,-81.8073093),c5=vec3(-71.3194282,32.6260643,73.2095199),c6=vec3(25.1311262,-12.2426689,-23.0703250);return c0+t*(c1+t*(c2+t*(c3+t*(c4+t*(c5+t*c6)))));}" +
    "void main(){vec3 n=normalize(vn);vec3 l=normalize(vec3(-.35,.75,.62));vec3 l2=normalize(vec3(.6,-.5,.5));float d=max(dot(n,l),0.),f=max(dot(n,l2),0.);vec3 h=normalize(l+vec3(0.,0.,1.));float sp=pow(max(dot(n,h),0.),42.);" +
    "vec3 c;float ang=abs(atan(vq.y,vq.x));if(vq.z>.5){c=vec3(.36,.41,.52);float m=1.-smoothstep(.10,.16,ang);c=mix(c,vec3(.93,.95,1.),m);}else{c=clamp(inferno(clamp(.5+.5*u/rng,.06,.97)),0.,1.);float w=fwidth(ang)+.02;float m=1.-smoothstep(.20-w,.20+w,ang);c=mix(c,vec3(.96,.98,1.),m*.95);}" +
    "c=pow(c,vec3(1.6))*(.30+.95*d+.22*f)+vec3(.16)*sp;float rim=1.-max(n.z,0.);c*=1.-.45*rim*rim;gl_FragColor=vec4(pow(c,vec3(1./1.6)),1.);}";
  if (!gl.getExtension("OES_standard_derivatives")) FS = FS.replace("fwidth(ang)", ".03"); else FS = "#extension GL_OES_standard_derivatives : enable\n" + FS;
  function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  var FINE = 3, RING = 20, NR = N * FINE + 1, GR = 5, rows = NR + 2 * GR, V = new Float32Array(rows * (RING + 1) * 9), ix = [], i, j;
  function quads(r0, r1) { for (var r = r0; r < r1; r++) for (var k = 0; k < RING; k++) { var A = r * (RING + 1) + k, B = A + RING + 1; ix.push(A, B, A + 1, A + 1, B, B + 1); } }
  quads(0, NR - 1); quads(NR, NR + GR - 1); quads(NR + GR, NR + 2 * GR - 1);
  var vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, V.byteLength, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
  [["p", 0], ["n", 12], ["q", 24]].forEach(function (t) { var l = gl.getAttribLocation(pr, t[0]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 36, t[1]); });
  var uCam = gl.getUniformLocation(pr, "cam"), uR = gl.getUniformLocation(pr, "rng"); gl.enable(gl.DEPTH_TEST); gl.clearColor(8 / 255, 13 / 255, 26 / 255, 1);
  var CX = new Float64Array(3 * NR), CS = [], SN = []; for (i = 0; i <= RING; i++) { CS.push(Math.cos(TAU * i / RING)); SN.push(Math.sin(TAU * i / RING)); }
  function ring(row, px, py, pz, ux, uy, uz, vx, vy, vz, r, grip, nx, ny, nz, ca, sa) {
    /* rod frame (x, y lateral, z along the wire) is shown with z to the right, the lateral plane turned by `view`, and depth toward the reader */
    var o = row * (RING + 1) * 9; for (var k = 0; k <= RING; k++, o += 9) {
      var c = CS[k], s = SN[k], mx = c * ux + s * vx, my = c * uy + s * vy, mz = c * uz + s * vz, X = px + r * mx, Y = py + r * my, Z = pz + r * mz;
      V[o] = Z; V[o + 1] = X; V[o + 2] = Y; V[o + 3] = mz; V[o + 4] = mx; V[o + 5] = my; V[o + 6] = c; V[o + 7] = s; V[o + 8] = grip;
    }
  }
  function mesh() {
    var x = rod.x, z0 = -x[3 * N + 2] / 2, cg = Math.cos(view), sg = Math.sin(view), k, m;
    for (i = 0; i < N; i++) for (m = 0; m < FINE; m++) { var t = m / FINE, t2 = t * t, t3 = t2 * t, w0 = 0.5 * (-t3 + 2 * t2 - t), w1 = 0.5 * (3 * t3 - 5 * t2 + 2), w2 = 0.5 * (-3 * t3 + 4 * t2 + t), w3 = 0.5 * (t3 - t2), q = 3 * (i * FINE + m); for (k = 0; k < 3; k++) { var b = x[3 * i + k], c = x[3 * i + 3 + k], p = i ? x[3 * i - 3 + k] : 2 * b - c, d = i < N - 1 ? x[3 * i + 6 + k] : 2 * c - b; CX[q + k] = w0 * p + w1 * b + w2 * c + w3 * d; } }
    for (k = 0; k < 3; k++) CX[3 * (NR - 1) + k] = x[3 * N + k];
    for (i = 0; i < NR; i++) { var X = CX[3 * i], Y = CX[3 * i + 1]; CX[3 * i] = cg * X - sg * Y; CX[3 * i + 1] = sg * X + cg * Y; CX[3 * i + 2] += z0; }
    var ux = 1, uy = 0, uz = 0, px = 0, py = 0, pz = 1, Th = rod.Th || 0;
    for (i = 0; i < NR; i++) {
      var A = 3 * Math.max(0, i - 1), B = 3 * Math.min(NR - 1, i + 1), tx = CX[B] - CX[A], ty = CX[B + 1] - CX[A + 1], tz = CX[B + 2] - CX[A + 2], h = 1 / Math.sqrt(tx * tx + ty * ty + tz * tz); tx *= h; ty *= h; tz *= h; if (i === 0 || i === NR - 1) { tx = ty = 0; tz = 1; }
      var g = (ux * tx + uy * ty + uz * tz) / (1 + px * tx + py * ty + pz * tz); ux -= g * (px + tx); uy -= g * (py + ty); uz -= g * (pz + tz); px = tx; py = ty; pz = tz;
      var vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux, al = Th * i / (NR - 1) + 1.57, ca = Math.cos(al), sa = Math.sin(al);
      ring(i, CX[3 * i], CX[3 * i + 1], CX[3 * i + 2], ca * ux + sa * vx, ca * uy + sa * vy, ca * uz + sa * vz, ca * vx - sa * ux, ca * vy - sa * uy, ca * vz - sa * uz, a, 0);
    }
    /* grips: two short shafts, the right one turns with the applied twist */
    var pr0 = [[0.055, 0], [0.055, 1.75], [0.05, 1.9], [0.004, 1.9], [0, 1.0]];
    for (i = 0; i < GR; i++) { var P = rod.Phi + 1.57; ring(NR + i, 0, 0, z0 - pr0[i][0], 0, 1, 0, -1, 0, 0, a * pr0[i][1], 1); ring(NR + GR + i, 0, 0, -z0 + pr0[i][0], Math.cos(P), Math.sin(P), 0, -Math.sin(P), Math.cos(P), 0, a * pr0[i][1], 1); }
  }
  function draw() {
    var r = Math.min(2, window.devicePixelRatio || 1), W = Math.round(cv.clientWidth * r), H = Math.round(cv.clientHeight * r); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    mesh(); gl.viewport(0, 0, W, H); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, V); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    var sx = 2 / 1.2; var hh = 0.6 * H / W, reach = rod.lateral() / a, goal = Math.max(0, Math.min(1, (reach - 3) / 6)); drop += snapView ? goal - drop : 0.05 * (goal - drop); snapView = false; gl.uniform4f(uCam, 0, -drop * (hh - 0.09), sx, sx * W / H); gl.uniform1f(uR, 0.06); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
  }

  /* ---------- map of shapes, from runs that start straight and add twist at fixed tension ---------- */
  var MT = 19, MY = 1.02, gj = 1 / 1.3;
  function critical(tt) { var T = tt / a / a, l = 1; for (var k = 0; k < 30; k++) l -= (rod.AE * 0.5 * (l * l - 1) * l - T) / (rod.AE * (1.5 * l * l - 0.5)); return 2 * Math.sqrt(T * l + Math.PI * Math.PI) / gj / TAU; }
  function chart() {
    var r = Math.min(2, window.devicePixelRatio || 1), w = map.clientWidth, h = map.clientHeight; if (!w) return; map.width = w * r; map.height = h * r; var c = map.getContext("2d"); c.scale(r, r);
    var L = 40, B = 28, R = 8, T = 8, X = function (t) { return L + (w - L - R) * t / MY; }, Y = function (t) { return h - B - (h - B - T) * t / MT; }, x, k, mono = " 'IBM Plex Mono', monospace";      /* tension across, twist upward */
    c.fillStyle = "#0e1526"; c.fillRect(L, T, w - L - R, h - B - T);
    function reg(lo, hi, col) { c.beginPath(); for (k = 0; k <= 40; k++) { x = lo + (hi - lo) * k / 40; c.lineTo(X(x), Y(Math.min(MT, critical(x)))); } c.lineTo(X(hi), Y(MT)); c.lineTo(X(lo), Y(MT)); c.closePath(); c.fillStyle = col; c.fill(); }
    var g = c.createLinearGradient(X(0.47), 0, X(0.63), 0); g.addColorStop(0, "#7a2a63"); g.addColorStop(1, "#c96a2b"); reg(0, 0.47, "#7a2a63"); reg(0.63, MY, "#c96a2b"); reg(0.469, 0.631, g);
    c.textAlign = "center"; c.font = "500 11px" + mono; c.fillStyle = "rgba(233,237,247,.92)"; c.fillText("supercoil", X(0.22), Y(13.5)); c.fillText("solenoid", X(0.84), Y(17.6)); c.fillStyle = "rgba(200,208,226,.8)"; c.fillText("straight", X(0.72), Y(5));
    c.fillStyle = "rgba(200,208,226,.75)"; c.font = "10px" + mono; [0, 0.5, 1].forEach(function (t) { c.fillText(t, X(t), h - B + 13); }); c.fillText("tension", X(0.75), h - B + 13); c.textAlign = "right"; [0, 5, 10, 15].forEach(function (t) { c.fillText(t, L - 6, Y(t) + 3); }); c.save(); c.translate(11, (Y(0) + Y(MT)) / 2); c.rotate(-Math.PI / 2); c.textAlign = "center"; c.fillText("twist, turns", 0, 0); c.restore();
    var u = rod.Phi / TAU, v = rod.T * a * a; if (Math.abs(want.turns - u) + Math.abs(want.tt - v) > 0.02) { c.strokeStyle = "rgba(255,255,255,.55)"; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(X(v), Y(u)); c.lineTo(X(want.tt), Y(want.turns)); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(X(want.tt), Y(want.turns), 5, 0, TAU); c.stroke(); }
    c.beginPath(); c.arc(X(v), Y(u), 5, 0, TAU); c.fillStyle = "#fff"; c.fill(); c.lineWidth = 2; c.strokeStyle = "#080d1a"; c.stroke();
    map._f = function (e) { var b = map.getBoundingClientRect(); return { turns: Math.max(0, Math.min(MT, (h - B - (e.clientY - b.top)) / (h - B - T) * MT)), tt: Math.max(0.02, Math.min(1, (e.clientX - b.left - L) / (w - L - R) * MY)) }; };
  }

  /* ---------- words and numbers ---------- */
  var last = "";
  function report() {
    var W = Math.abs(rod.writhe()), lat = rod.lateral() / a, z = rod.x[3 * N + 2], st, tx;
    if (W < 0.12) { st = rod.Phi < 0.3 ? "Straight" : "Twisted, still straight"; tx = "All of the rotation is stored as twist along the wire."; }
    else if (lat < 2.6) { st = "Solenoid"; tx = "The pull keeps the loop closed, so the wire coils tightly around its own axis."; }
    else if (lat < 9) { st = "Coil with loops"; tx = "Between the two: part of the wire coils, part of it folds into loops."; }
    else { st = "Supercoil"; tx = "The wire folds back and its two halves wind around each other."; }
    if (st !== last) { name.textContent = st; say.textContent = tx; last = st; }
    rd[0].textContent = (rod.Phi / TAU).toFixed(1); rd[1].textContent = W.toFixed(1); rd[2].textContent = (rod.M || 0).toFixed(0); rd[3].textContent = (100 * z).toFixed(0) + "%";
  }
  function labels() { oTw.textContent = want.turns.toFixed(1) + " turns"; oTe.textContent = want.tt.toFixed(2); sTw.setAttribute("aria-valuetext", oTw.textContent); sTe.setAttribute("aria-valuetext", "tension " + oTe.textContent); }
  function set(o) { if (o.turns != null) want.turns = o.turns; if (o.tt != null) want.tt = o.tt; sTw.value = want.turns; sTe.value = want.tt; labels(); wake(); }
  function wake() { quiet = 0; if (!live) { live = true; loop.t = 0; requestAnimationFrame(loop); } }

  /* ---------- time ---------- */
  function physics(ms, most) {
    var t0 = performance.now(), P = want.turns * TAU, T = want.tt / a / a, k = 0;
    while (performance.now() - t0 < ms && k < most) {
      var dp = P - rod.Phi, dT = T - rod.T; rod.Phi += Math.max(-0.02, Math.min(0.02, dp)); rod.T += Math.max(-1.2, Math.min(1.2, dT)); rod.step(20); k += 20; tick += 20;
      if (tick % 4000 === 0 && (dp || dT || rod.lateral() < 0.2 * a)) rod.kick(0.3);
    }
    return Math.abs(P - rod.Phi) < 1e-9 && Math.abs(T - rod.T) < 1e-9 && rod.kin < 1e-12;
  }
  function turnView(fast) {      /* the shape can turn about the axis at no cost, so it is shown with its largest reach downward */
    var x = rod.x, m = 0, b = 0; for (i = 1; i < N; i++) { var h = x[3 * i] * x[3 * i] + x[3 * i + 1] * x[3 * i + 1]; if (h > m) { m = h; b = i; } } if (Math.sqrt(m) < 3.2 * a) { viewSet = Math.sqrt(m) > 1.2 * a; return; }
    var g = Math.PI - Math.atan2(x[3 * b + 1], x[3 * b]), d = Math.atan2(Math.sin(g - view), Math.cos(g - view)); view += viewSet && !fast ? 0.06 * d : d; viewSet = true;
  }
  function loop() {
    if (!seen || document.hidden) { live = false; return; }
    var now = performance.now(), el = Math.min(40, now - (loop.t || now)); loop.t = now; var calm = physics(9, Math.max(60, 17 * el));   /* about 17,000 steps per second on any screen */ turnView(); draw(); if ((loop.n = (loop.n || 0) + 1) % 3 === 0) { report(); chart(); }
    quiet = calm ? quiet + 1 : 0; if (quiet > 90) { report(); chart(); live = false; return; } requestAnimationFrame(loop);
  }
  sTw.addEventListener("input", function () { set({ turns: +sTw.value }); }); sTe.addEventListener("input", function () { set({ tt: +sTe.value }); });
  var down = false; map.addEventListener("pointerdown", function (e) { down = true; map.setPointerCapture(e.pointerId); set(map._f(e)); }); map.addEventListener("pointermove", function (e) { if (down) set(map._f(e)); }); ["pointerup", "pointercancel"].forEach(function (k) { map.addEventListener(k, function () { down = false; }); });
  function fresh() { var s = rod.seed; rod.T = want.tt / a / a; rod.Phi = 0; rod.reset(); viewSet = false; tick = 0; }
  box.querySelectorAll("[data-go]").forEach(function (b) { b.addEventListener("click", function () { var g = b.getAttribute("data-go").split(","); set({ turns: +g[0], tt: +g[1] }); fresh(); wake(); }); });
  window.addEventListener("resize", function () { draw(); chart(); }); document.addEventListener("visibilitychange", function () { if (!document.hidden) wake(); });
  rod.T = want.tt / a / a; rod.step(20); labels(); draw(); report(); chart(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(chart);
  live = false; var first = true;
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) { if (first && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) set({ turns: 6, tt: 0.05 }); first = false; wake(); } }, { threshold: 0.35 }).observe(cv);
  box._rod = rod; box._set = set; box._sim = function (steps) { var c = false; for (var k = 0; k < steps && !c; k += 420) c = physics(1e9, 420); turnView(true); snapView = true; draw(); report(); chart(); return k; };
})();
/* Several supercoils in one wire, held only at its two ends: choose how long the wire is, pull it with a constant tension and twist it.  Same live solver as the first demo (rodcore.js). */
(function () {
  "use strict";
  var box = document.getElementById("rodMany"); if (!box) return;
  var N = 300, TAU = 2 * Math.PI, $ = function (s) { return box.querySelector(s); };
  var cv = $(".rt-view"), map = $(".rt-map"), sTw = $("#rmTwist"), oTw = $("#rmTwistOut"), sTe = $("#rmTension"), oTe = $("#rmTensionOut"), go = $("#rmGo"), name = $(".rt-name"), say = $(".rt-say"), rd = box.querySelectorAll(".rt-read b"), pick = box.querySelectorAll("[data-wire]");
  var gl = cv.getContext("webgl", { antialias: true, alpha: false }); if (!gl) { box.classList.add("rt-off"); return; }
  /* wires by radius / length, and how many supercoils form when the twist grows from zero at constant tension (tensions TG across, turns PG upward) */
  var WIRE = [0.008, 0.005, 0.003], TG = [200, 500, 900, 1400, 2000, 2700], PG = [7, 9, 11, 13, 15, 17, 19, 21, 23], MAP = [[[1,1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1,1]],[[1,1,1,2,1,1,2,2,2],[1,1,1,2,1,1,1,1,1],[1,1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1,1]],[[1,1,2,2,2,2,2,2,2],[1,1,1,2,2,2,2,2,2],[1,1,1,1,2,2,2,2,2],[1,1,1,1,1,2,2,2,2],[1,1,1,1,1,1,1,2,2],[1,1,1,1,1,1,1,1,2]]];
  var which = 2, rod = new window.Rod(N, { a: WIRE[which] }), a = rod.a, want = { turns: 0, T: 1400 }, count = 0, live = true, seen = false, view = 0, viewSet = false, cam = [0, 1.2], snapView = true, quiet = 0, tick = 0, born = false;

  /* ---------- drawing ---------- */
  var VS = "attribute vec3 p,n;attribute vec3 q;uniform vec4 cam;varying vec3 vn;varying vec3 vq;varying float u;void main(){vn=n;vq=q;u=p.z;gl_Position=vec4((p.x-cam.x)*cam.z,(p.y-cam.y)*cam.w,-p.z*1.6,1.);}";
  var FS = "precision highp float;varying vec3 vn;varying vec3 vq;varying float u;uniform float rng;" +
    "vec3 inferno(float t){const vec3 c0=vec3(.0002189,.0016510,-.0194809),c1=vec3(.1065134,.5639564,3.9327124),c2=vec3(11.6024931,-3.9728540,-15.9423941),c3=vec3(-41.7039961,17.4363989,44.3541452),c4=vec3(77.1629357,-33.4023589,-81.8073093),c5=vec3(-71.3194282,32.6260643,73.2095199),c6=vec3(25.1311262,-12.2426689,-23.0703250);return c0+t*(c1+t*(c2+t*(c3+t*(c4+t*(c5+t*c6)))));}" +
    "void main(){vec3 n=normalize(vn);vec3 l=normalize(vec3(-.35,.75,.62));vec3 l2=normalize(vec3(.6,-.5,.5));float d=max(dot(n,l),0.),f=max(dot(n,l2),0.);vec3 h=normalize(l+vec3(0.,0.,1.));float sp=pow(max(dot(n,h),0.),42.);" +
    "vec3 c;float ang=abs(atan(vq.y,vq.x));if(vq.z>.5){c=vec3(.36,.41,.52);float m=1.-smoothstep(.10,.16,ang);c=mix(c,vec3(.93,.95,1.),m);}else{c=clamp(inferno(clamp(.5+.5*u/rng,.06,.97)),0.,1.);float w=fwidth(ang)+.02;float m=1.-smoothstep(.20-w,.20+w,ang);c=mix(c,vec3(.96,.98,1.),m*.95);}" +
    "c=pow(c,vec3(1.6))*(.30+.95*d+.22*f)+vec3(.16)*sp;float rim=1.-max(n.z,0.);c*=1.-.45*rim*rim;gl_FragColor=vec4(pow(c,vec3(1./1.6)),1.);}";
  if (!gl.getExtension("OES_standard_derivatives")) FS = FS.replace("fwidth(ang)", ".03"); else FS = "#extension GL_OES_standard_derivatives : enable\n" + FS;
  function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  var FINE = 2, RING = 16, NR = N * FINE + 1, GR = 5, rows = NR + 2 * GR, V = new Float32Array(rows * (RING + 1) * 9), ix = [], i, j;
  function quads(r0, r1) { for (var r = r0; r < r1; r++) for (var k = 0; k < RING; k++) { var A = r * (RING + 1) + k, B = A + RING + 1; ix.push(A, B, A + 1, A + 1, B, B + 1); } }
  quads(0, NR - 1); quads(NR, NR + GR - 1); quads(NR + GR, NR + 2 * GR - 1);
  var vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, V.byteLength, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
  [["p", 0], ["n", 12], ["q", 24]].forEach(function (t) { var l = gl.getAttribLocation(pr, t[0]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 36, t[1]); });
  var uCam = gl.getUniformLocation(pr, "cam"), uR = gl.getUniformLocation(pr, "rng"); gl.enable(gl.DEPTH_TEST); gl.clearColor(8 / 255, 13 / 255, 26 / 255, 1);
  var CX = new Float64Array(3 * NR), CS = [], SN = []; for (i = 0; i <= RING; i++) { CS.push(Math.cos(TAU * i / RING)); SN.push(Math.sin(TAU * i / RING)); }
  function ring(row, px, py, pz, ux, uy, uz, vx, vy, vz, r, grip, nx, ny, nz, ca, sa) {
    /* rod frame (x, y lateral, z along the wire) is shown with z to the right, the lateral plane turned by `view`, and depth toward the reader */
    var o = row * (RING + 1) * 9; for (var k = 0; k <= RING; k++, o += 9) {
      var c = CS[k], s = SN[k], mx = c * ux + s * vx, my = c * uy + s * vy, mz = c * uz + s * vz, X = px + r * mx, Y = py + r * my, Z = pz + r * mz;
      V[o] = Z; V[o + 1] = X; V[o + 2] = Y; V[o + 3] = mz; V[o + 4] = mx; V[o + 5] = my; V[o + 6] = c; V[o + 7] = s; V[o + 8] = grip;
    }
  }
  function mesh() {
    var x = rod.x, z0 = -x[3 * N + 2] / 2, cg = Math.cos(view), sg = Math.sin(view), k, m;
    for (i = 0; i < N; i++) for (m = 0; m < FINE; m++) { var t = m / FINE, t2 = t * t, t3 = t2 * t, w0 = 0.5 * (-t3 + 2 * t2 - t), w1 = 0.5 * (3 * t3 - 5 * t2 + 2), w2 = 0.5 * (-3 * t3 + 4 * t2 + t), w3 = 0.5 * (t3 - t2), q = 3 * (i * FINE + m); for (k = 0; k < 3; k++) { var b = x[3 * i + k], c = x[3 * i + 3 + k], p = i ? x[3 * i - 3 + k] : 2 * b - c, d = i < N - 1 ? x[3 * i + 6 + k] : 2 * c - b; CX[q + k] = w0 * p + w1 * b + w2 * c + w3 * d; } }
    for (k = 0; k < 3; k++) CX[3 * (NR - 1) + k] = x[3 * N + k];
    for (i = 0; i < NR; i++) { var X = CX[3 * i], Y = CX[3 * i + 1]; CX[3 * i] = cg * X - sg * Y; CX[3 * i + 1] = sg * X + cg * Y; CX[3 * i + 2] += z0; }
    var ux = 1, uy = 0, uz = 0, px = 0, py = 0, pz = 1, Th = rod.Th || 0;
    for (i = 0; i < NR; i++) {
      var A = 3 * Math.max(0, i - 1), B = 3 * Math.min(NR - 1, i + 1), tx = CX[B] - CX[A], ty = CX[B + 1] - CX[A + 1], tz = CX[B + 2] - CX[A + 2], h = 1 / Math.sqrt(tx * tx + ty * ty + tz * tz); tx *= h; ty *= h; tz *= h; if (i === 0 || i === NR - 1) { tx = ty = 0; tz = 1; }
      var g = (ux * tx + uy * ty + uz * tz) / (1 + px * tx + py * ty + pz * tz); ux -= g * (px + tx); uy -= g * (py + ty); uz -= g * (pz + tz); px = tx; py = ty; pz = tz;
      var vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux, al = Th * i / (NR - 1) + 1.57, ca = Math.cos(al), sa = Math.sin(al);
      ring(i, CX[3 * i], CX[3 * i + 1], CX[3 * i + 2], ca * ux + sa * vx, ca * uy + sa * vy, ca * uz + sa * vz, ca * vx - sa * ux, ca * vy - sa * uy, ca * vz - sa * uz, a, 0);
    }
    /* grips: two short shafts, the right one turns with the applied twist */
    var pr0 = [[0.055, 0], [0.055, 1.75], [0.05, 1.9], [0.004, 1.9], [0, 1.0]];
    for (i = 0; i < GR; i++) { var P = rod.Phi + 1.57; ring(NR + i, 0, 0, z0 - pr0[i][0], 0, 1, 0, -1, 0, 0, a * pr0[i][1], 1); ring(NR + GR + i, 0, 0, -z0 + pr0[i][0], Math.cos(P), Math.sin(P), 0, -Math.sin(P), Math.cos(P), 0, a * pr0[i][1], 1); }
  }

  function draw() {
    var r = Math.min(2, window.devicePixelRatio || 1), W = Math.round(cv.clientWidth * r), H = Math.round(cv.clientHeight * r); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    mesh(); gl.viewport(0, 0, W, H); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, V); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    /* the camera keeps every point of the wire in the picture */
    var lo = 9, hi = -9, ym = 9, yM = -9, i; for (i = 0; i < NR; i++) { var z = CX[3 * i + 2], y = CX[3 * i]; if (z < lo) lo = z; if (z > hi) hi = z; if (y < ym) ym = y; if (y > yM) yM = y; }
    var w = Math.max(0.42, 1.16 * Math.max(hi - lo, 0) + 0.06, (yM - ym + 0.05) * 1.5 * W / H), q = snapView ? 1 : 0.05, cy = (ym + yM) / 2 - 0.11 * w * H / W, cx = (lo + hi) / 2; cam[0] += q * (cy - cam[0]); cam[1] += q * (w - cam[1]); cam[2] = (cam[2] || 0) + q * (cx - (cam[2] || 0)); snapView = false;
    var sx = 2 / cam[1]; gl.uniform4f(uCam, cam[2], cam[0], sx, sx * W / H); gl.uniform1f(uR, 0.08); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
  }

  /* ---------- how many: the innermost touching pairs; a pair that encloses or overlaps one already counted belongs to the same supercoil ---------- */
  function coils() {
    var x = rod.x, p = rod.pairs, c = [], g = [], lim = 4.84 * a * a, i, k; for (i = 0; i < 2 * rod.np; i += 2) { var u = p[i], v = p[i + 1]; if (v - u < 8 * a * N) continue; var dx = x[3 * u] - x[3 * v], dy = x[3 * u + 1] - x[3 * v + 1], dz = x[3 * u + 2] - x[3 * v + 2]; if (dx * dx + dy * dy + dz * dz < lim) c.push([u, v]); }
    c.sort(function (s, t) { return s[1] - s[0] - t[1] + t[0]; }); for (i = 0; i < c.length; i++) { for (k = 0; k < g.length; k++) if (c[i][0] < g[k][1] && c[i][1] > g[k][0]) break; if (k === g.length) g.push(c[i]); } return g.length;
  }

  /* ---------- map: tension across, twist upward ---------- */
  var XT = 3000, YT = 24, COL = ["#232c44", "#7a2a63", "#c96a2b", "#f0b04a"];
  function critical(T) { return 2 * Math.sqrt(T + Math.PI * Math.PI) * 1.3 / TAU; }
  function chart() {
    var r = Math.min(2, window.devicePixelRatio || 1), w = map.clientWidth, h = map.clientHeight; if (!w) return; map.width = w * r; map.height = h * r; var c = map.getContext("2d"); c.scale(r, r);
    var L = 40, B = 30, R = 10, T = 26, X = function (t) { return L + (w - L - R) * t / XT; }, Y = function (t) { return h - B - (h - B - T) * t / YT; }, mono = " 'IBM Plex Mono', monospace", i, k, M = MAP[which];
    function edge(G, i, top) { return i === 0 ? 0 : i === G.length ? top : (G[i - 1] + G[i]) / 2; }
    c.fillStyle = COL[0]; c.fillRect(L, T, w - L - R, h - B - T); c.save(); c.beginPath(); c.moveTo(X(0), Y(YT)); for (k = 0; k <= 60; k++) c.lineTo(X(XT * k / 60), Y(critical(XT * k / 60))); c.lineTo(X(XT), Y(YT)); c.closePath(); c.clip();
    for (i = 0; i < TG.length; i++) for (k = 0; k < PG.length; k++) { var x0 = X(edge(TG, i, XT)), x1 = X(edge(TG, i + 1, XT)), y0 = Y(edge(PG, k, YT)), y1 = Y(edge(PG, k + 1, YT)); c.fillStyle = COL[Math.min(3, Math.max(1, M[i][k]))]; c.fillRect(x0 - 0.5, y1 - 0.5, x1 - x0 + 1, y0 - y1 + 1); } c.restore();
    c.beginPath(); for (k = 0; k <= 60; k++) c.lineTo(X(XT * k / 60), Y(critical(XT * k / 60))); c.strokeStyle = "rgba(233,237,247,.7)"; c.lineWidth = 1.3; c.stroke();
    c.font = "10px" + mono; c.textAlign = "left"; var lx = L; ["straight", "one", "two", "three"].forEach(function (s, q) { if (q === 3 && !M.some(function (v) { return v.indexOf(3) >= 0; })) return; if (q === 2 && !M.some(function (v) { return v.indexOf(2) >= 0; })) return; c.fillStyle = COL[q]; c.fillRect(lx, 7, 9, 9); c.strokeStyle = "rgba(233,237,247,.35)"; c.lineWidth = 1; c.strokeRect(lx, 7, 9, 9); c.fillStyle = "rgba(233,237,247,.9)"; c.fillText(s, lx + 13, 15); lx += c.measureText(s).width + 27; });
    c.fillStyle = "rgba(200,208,226,.8)"; c.textAlign = "center"; [0, 1000, 2000, 3000].forEach(function (t) { c.fillText(t, Math.min(X(t), w - R - 10), h - B + 12); }); c.fillText("tension, EI/L²", X(1500), h - 5); c.textAlign = "right"; [0, 8, 16, 24].forEach(function (t) { c.fillText(t, L - 6, Y(t) + 3); }); c.save(); c.translate(11, (Y(0) + Y(YT)) / 2); c.rotate(-Math.PI / 2); c.textAlign = "center"; c.fillText("twist, turns", 0, 0); c.restore();
    var u = rod.Phi / TAU, v = rod.T; if (Math.abs(want.turns - u) + Math.abs(want.T - v) / 100 > 0.05) { c.strokeStyle = "rgba(255,255,255,.6)"; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(X(v), Y(u)); c.lineTo(X(want.T), Y(want.turns)); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(X(want.T), Y(want.turns), 5, 0, TAU); c.stroke(); }
    c.beginPath(); c.arc(X(v), Y(u), 5, 0, TAU); c.fillStyle = "#fff"; c.fill(); c.lineWidth = 2; c.strokeStyle = "#080d1a"; c.stroke();
    map._f = function (e) { var b = map.getBoundingClientRect(); return { turns: Math.max(0, Math.min(YT, (h - B - (e.clientY - b.top)) / (h - B - T) * YT)), T: Math.max(200, Math.min(XT, (e.clientX - b.left - L) / (w - L - R) * XT)) }; };
  }

  /* ---------- words and numbers ---------- */
  var last = "", NUM = ["No", "One", "Two", "Three", "Four", "Five"];
  function report() {
    rod.force(true); count = coils(); var W = Math.abs(rod.writhe()), t = rod.Phi / TAU, st, tx, k = NUM[Math.min(5, count)];
    if (!count) { if (W > 0.3) { st = "Buckling"; tx = "The wire has passed its critical twist and starts to coil."; } else { st = t < 0.05 ? "Straight" : "Twisted, still straight"; tx = "All of the rotation is stored as twist. Add more turns."; } }
    else { st = k + " supercoil" + (count > 1 ? "s" : ""); tx = count > 1 ? "The wire is held only at its ends. Each supercoil has its own end loop." : "One loop has taken up the extra twist. Try a longer wire, or more tension and more turns."; }
    if (st + tx !== last) { name.textContent = st; say.textContent = tx; last = st + tx; }
    rd[0].textContent = t.toFixed(1); rd[1].textContent = count; rd[2].textContent = W.toFixed(1); rd[3].textContent = (100 * rod.x[3 * N + 2]).toFixed(0) + "%";
  }
  function labels() { oTw.textContent = want.turns.toFixed(1) + " turns"; oTe.textContent = Math.round(want.T); sTw.setAttribute("aria-valuetext", oTw.textContent); sTe.setAttribute("aria-valuetext", "tension " + oTe.textContent); pick.forEach(function (b) { b.setAttribute("aria-pressed", String(+b.getAttribute("data-wire") === which)); }); }
  function set(o) { if (o.turns != null) want.turns = o.turns; if (o.T != null) want.T = o.T; sTw.value = want.turns; sTe.value = want.T; labels(); wake(); }
  function wake() { quiet = 0; if (!live) { live = true; loop.t = 0; requestAnimationFrame(loop); } }
  function fresh() { rod.T = want.T; rod.Phi = 0; rod.reset(); viewSet = false; born = false; tick = 0; rod.step(20); }
  function wire(k) { which = k; rod = new window.Rod(N, { a: WIRE[k] }); a = rod.a; box._rod = rod; fresh(); snapView = true; labels(); wake(); }

  /* ---------- time ---------- */
  function physics(ms, most) {
    var t0 = performance.now(), P = want.turns * TAU, k = 0;
    while (performance.now() - t0 < ms && k < most) {
      var dp = P - rod.Phi, dT = want.T - rod.T; rod.Phi += Math.max(-0.03, Math.min(0.03, dp)); rod.T += Math.max(-2, Math.min(2, dT)); rod.step(20); k += 20; tick += 20;
      if (tick % 2000 === 0 && rod.lateral() < 2 * a) rod.kick(1);      /* small disturbances, only while the wire is straight */
    }
    return Math.abs(P - rod.Phi) < 1e-9 && Math.abs(want.T - rod.T) < 1e-9 && rod.kin < 1e-12;
  }
  function turnView(fast) {
    var x = rod.x, m = 0, b = 0, i; for (i = 1; i < N; i++) { var h = x[3 * i] * x[3 * i] + x[3 * i + 1] * x[3 * i + 1]; if (h > m) { m = h; b = i; } } if (Math.sqrt(m) < 4 * a) return;
    var g = Math.PI - Math.atan2(x[3 * b + 1], x[3 * b]), d = Math.atan2(Math.sin(g - view), Math.cos(g - view)); view += viewSet && !fast ? 0.04 * d : d; viewSet = true;
  }
  function loop() {
    if (!seen || document.hidden) { live = false; return; }
    var now = performance.now(), el = Math.min(40, now - (loop.t || now)); loop.t = now; var calm = physics(12, Math.max(60, 40 * el)); turnView(); draw(); if ((loop.n = (loop.n || 0) + 1) % 4 === 0) { report(); chart(); }
    quiet = calm ? quiet + 1 : 0; if (quiet > 90) { report(); chart(); live = false; return; } requestAnimationFrame(loop);
  }
  sTw.addEventListener("input", function () { set({ turns: +sTw.value }); }); sTe.addEventListener("input", function () { set({ T: +sTe.value }); }); go.addEventListener("click", function () { fresh(); snapView = true; set({ turns: 0 }); });
  pick.forEach(function (b) { b.addEventListener("click", function () { wire(+b.getAttribute("data-wire")); }); });
  var down = false; map.addEventListener("pointerdown", function (e) { down = true; map.setPointerCapture(e.pointerId); set(map._f(e)); }); map.addEventListener("pointermove", function (e) { if (down) set(map._f(e)); }); ["pointerup", "pointercancel"].forEach(function (k) { map.addEventListener(k, function () { down = false; }); });
  window.addEventListener("resize", function () { draw(); chart(); }); document.addEventListener("visibilitychange", function () { if (!document.hidden) wake(); });
  fresh(); labels(); draw(); report(); chart(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(chart); live = false; var first = true;
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) { if (first && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) set({ turns: 19 }); first = false; wake(); } }, { threshold: 0.35 }).observe(cv);
  box._rod = rod; box._set = set; box._wire = wire; box._sim = function (steps) { var c = false; for (var k = 0; k < steps && !c; k += 420) c = physics(1e9, 420); turnView(true); snapView = true; draw(); report(); chart(); return k; };
})();

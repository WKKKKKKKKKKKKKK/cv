// Two low-resolution canvases, scaled up by CSS: the Lorenz attractor and a supercell.
(function () {
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var CELL = 4; // CSS pixels per drawn pixel
    var BLUES = [[214, 223, 255], [157, 178, 255], [84, 115, 255], [28, 61, 245]];

    function rgba(c) { return (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]; }
    var BLUE = BLUES.map(rgba), INK = rgba([16, 19, 31]), RED = rgba([255, 69, 38]), PINK = rgba([255, 184, 170]);

    // Low-res drawing surface; `fit` returns true when its size changed.
    function surface(canvas, cell) {
        var s = { w: 0, h: 0, cell: cell || CELL, ctx: canvas.getContext('2d') };
        s.fit = function (w, h) {
            if (w === s.w && h === s.h) return false;
            s.w = canvas.width = w; s.h = canvas.height = h;
            canvas.style.width = w * s.cell + 'px'; canvas.style.height = h * s.cell + 'px';
            s.img = s.ctx.createImageData(w, h);
            s.px = new Uint32Array(s.img.data.buffer);
            return true;
        };
        s.set = function (x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < s.w && y < s.h) s.px[y * s.w + x] = c; };
        s.flush = function () { s.ctx.putImageData(s.img, 0, 0); };
        return s;
    }

    // Calls tick(now) at `fps`, only while the element is on screen.
    function animate(el, fps, tick) {
        var visible = false, id = 0, last = 0;
        function loop(now) {
            id = visible ? requestAnimationFrame(loop) : 0;
            if (now - last < 1000 / fps - 2) return;
            last = now; tick(now);
        }
        new IntersectionObserver(function (e) {
            visible = e[e.length - 1].isIntersecting;
            if (visible && !id) id = requestAnimationFrame(loop);
        }).observe(el);
    }

    // ------------------------------------------------------------ Lorenz-63
    (function () {
        var canvas = document.getElementById('attractor'), box = document.getElementById('lorenz');
        var s = surface(canvas), rho = 28, heat, hot;
        var SIGMA = 10, BETA = 8 / 3, DT = 0.005, flock = [], twins = [];
        var spreadOut = document.getElementById('spread');

        function step(p) { // midpoint method
            var dx = SIGMA * (p.y - p.x), dy = p.x * (rho - p.z) - p.y, dz = p.x * p.y - BETA * p.z;
            var x = p.x + dx * DT / 2, y = p.y + dy * DT / 2, z = p.z + dz * DT / 2;
            p.x += SIGMA * (y - x) * DT; p.y += (x * (rho - z) - y) * DT; p.z += (x * y - BETA * z) * DT;
        }
        // the view scales with rho so the wings always fill the canvas
        function halfWidth() { return 21 * Math.sqrt((rho - 1) / 27); }
        function height() { return 50 * rho / 28; }
        function cellOf(p) {
            var x = Math.floor((p.x / halfWidth() + 1) / 2 * s.w), y = Math.floor((1 - p.z / height()) * s.h);
            return x < 0 || y < 0 || x >= s.w || y >= s.h ? -1 : y * s.w + x;
        }
        function advance(n, keep) {
            for (var k = 0; k < n; k++) {
                flock.forEach(function (p) { step(p); var c = cellOf(p); if (c >= 0) heat[c] += 0.5; });
                twins.forEach(function (p) { step(p); var c = cellOf(p); if (c >= 0) hot[c] = 1; });
                if (k % 3 === 2) for (var i = 0; i < heat.length; i++) { heat[i] *= keep; hot[i] *= 0.97; }
            }
        }
        function head(p, colour) {
            var c = cellOf(p); if (c < 0) return;
            var x = c % s.w, y = (c / s.w) | 0;
            s.set(x, y, colour); s.set(x + 1, y, colour); s.set(x, y + 1, colour); s.set(x + 1, y + 1, colour);
        }
        function draw() {
            for (var i = 0; i < heat.length; i++) {
                var h = heat[i];
                s.px[i] = hot[i] > 0.45 ? RED : hot[i] > 0.12 ? PINK
                    : h > 2.4 ? BLUE[3] : h > 1.1 ? BLUE[2] : h > 0.45 ? BLUE[1] : h > 0.1 ? BLUE[0] : 0;
            }
            flock.forEach(function (p) { head(p, INK); });
            twins.forEach(function (p) { head(p, RED); });
            s.flush();
            if (twins.length) {
                var d = 0;
                twins.forEach(function (p) { d += Math.hypot(p.x - p.ref.x, p.y - p.ref.y, p.z - p.ref.z); });
                d /= twins.length;
                spreadOut.textContent = d < 0.01 ? d.toFixed(5) : d.toFixed(2);
            }
        }
        function resize() {
            var w = Math.min(140, Math.floor(box.clientWidth / CELL));
            if (!s.fit(w, Math.round(w * 0.84))) return;
            heat = new Float32Array(s.w * s.h); hot = new Float32Array(s.w * s.h);
            advance(900, 0.992); draw();
        }
        function kick() { if (still) { advance(400, 0.997); draw(); } }

        for (var i = 0; i < 36; i++) flock.push({ x: Math.random() * 20 - 10, y: Math.random() * 20 - 10, z: 15 + Math.random() * 20 });
        resize();
        addEventListener('resize', resize);
        if (!still) animate(canvas, 60, function () { advance(3, 0.992); draw(); });

        var slider = document.getElementById('rho'), out = document.getElementById('rhoOut'), regime = document.getElementById('regime');
        function setRho() {
            rho = +slider.value; out.textContent = rho.toFixed(1);
            regime.textContent = rho < 24.74 ? 'STEADY CONVECTION' : 'CHAOTIC';
        }
        slider.addEventListener('input', function () { setRho(); kick(); });
        setRho(); // browsers may restore the slider on reload

        document.getElementById('perturb').addEventListener('click', function () {
            twins = flock.slice(0, 6).map(function (p) { return { x: p.x + 1e-4, y: p.y, z: p.z, ref: p }; });
            kick();
        });
        canvas.addEventListener('click', function (e) {
            var r = canvas.getBoundingClientRect();
            var x = ((e.clientX - r.left) / r.width * 2 - 1) * halfWidth(), z = (1 - (e.clientY - r.top) / r.height) * height();
            var first = { x: x, y: x, z: z };
            first.ref = first;
            twins = [first];
            for (var i = 1; i < 6; i++) twins.push({ x: x + i * 1e-4, y: x, z: z, ref: first });
            kick();
        });
    })();

    // ------------------------------------------------------------ supercell, a 3D block diagram
    // Voxel clouds and streamlines in an orthographic view that can be dragged round. The winds
    // come from storm-flow.js. Height is stretched near the ground, see the axis.
    (function () {
        var canvas = document.getElementById('storm'), s = surface(canvas), F = StormFlow, ease = F.ease;
        var SE, CE, Z0 = 0.7, ZTOP = 13.3, PX = 7.2;
        var FPS = 12, LAPSE = 20, FLOWLAPSE = 200, VOX = 0.25, LEVELS = 56;
        var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
        var GLYPHS = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', K: '55655', M: '57755', N: '57775' };
        var KM, TALL, cy, zbuf, frame = 0, turn = 6, base = 6, tilt = 27, clock = 1, wall = [], gusts = [], ct, st, voxels = null, lines, rain, dots;

        function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
        function lift(z) { return Math.log(1 + z / Z0) / Math.log(1 + ZTOP / Z0); }     // 0..1 up the picture
        function heightOf(f) { return Z0 * (Math.exp(f * Math.log(1 + ZTOP / Z0)) - 1); }
        function hash(x, y) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
        function noise(x, y) {
            var i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
            f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
            var a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
            return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
        }
        function puff(x, y) { return noise(x * 0.7, y * 0.7) * 0.6 + noise(x * 1.7 + 9, y * 1.7) * 0.4; }

        // ---- cloud shapes: distance inside the edge, km
        function oval(x, y, cx, cy0, a, b) { return Math.hypot((x - cx) / a, (y - cy0) / b); }
        function underside(x, y) { return F.LCL + 7.5 * ease(0.6, 1, oval(x, y, 3.2, 2, 4.8, 3.8)); }
        function storm(x, y, z) {
            if (z < F.LCL) return z > F.WALL ? 1.55 - (F.LCL - z) * 0.8 - Math.hypot(x - F.TORNADO.x, y - F.TORNADO.y) : -9;
            if (z > F.EL) { var q = (z - F.EL) / 1.25; return q < 1 ? 1.9 * Math.sqrt(1 - q * q) - Math.hypot(x - 2, y - 1.2) : -9; }
            var d = 2.4 + 0.06 * z - Math.hypot(x - 0.17 * z, y - 0.1 * z), lid = F.EL - z + 0.4, r = oval(x, y, 3.2, 2, 4.8, 3.8);
            d = Math.max(d, Math.min(z - underside(x, y), (1 - r) * 3.8, lid));
            r = oval(x, y, 5, 2, 9.5, 6);
            return Math.max(d, Math.min(z - 8.7 - 2.9 * r * r, (1 - r) * 6, lid)); // anvil, spreading downshear
        }
        function cumuli() { // [x, y, radius, depth], all with their base at the LCL
            var c = [], a, y, k;
            [[-46, 0.95, 2.6], [-59, 0.85, 1.7], [-72, 0.75, 1.0], [-84, 0.65, 0.6]].forEach(function (f) { // flanking line on the rear gust front
                a = f[0] * Math.PI / 180; c.push([F.REAR.x + F.REAR.a * Math.cos(a), F.REAR.y + F.REAR.b * Math.sin(a), f[1], f[2]]);
            });
            for (y = -8.4; y < 9; y += 0.9) { // the convergence line; deepest where a roll updraught crosses it
                k = Math.pow((1 + Math.cos(Math.PI / F.ZOASIS * F.across(F.LINE, y))) / 2, 2);
                c.push([F.LINE + (hash(y, 1) - 0.5) * 0.3, y, 0.5 + 0.5 * k, 0.4 + 1.6 * k]);
            }
            for (var n = -5; n < 0; n++) for (var t = -12; t < 14; t += 1.5) { // cloud streets on the roll updraughts
                var at = t + hash(n, t) * 0.7, X = F.LINE + n * 2 * F.ZOASIS * Math.cos(Math.atan2(4, 9)) + F.AXIS[0] * at, Y = -4 + n * 2 * F.ZOASIS * -F.AXIS[0] + F.AXIS[1] * at;
                var g = F.rollStrength(X);
                if (g > 0.75 && X < F.LINE - 1.2 && Math.abs(Y) < 8.6 && F.coldTop(X, Y) === 0) c.push([X, Y, 0.32 + 0.2 * g, 0.12 + 0.3 * g]);
            }
            return c;
        }
        function build() { // keep only the voxels on a cloud surface
            var nx = Math.round((F.X1 - F.X0) / VOX), ny = Math.round((F.Y1 - F.Y0) / VOX), nz = LEVELS, occ = new Uint8Array(nx * ny * nz), hs = [];
            for (var k = 0; k < nz; k++) hs.push(heightOf((k + 0.5) / nz));
            function fill(x0, x1, y0, y1, z0, z1, f) {
                var i0 = Math.max(0, Math.floor((x0 - F.X0) / VOX)), i1 = Math.min(nx, Math.ceil((x1 - F.X0) / VOX));
                var j0 = Math.max(0, Math.floor((y0 - F.Y0) / VOX)), j1 = Math.min(ny, Math.ceil((y1 - F.Y0) / VOX));
                for (var k = 0; k < nz; k++) if (hs[k] > z0 && hs[k] < z1) for (var j = j0; j < j1; j++) for (var i = i0; i < i1; i++) {
                    var x = F.X0 + (i + 0.5) * VOX, y = F.Y0 + (j + 0.5) * VOX, d = f(x, y, hs[k]);
                    if (d > -0.5) {
                        if (hs[k] > F.LCL + 0.15) d += (puff(x + y * 0.4, k * 0.2 + y * 0.8) - 0.5) * (hs[k] > F.EL - 0.6 ? 0.3 : 0.25 + 0.65 * ease(1.5, 5, hs[k]));
                        if (d > 0) occ[(k * ny + j) * nx + i] = 1;
                    }
                }
            }
            fill(-5, 15, -5, 9, F.WALL, 13.3, storm);
            cumuli().forEach(function (c) {
                fill(c[0] - c[2] - 0.5, c[0] + c[2] + 0.5, c[1] - c[2] - 0.5, c[1] + c[2] + 0.5, F.LCL, F.LCL + c[3] + 0.3, function (x, y, z) {
                    return c[2] * (1 - Math.hypot((x - c[0]) / c[2], (y - c[1]) / c[2], (z - F.LCL) / c[3]));
                });
            });
            function at(i, j, k) { return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : occ[(k * ny + j) * nx + i]; }
            voxels = [];
            for (k = 0; k < nz; k++) for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) if (at(i, j, k)) {
                var W = at(i - 1, j, k), E = at(i + 1, j, k), S = at(i, j - 1, k), N = at(i, j + 1, k), U = at(i, j, k + 1), B = at(i, j, k - 1);
                if (W && E && S && N && U && B) continue;
                // sunlight from the south-west and above; cloud bases are dark
                var gx = at(i - 2, j, k) + W - E - at(i + 2, j, k), gy = at(i, j - 2, k) + S - N - at(i, j + 2, k), gz = at(i, j, k - 2) + B - U - at(i, j, k + 2);
                var m = Math.hypot(gx, gy, gz) || 1, light = (-0.45 * gx - 0.4 * gy + 0.8 * gz) / m;
                var z = hs[k];
                voxels.push([F.X0 + (i + 0.5) * VOX, F.Y0 + (j + 0.5) * VOX, (k + 0.5) / nz, 0.62 - 0.36 * light + 0.12 * (1 - z / F.EL), z]);
            }
        }

        // ---- streamlines. kind 0 warm inflow, 2 roll and line circulations (relative to the mean wind)
        var DT = FLOWLAPSE / FPS / 4;
        function trace(x, y, z, kind) {
            var a0 = [x, y, z], pts = [], len = 0, h = DT / 1000, closed = false;
            for (var i = 0; i < 2600; i++) {
                if (x < F.X0 || x > F.X1 || y < F.Y0 || y > F.Y1 || z > 2.6) break;
                if (kind !== 2 && z >= F.LCL && storm(x, y, z) > 0.1) break;             // enters the storm
                if (kind === 0 && Math.hypot(x - F.TORNADO.x, y - F.TORNADO.y) < 2.4) break; // stop short, so the tornado stays in view
                pts.push([x, y, z]);
                var a = F.wind(x, y, z, kind !== 2), b = F.wind(x + a[0] * h / 2, y + a[1] * h / 2, Math.max(0, z + a[2] * h / 2), kind !== 2);
                x += b[0] * h; y += b[1] * h; z = Math.max(0.01, z + b[2] * h);
                var v = Math.hypot(b[0], b[1], b[2]);
                if (v < 0.15) break;
                len += v * h;
                if (kind === 2 && len > 1.2 && Math.hypot(x - a0[0], y - a0[1], z - a0[2]) < 0.05) { closed = true; break; }
            }
            var gap = Math.max(8, Math.round(2 / (len / Math.max(1, pts.length))));
            if (closed) gap = pts.length / Math.max(1, Math.round(pts.length / gap));
            return { pts: pts, gap: gap, closed: closed };
        }
        function ingested(x, y, z) { // follow a parcel: does it reach mid-levels inside the storm?
            for (var i = 0; i < 1500 && y < F.Y1; i++) {
                var a = F.wind(x, y, z); x += a[0] * 0.004; y += a[1] * 0.004; z = Math.max(0.01, z + a[2] * 0.004);
                if (z > 6) return true;
            }
            return false;
        }
        function makeLines() {
            lines = [];
            for (var k = 0, shown = 0; k < 24 && shown < 3; k++) { // only air that the updraught really takes up
                var x0 = 2.3 + k * 0.25, z0 = 0.55;
                if (ingested(x0, F.Y0 + 0.05, z0)) { lines.push(trace(x0, F.Y0 + 0.05, z0, 0)); shown++; k += 3; }
            }
            [-7.6].forEach(function (y) { // roll loops, one on each side of every updraught
                for (var n = -2; n < 0; n++) [-0.5, 0.5].forEach(function (o) {
                    var x = F.LINE + ((n + o / 2) * 2 * F.ZOASIS - (y + 4) * -F.AXIS[0]) / F.AXIS[1];
                    if (F.rollStrength(x) > 0.38 && x < F.LINE - 1) lines.push(trace(x, y, 0.25, 2));
                });
            });
            [-7, 2].forEach(function (y) { lines.push(trace(F.LINE - 1.5, y, 0.12, 2)); lines.push(trace(F.LINE + 1.5, y, 0.12, 2)); });
        }

        // ---- projection
        function aimCamera() { // zoom out just enough for the whole scene to fit from any side
            var a = turn * Math.PI / 180, b = tilt * Math.PI / 180, full = 42 / s.w, high = s.w * 0.3;
            ct = Math.cos(a); st = Math.sin(a); SE = Math.sin(b); CE = Math.cos(b);
            var ground = (18 * Math.abs(st) + 9 * Math.abs(ct)) * Math.abs(SE) / full;
            var anvil = (((5 - PX) * -st + 2 * ct) * SE + Math.hypot(9.5 * st, 6 * ct) * Math.abs(SE)) / full + high * CE;
            var line = ((F.X1 - PX) * -st) * SE / full + high * CE + 9;
            var top = Math.max(ground, anvil, line), zoom = Math.min(1, (s.h - 12) / (top + ground));
            KM = full / zoom; TALL = high * zoom;
            cy = Math.round((s.h - (top + ground) * zoom) / 2 + top * zoom) - 1;
        }
        function sx(x, y) { return s.w / 2 + ((x - PX) * ct + y * st) / KM; }
        function sy(x, y, f) { return cy - ((x - PX) * -st + y * ct) * SE / KM - f * TALL * CE; }
        function far(x, y, f) { return ((x - PX) * -st + y * ct) * CE - f * TALL * KM * SE; } // larger is farther
        function plot(x, y, d, c) { // pixel with depth test
            x |= 0; y |= 0; if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
            var i = y * s.w + x; if (d <= zbuf[i]) s.px[i] = c;
        }
        function segment(x0, y0, x1, y1, step, c) { // on the ground
            var n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / KM * 1.3);
            for (var i = 0; i <= n; i++) if (!step || i % step < step / 2) { var x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; plot(sx(x, y), sy(x, y, 0), far(x, y, 0), c); }
        }
        function shade(v, x, y) {
            var q = Math.floor(clamp(v) * 4 + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16);
            return q > 0 ? BLUE[Math.min(q, 4) - 1] : WHITE;
        }
        var WHITE = rgba([255, 255, 255]);
        function text(str, x, y, c) {
            x = Math.round(x); y = Math.round(y);
            for (var i = 0; i < str.length; i++) for (var r = 0; r < 5; r++) for (var k = 0; k < 3; k++)
                if (+GLYPHS[str[i]][r] >> (2 - k) & 1) s.set(x + i * 4 + k, y + r, c || INK);
        }
        function marker(n, x, y, f, up) { // numbered flag, always readable
            var X = Math.round(sx(x, y)), Y = Math.round(sy(x, y, f)), i, j;
            for (i = 0; i < up; i++) s.set(X, Y - i, INK);
            Y -= up;
            for (j = -6; j <= 0; j++) for (i = -2; i <= 2; i++) s.set(X + i, Y + j, INK);
            text(String(n), X - 1, Y - 5, WHITE);
        }

        // ---- cold outflow: air drops out of the storm, sweeps along the ground with a trailing tail,
        // and piles up as a low rolling wall at the gust front
        var POOLS = [{ c: F.REAR, from: -1.9, to: -0.05, n: 70, wide: 2.6, low: 0.5, high: 1.7 }, { c: F.FWD, from: -2.6, to: 0.6, n: 50, wide: 2, low: 0.1, high: 0.4 }];
        function makeOutflow() {
            POOLS.forEach(function (p) {
                var c = p.c, i, g;
                for (var x = c.x - c.a; x <= c.x + c.a; x += 0.14) for (var y = c.y - c.b; y <= c.y + c.b; y += 0.14) {
                    var b = F.edge(c, x, y), a = Math.atan2((y - c.y) / c.b, (x - c.x) / c.a);
                    if (b <= 0.05 || b > 3.6 || x < F.X0 || y < F.Y0 || y > F.Y1) continue;
                    var side = ease(p.from - 0.5, p.from + 0.3, a) * (1 - ease(p.to - 0.3, p.to + 0.5, a)); // the advancing side only
                    var body = side * ease(0.05, 0.4, b) * (1 - ease(0.9, 3.6, b));
                    if (body > 0.06) wall.push([x, y, b, a * c.a, body, F.coldTop(x, y), F.speed(c)]);
                }
                for (i = 0; i < p.n; i++) { g = { p: p }; drop(g); g.age = Math.random() * 40; gusts.push(g); }
            });
            for (var k = 0; k < 40; k++) blow();
        }
        function drop(g) { // a fresh parcel in the downdraught
            var a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * g.p.wide;
            g.x = g.p.c.x + r * Math.cos(a); g.y = g.p.c.y + r * Math.sin(a); g.z = g.p.low + Math.random() * (g.p.high - g.p.low); g.age = 0; g.tail = [];
        }
        function blow() {
            var h = FLOWLAPSE / FPS / 1000;
            gusts.forEach(function (g) {
                g.tail.push([g.x, g.y, g.z]); if (g.tail.length > 9) g.tail.shift();
                var a = F.wind(g.x, g.y, g.z), b = F.wind(g.x + a[0] * h / 2, g.y + a[1] * h / 2, Math.max(0.01, g.z + a[2] * h / 2));
                g.x += b[0] * h; g.y += b[1] * h; g.z = Math.max(0.02, g.z + b[2] * h);
                if (++g.age > 70 || F.edge(g.p.c, g.x, g.y) < 0.3 || g.z > 2.2 || g.x < F.X0 || g.y < F.Y0 || g.y > F.Y1) drop(g);
            });
        }
        function drawOutflow(T) {
            var step = Math.max(1.5 / (TALL * Math.max(CE, 0.3)), 0.012);
            wall.forEach(function (w) { // lobes roll outward with the front
                var n = puff(w[3] * 1.5, w[2] * 1.3 + w[6] * T), top = lift(w[5] * (0.2 + 1.0 * n) * (0.25 + 0.75 * w[4]));
                for (var f = 0; f <= top; f += step) {
                    var X = Math.round(sx(w[0], w[1])), Y = Math.round(sy(w[0], w[1], f));
                    var v = w[4] * (0.5 - 0.34 * f / (top + 0.02)) + (n - 0.5) * 0.6 * w[4];
                    var q = Math.floor(clamp(v) * 4 + (BAYER[(Y & 3) * 4 + (X & 3)] + 0.5) / 16);
                    if (q > 0) { var d = far(w[0], w[1], f), id = Y * s.w + X; if (X >= 0 && Y >= 0 && X < s.w && Y < s.h && d <= zbuf[id]) { s.px[id] = BLUE[Math.min(q, 2) - 1]; if (w[4] > 0.5) zbuf[id] = d; } }
                }
            });
            gusts.forEach(function (g) {
                g.tail.concat([[g.x, g.y, g.z]]).forEach(function (p, i, all) {
                    var f = lift(p[2]), next = all[i + 1] || p;
                    for (var k = 0; k < 3; k++) { // join the samples so the tail is a streak
                        var x = p[0] + (next[0] - p[0]) * k / 3, y = p[1] + (next[1] - p[1]) * k / 3, e = f + (lift(next[2]) - f) * k / 3;
                        plot(sx(x, y), sy(x, y, e), far(x, y, e), i > all.length - 3 ? BLUE[2] : i > all.length - 6 ? BLUE[1] : BLUE[0]);
                    }
                });
            });
        }

        // ---- the field instruments, enlarged and lined up on the open ground
        var SITE = [6, -7.2], STEP = 11, sonde = [];
        function icon(rows, X, Y) { // bottom row stands on the ground
            rows.forEach(function (row, j) { for (var i = 0; i < row.length; i++) if (row[i] !== '.') s.set(X + i - (row.length >> 1), Y - rows.length + 1 + j, row[i] === 'o' ? BLUE[2] : row[i] === 'w' ? WHITE : INK); });
        }
        function release() { // radiosonde: rises at 5 m/s and drifts with the wind
            var x = SITE[0] + 3 * STEP * KM, y = SITE[1], z = 0.02, h = FLOWLAPSE / FPS / 1000;
            sonde = [];
            while (z < 12.5 && y < F.Y1 && x > F.X0 && x < F.X1) {
                sonde.push([x, y, z]);
                for (var i = 0; i < 4; i++) { var a = F.wind(x, y, z); x += a[0] * h / 4; y += a[1] * h / 4; z = Math.max(0.02, z + (a[2] + 5) * h / 4); }
            }
        }
        function instruments(t) {
            var at = [0, 1, 2, 3].map(function (i) { var x = SITE[0] + i * STEP * KM; return [Math.round(sx(x, SITE[1])), Math.round(sy(x, SITE[1], 0))]; });
            icon(['#...#', '#####', '..#..', '..#..', '..#..', '#.#.#', '#####', '..#..', '..#..', '..#..', '..#..', '.###.', '#.#.#'], at[0][0], at[0][1]); // flux tower
            icon(['..###..', '#######', '#ooooo#', '#ooooo#', '#######', '#.....#'], at[1][0], at[1][1]);                                                       // Doppler lidar
            for (var i = 8; i < 22; i += 3) s.set(at[1][0] + Math.sin(t * 0.4) * i * 0.3, at[1][1] - i, INK);
            icon(['.####..', '######.', '##oo###', '#######', '..###..', '...#...', '...#...', '..###..', '.#...#.'], at[2][0], at[2][1]);                          // microwave radiometer
            var n = sonde.length, k = still ? Math.round(n * 0.35) : frame % (n + 18), p, f; // short pause between launches
            if (k >= n) return;
            for (i = 0; i < k; i += 3) { p = sonde[i]; f = lift(p[2]); plot(sx(p[0], p[1]), sy(p[0], p[1], f), far(p[0], p[1], f), INK); }
            p = sonde[k]; f = lift(p[2]);
            if (far(p[0], p[1], f) > (zbuf[(sy(p[0], p[1], f) | 0) * s.w + (sx(p[0], p[1]) | 0)] || 0)) return; // behind or inside cloud
            // the balloon swells as the pressure falls
            icon(p[2] < 4 ? ['.###.', '#www#', '#www#', '#www#', '.###.', '..#..', '..#..', '.###.'] : ['..###..', '.#www#.', '#wwwww#', '#wwwww#', '#wwwww#', '.#www#.', '..###..', '...#...', '...#...', '..###..'],
                Math.round(sx(p[0], p[1])), Math.round(sy(p[0], p[1], f)));
        }

        function draw(t) {
            var W = s.w, T = t * LAPSE / 1000, i, x, y, f, a, c;
            aimCamera(); clock = t;
            s.px.fill(0); zbuf.fill(1e9);

            // clouds first: they own the depth buffer
            var side = Math.max(2, Math.ceil(VOX / KM * Math.max(1.25, Math.abs(ct) + Math.abs(st)))), tallv = Math.max(2, Math.ceil(TALL * CE / LEVELS + VOX * Math.abs(SE) / KM));
            for (i = 0; i < voxels.length; i++) {
                var v = voxels[i], d = far(v[0], v[1], v[2]), X = Math.round(sx(v[0], v[1]) - side / 2), Y = Math.round(sy(v[0], v[1], v[2]) - tallv / 2), tone = -1;
                for (var q = 0; q < tallv; q++) for (var p = 0; p < side; p++) {
                    var u = X + p, w = Y + q; if (u < 0 || w < 0 || u >= W || w >= s.h) continue;
                    var id = w * W + u; if (d >= zbuf[id]) continue;
                    if (tone < 0) tone = v[3] + (puff(v[0] * 0.9 + v[1] * 0.5, v[2] * 12 + v[1] * 0.4 - (v[4] < 9 ? 20 : 4) * T) - 0.5) * 0.55;
                    zbuf[id] = d; s.px[id] = shade(tone, u, w);
                }
            }
            // tornado: a surface of revolution; its near side always moves left to right (cyclonic)
            var tx = sx(F.TORNADO.x, F.TORNADO.y), rows = Math.ceil(lift(F.WALL) * TALL * CE) + 1;
            for (y = 0; y <= rows; y++) {
                var z = heightOf(y / (TALL * CE)), ty = Math.round(sy(F.TORNADO.x, F.TORNADO.y, 0)) - y, td = far(F.TORNADO.x, F.TORNADO.y, y / (TALL * CE)) - 1.2;
                for (x = -Math.ceil(1.5 / KM); x <= 1.5 / KM; x++) {
                    var r = x * KM;
                    if (Math.abs(r) < 1.45 && z >= F.funnelBase(r)) { a = Math.round(tx + x); var rim = z < F.funnelBase(Math.abs(r) + KM); plot(a, ty, td, rim ? INK : shade(0.85 + 0.2 * Math.sin(r * 7 + y * 0.28 - T * 1000 * F.VMAX / F.CORE / 1000), a, ty)); }
                    else if (z < 0.1 && Math.abs(r) < 1.1 && hash(x + frame, y) > 0.5) plot(tx + x, ty, td, BLUE[1]); // dust
                }
            }
            // ground: oasis plants west of the line, desert sand east of it
            if (tilt > 0) dots.forEach(function (g) { // seen from below, the ground is left clear
                X = sx(g[0], g[1]); Y = sy(g[0], g[1], 0); d = far(g[0], g[1], 0);
                if (g[0] > F.LINE) return plot(X, Y, d, BLUE[1]);
                if (g[2] > 0.5) return;
                plot(X, Y, d, BLUE[1]); plot(X - 1, Y - 1, d, BLUE[1]); plot(X + 1, Y - 1, d, BLUE[1]);
            });
            drawOutflow(T);
            segment(F.X0, F.Y0, F.X1, F.Y0, 0, BLUE[1]); segment(F.X1, F.Y0, F.X1, F.Y1, 0, BLUE[1]); segment(F.X1, F.Y1, F.X0, F.Y1, 0, BLUE[1]); segment(F.X0, F.Y1, F.X0, F.Y0, 0, BLUE[1]);
            segment(F.LINE, F.Y0, F.LINE, F.Y1, 8, INK); segment(F.LINE + KM, F.Y0, F.LINE + KM, F.Y1, 8, INK); // convergence line
            // rain shafts
            rain.forEach(function (g) {
                f = 1 - ((g[2] + T * 8 / 9) % 1); f *= g[3];
                X = sx(g[0], g[1]); Y = sy(g[0], g[1], f); d = far(g[0], g[1], f);
                plot(X, Y, d, g[4]); plot(X, Y - 1, d, g[4]);
            });
            // cloud-to-ground flash from the rain core, one frame long
            if (frame % 84 === 83) for (f = lift(F.LCL), x = 5; f > 0; f -= 1 / TALL) { x += (hash(f, frame) - 0.5) * 0.4; plot(sx(x, 2), sy(x, 2, f), far(x, 2, f) - 3, INK); }
            // airflow
            lines.forEach(function (l) {
                var n = l.pts.length, pass, p;
                for (pass = 0; pass < 2; pass++) for (var i = 0; i < n; i++) {
                    var lag = (((frame * 4 - i) % l.gap) + l.gap) % l.gap;
                    if (pass && lag > l.gap * 0.28) continue;
                    p = l.pts[i]; f = lift(p[2]); X = sx(p[0], p[1]); Y = sy(p[0], p[1], f); d = far(p[0], p[1], f);
                    if (!pass) { plot(X, Y, d, PINK); continue; }
                    c = RED; plot(X, Y, d, c);
                    if (lag < l.gap * 0.1) { plot(X + 1, Y, d, c); plot(X, Y - 1, d, c); plot(X + 1, Y - 1, d, c); }
                }
            });
            instruments(t);
            // height axis on the eastern edge, compass on the desert floor
            if (Math.abs(ct) > 0.45 && Math.abs(tilt) < 62) { // pointless from overhead, in the way from the side
            y = 0; X = Math.round(sx(F.X1, y));
            for (f = 0; f <= lift(12); f += 0.5 / TALL) s.set(X, sy(F.X1, y, f), INK);
            [1, 2, 5, 12].forEach(function (h) { Y = Math.round(sy(F.X1, y, lift(h))); s.set(X - 1, Y, INK); s.set(X - 2, Y, INK); text(String(h), X - 3 - 4 * String(h).length, Y - 2); });
            text('KM', X - 2, sy(F.X1, y, lift(12)) - 9);
            }
            for (a = 0; a < 2.4; a += KM / 2) s.set(sx(23.8, -7 + a), sy(23.8, -7 + a, 0), INK);
            X = sx(23.8, -4.6); Y = sy(23.8, -4.6, 0); s.set(X - 1, Y + 1, INK); s.set(X + 1, Y + 1, INK); text('N', X - 1, Y - 7);

            marker(1, F.TORNADO.x + 0.1, F.TORNADO.y - 3.2, 0, 0);
            marker(2, -2.6, -7.2, 0, 0); marker(3, 4, F.Y0 + 0.3, 0, 0); marker(4, 11.4, 1.2, 0, 0);
            marker(5, 16.4, F.Y0 + 0.3, 0, 0); marker(6, F.LINE, F.Y0 + 0.2, 0, 0);
            marker(7, SITE[0] + STEP * 1.5 * KM, F.Y0 - 2.2, 0, 0);
            s.flush();
        }

        function resize() {
            var w = canvas.parentNode.clientWidth;
            s.cell = w < 640 ? 2 : 4;
            w = Math.floor(w / s.cell);
            if (!s.fit(w, Math.round(w * 0.53) + 4)) return;
            aimCamera();
            zbuf = new Float32Array(s.w * s.h);
            if (voxels) { release(); draw(1); }
        }
        function start() {
            build(); makeLines(); release();
            var i; rain = []; dots = [];
            for (i = 0; i < 2600; i++) {
                var r = 2.5 * Math.sqrt(-Math.log(1 - hash(i, 2) * 0.93)) * 0.8, a = hash(i, 3) * 6.283, x = 6.2 + r * Math.cos(a) * 1.25, y = 3.2 + r * Math.sin(a);
                rain.push([x, y, hash(i, 4), lift(Math.min(8, underside(x, y))), hash(i, 5) > 0.3 ? BLUE[1] : BLUE[0]]);
            }
            for (i = 0; i < 260; i++) dots.push([F.X0 + 0.3 + hash(i, 6) * 35.4, F.Y0 + 0.3 + hash(i, 7) * 17.4, hash(i, 8)]);
            makeOutflow();
            draw(1);
            if (!still) animate(canvas, FPS, function (now) {
                frame++; blow();
                turn = held ? base : base + 5 * Math.sin((now - rest) / 5000);
                draw(now / 1000);
            });
        }

        // drag or arrow keys: all the way round, from overhead to underneath, looking up at the cloud base. Double-click resets.
        var held = false, from = null, rest = 0, queued = false;
        function aim(a, b) {
            base = turn = a % 360; tilt = Math.max(-75, Math.min(86, b)); rest = performance.now();
            if (voxels && !queued) { queued = true; requestAnimationFrame(function () { queued = false; draw(clock); }); }
        }
        canvas.addEventListener('pointerdown', function (e) { held = true; base = turn; from = [e.clientX, e.clientY, turn, tilt]; canvas.setPointerCapture(e.pointerId); });
        canvas.addEventListener('pointermove', function (e) { if (held) aim(from[2] - (e.clientX - from[0]) * 0.4, from[3] + (e.clientY - from[1]) * 0.3); });
        ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function () { held = false; rest = performance.now(); }); });
        canvas.addEventListener('dblclick', function () { aim(6, 27); });
        canvas.addEventListener('keydown', function (e) {
            var k = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
            if (k) { aim(base + k[0], tilt + k[1]); e.preventDefault(); }
        });

        resize();
        addEventListener('resize', resize);
        // building the voxels takes a moment, so wait until the figure is close
        var near = new IntersectionObserver(function (e) { if (e[e.length - 1].isIntersecting) { near.disconnect(); start(); } }, { rootMargin: '900px' });
        near.observe(canvas);
    })();

    // ------------------------------------------------------------ UTCI: evolving a short formula
    (function () {
        // Rise in JJA-mean UTCI (0.1 °C), read off Fig. 7a-c of Kong & Hunt (2026). Rows run
        // north to south from 31.9N in steps of 1.25, columns west to east in steps of 1.875; 0 = outside the domain.
        var RISE = [
            [0,0,0,52,55,56,54,53,50, 0,0,0,51,53,53,51,50,49, 52,48,48,51,52,49,46,44,45, 46,45,47,49,50,46,42,40,41,
             42,43,44,46,44,41,37,37,36, 0,39,39,39,38,34,32,34,36, 0,37,35,34,33,30,29,30,35, 0,36,33,30,0,27,25,0,29],
            [0,0,0,67,66,67,67,67,64, 0,0,0,65,66,66,67,67,63, 70,66,64,66,67,66,65,64,62, 63,62,63,65,66,63,60,60,57,
             57,58,59,62,61,58,55,57,49, 0,55,56,56,55,51,48,50,48, 0,53,51,51,48,44,42,41,48, 0,52,49,46,0,39,34,0,41],
            [0,0,0,109,109,108,105,100,94, 0,0,0,108,108,107,106,105,95, 113,109,108,108,107,105,104,101,97, 107,106,107,108,107,102,98,97,89,
             100,102,103,103,101,95,91,93,79, 0,99,98,95,93,86,82,83,77, 0,97,92,89,84,76,72,68,78, 0,95,87,82,0,69,61,0,72]
        ];
        var STOPS = [[2, 255, 226, 218], [6.5, 255, 138, 110], [9, 255, 69, 38], [12, 168, 15, 10]];
        var GREY = rgba([176, 183, 203]), WIRE = rgba([200, 206, 222]), WHITE = rgba([255, 255, 255]);
        var LEAF = { S: rgba([255, 176, 32]), T: RED, D: BLUE[3], W: rgba([120, 196, 255]) }; // sunlight, temperature, dew point, wind
        var GLYPH = { S: ['###', '#..', '###', '..#', '###'], T: ['###', '.#.', '.#.', '.#.', '.#.'], D: ['##.', '#.#', '#.#', '#.#', '##.'], W: ['#.#.#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'] };
        var MW = 5, MH = 4, H = 54, MAPY = 11, LOOP = 34;

        // --- formulas as trees; `src` remembers the node each one was copied from, so copies can fly
        function N(k, a, b) { return { k: k, a: a, b: b }; }
        function copy(n) { return n && { k: n.k, a: copy(n.a), b: copy(n.b), src: n }; }
        function at(n, path) { return path ? at(n[path[0]], path.slice(1)) : n; }
        function cross(n, path, donor, c) { // n with the branch at `path` replaced by a copy of donor
            if (!path) { c = copy(donor); each(c, function (m) { m.graft = true; }); return c; }
            c = { k: n.k, src: n };
            c.a = path[0] === 'a' ? cross(n.a, path.slice(1), donor) : copy(n.a);
            c.b = path[0] === 'b' ? cross(n.b, path.slice(1), donor) : copy(n.b);
            return c;
        }
        function mutate(n, path, k) { var c = copy(n), m = at(c, path); m.k = k; m.hot = true; return c; }
        function each(n, f) { if (n) { f(n); each(n.a, f); each(n.b, f); } }
        function value(n, p) {
            if (typeof n.k === 'number') return n.k;
            if (!n.a) return p[n.k];
            var a = value(n.a, p), b = value(n.b, p);
            return n.k === '+' ? a + b : n.k === '-' ? a - b : a * b;
        }

        var sun = N('*', N(2.21), N('S')), dew = N('*', N(0.27), N('D')), wind = N('*', N(0.9), N('W')); // S in MJ m-2
        var A = N('+', sun, N('T')), B = N('-', N('T'), wind), C = N('+', N('T'), dew);
        var first = [N('*', N('S'), N('T')), A, N('-', N('D'), N('W')), B, C, N('+', N('D'), N('S'))].map(copy);
        first.forEach(function (n) { each(n, function (m) { m.src = null; }); });
        // Errors are computed, not drawn by hand: RMSE against Eq. (5) on made-up summer weather,
        // plus the 1.96 °C by which Eq. (5) itself misses the full UTCI.
        function eq5(p) { return 2.21 * p.S + p.T + 0.27 * p.D - 0.9 * p.W - 3.99; }
        var weather = [];
        for (var i = 0; i < 256; i++) weather.push({ S: 3.4 * (i % 4) / 3, T: 20 + 16 * ((i >> 2) % 4) / 3, D: 12 + 14 * ((i >> 4) % 4) / 3, W: 7 * (i >> 6) / 3 });
        function error(n) {
            var e = 0;
            weather.forEach(function (p) { e += Math.pow(value(n, p) - eq5(p), 2); });
            return Math.sqrt(e / weather.length + 1.96 * 1.96);
        }
        function best(pop) { return pop.slice().sort(function (a, b) { return a.err - b.err; }).slice(0, 3); }
        function rate(pop) { pop.forEach(function (n) { n.err = error(n); }); var top = best(pop); pop.forEach(function (n) { n.dead = top.indexOf(n) < 0; }); return top; }
        function next(top, kids) { return top.map(copy).concat(kids); }
        function settle(top) { return top.map(copy); } // survivors move up first; children are then copied from them

        // generation 1 -> 2
        var top = settle(rate(first)), a = top[0], c = top[1], b = top[2];
        var kids = [cross(a, 'b', b), cross(b, 'a', c), cross(c, 'a', a)];
        var bred1 = top.concat(kids);
        var G2 = next(bred1.slice(0, 3), [copy(kids[0]), copy(kids[1]), mutate(kids[2], '', '*')]);
        // generation 2 -> 3
        var top2 = settle(rate(G2)), G = top2[0], I = top2[1], A2 = top2[2];
        kids = [cross(I, 'aa', A2), cross(G, 'bb', at(I, 'ab')), cross(A2, 'b', G)];
        var bred2 = top2.concat(kids), win = copy(kids[0]);
        win.b = { k: '+', hot: true, a: win.b, b: { k: 3.99, hot: true } }; // an inserted node
        var G3 = next(bred2.slice(0, 3), [win, copy(kids[1]), mutate(kids[2], 'bb', 'D')]);
        rate(G3);
        var final = [copy(win)];
        G3.forEach(function (n) { n.dead = n !== win; });

        var STATES = [first, bred1, G2, bred2, G3, final];
        // [start, state shown, step label lit, what happens]
        var GROW = 3, SCENES = [
            [3.0, 0, 1, 'move'], [4.4, 0, 2, 'judge'], [6.4, 1, 3, 'cross'], [9.9, 2, 4, 'move'],
            [11.5, 2, 2, 'judge'], [13.5, 3, 3, 'cross'], [17.0, 4, 4, 'move'], [18.6, 4, 2, 'judge'], [20.6, 5, 5, 'move']
        ], SHOW = [22.2, 23.8, 25.4], SPLIT = 27.6;
        // share of the SSP5-8.5 rise due to each driver, % (Fig. 6f); the constant cancels in a difference
        var SHARE = [['T', 86], ['D', 15], ['S', 2], ['W', -3]];

        var fig = document.getElementById('utci'), canvas = fig.querySelector('canvas'), s = null, order = [], began = 0;
        var terms = fig.querySelectorAll('.formula span'), ssp = fig.querySelectorAll('.ssp li:not(.scale)'), steps = fig.querySelectorAll('.steps li'), shares = fig.querySelectorAll('.share');
        for (i = 0; i < 210; i++) order.push(Math.abs(Math.sin(i * 127.1 + 3) * 43758.5) % 1); // fixed scatter

        function heat(v) {
            var k = 1; while (k < 3 && v > STOPS[k][0]) k++;
            var a = STOPS[k - 1], b = STOPS[k], f = Math.max(0, Math.min(1, (v - a[0]) / (b[0] - a[0])));
            return rgba([1, 2, 3].map(function (j) { return Math.round(a[j] + (b[j] - a[j]) * f); }));
        }
        function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
        function box(x, y, w, h, c) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) s.set(x + i, y + j, c); }

        function layout() { // node centres: leaves in a row, parents midway above their children
            var stage = s.w - 9 * MW - 7, slot = Math.floor(stage / 3);
            STATES.forEach(function (pop, g) {
                pop.forEach(function (tree, n) {
                    var big = g === 5, dx = big ? 10 : 4, dy = big ? 10 : 5, count = 0;
                    each(tree, function (m) { if (!m.a) count++; });
                    var span = (count - 1) * dx, x = big ? Math.round((stage - span) / 2) : Math.max(1, (n % 3) * slot + Math.round((slot - span) / 2) - 1);
                    var y = big ? 5 : n < 3 ? 1 : 29;
                    tree.bar = [(n % 3) * slot + 1, y + 23, slot - 4];
                    (function place(m, depth) {
                        m.y = y + depth * dy; m.r = big ? 3 : 1;
                        if (m.a) { place(m.a, depth + 1); place(m.b, depth + 1); m.x = Math.round((m.a.x + m.b.x) / 2); } else { m.x = x; x += dx; }
                    })(tree, 0);
                });
            });
        }
        function node(m, x, y, r, c) {
            var i, j;
            if (m.a) { // operators are drawn as their own sign
                var th = r > 2 ? 1 : 0;
                box(x - r, y - r, 2 * r + 1, 2 * r + 1, WHITE);
                for (j = -r; j <= r; j++) for (i = -r; i <= r; i++)
                    if (m.k === '*' ? Math.abs(Math.abs(i) - Math.abs(j)) <= th : Math.abs(j) <= th && (r < 3 || m.k === '+' || Math.abs(i) <= r) || (m.k === '+' && Math.abs(i) <= th)) s.set(x + i, y + j, c || INK);
                return;
            }
            box(x - r, y - r, 2 * r + 1, 2 * r + 1, c || LEAF[m.k] || GREY);
            if (!LEAF[m.k]) box(x - r + 1, y - r + 1, 2 * r - 1, 2 * r - 1, WHITE); // constants are hollow
            else if (r === 3) GLYPH[m.k].forEach(function (row, j) { for (i = 0; i < row.length; i++) if (row[i] === '#') s.set(x - (row.length >> 1) + i, y - 2 + j, WHITE); });
        }
        function tree(root, f, fade, flash, flying) { // f: 0 = where the parts came from, 1 = in place
            each(root, function (m) {
                m.f = m.src ? f : Math.max(0, f * 2 - 1);
                var from = m.src || m;
                m.px = Math.round(from.x + (m.x - from.x) * f); m.py = Math.round(from.y + (m.y - from.y) * f);
            });
            each(root, function (m) {
                if (m.a && f > (flying ? 0.95 : 0.05)) [m.a, m.b].forEach(function (k) {
                    if (!k.f) return;
                    var bend = m.py + m.r + 1, x, wire = fade ? PINK : k.graft || k.lit ? BLUE[3] : WIRE;
                    if (k.py <= bend) return;
                    for (x = Math.min(m.px, k.px); x <= Math.max(m.px, k.px); x++) s.set(x, bend, wire);
                    for (x = bend; x < k.py - k.r; x++) s.set(k.px, x, wire);
                });
            });
            each(root, function (m) {
                if (!m.f) return;
                var r = Math.round((m.src || m).r + (m.r - (m.src || m).r) * f);
                node(m, m.px, m.py, r, fade ? PINK : 0);
                if (m.hot && flash) for (var i = -r - 1; i <= r + 1; i++) { s.set(m.px + i, m.py - r - 1, RED); s.set(m.px + i, m.py + r + 1, RED); s.set(m.px - r - 1, m.py + i, RED); s.set(m.px + r + 1, m.py + i, RED); }
            });
        }

        function draw(t) {
            var stage = s.w - 9 * MW - 7, mapX = s.w - 9 * MW - 1, i, scene = null, step = 0;
            s.px.fill(0);
            if (t < GROW) { // the operational polynomial, one square per term
                var gx = Math.round((stage - 62) / 2);
                for (i = 0; i < 210; i++) if (t > order[i] * 0.9 && t < 2.2 + order[i] * 0.7) box(gx + i % 21 * 3, 12 + (i / 21 | 0) * 3, 2, 2, BLUE[1]);
            }
            SCENES.forEach(function (c) { if (t >= c[0]) scene = c; });
            if (t >= SPLIT) { // the winning tree comes apart into its four drivers
                step = 6;
                var go = ease((t - SPLIT) / 1.1), grow = ease((t - SPLIT - 1.1) / 1), axis = 14, scale = (stage - 38) / 86;
                each(final[0], function (m) {
                    for (var n = 0; n < 4; n++) if (SHARE[n][0] === m.k) {
                        if (grow) box(SHARE[n][1] < 0 ? axis - Math.round(3 * scale * grow) : axis + 1, 5 + n * 12, Math.max(1, Math.round(Math.abs(SHARE[n][1]) * scale * grow)), 7, LEAF[m.k]);
                        node(m, Math.round(m.x + (4 - m.x) * go), Math.round(m.y + (8 + n * 12 - m.y) * go), 3);
                    }
                });
                if (grow) for (i = 2; i < 51; i++) s.set(axis, i, GREY);
            } else if (scene) {
                var age = t - scene[0];
                step = scene[2];
                var crossing = scene[3] === 'cross', born = Math.floor((age - 0.6) / 0.95); // which child is being made
                if (crossing) STATES[scene[1]].forEach(function (n, k) {
                    each(n, function (m) { if (k < 3) m.lit = false; else if (m.graft && k - 3 === born) m.src.lit = true; }); // show the donated branch
                });
                STATES[scene[1]].forEach(function (n, k) {
                    var judging = scene[3] === 'judge', f = judging ? 1 : ease(age / (scene[1] === 5 ? 1.1 : 1.2));
                    if (crossing) {
                        if (k > 2 && born < k - 3) return;
                        tree(n, ease(k < 3 ? age / 0.6 : (age - 0.6 - (k - 3) * 0.95) / 0.75), false, false, k > 2);
                        return;
                    }
                    if (scene[1] === 0) { if (!judging && age < k * 0.12) return; f = 1; }
                    if (judging && n.dead && age > 1.5) return;
                    tree(n, f, judging && n.dead && age > 0.9, Math.floor(age * 5) % 2 === 0 && !judging);
                    if (judging) box(n.bar[0], n.bar[1], Math.round(Math.min(n.bar[2], n.err * 1.7) * ease(age / 0.6)), 2, n.dead && age > 0.9 ? PINK : BLUE[2]);
                });
            }
            var now = -1;
            SHOW.forEach(function (at, n) { if (t >= at) now = n; });
            for (i = 0; i < 72; i++) {
                if (!RISE[0][i]) continue;
                var c = i % 9, r = i / 9 | 0, n = now;
                if (n >= 0 && t - SHOW[n] < c * 0.07 + 0.02) n--; // each scenario sweeps in from the west
                box(mapX + c * MW, MAPY + r * MH, MW, MH, n < 0 ? rgba([238, 241, 248]) : heat(RISE[n][i] / 10));
            }
            s.flush();
            shares.forEach(function (el, n) {
                el.style.opacity = t > SPLIT + 1.9 ? 1 : 0;
                el.style.left = (14 + Math.max(0, SHARE[n][1]) * (stage - 38) / 86 + 3) * s.cell + 'px';
                el.style.top = (8.5 + n * 12) * s.cell + 'px';
            });
            terms.forEach(function (el, n) { el.classList.toggle('off', t < 21 + n * 0.2); });
            ssp.forEach(function (el, n) { el.classList.toggle('on', n === now); });
            steps.forEach(function (el, n) { el.classList.toggle('on', n === step); });
        }
        function resize() {
            var w = fig.clientWidth, cell = Math.max(2, Math.min(4, Math.floor(w / 140)));
            if (!s || s.cell !== cell) s = surface(canvas, cell);
            if (s.fit(Math.floor(w / cell), H)) { layout(); draw(still ? LOOP : 0); }
        }
        resize();
        addEventListener('resize', resize);
        if (!still) animate(canvas, 24, function (now) { began = began || now; draw((now - began) / 1000 % LOOP); });
    })();

    // ------------------------------------------------------------ the route so far, on a world map
    (function () {
        var STOPS = [[32.21, 118.72], [51.44, -0.94], [22.31, 39.10]]; // Nanjing, Reading, Thuwal
        var DEPART = [1, 5.4], ARRIVE = [4.6, 7.8], LOOP = 12;
        var UP = ['...#...', '...#...', '..###..', '.#####.', '#######', '...#...', '..###..'];
        var DIAGONAL = ['.....##', '######.', '.#####.', '...###.', '..#.##.', '##...#.', '.#.....'];
        var fig = document.getElementById('route'), canvas = fig.querySelector('canvas'), labels = fig.querySelectorAll('.stop');
        var bytes = atob(LAND), s = null, began = 0, deg, land, legs;

        function isLand(row, col) { var i = row * 360 + col; return bytes.charCodeAt(i >> 3) >> (7 - i % 8) & 1; }
        function cell(p) { return [Math.floor((p[1] + 180) / deg), Math.floor((80 - p[0]) / deg)]; }
        function vec(p) { var a = p[0] * Math.PI / 180, b = p[1] * Math.PI / 180; return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]; }
        function greatCircle(p, q) {
            var a = vec(p), b = vec(q), w = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]), path = [];
            for (var i = 0; i <= 600; i++) {
                var f = Math.sin((1 - i / 600) * w) / Math.sin(w), g = Math.sin(i / 600 * w) / Math.sin(w);
                var v = [0, 1, 2].map(function (k) { return f * a[k] + g * b[k]; });
                var c = cell([Math.asin(v[2]) * 180 / Math.PI, Math.atan2(v[1], v[0]) * 180 / Math.PI]), last = path[path.length - 1];
                if (!last || last[0] !== c[0] || last[1] !== c[1]) path.push(c);
            }
            return path;
        }
        function plane(x, y, dx, dy) {
            var way = (Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8, art = way % 2 ? DIAGONAL : UP;
            art.forEach(function (row, j) {
                for (var i = 0; i < 7; i++) if (row[i] === '#') {
                    var a = i - 3, b = j - 3, k = way >> 1, c;
                    while (k--) { c = a; a = -b; b = c; } // quarter turns clockwise
                    s.set(x + a, y + b, INK);
                }
            });
        }
        function draw(t) {
            s.px.set(land);
            var flying = null;
            legs.forEach(function (path, n) {
                var f = Math.max(0, Math.min(1, (t - DEPART[n]) / (ARRIVE[n] - DEPART[n])));
                f = f * f * (3 - 2 * f);
                var end = Math.floor(f * (path.length - 1));
                for (var i = 0; i < end; i++) if (i % 4 < 2) s.set(path[i][0], path[i][1], BLUE[3]);
                if (f > 0 && f < 1) { var p = path[Math.max(0, end - 4)], q = path[Math.min(path.length - 1, end + 4)]; flying = [path[end][0], path[end][1], q[0] - p[0], q[1] - p[1]]; }
            });
            STOPS.forEach(function (p, n) {
                var here = n === 0 ? t > 0.2 : t >= ARRIVE[n - 1], c = cell(p);
                labels[n].style.opacity = here ? 1 : 0;
                if (!here) return;
                for (var j = -1; j < 2; j++) for (var i = -1; i < 2; i++) s.set(c[0] + i, c[1] + j, INK);
            });
            if (flying) plane.apply(null, flying);
            s.flush();
        }
        function resize() {
            var w = fig.clientWidth, size = w >= 600 ? 4 : w >= 480 ? 3 : 2;
            if (!s || s.cell !== size) s = surface(canvas, size);
            var cols = Math.floor(w / size);
            if (!s.fit(cols, Math.round(136 * cols / 360))) return;
            deg = 360 / cols;
            land = new Uint32Array(s.w * s.h);
            for (var y = 0; y < s.h; y++) for (var x = 0; x < s.w; x++) { // average the mask over each drawn pixel
                for (var hit = 0, j = 0; j < 3; j++) for (var i = 0; i < 3; i++) hit += isLand(Math.min(135, Math.floor((y + (j + 0.5) / 3) * deg)), Math.min(359, Math.floor((x + (i + 0.5) / 3) * deg)));
                if (hit > 4) land[y * s.w + x] = BLUE[0];
            }
            legs = [greatCircle(STOPS[0], STOPS[1]), greatCircle(STOPS[1], STOPS[2])];
            STOPS.forEach(function (p, n) { var c = cell(p); labels[n].style.left = (c[0] + 0.5) * size + 'px'; labels[n].style.top = (c[1] + 0.5) * size + 'px'; });
            draw(still ? LOOP : 0);
        }
        resize();
        addEventListener('resize', resize);
        if (!still) animate(canvas, 24, function (now) { began = began || now; draw((now - began) / 1000 % LOOP); });
    })();
})();

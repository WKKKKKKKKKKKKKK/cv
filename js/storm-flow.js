// Three-dimensional airflow for the storm drawing. x is east, y is north, z is up (km); winds in
// m/s, relative to the storm. The mass flux is the curl of a vector potential A,
//     rho0 * v = curl(A)
// so the anelastic continuity equation div(rho0 * v) = 0 holds identically, and the horizontal part
// of A is zero at the ground, so no air crosses it. The pattern is prescribed: it does not solve
// the momentum or energy equations, but its amplitudes follow the scalings noted below.
var StormFlow = (function () {
    var F = {
        X0: -10.8, X1: 25.2, Y0: -9, Y1: 9,
        LCL: 1.0, EL: 12.0, TOP: 13.2,        // cloud base, equilibrium level, top of the flow
        LINE: 20.0,                            // convergence line: oasis to the west, desert to the east
        ZOASIS: 1.2, ZDESERT: 2.0,             // boundary-layer depth
        // cold pools: centre, semi-axes, depth, temperature deficit. The rear one is the stronger.
        REAR: { x: -7, y: -2, a: 6.3, b: 7, depth: 0.9, dTheta: 7 },
        FWD: { x: 6, y: 4, a: 6.5, b: 4.8, depth: 0.6, dTheta: 3.5 },
        TORNADO: { x: -0.7, y: -0.9 },
        WALL: 0.6, VMAX: 80, CORE: 0.65, G: 9.81
    };
    var UP = 21, UPR = 3.3, SPIN = 10;         // peak updraught mass flux (about 55 m/s, so CAPE of at least 1500 J/kg) and radius, mesocyclone rotation (m/s per km)
    var ROLLW = 2.2, LINEU = 4;                // roll updraught, flow into the convergence line
    // Rolls lie along the low-level wind, which blows from the south-south-east.
    var TILT = Math.atan2(4, 9), CT = Math.cos(TILT), ST = Math.sin(TILT);
    F.AXIS = [-ST, CT];
    F.across = function (x, y) { return (x - F.LINE) * CT + (y + 4) * ST; }; // 0 where a roll updraught meets the line
    F.zi = function (x) { return x < F.LINE ? F.ZOASIS : F.ZDESERT; };

    function ease(a, b, v) { v = (v - a) / (b - a); v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); }
    F.ease = ease;
    F.rho = function (z) { return Math.exp(-z / 9); };
    // density-current speed, 0.77 * sqrt(g * dTheta/theta * depth)
    F.speed = function (c) { return 0.77 * Math.sqrt(F.G * c.dTheta / 300 * 1000 * c.depth); };

    function inside(c, x, y) { return Math.hypot((x - c.x) / c.a, (y - c.y) / c.b); } // 1 on the gust front
    function pool(c, x, y) { // depth of the cold air: shallow body, deeper head behind the front
        var b = (1 - inside(c, x, y)) * Math.min(c.a, c.b);
        return b <= 0 ? 0 : c.depth * (0.7 + 0.45 * Math.exp(-Math.pow((b - 1) / 0.9, 2))) * ease(0, 0.8, b);
    }
    F.edge = function (c, x, y) { return (1 - inside(c, x, y)) * Math.min(c.a, c.b); }; // km behind the gust front
    F.coldTop = function (x, y) { return Math.max(pool(F.REAR, x, y), pool(F.FWD, x, y)); };
    // strength of the rolls: none near the storm or on the line itself, weak in the shade of the anvil
    F.rollStrength = function (x) { return ease(7, 9, x) * (0.4 + 0.6 * ease(12.5, 15, x)) * ease(0.3, 1.2, Math.abs(x - F.LINE)); };

    // Vector potential of the rolls and of the convergence line, over height s above the cold air.
    function local(x, y, s, A) {
        var zi = F.zi(x), l = x - F.LINE;
        if (s < zi) { // wavelength is twice the boundary-layer depth
            var p = ROLLW * zi / Math.PI * Math.sin(Math.PI / zi * F.across(x, y)) * Math.sin(Math.PI * s / zi) * F.rollStrength(x);
            A[0] += p * F.AXIS[0]; A[1] += p * F.AXIS[1];
        }
        A[1] += LINEU * 1.4 * s / 1.4 * Math.exp(-s / 1.4) * Math.tanh(l / 0.6) * Math.exp(-l * l / 3);
    }
    function potential(x, y, z, full) {
        var A = [0, 0, 0], h = F.coldTop(x, y);
        // The top of the cold air is a material surface: warm flow lives above it and must ride over.
        var s = z > h ? (z - h) * F.TOP / (F.TOP - h) : 0;
        local(x, y, s, A);
        if (!full) return A;
        // environment: south-south-easterly near the ground, veering to westerly aloft
        A[0] += 9 * s - 5 * (s - 3 * Math.tanh(s / 3));
        A[1] -= -4 * s + 10 * (s - 5 * Math.tanh(s / 5));
        var dx = x - 0.17 * z, dy = y - 0.1 * z, g = Math.exp(-(dx * dx + dy * dy) / (UPR * UPR));
        if (z < F.TOP) { var m = UP / 2 * Math.sin(Math.PI * s / F.TOP) * g; A[0] -= m * dy; A[1] += m * dx; }
        A[2] += SPIN * UPR * UPR / 2 * g * ease(0.3, 3, z) * F.rho(z) * (1 - ease(8, 12, z)); // cyclonic
        // rear-flank downdraught, spreading out at the ground and stopping at its gust front
        var c = F.REAR, q = inside(c, x, y), e;
        if (q < 1) {
            e = Math.pow(1 - q * q, 2) * F.speed(c) / 1.8 * z * Math.exp(-z / c.depth);
            A[0] += e * (y - c.y); A[1] -= e * (x - c.x);
        }
        // forward flank: rain-cooled air circulating beneath its own top
        c = F.FWD; q = inside(c, x, y); h = pool(c, x, y);
        if (q < 1 && z < h) {
            e = (1 - q * q) * F.speed(c) / 2.3 * h / Math.PI * Math.sin(Math.PI * z / h);
            A[0] += e * (y - c.y); A[1] -= e * (x - c.x);
        }
        return A;
    }
    // full = false gives only the roll and line circulations, i.e. motion relative to the mean wind
    F.wind = function (x, y, z, full) {
        var e = 2e-3, f = full !== false, r = 2 * e * F.rho(z);
        var a = potential(x + e, y, z, f), b = potential(x - e, y, z, f), c = potential(x, y + e, z, f), d = potential(x, y - e, z, f),
            u = potential(x, y, z + e, f), v = potential(x, y, z - e, f);
        return [(c[2] - d[2] - u[1] + v[1]) / r, (u[0] - v[0] - a[2] + b[2]) / r, (a[1] - b[1] - c[0] + d[0]) / r];
    };

    // Condensation funnel: the height where the pressure drop of a Rankine vortex in cyclostrophic
    // balance condenses the inflow. Outside the core v * r is constant (angular momentum).
    // It touches the ground when VMAX^2 > g * WALL.
    F.funnelBase = function (r) {
        var q = Math.abs(r) / F.CORE;
        return F.WALL - F.VMAX * F.VMAX / F.G / 1000 * (q < 1 ? 1 - q * q / 2 : 1 / (2 * q * q));
    };
    return F;
})();

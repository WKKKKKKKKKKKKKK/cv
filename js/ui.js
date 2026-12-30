(function () {
    // highlight the current section in the header
    var links = Array.prototype.slice.call(document.querySelectorAll('#nav .sec'));
    var targets = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
    var contact = document.getElementById('contact');
    function onScroll() {
        var line = innerHeight * 0.35, active = -1;
        targets.forEach(function (s, i) { if (s.getBoundingClientRect().top <= line) active = i; });
        if (contact.getBoundingClientRect().top <= line) active = -1;
        links.forEach(function (a, i) { a.classList.toggle('active', i === active); });
    }
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    onScroll();

    // photo strip
    var N = 9, strip = document.getElementById('strip');
    var SIZES = [[720, 540], [540, 720], [540, 720], [720, 540], [540, 720], [720, 540], [502, 720], [540, 720], [405, 720]];
    for (var i = 1; i <= N; i++) {
        var b = document.createElement('button');
        b.type = 'button';
        b.dataset.i = i - 1;
        b.setAttribute('aria-label', 'Open field photo ' + i);
        b.innerHTML = '<img loading="lazy" width="' + SIZES[i - 1][0] + '" height="' + SIZES[i - 1][1] + '" src="images/thumbs/photo' + i + '.jpg" alt="Blencathra field campaign photo ' + i + '">';
        strip.appendChild(b);
    }
    var smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    function slide(dir) { strip.scrollBy({ left: dir * strip.clientWidth * 0.8, behavior: smooth }); }
    document.getElementById('filmPrev').onclick = function () { slide(-1); };
    document.getElementById('filmNext').onclick = function () { slide(1); };

    // lightbox
    var lb = document.getElementById('lightbox'), img = document.getElementById('lbImg'), count = document.getElementById('lbCount');
    var closeBtn = document.getElementById('lbClose'), cur = 0, opener = null;
    function show(i) {
        cur = (i + N) % N;
        img.src = 'images/large/photo' + (cur + 1) + '.jpg';
        img.alt = 'Blencathra field campaign photo ' + (cur + 1);
        count.textContent = (cur + 1) + ' / ' + N;
    }
    function close() { lb.classList.remove('open'); document.body.style.overflow = ''; if (opener) opener.focus(); }
    strip.addEventListener('click', function (e) {
        opener = e.target.closest('button');
        if (!opener) return;
        show(+opener.dataset.i);
        lb.classList.add('open');
        document.body.style.overflow = 'hidden';
        closeBtn.focus();
    });
    closeBtn.onclick = close;
    document.getElementById('lbPrev').onclick = function () { show(cur - 1); };
    document.getElementById('lbNext').onclick = function () { show(cur + 1); };
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    addEventListener('keydown', function (e) {
        if (!lb.classList.contains('open')) return;
        if (e.key === 'Escape') close();
        if (e.key === 'ArrowLeft') show(cur - 1);
        if (e.key === 'ArrowRight') show(cur + 1);
        if (e.key === 'Tab') { // keep focus inside the viewer
            var f = Array.prototype.slice.call(lb.querySelectorAll('button')), k = f.indexOf(document.activeElement);
            e.preventDefault();
            f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
        }
    });
})();

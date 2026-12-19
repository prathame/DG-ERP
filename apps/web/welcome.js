'use strict';
      const $ = q => document.querySelector(q),
        all = q => Array.from(document.querySelectorAll(q));
      const stage = $('.stage'),
        story = $('.story'),
        copy = $('.copy'),
        seal = $('#seal'),
        hint = $('.hint'),
        desk = $('.desk'),
        wrap = $('#deskWrap'),
        header = $('header'),
        pause = $('#pause'),
        end = $('#cancelTour');
      const logo = $('.brand').innerHTML;
      const icon = n => '<svg class="s" aria-hidden="true"><use href="#i-' + n + '"/></svg>';

      $('#year').textContent = new Date().getFullYear();

      const language = $('#language');
      const localized = all('[data-hi]').map(el => ({ el, original: Array.from(el.childNodes) }));
      function applyLanguage() {
        const code = language.value;
        document.documentElement.lang = code;
        $('#locale').textContent = { en: 'EN', hi: 'हि', gu: 'ગુ', mr: 'म' }[code];
        for (const { el, original } of localized) {
          if (code === 'en') el.replaceChildren(...original);
          else el.textContent = el.dataset[code];
        }
      }
      language.onchange = applyLanguage;
      applyLanguage();
      $('#theme').onclick = () => {
        const light = document.documentElement.classList.toggle('light');
        $('#theme').setAttribute('aria-pressed', String(light));
      };

      const stories = all('.quotes figure');
      let currentStory = 0;
      function showStory(offset) {
        currentStory = (currentStory + offset + stories.length) % stories.length;
        stories.forEach((story, index) => {
          story.hidden = index !== currentStory;
        });
        $('#storyCount').textContent = currentStory + 1 + ' / ' + stories.length;
      }
      $('#nextStory').onclick = () => showStory(1);
      $('#prevStory').onclick = () => showStory(-1);
      showStory(0);

      const enquiry = $('#enquiry');
      const composeHint = $('#composeHint');
      const initialHint = composeHint.textContent;
      const resetRequest = $('#enquiry button[type=reset]');
      let billingPeriod = 'Monthly';
      let requestedPlan = 'Free Trial';
      function setRequest(plan) {
        requestedPlan = plan;
        const isTrial = plan === 'Free Trial';
        $('#trialTitle').hidden = $('#startLabel').hidden = !isTrial;
        $('#quoteTitle').hidden = $('#quoteLabel').hidden = isTrial;
        $('#quotePlan').textContent = plan;
        $('#enquiryNote').textContent = isTrial
          ? 'No credit card. Setup in 5 minutes.'
          : billingPeriod + ' billing. Tell us how many people and locations you need to cover.';
        const message = isTrial
          ? 'I would like to try Dhandho for 14 days.'
          : 'I would like a quote for Dhandho ' + plan + ' with ' + billingPeriod.toLowerCase() + ' billing.';
        $('#whatsapp').href = 'https://wa.me/918806907616?text=' + encodeURIComponent(message);
        $('#mail').href =
          'mailto:patelprathamesh007@gmail.com?subject=' +
          encodeURIComponent('Dhandho ' + plan) +
          '&body=' +
          encodeURIComponent(message);
        resetRequest.hidden = true;
        composeHint.textContent = initialHint;
      }
      setRequest(requestedPlan);
      all('[data-period]').forEach(button => {
        button.onclick = () => {
          billingPeriod = button.dataset.period;
          all('[data-period]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
          setRequest(requestedPlan);
        };
      });
      all('[data-contact]').forEach(button => {
        button.onclick = () => {
          stopTour();
          setRequest(button.dataset.plan || 'Free Trial');
          enquiry.scrollIntoView({ behavior: paused ? 'instant' : 'smooth', block: 'start' });
          $('#person').focus({ preventScroll: true });
        };
      });
      enquiry.onreset = () => setRequest('Free Trial');
      enquiry.addEventListener('submit', (event) => {
        event.preventDefault();
        const value = id => $(id).value.trim() || 'N/A';
        const request =
          requestedPlan === 'Free Trial' ? '14-day free trial' : requestedPlan + ' quote (' + billingPeriod + ')';
        enquiry.elements.namedItem('su').value = 'Dhandho enquiry — ' + request + ' — ' + value('#person');
        enquiry.elements.namedItem('body').value = [
          'Request: ' + request,
          'Name: ' + value('#person'),
          'Phone: ' + value('#phone'),
          'Email: ' + value('#email'),
          'Company: ' + value('#company'),
          '',
          $('#message').value.trim(),
        ].join('\n');
        const draft = new URL(enquiry.action);
        for (const [key, value] of new FormData(enquiry)) draft.searchParams.set(key, String(value));
        window.open(draft.href, '_blank', 'noopener,noreferrer');
        composeHint.textContent = 'Finish sending in Gmail. We’ll get back to you within 24 hours.';
        resetRequest.hidden = false;
      });

      const menu = $('.hamburger'),
        nav = $('nav');
      function toggleMenu(on) {
        nav.classList.toggle('open', on);
        menu.setAttribute('aria-expanded', String(on));
        menu.innerHTML = icon(on ? 'close' : 'menu');
      }
      menu.onclick = () => toggleMenu(!nav.classList.contains('open'));
      document.addEventListener('click', e => {
        if (nav.classList.contains('open') && !e.composedPath().includes(menu)) toggleMenu(false);
      });
      const data = [
        [
          'Sales overview',
          [
            ['Invoiced', '₹4,82,500'],
            ['Received', '₹3,60,000'],
            ['Outstanding', '₹1,22,500'],
          ],
          'Daily sales',
          [42, 66, 51, 83, 58, 68, 98],
          'Recent invoices',
          'bill',
          [
            ['Patel Traders', '₹12,500'],
            ['Shah Electricals', '₹24,000'],
            ['Narmada Tools', '₹8,250'],
          ],
        ],
        [
          'Invoices',
          [
            ['Total invoices', '48'],
            ['Paid', '36'],
            ['Open', '12'],
          ],
          'Invoices created',
          [4, 6, 5, 8, 7, 7, 11],
          'Overdue invoices',
          'bill',
          [
            ['Ravi Enterprises', '₹15,200'],
            ['Vyas Hardware', '₹9,800'],
            ['Shree Sales', '₹7,000'],
          ],
        ],
        [
          'Inventory',
          [
            ['Products', '126'],
            ['In stock', '119'],
            ['Out of stock', '7'],
          ],
          'Units sold',
          [60, 45, 61, 70, 48, 74, 91],
          'Low stock',
          'box',
          [
            ['Drill bit set', '4 left'],
            ['Brass hinges', '6 left'],
            ['Socket wrench', '2 left'],
          ],
        ],
        [
          'Payments',
          [
            ['Received', '₹3,60,000'],
            ['Outstanding', '₹1,22,500'],
            ['Overdue', '₹32,000'],
          ],
          'Payments received',
          [17, 25, 19, 28, 35, 24, 47],
          'Recent payments',
          'cash',
          [
            ['Patel Traders', '₹12,500'],
            ['Narmada Tools', '₹8,250'],
            ['Sunrise Metals', '₹16,450'],
          ],
        ],
      ];
      const rows = (type, list) =>
        list
          .map(
            ([label, value]) =>
              '<div class="transaction">' + icon(type) + '<span>' + label + '</span><b>' + value + '</b></div>',
          )
          .join('');
      function updatePanel(index) {
        const [title, metrics, chart, values, latest, type, list] = data[index];
        $('#panelTitle').textContent = title;
        const heights = values
          .map((v, i) => '<i style="--h:' + (v / Math.max(...values)) * 99 + '%;--wait:' + i * 45 + 'ms"></i>')
          .join('');
        $('#dashboardData').innerHTML =
          '<div class="swap"><div class="totals">' +
          metrics.map(([label, value]) => '<div><span>' + label + '</span><b>' + value + '</b></div>').join('') +
          '</div><div class="details"><div class="chart"><span class="chartCaption">' +
          chart +
          '</span><div aria-hidden="true" class="barplot">' +
          heights +
          '</div><div class="days"><span>1 Dec</span><span>4 Dec</span><span>7 Dec</span></div></div><div class="ledger"><span class="chartCaption">' +
          latest +
          '</span>' +
          rows(type, list) +
          '</div></div></div>';
      }
      function device(i) {
        const art = $('.slide');
        art.className = 'slide ' + ['', 'phone', 'browser'][i];
        $('#deviceCopy').textContent = [
          'Use keyboard shortcuts at the counter, print GST invoices and keep billing offline with the on-premises edition for Windows and macOS.',
          'Check a payment on the go and share the receipt with your customer from iOS or Android.',
          'Open Dhandho in your browser to review sales, check outstanding balances and export reports.',
        ][i];
        art.innerHTML =
          '<div class="swap">' +
          (i === 1
            ? logo +
              '<div class="ok">' +
              icon('tick') +
              '</div><small>Payment received</small><div class="amount">₹12,500</div>' +
              rows('bill', [
                ['Invoice', '1048'],
                ['Paid by', 'UPI'],
              ])
            : '<div class="head">' +
              logo +
              '<span>' +
              (i ? 'Overview' : 'INV-1048') +
              '</span></div>' +
              (i
                ? '<small>Outstanding</small><div class="amount">₹1,22,500</div>' + rows('bill', data[1][6])
                : '<small>Patel Traders</small><div class="amount">₹12,500</div>' +
                  rows('box', [
                    ['Power drill × 2', '₹10,000'],
                    ['Drill bit set × 5', '₹2,500'],
                  ]))) +
          '</div>';
      }
      function bindTabs(sel, update) {
        const buttons = all(sel);
        buttons.forEach(
          (b, i) =>
            (b.onclick = () => {
              buttons.forEach(item => item.setAttribute('aria-pressed', String(b === item)));
              update(i);
            }),
        );
        update(0);
      }
      bindTabs('.dnav button', updatePanel);
      bindTabs('.tabs button', device);
      const observer = new IntersectionObserver(
        items =>
          items.forEach(it => {
            if (it.isIntersecting) {
              it.target.classList.add('in');
              observer.unobserve(it.target);
            }
          }),
        { threshold: 0.03 },
      );
      all('.reveal').forEach(el => observer.observe(el));
    

      // Each bundle opens from a caustic, then fans out over half the circumference of the brand halo.
      const rays = $('#rays'),
        glow = $('#bloom'),
        ctx = rays.getContext('2d', { alpha: false }),
        blur = glow.getContext('2d');
      const pi = Math.PI,
        TAU = pi * 2,
        sin = Math.sin,
        cos = Math.cos,
        mix = (a, b, k) => a + (b - a) * k;
      const clamp = x => Math.min(1, Math.max(0, x)),
        ease = (a, b, x) => {
          let t = clamp((x - a) / (b - a));
          return t * t * (3 - 2 * t);
        };
      let seed = 34523;
      function rnd() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      }
      const fibres = Array.from({ length: 700 }, (_, i) => ({
        side: i % 2 ? 1 : -1,
        id: i,
        pos: rnd(),
        rad: rnd(),
        band: rnd(),
        sway: rnd() - 0.5,
        spread: rnd() - 0.5,
        phase: rnd() * TAU,
        speed: 0.12 + 0.27 * rnd(),
        fine: rnd() ** 3,
        ray: rnd(),
        noise: rnd() - 0.5,
      }));
      const stars = Array.from({ length: 400 }, () => [rnd(), rnd(), rnd(), rnd(), rnd()]);
      let W,
        H,
        DPR,
        compact,
        progress = 0,
        travel = 1,
        screenY = 0,
        px = 0,
        py = 0,
        mx = 0,
        my = 0,
        time = 0,
        refresh = true,
        visible = true;
      let playing = false,
        tourAt = 0,
        prev = 0,
        last = 0,
        frameId = 0;
      const media = matchMedia('(prefers-reduced-motion: reduce)');
      let reduced = media.matches,
        paused = reduced;
      const tau = x => x - Math.floor(x);
      function aura(x, y, w, h, color, power) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(w, h);
        let g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, 'rgba(' + color + ',' + power + ')');
        g.addColorStop(0.26, 'rgba(' + color + ',' + power * 0.46 + ')');
        g.addColorStop(0.6, 'rgba(' + color + ',' + power * 0.105 + ')');
        g.addColorStop(1, 'rgba(' + color + ',0)');
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
      function paint(t, p) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#080604';
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';
        const k = ease(0.08, 0.46, p),
          lift = ease(0.53, 0.92, p),
          gain = 1 - ease(0.66, 1, p) * 0.86;
        const d = Math.min(W, H),
          cx = W * 0.5 + px * d * 0.035,
          cy = H * (0.5 - 0.31 * lift) + py * d * 0.025;
        const radius = d * (0.117 + 0.005 * sin(t * 1.9)) * (1 - 0.38 * lift);
        const birth = ease(0, 1.12, t),
          flash = 1 - ease(0.15, 1.15, t);
        const tipX = compact ? 0.031 : 0.119,
          spread = compact ? 0.42 : 0.59;
        const wobble = sin(t * 0.53),
          motionY = (compact ? 0.135 : 0.075) * H;
        if (p < 0.48) {
          for (const s of [-1, 1]) {
            const nx = W * (0.5 + s * (0.5 - tipX)) + px * d * 0.047 + s * d * 0.023 * wobble,
              ny = H * 0.5 - s * motionY * (0.8 + 0.52 * sin(t * 0.58)) + 0.055 * d * py;
            const a = (1 - k) * 0.85;
            aura(nx, ny, d * 0.54, d * 0.44, '172,78,9', a * 0.64);
            aura(nx, ny, d * 0.19, d * 0.158, '238,124,24', a * 0.86);
            aura(nx, ny, d * 0.22, d * 0.013, '255,209,119', a * 0.69);
            aura(nx, ny, d * 0.058, d * 0.048, '255,220,164', a);
          }
        }
        if (k > 0) {
          aura(cx, cy, radius * 4, radius * 4, '167,74,8', k * 0.27 * gain);
          aura(cx, cy, radius * 1.75, radius * 1.75, '251,129,19', k * 0.24 * gain);
        }
        if (flash > 0) {
          const x = W * ease(0, 0.86, t);
          aura(x, cy, W * 0.6, 6, '255,210,134', flash);
          aura(x, cy, W * 0.1, H * 0.14, '255,188,84', flash);
        }
        const density = compact ? Math.round(390 + 170 * k) : 700,
          scale = compact ? 0.77 : 1;
        for (let i = 0; i < density; i++) {
          const f = fibres[i],
            s = f.side,
            sign = f.band > 0.5 ? 1 : -1,
            phase = t * f.speed;
          const drift = sin(t * 0.7 + f.phase),
            A = sign * (0.28 + f.rad * 0.86 + 0.15 * drift);
          const x0 = W * (0.5 + s * (0.5 - tipX)) + px * d * 0.047 + s * d * 0.023 * wobble;
          const y0 = H * 0.5 - s * motionY * (0.8 + 0.52 * sin(t * 0.58)) + 0.055 * d * py;
          const qx = x0 + d * (0.014 * f.sway + 0.008 * cos(phase * 4 + f.phase));
          const qy = y0 + d * (0.018 * f.spread + 0.005 * drift);
          const idx = (f.pos - 0.5) * pi + (s > 0 ? 0 : pi) + t * 0.13 + 0.21 * sin(phase + f.phase) * k;
          const bend = 0.28 * sin(phase * 4.5 + f.phase) + f.sway * 0.62 + 0.15 * sin(idx * 3 + t);
          const bRadius = radius * (1 + 0.035 * sin(4 * idx + t * 2) + 0.04 * f.spread);
          const adv = idx + bend,
            reach = radius * (1.62 + 1.56 * f.rad + 0.14 * drift);
          // Cropped stems at the edges and a long, curved bundle pointed inwards.
          const sx = mix(qx + s * W * (0.32 + 0.13 * f.ray), cx + cos(idx - bend * 0.27) * bRadius * 1.22, k);
          const sy = mix(qy - A * H * 0.5, cy + sin(idx - bend * 0.27) * bRadius * 1.22, k);
          const ax = mix(qx, cx + cos(idx) * bRadius, k),
            ay = mix(qy, cy + sin(idx) * bRadius, k);
          const edge = compact ? 0.241 : 0.207;
          const targetX = x0 - s * W * (edge * (0.46 + f.ray) + f.noise * 0.06);
          const targetY = y0 + H * (A * spread + f.spread * 0.34 + 0.055 * sin(t + f.phase));
          const bx = mix(mix(qx, targetX, birth), cx + cos(adv) * reach, k);
          const by = mix(mix(cy + (s === 1 ? targetY - cy : 0), targetY, birth), cy + sin(adv) * reach, k);
          const l = compact ? 0.093 : 0.112;
          let x1 = mix(qx - s * W * l * birth, cx + cos(idx + bend * 0.65) * bRadius * 1.35, k);
          let y1 = mix(
            qy + H * (f.spread * 0.12 - 0.092 * s + 0.055 * sin(t * 0.6 + sign)) * birth,
            cy + sin(idx + bend * 0.65) * bRadius * 1.35,
            k,
          );
          let x2 = mix(mix(qx, targetX, 0.74), cx + cos(adv + 0.09 * f.sway) * reach * 0.86, k);
          let y2 = mix(mix(qy, targetY, 0.54) + 0.092 * d * f.noise, cy + sin(adv + 0.09 * f.sway) * reach * 0.86, k);
          const v = (0.095 + 0.38 * f.fine) * (0.65 + 0.34 * sin(phase * 5 + f.phase)) * gain;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(ax + s * (0.09 * W) * (1 - k), ay + 0.04 * H * s * (1 - k), ax, ay);
          ctx.bezierCurveTo(x1, y1, x2, y2, bx, by);
          ctx.lineWidth = (0.36 + f.fine * 1.22) * scale;
          ctx.strokeStyle = f.id % 4 === 0 ? '#ffd787' : f.rad > 0.38 ? '#ff9d38' : '#fff1b6';
          ctx.globalAlpha = Math.min(1, v * (1 + 0.83 * k));
          ctx.stroke();
          if (f.id % 3 === 0) {
            const u = tau(phase + f.ray),
              h = 1 - u;
            const x = h * h * h * ax + 3 * u * h * h * x1 + 3 * u * u * h * x2 + u * u * u * bx;
            const y = h * h * h * ay + 3 * u * h * h * y1 + 3 * u * u * h * y2 + u * u * u * by;
            const dx = (x1 - ax) * h * h + 2 * (x2 - x1) * u * h + (bx - x2) * u * u;
            const dy = (y1 - ay) * h * h + 2 * (y2 - y1) * u * h + (by - y2) * u * u;
            ctx.globalAlpha = sin(u * pi) * (0.55 + f.fine * 0.42) * gain;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x - dx * 0.075, y - dy * 0.075);
            ctx.lineWidth = 1 + f.fine;
            ctx.strokeStyle = '#ffe8a1';
            ctx.stroke();
            ctx.fillStyle = '#fffddd';
            ctx.beginPath();
            ctx.arc(x, y, scale * (0.8 + f.fine * 1.4), 0, TAU);
            ctx.fill();
          }
        }

        ctx.fillStyle = '#ffd694';
        for (const [xx, yy, size, v, b] of stars) {
          const x = tau(xx + 0.0025 * t * v) * W + px * 20 * v,
            y = tau(yy - 0.008 * t * v) * H + py * 15 * v;
          ctx.globalAlpha = (0.5 + 0.47 * sin(t * (1 + v) + b * 70)) * 0.66 * gain;
          ctx.beginPath();
          ctx.arc(x, y, 0.21 + size * size * 1.1, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (k > 0.82) {
          aura(cx, cy, radius * 2.6, radius * 2.6, '221,142,32', k * 0.34 * gain);
          const rim = ctx.createRadialGradient(cx, cy, radius * 0.07, cx, cy, radius * 1.33);
          rim.addColorStop(0, '#080604');
          rim.addColorStop(0.62, '#0b0704');
          rim.addColorStop(0.72, '#4e2d0c');
          rim.addColorStop(0.77, '#fff2ad77');
          rim.addColorStop(1, '#ff990000');
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = ease(0.82, 1, k) * gain;
          ctx.fillStyle = rim;
          ctx.fillRect(cx - 1.4 * radius, cy - 1.4 * radius, radius * 2.8, radius * 2.8);
        }
        blur.drawImage(rays, 0, 0, glow.width, glow.height);
        seal.style.transform =
          'translate(-50%,-50%) translate(' +
          (cx - W / 2) +
          'px,' +
          (cy - H / 2) +
          'px) scale(' +
          (0.55 + 0.45 * k - 0.21 * lift) +
          ')';
      }
      function layout(p) {
        if (reduced) {
          copy.style.cssText = hint.style.cssText = desk.style.cssText = '';
          seal.style.opacity = 0;
          copy.inert = hint.inert = desk.inert = false;
          wrap.classList.add('live');
          header.classList.toggle('compact', scrollY > H * 0.75);
          return;
        }
        const hide = ease(0.018, 0.255, p),
          enter = ease(0.52, 0.94, p);
        copy.style.opacity = 1 - hide;
        copy.inert = hide > 0.85;
        copy.style.transform = 'translateY(' + -hide * H * 0.15 + 'px) scale(' + (1 - 0.09 * hide) + ')';
        hint.style.opacity = 1 - ease(0, 0.09, p);
        hint.inert = p > 0.08;
        seal.style.opacity = ease(0.28, 0.425, p) * (1 - ease(0.59, 0.79, p));
        desk.style.opacity = ease(0.519, 0.73, p);
        desk.style.transform =
          'translateY(' +
          (1 - enter) * H * 0.75 +
          'px) rotateX(' +
          (1 - enter) * 62 +
          'deg) scale(' +
          (0.76 + enter * 0.24) +
          ')';
        desk.inert = p < 0.82;
        wrap.classList.toggle('live', p > 0.78);
        header.classList.toggle('compact', scrollY > travel + 0.13 * H);
      }
      function render(now) {
        frameId = 0;
        if (document.hidden) return;
        if (playing) {
          const f = clamp((now - tourAt) / 8900);
          const P = f < 0.47 ? 0.461 * ease(0, 0.47, f) : 0.461 + 0.539 * ease(0.546, 0.998, f);
          window.scrollTo(0, travel * P);
          if (f === 1) stopTour();
        }
        if (!visible && !refresh && !playing) return;
        const dt = prev ? Math.min(0.06, (now - prev) * 0.001) : 0.017;
        prev = now;
        if (!paused) {
          time += dt;
          px += (mx - px) * (1 - Math.exp(-dt * 4));
          py += (my - py) * (1 - Math.exp(-dt * 4));
        }
        const p = clamp(scrollY / travel);
        if (p !== progress || refresh) {
          progress = p;
          layout(p);
        }
        if (visible && (refresh || now - last > 1000 / 55 || paused)) {
          last = now;
          paint(paused ? Math.max(1.3, time) : time, reduced ? 0 : p);
        }
        refresh = false;
        if (playing || (visible && !paused)) loop();
      }
      function loop() {
        if (!frameId) frameId = requestAnimationFrame(render);
      }
      function scrollState() {
        visible = scrollY < travel + H;
        refresh = true;
        loop();
      }
      function resize() {
        W = stage.clientWidth;
        H = stage.clientHeight;
        DPR = Math.min(1.65, window.devicePixelRatio || 1, 2150 / Math.max(W, H));
        compact = W < 740;
        rays.width = Math.round(W * DPR);
        rays.height = Math.round(H * DPR);
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        glow.width = Math.round(W / 5);
        glow.height = Math.round(H / 5);
        travel = Math.max(1, story.offsetHeight - H);
        $('#product').style.top = travel + 'px';
        scrollState();
      }
      function stopTour() {
        playing = false;
        end.hidden = true;
      }
      function pauseState() {
        document.body.classList.toggle('stop', paused);
        if (reduced && !paused) reduced = false;
        if (document.body.classList.contains('still') !== reduced) {
          document.body.classList.toggle('still', reduced);
          resize();
        }
        const label = paused ? 'Resume motion' : 'Pause motion';
        pause.title = label;
        pause.setAttribute('aria-label', label);
        pause.innerHTML = icon(paused ? 'play' : 'pause');
        $('#play span').textContent = paused ? 'View demo' : 'Play tour';
        $('#replay').innerHTML = paused ? 'View demo ' + icon('arrow') : 'Replay tour ' + icon('play');
        refresh = true;
        loop();
      }
      function play() {
        if (paused) {
          window.scrollTo(0, travel);
          return;
        }
        if (scrollY > 10) {
          window.scrollTo(0, 0);
          time = 0;
        }
        playing = true;
        end.hidden = false;
        tourAt = performance.now();
        visible = true;
        loop();
      }
      pause.onclick = () => {
        stopTour();
        paused = !paused;
        pauseState();
      };
      $('#play').onclick = $('#replay').onclick = play;
      end.onclick = () => {
        stopTour();
        window.scrollTo(0, travel);
      };
      for (const t of ['wheel', 'touchstart', 'pointerdown'])
        window.addEventListener(
          t,
          e => {
            if (playing && !e.target.closest('.controls')) stopTour();
          },
          { passive: true },
        );
      window.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          if (nav.classList.contains('open')) {
            toggleMenu(false);
            menu.focus();
          }
          if (playing) {
            stopTour();
            scrollTo(0, 0);
          }
        }
        if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) stopTour();
      });
      window.addEventListener(
        'pointermove',
        e => {
          if (!paused && visible) {
            mx = e.clientX / W - 0.5;
            my = e.clientY / H - 0.5;
          }
        },
        { passive: true },
      );
      document.addEventListener('pointerleave', () => {
        mx = 0;
        my = 0;
      });
      window.addEventListener('resize', resize);
      window.addEventListener('scroll', scrollState, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          prev = 0;
          scrollState();
        } else stopTour();
      });
      media.addEventListener('change', () => {
        reduced = media.matches;
        paused = reduced;
        stopTour();
        pauseState();
      });
      all('a[href^="#"]').forEach(a =>
        a.addEventListener('click', e => {
          if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
          e.preventDefault();
          stopTour();
          const dest = $(a.hash);
          if (dest) dest.scrollIntoView({ behavior: paused ? 'instant' : 'smooth', block: 'start' });
        }),
      );
      resize();
      pauseState();

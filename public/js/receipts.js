(() => {
  const { openModal, showToast } = window.RabbitUI;
  let cachedAppQr = null;
  const cachedQrByUrl = new Map();
  const cachedTintedRabbits = new Map();

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function loadTintedRabbitCanvas(rgb = [196, 30, 36]) {
    const key = rgb.join(',');
    if (cachedTintedRabbits.has(key)) return cachedTintedRabbits.get(key);
    const img = await loadImg('/assets/rabbit-logo.png');
    if (!img) return null;
    try {
      const sx = 18;
      const sy = 8;
      const sw = Math.min(536, (img.naturalWidth || 572) - sx);
      const sh = Math.min(508, (img.naturalHeight || 571) - sy);
      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      const tctx = c.getContext('2d');
      tctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const imgData = tctx.getImageData(0, 0, sw, sh);
      const d = imgData.data;

      for (let i = 0; i < d.length; i += 4) {
        const pyIdx = Math.floor(i / 4 / sw);
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const a = d[i + 3];
        if (a < 20 || (r > 236 && g > 236 && b > 236)) {
          d[i + 3] = 0;
          continue;
        }
        const isLime = g > 170 && r > 145 && b < 130;
        if (isLime && sy + pyIdx < 388) {
          d[i + 3] = 0;
          continue;
        }
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const strength = isLime ? 235 : Math.min(255, Math.max(70, Math.round((255 - luma) * 1.45)));
        d[i] = rgb[0];
        d[i + 1] = rgb[1];
        d[i + 2] = rgb[2];
        d[i + 3] = Math.round((a / 255) * strength);
      }

      tctx.putImageData(imgData, 0, 0);
      cachedTintedRabbits.set(key, c);
      return c;
    } catch {
      return null;
    }
  }

  function loadRedRabbitStampCanvas() {
    return loadTintedRabbitCanvas([196, 30, 36]);
  }

  function loadOrangeRabbitCanvas() {
    return loadTintedRabbitCanvas([252, 76, 2]);
  }

  async function loadQrMatrixForUrl(targetUrl) {
    const url = String(targetUrl || '').trim();
    if (!url) return null;
    if (cachedQrByUrl.has(url)) return cachedQrByUrl.get(url);
    try {
      const res = await fetch(`/api/auth/app-qr?url=${encodeURIComponent(url)}`);
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.size && Array.isArray(data.modules)) {
        cachedQrByUrl.set(url, data);
        return data;
      }
    } catch {
      // ignore fallback
    }
    return null;
  }

  async function loadAppQrMatrix() {
    if (cachedAppQr) return cachedAppQr;
    const origin = window.location && window.location.origin ? window.location.origin : 'https://rabbit-book-club.vercel.app';
    cachedAppQr = await loadQrMatrixForUrl(origin);
    return cachedAppQr;
  }

  async function renderQrToCanvas(canvas, qrUrl, ink = '#0E6042', paper = '#FFFFFF') {
    if (!canvas || !qrUrl) return false;
    const qrData = await loadQrMatrixForUrl(qrUrl);
    if (!qrData) return false;
    const sizePx = canvas.width || 240;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, sizePx, sizePx);
    drawQrCode(ctx, qrData, 0, 0, sizePx, ink, paper);
    return true;
  }

  function rrPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  async function downloadClassQrPoster({
    className = '1 Bintang',
    teacherName = '',
    schoolName = 'Labschool Cibubur',
    qrUrl = '',
    fileName = '',
  } = {}) {
    if (document.fonts && document.fonts.load) {
      await Promise.race([
        Promise.all([
          document.fonts.load('500 20px "Montserrat"'),
          document.fonts.load('800 46px "Montserrat"'),
        ]).catch(() => {}),
        new Promise((r) => setTimeout(r, 700)),
      ]);
    }
    const W = 1080;
    const H = 1440;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const [qrData, logoImg] = await Promise.all([
      loadQrMatrixForUrl(qrUrl),
      loadImg('/assets/rabbit-logo.png'),
    ]);

    // Sage background
    ctx.fillStyle = '#F6FAF7';
    ctx.fillRect(0, 0, W, H);

    // Top Emerald Hero Gradient (0..520)
    const heroH = 520;
    const grad = ctx.createLinearGradient(0, 0, W, heroH);
    grad.addColorStop(0, '#093D2A');
    grad.addColorStop(0.55, '#0E6042');
    grad.addColorStop(1, '#147A55');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, heroH);

    // Subtle decorative circles clipped inside hero banner
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, heroH);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.arc(W - 60, 70, 180, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(217,107,39,0.18)';
    ctx.beginPath();
    ctx.arc(80, heroH - 40, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Brand Pill
    rrPath(ctx, 270, 44, 540, 72, 36);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();

    rrPath(ctx, 290, 56, 48, 48, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    if (logoImg) {
      ctx.drawImage(logoImg, 295, 61, 38, 38);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 20px "Montserrat", sans-serif';
    ctx.fillText('Rabbit · Reading Habit Activity', 354, 78);
    ctx.fillStyle = '#D8EFE3';
    ctx.font = '600 14px "Montserrat", sans-serif';
    ctx.fillText(`Perpustakaan SD ${schoolName}`, 354, 100);

    // Hero Headline
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 46px "Montserrat", sans-serif';
    ctx.fillText('Yuk, Catat Bacaan Ananda', W / 2, 182);
    ctx.fillText('dari Rumah!', W / 2, 238);

    ctx.fillStyle = '#E2F4EA';
    ctx.font = '500 20px "Montserrat", sans-serif';
    ctx.fillText('Cukup scan QR di bawah ini dari HP Ayah/Bunda setiap selesai', W / 2, 286);
    ctx.fillText('menemani anak membaca — tanpa login dan tanpa PIN.', W / 2, 316);

    // Orange Class Badge
    const classLine = teacherName
      ? `KELAS ${String(className).toUpperCase()} · ${teacherName.toUpperCase()}`
      : `KELAS ${String(className).toUpperCase()}`;
    const badgeW = Math.min(860, Math.max(460, classLine.length * 14 + 70));
    rrPath(ctx, (W - badgeW) / 2, 348, badgeW, 54, 27);
    ctx.fillStyle = '#D96B27';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 19px "Montserrat", sans-serif';
    ctx.fillText(classLine, W / 2, 382);

    // Center White Card containing QR
    const cardX = 130;
    const cardY = 438;
    const cardW = 820;
    const cardH = 576;
    ctx.save();
    ctx.shadowColor = 'rgba(14, 96, 66, 0.14)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    rrPath(ctx, cardX, cardY, cardW, cardH, 32);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();
    rrPath(ctx, cardX, cardY, cardW, cardH, 32);
    ctx.strokeStyle = '#C5DFD0';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner QR Border Frame
    const frameS = 404;
    const frameX = (W - frameS) / 2;
    const frameY = cardY + 34;
    rrPath(ctx, frameX, frameY, frameS, frameS, 24);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#147A55';
    ctx.lineWidth = 4;
    ctx.stroke();
    if (qrData) {
      drawQrCode(ctx, qrData, frameX + 22, frameY + 22, frameS - 44, '#0E6042', '#FFFFFF');
    }

    // Scan CTA pill
    rrPath(ctx, 290, frameY + frameS + 22, 500, 44, 22);
    ctx.fillStyle = '#EAF5F0';
    ctx.fill();
    ctx.strokeStyle = '#C5DFD0';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#0E6042';
    ctx.font = '800 18px "Montserrat", sans-serif';
    ctx.fillText('SCAN QR CODE INI DARI KAMERA / WA', W / 2, frameY + frameS + 50);

    // Fallback URL line
    ctx.fillStyle = '#55695E';
    ctx.font = '600 14px "Montserrat", sans-serif';
    ctx.fillText(`Atau buka: ${qrUrl}`, W / 2, frameY + frameS + 92);

    // 3 Easy Steps Row
    ctx.fillStyle = '#0E6042';
    ctx.font = '800 16px "Montserrat", sans-serif';
    ctx.fillText('HANYA 3 LANGKAH MUDAH (±25 DETIK)', W / 2, 1068);

    const stepCards = [
      { n: '1', title: 'Scan QR Kelas', body1: 'Arahkan kamera HP ke QR.', body2: 'Langsung masuk form kelas.', col: '#147A55' },
      { n: '2', title: 'Pilih Nama & Buku', body1: 'Pilih nama Ananda, tulis', body2: 'judul buku & halaman.', col: '#147A55' },
      { n: '3', title: 'Kirim & Unduh Struk', body1: 'Poin otomatis masuk dan', body2: 'Struk/Strava siap unduh!', col: '#D96B27' },
    ];
    stepCards.forEach((sc, idx) => {
      const sx = 64 + idx * 324;
      const sy = 1094;
      const sw = 304;
      const sh = 244;
      rrPath(ctx, sx, sy, sw, sh, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#DCE8E1';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(sx + sw / 2, sy + 46, 23, 0, Math.PI * 2);
      ctx.fillStyle = sc.col;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 20px "Montserrat", sans-serif';
      ctx.fillText(sc.n, sx + sw / 2, sy + 53);

      ctx.fillStyle = '#11261C';
      ctx.font = '800 17px "Montserrat", sans-serif';
      ctx.fillText(sc.title, sx + sw / 2, sy + 104);

      ctx.fillStyle = '#55695E';
      ctx.font = '500 14px "Montserrat", sans-serif';
      ctx.fillText(sc.body1, sx + sw / 2, sy + 142);
      ctx.fillText(sc.body2, sx + sw / 2, sy + 166);
    });

    // Footer Strip
    ctx.fillStyle = '#0E6042';
    ctx.fillRect(0, H - 62, W, 62);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 14px "Montserrat", sans-serif';
    ctx.fillText(`Perpustakaan ${schoolName} · Program Membaca SD`, 64, H - 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#D8EFE3';
    ctx.fillText(`Otomatis Terhubung ke Kelas ${className} ✓`, W - 64, H - 26);

    const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
    if (!blob) return false;
    const slug = String(className || 'kelas').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadBlob(blob, fileName || `poster-qr-${slug}.png`);
    return true;
  }

  const THEMES = {
    classic: {
      id: 'classic',
      backdrop: '#E9E6DD',
      paper: '#FDFCF8',
      ink: '#1C1B18',
      muted: '#6D6B63',
      line: '#B8B4A8',
      accent: '#1C1B18',
      stamp: '#1C1B18',
      barTrack: '#DEDAD0',
      barFill: '#1C1B18',
      frameBg: '#F2EFE7',
    },
    rabbit: {
      id: 'rabbit',
      backdrop: '#E1EEE6',
      paper: '#FAFDFB',
      ink: '#163C2C',
      muted: '#557566',
      line: '#B6CFC2',
      accent: '#D96B27',
      stamp: '#D96B27',
      barTrack: '#D8EAE0',
      barFill: '#147A55',
      frameBg: '#EEF6F1',
    },
  };

  function getLang() {
    return window.RabbitI18n && window.RabbitI18n.getLang ? window.RabbitI18n.getLang() : 'id';
  }

  function formatReceiptDate(isoStr, short = false) {
    if (!isoStr) return '-';
    const d = new Date(`${String(isoStr).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return isoStr;
    const locale = getLang() === 'id' ? 'id-ID' : 'en-US';
    return d.toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      year: short ? undefined : 'numeric',
    });
  }

  function formatMonthHeading(ym) {
    const [y, m] = String(ym || '').split('-').map(Number);
    if (!y || !m) return String(ym || '').toUpperCase();
    const d = new Date(y, m - 1, 1);
    const locale = getLang() === 'id' ? 'id-ID' : 'en-US';
    return d.toLocaleDateString(locale, { month: 'long', year: 'numeric' }).toUpperCase();
  }

  function daysBetweenISO(startIso, endIso) {
    if (!startIso || !endIso) return 1;
    const a = new Date(`${String(startIso).slice(0, 10)}T00:00:00`).getTime();
    const b = new Date(`${String(endIso).slice(0, 10)}T00:00:00`).getTime();
    if (Number.isNaN(a) || Number.isNaN(b)) return 1;
    return Math.max(1, Math.round((b - a) / 86400000) + 1);
  }

  function addDaysISO(isoStr, days) {
    const d = new Date(`${String(isoStr).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '-';
    d.setDate(d.getDate() + Math.max(0, Math.round(days)));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return formatReceiptDate(`${y}-${m}-${day}`, true);
  }

  function renderStarString(rating) {
    const r = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    if (r === 0) return '';
    return '★'.repeat(r) + '☆'.repeat(5 - r);
  }

  function loadImg(src) {
    return new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      const s = String(src);
      const isExternalHttp =
        /^https?:\/\//i.test(s) &&
        !(typeof window !== 'undefined' && window.location && s.startsWith(window.location.origin));
      if (isExternalHttp) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = s;
    });
  }

  function drawSerratedPaper(ctx, x, y, w, h, teethCount, toothH, paperColor) {
    const step = w / teethCount;
    ctx.save();
    ctx.shadowColor = 'rgba(20, 26, 22, 0.14)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;

    ctx.fillStyle = paperColor;
    ctx.beginPath();
    ctx.moveTo(x, y + toothH);
    for (let i = 0; i < teethCount; i++) {
      ctx.lineTo(x + i * step + step / 2, y);
      ctx.lineTo(x + (i + 1) * step, y + toothH);
    }
    ctx.lineTo(x + w, y + h - toothH);
    for (let i = teethCount - 1; i >= 0; i--) {
      ctx.lineTo(x + i * step + step / 2, y + h);
      ctx.lineTo(x + i * step, y + h - toothH);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawDashedRule(ctx, x1, x2, y, color, thick = false) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = thick ? 3.2 : 1.6;
    ctx.setLineDash(thick ? [14, 10] : [5, 7]);
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.restore();
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 4) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const words = clean.split(' ');
    const lines = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = w;
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 2) {
      lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(0, lines[maxLines - 1].length - 3))}...`;
    }
    return lines;
  }

  function drawCoverOrFrame(ctx, img, x, y, w, h, title, color, theme) {
    ctx.save();
    ctx.fillStyle = theme.frameBg;
    ctx.fillRect(x, y, w, h);
    if (img) {
      const iw = img.naturalWidth || w;
      const ih = img.naturalHeight || h;
      const scale = Math.max(w / iw, h / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    } else {
      ctx.strokeStyle = theme.ink;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      ctx.fillStyle = color || theme.ink;
      ctx.fillRect(x, y, 10, h);
      ctx.fillStyle = theme.ink;
      ctx.font = '600 18px "Courier New", monospace';
      ctx.textAlign = 'center';
      const lines = wrapLines(ctx, title, w - 28, 4);
      const lineH = 24;
      const startY = y + (h - lines.length * lineH) / 2 + 16;
      lines.forEach((ln, idx) => ctx.fillText(ln, x + w / 2 + 4, startY + idx * lineH));
    }
    ctx.strokeStyle = theme.ink;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function drawBarcode(ctx, code, x, y, w, h, inkColor) {
    const seed = String(code || 'RABBIT-RECEIPT-2026');
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    ctx.save();
    ctx.fillStyle = inkColor;
    let cx = x;
    let i = 0;
    while (cx < x + w - 4) {
      hash = Math.imul(hash ^ (i * 2654435761), 16777619);
      const barW = ((Math.abs(hash) % 4) + 1) * 2.6;
      const gapW = (((Math.abs(hash >> 4)) % 3) + 1) * 2.4;
      if (cx + barW <= x + w) {
        ctx.fillRect(cx, y, barW, h);
      }
      cx += barW + gapW;
      i++;
    }
    ctx.restore();
  }

  function drawQrCode(ctx, qrData, x, y, sizePx, inkColor, paperColor) {
    if (!qrData || !qrData.size || !Array.isArray(qrData.modules)) return;
    const count = qrData.size;
    const quiet = 6;
    const cell = (sizePx - quiet * 2) / count;
    ctx.save();
    ctx.fillStyle = paperColor || '#FFFFFF';
    ctx.fillRect(x, y, sizePx, sizePx);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, sizePx, sizePx);
    ctx.fillStyle = inkColor;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qrData.modules[r * count + c]) {
          ctx.fillRect(
            x + quiet + c * cell,
            y + quiet + r * cell,
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
    ctx.restore();
  }

  function drawRabbitRedStamp(ctx, stampCanvas, cx, cy, r = 62, angleDeg = -11) {
    const red = '#C41E24';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.globalAlpha = 0.88;
    ctx.strokeStyle = red;

    // Crisp double circular rubber-stamp seal
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r - 6, 0, Math.PI * 2);
    ctx.stroke();

    if (stampCanvas) {
      const maxDim = (r - 12) * 1.42;
      const ratio = stampCanvas.width / Math.max(1, stampCanvas.height);
      const dw = ratio >= 1 ? maxDim : maxDim * ratio;
      const dh = ratio >= 1 ? maxDim / ratio : maxDim;
      ctx.drawImage(stampCanvas, -dw / 2, -dh / 2 - 1, dw, dh);
    }

    ctx.restore();
  }

  function drawKV(ctx, leftX, rightX, y, label, value, theme) {
    ctx.save();
    ctx.font = '600 23px "Courier New", monospace';
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'left';
    ctx.fillText(String(label).toUpperCase(), leftX, y);
    ctx.fillStyle = theme.ink;
    ctx.font = '700 23px "Courier New", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(String(value), rightX, y);
    ctx.restore();
  }

  function formatStravaDuration(totalSec) {
    const s = Math.max(0, Math.round(Number(totalSec) || 0));
    if (s <= 0) return '';
    if (s < 60) return `${s}s`;
    const mins = Math.floor(s / 60);
    const remSec = s % 60;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hrs > 0) {
      return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
    }
    if (mins < 10 && remSec > 0) {
      return `${mins}m ${remSec}s`;
    }
    return `${mins}m`;
  }

  function formatMonthHeadingEnglish(ym) {
    const [y, m] = String(ym || '').split('-').map(Number);
    if (!y || !m) return String(ym || '').toUpperCase();
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();
  }

  function computeBookReceiptMetrics(book, logs, stats) {
    const bookLogs = (logs || [])
      .filter((l) => Number(l.book_id) === Number(book.id))
      .sort((a, b) => String(a.log_date).localeCompare(String(b.log_date)) || a.id - b.id);

    const today = new Date().toISOString().slice(0, 10);
    const startDate =
      book.first_log_date ||
      (bookLogs[0] && bookLogs[0].log_date) ||
      book.started_at ||
      (book.created_at ? String(book.created_at).slice(0, 10) : today);
    const latestDate =
      book.status === 'finished'
        ? book.finished_at || book.last_log_date || (bookLogs.length ? bookLogs[bookLogs.length - 1].log_date : today)
        : book.last_log_date || (bookLogs.length ? bookLogs[bookLogs.length - 1].log_date : today);

    const daysElapsed = daysBetweenISO(startDate, latestDate);
    const totalPages = Math.max(1, Number(book.total_pages) || 1);
    const curPages = Math.min(totalPages, Math.max(0, Number(book.current_page) || 0));
    const pct = Math.min(100, Math.round((curPages / totalPages) * 100));
    const pace = Math.max(1, Math.round(curPages / Math.max(1, daysElapsed)));
    const remaining = Math.max(0, totalPages - curPages);
    const estDaysLeft = pace > 0 ? Math.ceil(remaining / pace) : 0;
    const estFinish = remaining === 0 ? formatReceiptDate(latestDate, true) : addDaysISO(latestDate, estDaysLeft);

    const latestLog = bookLogs.length ? bookLogs[bookLogs.length - 1] : null;
    const quoteLog =
      [...bookLogs].reverse().find((l) => l.tag === 'Favorite Quote' && String(l.reflection || '').trim()) ||
      [...bookLogs].reverse().find((l) => String(l.reflection || '').trim()) ||
      null;
    const tags = Array.from(
      new Set(
        bookLogs
          .flatMap((l) => [l.mood_reaction, l.tag])
          .filter((v) => v && v !== 'Reflection')
      )
    ).slice(0, 3);

    return {
      bookLogs,
      startDate,
      latestDate,
      daysElapsed,
      totalPages,
      curPages,
      pct,
      pace,
      estFinish,
      lastSessionPages: latestLog ? Number(latestLog.pages_read) || 0 : curPages,
      streakDays: Number(stats && stats.streak_days) || 0,
      totalDurationSec: bookLogs.reduce((sum, l) => sum + (Number(l.duration_seconds) || 0), 0),
      quoteText: quoteLog ? quoteLog.reflection : '',
      quotePage: quoteLog ? quoteLog.page_to : null,
      tags,
    };
  }

  function computeMonthlyMetrics(ym, books, logs, stats) {
    const monthLogs = (logs || []).filter((l) => String(l.log_date || '').startsWith(ym));
    const perBookMap = new Map();
    const bookById = new Map((books || []).map((b) => [Number(b.id), b]));

    for (const l of monthLogs) {
      const bid = Number(l.book_id);
      const bk = bookById.get(bid);
      if (!perBookMap.has(bid)) {
        perBookMap.set(bid, {
          id: bid,
          title: (bk && bk.title) || l.book_title || 'Book',
          rating: Number((bk && bk.rating) || 0),
          pages_in_month: 0,
          total_pages: Number((bk && bk.total_pages) || l.book_total_pages || 0),
          finished: bk ? bk.status === 'finished' && String(bk.finished_at || '').startsWith(ym) : false,
        });
      }
      perBookMap.get(bid).pages_in_month += Number(l.pages_read) || 0;
    }

    for (const bk of books || []) {
      if (bk.status === 'finished' && String(bk.finished_at || '').startsWith(ym) && !perBookMap.has(Number(bk.id))) {
        perBookMap.set(Number(bk.id), {
          id: Number(bk.id),
          title: bk.title,
          rating: Number(bk.rating) || 0,
          pages_in_month: Number(bk.total_pages) || 0,
          total_pages: Number(bk.total_pages) || 0,
          finished: true,
        });
      }
    }

    const items = Array.from(perBookMap.values()).sort(
      (a, b) => b.pages_in_month - a.pages_in_month || b.rating - a.rating
    );
    const totalPages = items.reduce((s, it) => s + it.pages_in_month, 0);
    const finishedCount = items.filter((it) => it.finished).length;
    const rated = items.filter((it) => it.rating > 0);
    const avgRating = rated.length ? rated.reduce((s, it) => s + it.rating, 0) / rated.length : 0;

    // Best day + longest streak inside month
    const byDate = new Map();
    for (const l of monthLogs) {
      const dt = String(l.log_date || '').slice(0, 10);
      byDate.set(dt, (byDate.get(dt) || 0) + (Number(l.pages_read) || 0));
    }
    let bestDay = '';
    let bestDayPages = 0;
    for (const [dt, pg] of byDate.entries()) {
      if (pg > bestDayPages) {
        bestDay = dt;
        bestDayPages = pg;
      }
    }

    const tagCounts = new Map();
    for (const l of monthLogs) {
      if (l.tag && l.tag !== 'Reflection') {
        tagCounts.set(l.tag, (tagCounts.get(l.tag) || 0) + 1);
      }
    }
    let topTag = '';
    let topTagCnt = 0;
    for (const [tg, cnt] of tagCounts.entries()) {
      if (cnt > topTagCnt) {
        topTag = tg;
        topTagCnt = cnt;
      }
    }

    const bookOfMonth = items.length
      ? [...items].sort((a, b) => b.rating - a.rating || b.pages_in_month - a.pages_in_month)[0]
      : null;

    return {
      items,
      totalBooks: items.length,
      finishedCount,
      totalPages,
      avgRating,
      bestDay,
      bestDayPages,
      activeDays: byDate.size,
      longestStreak: Number(stats && stats.streak_days) || byDate.size,
      totalDurationSec: monthLogs.reduce((sum, l) => sum + (Number(l.duration_seconds) || 0), 0),
      topTag,
      bookOfMonth,
    };
  }

  function drawStravaOrangeBookIcon(ctx, cx, cy, size = 128, color = '#FC4C02') {
    const w = size;
    const h = size * 0.78;
    const x = cx - w / 2;
    const y = cy - h / 2;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Left page contour
    ctx.beginPath();
    ctx.moveTo(cx, y + 14);
    ctx.bezierCurveTo(cx - w * 0.16, y + 2, cx - w * 0.36, y + 2, x + 6, y + 14);
    ctx.lineTo(x + 6, y + h - 8);
    ctx.bezierCurveTo(cx - w * 0.36, y + h - 20, cx - w * 0.16, y + h - 18, cx, y + h - 4);
    ctx.stroke();

    // Right page contour
    ctx.beginPath();
    ctx.moveTo(cx, y + 14);
    ctx.bezierCurveTo(cx + w * 0.16, y + 2, cx + w * 0.36, y + 2, x + w - 6, y + 14);
    ctx.lineTo(x + w - 6, y + h - 8);
    ctx.bezierCurveTo(cx + w * 0.36, y + h - 20, cx + w * 0.16, y + h - 18, cx, y + h - 4);
    ctx.stroke();

    // Center spine crease
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(cx, y + 14);
    ctx.lineTo(cx, y + h - 4);
    ctx.stroke();

    // Page accent lines (left & right)
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 22, y + h * 0.36);
    ctx.lineTo(cx - 18, y + h * 0.34);
    ctx.moveTo(x + 22, y + h * 0.56);
    ctx.lineTo(cx - 18, y + h * 0.54);
    ctx.moveTo(cx + 18, y + h * 0.34);
    ctx.lineTo(x + w - 22, y + h * 0.36);
    ctx.stroke();

    // Small bookmark ribbon on top right page
    ctx.beginPath();
    ctx.moveTo(cx + w * 0.24, y + 8);
    ctx.lineTo(cx + w * 0.24, y + h * 0.44);
    ctx.lineTo(cx + w * 0.31, y + h * 0.37);
    ctx.lineTo(cx + w * 0.38, y + h * 0.44);
    ctx.lineTo(cx + w * 0.38, y + 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  async function renderStravaStickerToCanvas(canvas, spec) {
    const STRAVA_ORANGE = '#FC4C02';
    const STRAVA_WHITE = '#FFFFFF';
    const W = 1080;
    const H = 1350;

    // Never stall if Google Fonts takes long or is unavailable (e.g. offline/iOS cold load)
    if (document.fonts && document.fonts.load) {
      await Promise.race([
        Promise.all([
          document.fonts.load('700 32px "Figtree"'),
          document.fonts.load('800 84px "Figtree"'),
          document.fonts.load('700 32px "Inter"'),
        ]).catch(() => {}),
        new Promise((r) => setTimeout(r, 700)),
      ]);
    }

    const midX = W / 2;
    const rows = [];
    let monthBadge = '';
    let durationSec = 0;

    if (spec.type === 'monthly') {
      const ym = spec.month || new Date().toISOString().slice(0, 7);
      const m = computeMonthlyMetrics(ym, spec.books, spec.logs, spec.stats);
      monthBadge = formatMonthHeadingEnglish(ym);
      durationSec = m.totalDurationSec || Number(spec.stats && spec.stats.duration_seconds_this_month) || 0;
      rows.push({ label: 'Distance', value: `${m.totalPages} ${m.totalPages === 1 ? 'Page' : 'Pages'}` });
      rows.push({ label: 'Counts', value: `${m.totalBooks} ${m.totalBooks === 1 ? 'Book' : 'Books'}` });
      rows.push({ label: 'Streak', value: `${m.longestStreak} ${m.longestStreak === 1 ? 'Day' : 'Days'}` });
    } else {
      const m = computeBookReceiptMetrics(spec.book || {}, spec.logs, spec.stats);
      durationSec = m.totalDurationSec || 0;
      rows.push({ label: 'Distance', value: `${m.curPages} ${m.curPages === 1 ? 'Page' : 'Pages'}` });
      rows.push({ label: 'Streak', value: `${m.streakDays} ${m.streakDays === 1 ? 'Day' : 'Days'}` });
    }

    const formattedTime = formatStravaDuration(durationSec);
    if (formattedTime) {
      rows.push({ label: 'Time', value: formattedTime });
    }

    const rabbitImg = await loadOrangeRabbitCanvas();

    // Render everything onto an offscreen canvas first so target canvas is NEVER cleared blank mid-await
    const offCanvas = document.createElement('canvas');
    offCanvas.width = W;
    offCanvas.height = H;
    const ctx = offCanvas.getContext('2d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);

    const iconH = 112;
    const monthH = monthBadge ? 64 : 0;
    const rowStep = rows.length >= 4 ? 170 : 194;
    const rowsH = rows.length * rowStep;
    const rabbitMaxW = 232;
    const rabbitH = rabbitImg
      ? Math.round(rabbitMaxW * ((rabbitImg.height || rabbitImg.naturalHeight || 508) / Math.max(1, rabbitImg.width || rabbitImg.naturalWidth || 536)))
      : 160;
    const totalStackH = iconH + monthH + 44 + rowsH + 34 + rabbitH;
    let y = Math.max(76, Math.round((H - totalStackH) / 2));

    drawStravaOrangeBookIcon(ctx, midX, y + iconH / 2, 130, STRAVA_ORANGE);
    y += iconH + 18;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = STRAVA_WHITE;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 3;

    if (monthBadge) {
      ctx.font = '700 32px "Figtree", "Inter", "Montserrat", system-ui, sans-serif';
      ctx.fillText(monthBadge, midX, y + 30);
      y += monthH;
    } else {
      y += 24;
    }

    rows.forEach((row) => {
      ctx.font = '600 32px "Figtree", "Inter", "Montserrat", system-ui, sans-serif';
      ctx.fillText(row.label, midX, y + 30);

      ctx.font = '800 84px "Figtree", "Inter", "Montserrat", system-ui, sans-serif';
      ctx.fillText(row.value, midX, y + 118);
      y += rowStep;
    });
    ctx.restore();

    y += 22;
    if (rabbitImg) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 2;
      ctx.drawImage(rabbitImg, Math.round(midX - rabbitMaxW / 2), y, rabbitMaxW, rabbitH);
      ctx.restore();
    }

    canvas.width = W;
    canvas.height = H;
    const outCtx = canvas.getContext('2d');
    outCtx.globalCompositeOperation = 'source-over';
    outCtx.clearRect(0, 0, W, H);
    outCtx.drawImage(offCanvas, 0, 0);
  }

  async function renderReceiptToCanvas(canvas, spec, themeName = 'classic') {
    if (themeName === 'strava' && (spec.type === 'book' || spec.type === 'monthly')) {
      return renderStravaStickerToCanvas(canvas, spec);
    }
    const theme = THEMES[themeName] || THEMES.classic;
    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const isId = getLang() === 'id';

    // Background
    ctx.fillStyle = theme.backdrop;
    ctx.fillRect(0, 0, W, H);

    // Paper width & content bounds; height adapts dynamically so barcode hugs content tightly
    const px = 90;
    const pw = W - px * 2;
    const leftX = px + 60;
    const rightX = px + pw - 60;
    const midX = W / 2;
    const contentW = rightX - leftX;

    // Render body onto an offscreen transparent canvas to measure exact height before drawing serrated paper
    const offCanvas = document.createElement('canvas');
    offCanvas.width = W;
    offCanvas.height = H;
    const bctx = offCanvas.getContext('2d');

    let y = 26;

    const ownerName = String(spec.user?.full_name || 'Reader').trim();
    const line1 =
      spec.type === 'selasa'
        ? `Selasa Literasi · ${spec.session?.grade_class || spec.user?.grade_class || '-'}`
        : spec.type === 'library_visit'
          ? `${isId ? 'Kunjungan Perpustakaan' : 'Library Visit'} · ${spec.visit?.grade_class || '-'}`
          : `read by ${ownerName}`;

    bctx.textAlign = 'center';
    bctx.fillStyle = theme.muted;
    bctx.font = '600 22px "Courier New", monospace';
    bctx.fillText(line1, midX, y);
    y += 66;

    // Main brand header: Rabbit + Reading Habit Activity + powered by Perpustakaan Labschool Cibubur
    bctx.fillStyle = theme.ink;
    bctx.font = '700 70px "Fraunces", Georgia, serif';
    bctx.fillText('Rabbit', midX, y);
    y += 38;

    bctx.fillStyle = theme.accent;
    bctx.font = '700 25px "Courier New", monospace';
    bctx.fillText('Reading Habit Activity', midX, y);
    y += 30;

    bctx.fillStyle = theme.muted;
    bctx.font = '600 18px "Courier New", monospace';
    bctx.fillText('powered by Perpustakaan Labschool Cibubur', midX, y);
    y += 28;

    drawDashedRule(bctx, leftX + 60, rightX - 60, y, theme.line, false);
    y += 38;

    if (spec.type === 'book') {
      const book = spec.book;
      const m = computeBookReceiptMetrics(book, spec.logs, spec.stats);
      const isFinished = book.status === 'finished';

      bctx.textAlign = 'center';
      bctx.fillStyle = theme.ink;
      bctx.font = '800 32px "Courier New", monospace';
      bctx.fillText(
        isFinished
          ? isId
            ? 'STRUK BUKU SELESAI'
            : 'RECEIPT OF A READ'
          : isId
            ? 'READING LOG · SEDANG DIBACA'
            : 'READING LOG · IN PROGRESS',
        midX,
        y
      );
      y += 34;

      bctx.fillStyle = theme.muted;
      bctx.font = '500 20px "Courier New", monospace';
      const codeNo = `B${book.id || 1}-${String(m.latestDate || '').replace(/-/g, '')}`;
      const codeStr = `${codeNo} · started ${formatReceiptDate(m.startDate, true)}`;
      bctx.fillText(codeStr, midX, y);
      y += 32;

      drawDashedRule(bctx, leftX, rightX, y, theme.ink, true);
      y += 38;

      const coverImg = await loadImg(book.cover_image);
      const covW = 195;
      const covH = 278;
      drawCoverOrFrame(bctx, coverImg, leftX, y, covW, covH, book.title, book.cover_color, theme);

      const infoX = leftX + covW + 32;
      const infoW = rightX - infoX;
      let iy = y + 26;

      if (!isFinished) {
        bctx.textAlign = 'left';
        bctx.fillStyle = theme.muted;
        bctx.font = '600 19px "Courier New", monospace';
        bctx.fillText(isId ? 'SEDANG DIBACA' : 'CURRENTLY READING', infoX, iy);
        iy += 38;
      }

      bctx.textAlign = 'left';
      bctx.fillStyle = theme.ink;
      bctx.font = '700 33px "Courier New", monospace';
      const titleLines = wrapLines(bctx, book.title, infoW, 3);
      for (const ln of titleLines) {
        bctx.fillText(ln, infoX, iy);
        iy += 40;
      }

      if (book.author) {
        bctx.fillStyle = theme.muted;
        bctx.font = '500 23px "Courier New", monospace';
        bctx.fillText(wrapLines(bctx, book.author, infoW, 1)[0] || book.author, infoX, iy + 2);
        iy += 38;
      }

      const stars = renderStarString(book.rating);
      if (stars) {
        bctx.fillStyle = theme.accent;
        bctx.font = '700 30px "Courier New", monospace';
        bctx.fillText(stars, infoX, iy + 6);
        iy += 42;
      }

      if (isFinished) {
        bctx.save();
        bctx.translate(infoX + 122, iy + 32);
        bctx.rotate((-4 * Math.PI) / 180);
        bctx.strokeStyle = theme.stamp;
        bctx.lineWidth = 4;
        bctx.strokeRect(-122, -26, 244, 52);
        bctx.fillStyle = theme.stamp;
        bctx.textAlign = 'center';
        bctx.font = '800 28px "Courier New", monospace';
        bctx.fillText('FINISHED', 0, 10);
        bctx.restore();
      } else {
        bctx.fillStyle = theme.muted;
        bctx.font = '600 20px "Courier New", monospace';
        bctx.fillText(`STATUS: ${String(book.status || 'reading').toUpperCase()}`, infoX, iy + 14);
      }

      y += covH + 38;
      drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
      y += 44;

      if (isFinished) {
        drawKV(bctx, leftX, rightX, y, isId ? 'MULAI BACA' : 'STARTED', formatReceiptDate(m.startDate), theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'SELESAI' : 'FINISHED', formatReceiptDate(m.latestDate), theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'HARI BACA' : 'DAYS', m.daysElapsed, theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'HALAMAN' : 'PAGES', m.totalPages, theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, 'PACE', `${m.pace} ${isId ? 'hal/hari' : 'pages/day'}`, theme);
        y += 42;
        const srcText =
          book.book_source === 'school_library'
            ? isId
              ? 'Perpus Sekolah'
              : 'School Library'
            : isId
              ? 'Koleksi Pribadi'
              : 'Personal Book';
        drawKV(bctx, leftX, rightX, y, 'FORMAT', `${srcText} · ${book.genre || 'General'}`, theme);
        y += 34;

        if (m.tags.length > 0) {
          drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
          y += 38;
          bctx.textAlign = 'left';
          bctx.fillStyle = theme.muted;
          bctx.font = '600 19px "Courier New", monospace';
          bctx.fillText(isId ? 'KESAN MEMBACA' : 'HOW IT FELT', leftX, y);
          y += 36;
          bctx.fillStyle = theme.ink;
          bctx.font = '700 22px "Courier New", monospace';
          bctx.fillText(m.tags.map((tg) => `[${String(tg).toUpperCase()}]`).join(' '), leftX, y);
          y += 30;
        }

        if (m.quoteText) {
          drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
          y += 38;
          bctx.textAlign = 'left';
          bctx.fillStyle = theme.muted;
          bctx.font = '600 19px "Courier New", monospace';
          bctx.fillText(isId ? 'REFLEKSI / KUTIPAN' : 'FAVORITE QUOTE', leftX, y);
          y += 30;
          bctx.font = 'italic 21px "Courier New", monospace';
          const qLines = wrapLines(
            bctx,
            `“${m.quoteText}”${m.quotePage ? ` — p. ${m.quotePage}` : ''}`,
            contentW - 28,
            4
          );
          bctx.fillStyle = theme.ink;
          bctx.fillRect(leftX, y - 16, 5, qLines.length * 29 + 6);
          qLines.forEach((ql, idx) => {
            bctx.fillText(ql, leftX + 18, y + idx * 29 + 5);
          });
          y += qLines.length * 29 + 8;
        }
      } else {
        drawKV(bctx, leftX, rightX, y, isId ? 'PROGRES HARI' : 'DAY', isId ? `Hari ke-${m.daysElapsed}` : `${m.daysElapsed} of reading`, theme);
        y += 44;
        drawKV(bctx, leftX, rightX, y, 'PACE', `${m.pace} ${isId ? 'hal/hari' : 'pages/day'}`, theme);
        y += 44;
        drawKV(bctx, leftX, rightX, y, isId ? 'EST. SELESAI' : 'EST. FINISH', m.estFinish, theme);
        y += 38;

        // Progress Bar
        const barH = 24;
        bctx.fillStyle = theme.barTrack;
        bctx.fillRect(leftX, y, contentW, barH);
        bctx.fillStyle = theme.barFill;
        bctx.fillRect(leftX, y, Math.max(8, (contentW * m.pct) / 100), barH);
        y += barH + 32;

        bctx.textAlign = 'center';
        bctx.fillStyle = theme.ink;
        bctx.font = '700 23px "Courier New", monospace';
        bctx.fillText(`${m.curPages} / ${m.totalPages} ${isId ? 'halaman' : 'pages'} · ${m.pct}%`, midX, y);
        y += 34;

        drawDashedRule(bctx, leftX, rightX, y, theme.ink, true);
        y += 42;

        bctx.textAlign = 'center';
        bctx.fillStyle = theme.ink;
        bctx.font = '800 24px "Courier New", monospace';
        bctx.fillText(isId ? 'RINGKASAN PROGRES' : "TODAY'S SUMMARY", midX, y);
        y += 44;

        drawKV(bctx, leftX, rightX, y, isId ? 'HALAMAN SESI TERAKHIR' : 'PAGES LATEST SESSION', `+${m.lastSessionPages}`, theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'TOTAL TERBACA' : 'TOTAL READ', `${m.curPages} ${isId ? 'hal' : 'pages'}`, theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, 'STREAK', `${m.streakDays} ${isId ? 'hari' : 'days'}`, theme);
        y += 28;

        if (m.quoteText) {
          drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
          y += 34;
          bctx.textAlign = 'left';
          bctx.fillStyle = theme.ink;
          bctx.font = 'italic 21px "Courier New", monospace';
          const qLines = wrapLines(bctx, `“${m.quoteText}”`, contentW - 24, 3);
          qLines.forEach((ql, idx) => bctx.fillText(ql, leftX + 12, y + idx * 28));
          y += qLines.length * 28;
        }
      }
    } else if (spec.type === 'monthly') {
      const ym = spec.month || new Date().toISOString().slice(0, 7);
      const m = computeMonthlyMetrics(ym, spec.books, spec.logs, spec.stats);

      bctx.textAlign = 'center';
      bctx.fillStyle = theme.ink;
      bctx.font = '800 30px "Courier New", monospace';
      bctx.fillText(
        isId ? `STRUK BULANAN · ${formatMonthHeading(ym)}` : `MONTHLY RECEIPT · ${formatMonthHeading(ym)}`,
        midX,
        y
      );
      y += 34;

      bctx.fillStyle = theme.muted;
      bctx.font = '500 20px "Courier New", monospace';
      bctx.fillText(`M-${ym.replace('-', '')}-${spec.user?.id || 1} · ${formatMonthHeading(ym)}`, midX, y);
      y += 30;

      drawDashedRule(bctx, leftX, rightX, y, theme.ink, true);
      y += 38;

      bctx.font = '700 19px "Courier New", monospace';
      bctx.fillStyle = theme.muted;
      bctx.textAlign = 'left';
      bctx.fillText(isId ? 'BUKU' : 'ITEM', leftX, y);
      bctx.textAlign = 'right';
      bctx.fillText(isId ? 'HAL / RATING' : 'PAGES / RATING', rightX, y);
      y += 38;

      if (m.items.length === 0) {
        bctx.textAlign = 'center';
        bctx.fillStyle = theme.muted;
        bctx.font = '500 22px "Courier New", monospace';
        bctx.fillText(isId ? 'Belum ada catatan bacaan di bulan ini.' : 'No reading logs recorded this month.', midX, y + 26);
        y += 80;
      } else {
        const displayItems = m.items.slice(0, 8);
        displayItems.forEach((it, idx) => {
          const num = String(idx + 1).padStart(2, '0');
          const stars = it.rating > 0 ? renderStarString(it.rating) : '-----';
          bctx.textAlign = 'left';
          bctx.fillStyle = theme.muted;
          bctx.font = '600 21px "Courier New", monospace';
          bctx.fillText(num, leftX, y);

          bctx.fillStyle = theme.ink;
          bctx.font = '700 22px "Courier New", monospace';
          const shortTitle = it.title.length > 22 ? `${it.title.slice(0, 21)}…` : it.title;
          bctx.fillText(shortTitle, leftX + 46, y);

          bctx.textAlign = 'right';
          bctx.fillStyle = theme.muted;
          bctx.font = '600 21px "Courier New", monospace';
          bctx.fillText(`${it.pages_in_month}p`, rightX - 135, y);

          bctx.fillStyle = it.rating > 0 ? theme.accent : theme.muted;
          bctx.font = '700 22px "Courier New", monospace';
          bctx.fillText(stars, rightX, y);
          y += 40;
        });
        if (m.items.length > 8) {
          bctx.textAlign = 'left';
          bctx.fillStyle = theme.muted;
          bctx.font = 'italic 20px "Courier New", monospace';
          bctx.fillText(`+ ${m.items.length - 8} ${isId ? 'buku lainnya' : 'more books'}`, leftX + 46, y);
          y += 28;
        }
      }

      y += 6;
      drawDashedRule(bctx, leftX, rightX, y, theme.ink, true);
      y += 44;

      drawKV(bctx, leftX, rightX, y, isId ? 'TOTAL BUKU' : 'TOTAL BOOKS', `${m.totalBooks} (${m.finishedCount} ${isId ? 'selesai' : 'fin.'})`, theme);
      y += 42;
      drawKV(bctx, leftX, rightX, y, isId ? 'TOTAL HALAMAN' : 'TOTAL PAGES', m.totalPages.toLocaleString(), theme);
      y += 42;
      drawKV(bctx, leftX, rightX, y, isId ? 'RATA-RATA RATING' : 'AVG. RATING', m.avgRating ? `${m.avgRating.toFixed(1)} / 5` : '—', theme);
      y += 32;

      drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
      y += 40;

      drawKV(
        bctx,
        leftX,
        rightX,
        y,
        isId ? 'HARI TERBAIK' : 'BEST DAY',
        m.bestDay ? `${formatReceiptDate(m.bestDay, true)} · ${m.bestDayPages}p` : '-',
        theme
      );
      y += 42;
      drawKV(bctx, leftX, rightX, y, isId ? 'HARI AKTIF / STREAK' : 'ACTIVE / STREAK', `${m.activeDays}d · Streak ${m.longestStreak}d`, theme);
      y += 38;
      if (m.topTag) {
        drawKV(bctx, leftX, rightX, y, isId ? 'TAG TERBANYAK' : 'TOP MOOD', m.topTag, theme);
        y += 36;
      }

      if (m.bookOfMonth) {
        drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
        y += 36;
        bctx.textAlign = 'left';
        bctx.fillStyle = theme.muted;
        bctx.font = '600 19px "Courier New", monospace';
        bctx.fillText(isId ? 'BUKU TERBAIK BULAN INI' : 'BOOK OF THE MONTH', leftX, y);
        y += 32;
        bctx.fillStyle = theme.ink;
        bctx.font = '700 24px "Courier New", monospace';
        bctx.fillText(wrapLines(bctx, m.bookOfMonth.title, contentW, 1)[0] || m.bookOfMonth.title, leftX, y);
        y += 12;
      }
    } else if (spec.type === 'selasa') {
      const s = spec.session || {};
      const actLabel = s.activity_type === 'read_together' ? 'BACA BERSAMA' : 'READ ALOUD';

      bctx.textAlign = 'center';
      bctx.fillStyle = theme.ink;
      bctx.font = '800 30px "Courier New", monospace';
      bctx.fillText(
        isId ? `STRUK SELASA LITERASI · ${actLabel}` : `SELASA LITERASI RECEIPT · ${actLabel}`,
        midX,
        y
      );
      y += 34;

      bctx.fillStyle = theme.muted;
      bctx.font = '500 20px "Courier New", monospace';
      bctx.fillText(`SL-${s.id || 1}-${String(s.session_date || '').replace(/-/g, '')} · ${formatReceiptDate(s.session_date)}`, midX, y);
      y += 30;

      drawDashedRule(bctx, leftX, rightX, y, theme.ink, true);
      y += 34;

      const photoSrc = s.activity_photo || s.cover_image || '';
      const actImg = await loadImg(photoSrc);
      const isPortraitPhoto = Boolean(
        actImg && actImg.naturalHeight > actImg.naturalWidth * 1.04
      );

      if (isPortraitPhoto) {
        // Editorial 2-column portrait showcase: tall photo on LEFT, title + class metrics on RIGHT
        const pW = 300;
        const pH = 400;
        drawCoverOrFrame(bctx, actImg, leftX, y, pW, pH, s.book_title, s.cover_color, theme);
        if (s.activity_photo) {
          bctx.save();
          bctx.fillStyle = theme.paper;
          bctx.fillRect(leftX + 12, y + 12, 164, 30);
          bctx.strokeStyle = theme.ink;
          bctx.lineWidth = 2;
          bctx.strokeRect(leftX + 12, y + 12, 164, 30);
          bctx.fillStyle = theme.ink;
          bctx.textAlign = 'center';
          bctx.font = '700 15px "Courier New", monospace';
          bctx.fillText(isId ? 'FOTO KEGIATAN' : 'CLASS MOMENT', leftX + 94, y + 32);
          bctx.restore();
        }

        const rx = leftX + pW + 28;
        const rw = rightX - rx;
        let ry = y + 20;

        bctx.textAlign = 'left';
        bctx.fillStyle = theme.muted;
        bctx.font = '600 18px "Courier New", monospace';
        bctx.fillText(isId ? 'JUDUL BUKU / CERITA' : 'BOOK / STORY', rx, ry);
        ry += 32;

        bctx.fillStyle = theme.ink;
        bctx.font = '700 28px "Courier New", monospace';
        const stLines = wrapLines(bctx, s.book_title, rw, 3);
        for (const ln of stLines) {
          bctx.fillText(ln, rx, ry);
          ry += 34;
        }
        if (s.book_author) {
          bctx.fillStyle = theme.muted;
          bctx.font = '500 20px "Courier New", monospace';
          bctx.fillText(wrapLines(bctx, s.book_author, rw, 1)[0] || s.book_author, rx, ry);
          ry += 28;
        }

        ry += 6;
        drawDashedRule(bctx, rx, rightX, ry, theme.line, false);
        ry += 34;

        const rightRows = [
          [isId ? 'GURU' : 'TEACHER', spec.user?.full_name || 'Guru'],
          [isId ? 'KELAS' : 'CLASS', s.grade_class || spec.user?.grade_class || '-'],
          [isId ? 'PESERTA' : 'PARTICIPANTS', `${Number(s.present_count) || 0} ${isId ? 'siswa' : 'students'}`],
          [isId ? 'TANGGAL' : 'DATE', formatReceiptDate(s.session_date, true)],
        ];
        rightRows.forEach(([lbl, val]) => {
          bctx.font = '600 18px "Courier New", monospace';
          bctx.fillStyle = theme.muted;
          bctx.textAlign = 'left';
          bctx.fillText(lbl, rx, ry);
          ry += 24;
          bctx.font = '700 21px "Courier New", monospace';
          bctx.fillStyle = theme.ink;
          bctx.fillText(wrapLines(bctx, String(val), rw, 1)[0] || String(val), rx, ry);
          ry += 32;
        });

        y = Math.max(y + pH, ry) + 28;
      } else {
        // Landscape / wide showcase: horizontal photo across full width, stacked details below
        const ratio = actImg ? actImg.naturalHeight / Math.max(1, actImg.naturalWidth) : 0.45;
        const photoW = contentW;
        const photoH = actImg
          ? Math.round(contentW * Math.min(0.62, Math.max(0.48, ratio)))
          : 230;
        drawCoverOrFrame(bctx, actImg, leftX, y, photoW, photoH, s.book_title, s.cover_color, theme);

        if (s.activity_photo) {
          bctx.save();
          bctx.fillStyle = theme.paper;
          bctx.fillRect(leftX + 14, y + 14, 190, 34);
          bctx.strokeStyle = theme.ink;
          bctx.lineWidth = 2;
          bctx.strokeRect(leftX + 14, y + 14, 190, 34);
          bctx.fillStyle = theme.ink;
          bctx.textAlign = 'center';
          bctx.font = '700 17px "Courier New", monospace';
          bctx.fillText(isId ? 'FOTO KEGIATAN' : 'CLASS MOMENT', leftX + 109, y + 37);
          bctx.restore();
        }
        y += photoH + 34;

        bctx.textAlign = 'left';
        bctx.fillStyle = theme.muted;
        bctx.font = '600 19px "Courier New", monospace';
        bctx.fillText(isId ? 'JUDUL BUKU / CERITA' : 'BOOK / STORY', leftX, y);
        y += 34;
        bctx.fillStyle = theme.ink;
        bctx.font = '700 31px "Courier New", monospace';
        const stLines = wrapLines(bctx, s.book_title, contentW, 2);
        for (const ln of stLines) {
          bctx.fillText(ln, leftX, y);
          y += 36;
        }
        if (s.book_author) {
          bctx.fillStyle = theme.muted;
          bctx.font = '500 22px "Courier New", monospace';
          bctx.fillText(s.book_author, leftX, y);
          y += 30;
        }

        y += 8;
        drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
        y += 40;

        drawKV(bctx, leftX, rightX, y, isId ? 'GURU KELAS' : 'TEACHER', spec.user?.full_name || 'Guru', theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'KELAS' : 'CLASS', s.grade_class || spec.user?.grade_class || '-', theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'PESERTA HADIR' : 'PARTICIPANTS', `${Number(s.present_count) || 0} ${isId ? 'siswa' : 'students'}`, theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'TANGGAL' : 'DATE', formatReceiptDate(s.session_date), theme);
        y += 30;
      }

      if (s.notes || s.librarian_note) {
        drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
        y += 34;
        bctx.textAlign = 'left';
        bctx.fillStyle = theme.muted;
        bctx.font = '600 19px "Courier New", monospace';
        bctx.fillText(s.notes ? (isId ? 'CATATAN KEGIATAN' : 'SESSION NOTES') : (isId ? 'APRESIASI PERPUSTAKAAN' : 'LIBRARIAN NOTE'), leftX, y);
        y += 30;
        bctx.fillStyle = theme.ink;
        bctx.font = 'italic 21px "Courier New", monospace';
        const noteText = s.notes || `${s.librarian_reaction || ''} ${s.librarian_note}`;
        const nLines = wrapLines(bctx, noteText, contentW - 12, 3);
        nLines.forEach((nl, idx) => bctx.fillText(nl, leftX, y + idx * 28));
        y += nLines.length * 28;
      }
    } else if (spec.type === 'library_visit') {
      const v = spec.visit || {};

      bctx.textAlign = 'center';
      bctx.fillStyle = theme.ink;
      bctx.font = '800 30px "Courier New", monospace';
      bctx.fillText(
        isId ? 'BERKUNJUNG KE PERPUSTAKAAN' : 'CLASS LIBRARY VISIT',
        midX,
        y
      );
      y += 34;

      bctx.fillStyle = theme.muted;
      bctx.font = '500 20px "Courier New", monospace';
      bctx.fillText(
        `KP-${v.id || 1}-${String(v.visit_date || '').replace(/-/g, '')} · ${formatReceiptDate(v.visit_date)}${v.visit_time ? ` · ${v.visit_time}${isId ? ' WIB' : ''}` : ''}`,
        midX,
        y
      );
      y += 30;

      drawDashedRule(bctx, leftX, rightX, y, theme.ink, true);
      y += 34;

      const actImg = await loadImg(v.activity_photo || '');
      const isPortraitPhoto = Boolean(
        actImg && actImg.naturalHeight > actImg.naturalWidth * 1.04
      );
      const teacherLabel = v.teacher_name || (isId ? 'Didampingi Pustakawan' : 'Library Staff');
      const countLabel = `${Number(v.student_count) || 0} ${isId ? 'siswa' : 'students'}`;

      if (actImg && isPortraitPhoto) {
        const pW = 300;
        const pH = 400;
        drawCoverOrFrame(bctx, actImg, leftX, y, pW, pH, v.grade_class || 'Perpus', '#1F4D3A', theme);
        bctx.save();
        bctx.fillStyle = theme.paper;
        bctx.fillRect(leftX + 12, y + 12, 184, 30);
        bctx.strokeStyle = theme.ink;
        bctx.lineWidth = 2;
        bctx.strokeRect(leftX + 12, y + 12, 184, 30);
        bctx.fillStyle = theme.ink;
        bctx.textAlign = 'center';
        bctx.font = '700 15px "Courier New", monospace';
        bctx.fillText(isId ? 'FOTO KUNJUNGAN' : 'VISIT PHOTO', leftX + 104, y + 32);
        bctx.restore();

        const rx = leftX + pW + 28;
        const rw = rightX - rx;
        let ry = y + 18;

        bctx.textAlign = 'left';
        bctx.fillStyle = theme.muted;
        bctx.font = '600 18px "Courier New", monospace';
        bctx.fillText(isId ? 'KEGIATAN LITERASI' : 'LIBRARY ACTIVITY', rx, ry);
        ry += 30;

        bctx.fillStyle = theme.ink;
        bctx.font = '700 26px "Courier New", monospace';
        const tLines = wrapLines(bctx, isId ? 'Berkunjung ke Perpustakaan' : 'Class Library Visit', rw, 2);
        for (const ln of tLines) {
          bctx.fillText(ln, rx, ry);
          ry += 32;
        }
        ry += 6;
        drawDashedRule(bctx, rx, rightX, ry, theme.line, false);
        ry += 32;

        const rightRows = [
          [isId ? 'KELAS' : 'CLASS', v.grade_class || '-'],
          [isId ? 'GURU PENDAMPING' : 'TEACHER', teacherLabel],
          [isId ? 'PESERTA HADIR' : 'PARTICIPANTS', countLabel],
          [isId ? 'APRESIASI POIN' : 'REWARD', isId ? '+15 poin / peserta' : '+15 pts / participant'],
          [
            isId ? 'TANGGAL & JAM' : 'DATE & TIME',
            `${formatReceiptDate(v.visit_date, true)}${v.visit_time ? ` · ${v.visit_time}${isId ? ' WIB' : ''}` : ''}`,
          ],
        ];
        rightRows.forEach(([lbl, val]) => {
          bctx.font = '600 17px "Courier New", monospace';
          bctx.fillStyle = theme.muted;
          bctx.textAlign = 'left';
          bctx.fillText(lbl, rx, ry);
          ry += 22;
          bctx.font = '700 20px "Courier New", monospace';
          bctx.fillStyle = theme.ink;
          bctx.fillText(wrapLines(bctx, String(val), rw, 1)[0] || String(val), rx, ry);
          ry += 30;
        });

        y = Math.max(y + pH, ry) + 26;
      } else {
        if (actImg) {
          const ratio = actImg.naturalHeight / Math.max(1, actImg.naturalWidth);
          const photoW = contentW;
          const photoH = Math.round(contentW * Math.min(0.62, Math.max(0.46, ratio)));
          drawCoverOrFrame(bctx, actImg, leftX, y, photoW, photoH, v.grade_class || 'Perpus', '#1F4D3A', theme);
          bctx.save();
          bctx.fillStyle = theme.paper;
          bctx.fillRect(leftX + 14, y + 14, 200, 34);
          bctx.strokeStyle = theme.ink;
          bctx.lineWidth = 2;
          bctx.strokeRect(leftX + 14, y + 14, 200, 34);
          bctx.fillStyle = theme.ink;
          bctx.textAlign = 'center';
          bctx.font = '700 17px "Courier New", monospace';
          bctx.fillText(isId ? 'FOTO KUNJUNGAN' : 'VISIT PHOTO', leftX + 114, y + 37);
          bctx.restore();
          y += photoH + 34;
        }

        bctx.textAlign = 'left';
        bctx.fillStyle = theme.muted;
        bctx.font = '600 19px "Courier New", monospace';
        bctx.fillText(isId ? 'PROGRAM LITERASI SEKOLAH' : 'SCHOOL LITERACY ACTIVITY', leftX, y);
        y += 34;
        bctx.fillStyle = theme.ink;
        bctx.font = '700 31px "Courier New", monospace';
        bctx.fillText(isId ? 'Berkunjung ke Perpustakaan' : 'Class Library Visit', leftX, y);
        y += 28;

        drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
        y += 40;

        drawKV(bctx, leftX, rightX, y, isId ? 'KELAS' : 'CLASS', v.grade_class || '-', theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'GURU PENDAMPING' : 'TEACHER', teacherLabel, theme);
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'PESERTA HADIR' : 'PARTICIPANTS', countLabel, theme);
        y += 42;
        drawKV(
          bctx,
          leftX,
          rightX,
          y,
          isId ? 'APRESIASI POIN' : 'POINTS AWARDED',
          isId ? '+15 poin per peserta' : '+15 pts per participant',
          theme
        );
        y += 42;
        drawKV(bctx, leftX, rightX, y, isId ? 'TANGGAL' : 'DATE', formatReceiptDate(v.visit_date), theme);
        y += v.visit_time ? 40 : 30;
        if (v.visit_time) {
          drawKV(
            bctx,
            leftX,
            rightX,
            y,
            isId ? 'JAM KUNJUNGAN' : 'VISIT TIME',
            `${v.visit_time}${isId ? ' WIB' : ''}`,
            theme
          );
          y += 30;
        }
      }

      if (v.notes) {
        drawDashedRule(bctx, leftX, rightX, y, theme.line, false);
        y += 34;
        bctx.textAlign = 'left';
        bctx.fillStyle = theme.muted;
        bctx.font = '600 19px "Courier New", monospace';
        bctx.fillText(isId ? 'CATATAN KUNJUNGAN' : 'VISIT NOTES', leftX, y);
        y += 30;
        bctx.fillStyle = theme.ink;
        bctx.font = 'italic 21px "Courier New", monospace';
        const nLines = wrapLines(bctx, v.notes, contentW - 12, 3);
        nLines.forEach((nl, idx) => bctx.fillText(nl, leftX, y + idx * 28));
        y += nLines.length * 28;
      }
    }

    // Dynamic receipt paper sizing: hugs actual content tightly & centers vertically on 9:16 story canvas
    const [appQr, redStampCanvas] = await Promise.all([
      loadAppQrMatrix(),
      loadRedRabbitStampCanvas(),
    ]);
    const topPad = 48;
    const bodyGap = 24;
    const footerBlockH = 222;
    const bottomPad = 44;
    const ph = Math.min(H - 100, Math.max(780, topPad + y + bodyGap + footerBlockH + bottomPad));
    const py = Math.round((H - ph) / 2);

    drawSerratedPaper(ctx, px, py, pw, ph, 38, 16, theme.paper);
    ctx.drawImage(offCanvas, 0, py + topPad);

    // Official crimson red Rabbit seal stamp on top-right margin of every receipt
    drawRabbitRedStamp(ctx, redStampCanvas, rightX - 58, py + 116, 62, -11);

    const footY = py + topPad + y + bodyGap;
    drawDashedRule(ctx, leftX, rightX, footY, theme.ink, true);
    const barcodeSeed = `${spec.type}-${spec.book?.id || spec.session?.id || spec.visit?.id || spec.month || '0'}-${spec.user?.id || 1}`;

    if (appQr) {
      const qrSize = 114;
      const qrX = rightX - qrSize;
      const qrY = footY + 20;
      const barW = contentW - qrSize - 32;
      drawBarcode(ctx, barcodeSeed, leftX, qrY + 12, barW, 74, theme.ink);

      ctx.textAlign = 'left';
      ctx.fillStyle = theme.muted;
      ctx.font = '600 16px "Courier New", monospace';
      ctx.fillText('RABBIT · LABSCHOOL CIBUBUR', leftX, qrY + 108);

      drawQrCode(ctx, appQr, qrX, qrY, qrSize, theme.ink, theme.paper);
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.muted;
      ctx.font = '700 13px "Courier New", monospace';
      ctx.fillText(isId ? 'SCAN BUKA RABBIT' : 'SCAN TO OPEN', qrX + qrSize / 2, qrY + qrSize + 18);

      ctx.textAlign = 'center';
      ctx.fillStyle = theme.ink;
      ctx.font = '800 22px "Courier New", monospace';
      ctx.fillText(isId ? 'TERIMA KASIH SUDAH MEMBACA' : 'THANK YOU FOR READING', midX, footY + 178);

      ctx.fillStyle = theme.muted;
      ctx.font = '600 17px "Courier New", monospace';
      ctx.fillText('** RABBIT · PERPUSTAKAAN LABSCHOOL CIBUBUR **', midX, footY + 208);
    } else {
      drawBarcode(ctx, barcodeSeed, leftX + 20, footY + 24, contentW - 40, 82, theme.ink);

      ctx.textAlign = 'center';
      ctx.fillStyle = theme.ink;
      ctx.font = '800 23px "Courier New", monospace';
      ctx.fillText(isId ? 'TERIMA KASIH SUDAH MEMBACA' : 'THANK YOU FOR READING', midX, footY + 144);

      ctx.fillStyle = theme.muted;
      ctx.font = '600 18px "Courier New", monospace';
      ctx.fillText('** RABBIT · PERPUSTAKAAN LABSCHOOL CIBUBUR **', midX, footY + 178);
    }
  }

  function renderStarPickerMarkup(prefix, currentRating = 0, labelText = '') {
    const val = Math.max(0, Math.min(5, Number(currentRating) || 0));
    const stars = [1, 2, 3, 4, 5];
    return `
      <div class="field">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <label>${labelText}</label>
          <button type="button" class="btn btn-ghost btn-sm" id="${prefix}-star-clear" style="font-size:0.75rem;padding:2px 8px;display:${val > 0 ? 'inline-flex' : 'none'};">Reset</button>
        </div>
        <div class="star-picker" id="${prefix}-star-picker" role="radiogroup">
          ${stars
            .map(
              (n) => `
            <button type="button" class="star-pick-btn ${n <= val ? 'active' : ''}" data-star-val="${n}" aria-label="${n} stars">★</button>
          `
            )
            .join('')}
          <span class="star-pick-label" id="${prefix}-star-text">${val > 0 ? `${val} / 5` : '-'}</span>
        </div>
      </div>
    `;
  }

  function bindStarPicker(body, prefix, initialValue = 0) {
    let val = Math.max(0, Math.min(5, Number(initialValue) || 0));
    const buttons = Array.from(body.querySelectorAll(`#${prefix}-star-picker [data-star-val]`));
    const label = body.querySelector(`#${prefix}-star-text`);
    const clearBtn = body.querySelector(`#${prefix}-star-clear`);

    const syncUI = () => {
      buttons.forEach((btn) => {
        const n = Number(btn.dataset.starVal);
        btn.classList.toggle('active', n <= val);
      });
      if (label) label.textContent = val > 0 ? `${val} / 5` : '-';
      if (clearBtn) clearBtn.style.display = val > 0 ? 'inline-flex' : 'none';
    };

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const clicked = Number(btn.dataset.starVal);
        val = val === clicked ? 0 : clicked;
        syncUI();
      });
    });

    clearBtn?.addEventListener('click', () => {
      val = 0;
      syncUI();
    });

    return {
      getRating: () => val,
      setRating: (nextVal) => {
        val = Math.max(0, Math.min(5, Number(nextVal) || 0));
        syncUI();
      },
    };
  }

  function getAvailableMonths(books, logs) {
    const months = new Set();
    const cur = new Date().toISOString().slice(0, 7);
    months.add(cur);
    (logs || []).forEach((l) => {
      if (l.log_date && l.log_date.length >= 7) months.add(l.log_date.slice(0, 7));
    });
    (books || []).forEach((b) => {
      if (b.finished_at && b.finished_at.length >= 7) months.add(b.finished_at.slice(0, 7));
    });
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }

  function openReceiptModal(initialSpec) {
    const isId = getLang() === 'id';
    let currentTheme = 'classic';
    const spec = { ...initialSpec };
    const monthOptions = spec.type === 'monthly' ? getAvailableMonths(spec.books, spec.logs) : [];
    if (spec.type === 'monthly' && !spec.month) {
      spec.month = monthOptions[0] || new Date().toISOString().slice(0, 7);
    }

    const title =
      spec.type === 'monthly'
        ? isId
          ? 'Struk Membaca Bulanan (Siap Story)'
          : 'Monthly Reading Receipt'
        : spec.type === 'selasa'
          ? isId
            ? 'Struk Selasa Literasi (Siap Story)'
            : 'Selasa Literasi Receipt'
          : spec.type === 'library_visit'
            ? isId
              ? 'Struk Berkunjung ke Perpustakaan'
              : 'Class Library Visit Receipt'
            : isId
              ? 'Struk Membaca Buku (Siap Story)'
              : 'Reading Receipt';

    const supportsStrava = spec.type === 'book' || spec.type === 'monthly';
    openModal({
      title,
      bodyHtml: `
        <div class="receipt-modal-wrap">
          <div class="receipt-controls">
            <div class="receipt-theme-pills">
              <button type="button" class="tab-btn active" data-rcpt-theme="classic">${isId ? 'Kertas Struk Klasik' : 'Classic Thermal'}</button>
              <button type="button" class="tab-btn" data-rcpt-theme="rabbit">${isId ? 'Tema Hijau Rabbit' : 'Rabbit Green'}</button>
              ${
                supportsStrava
                  ? `<button type="button" class="tab-btn" data-rcpt-theme="strava">${isId ? 'Strava (Transparan)' : 'Strava Sticker'}</button>`
                  : ''
              }
            </div>
            ${
              spec.type === 'monthly'
                ? `
              <select id="rcpt-month-select" class="select" style="width:auto;min-width:165px;">
                ${monthOptions
                  .map(
                    (ym) => `<option value="${ym}" ${ym === spec.month ? 'selected' : ''}>${formatMonthHeading(ym)}</option>`
                  )
                  .join('')}
              </select>
            `
                : ''
            }
          </div>

          <div class="receipt-preview-stage" id="rcpt-preview-stage">
            <canvas id="rabbit-receipt-canvas" class="receipt-canvas-preview"></canvas>
          </div>

          <div class="receipt-actions">
            <button type="button" class="btn btn-primary" id="btn-rcpt-download">
              <span id="rcpt-dl-lbl">↓ ${isId ? 'Unduh PNG (9:16)' : 'Download PNG (9:16)'}</span>
            </button>
            <button type="button" class="btn btn-accent" id="btn-rcpt-share">
              <span>${isId ? 'Bagikan ke WA / Story' : 'Share to Story'}</span>
            </button>
          </div>
          <p class="field-hint" id="rcpt-hint-text" style="text-align:center;">
            ${isId ? 'Resolusi 1080×1920px (rasio 9:16), siap unggah ke WhatsApp Status & Instagram Story.' : '1080×1920px (9:16 ratio), ready for Instagram Story & WhatsApp Status.'}
          </p>
        </div>
      `,
      onMount: (body) => {
        const canvas = body.querySelector('#rabbit-receipt-canvas');
        const stageEl = body.querySelector('#rcpt-preview-stage');
        const dlLabelEl = body.querySelector('#rcpt-dl-lbl');
        const hintEl = body.querySelector('#rcpt-hint-text');
        const dlBtn = body.querySelector('#btn-rcpt-download');
        const shareBtn = body.querySelector('#btn-rcpt-share');

        let renderSeq = 0;
        let currentRenderPromise = Promise.resolve();
        let cachedBlob = null;
        let cachedBlobKey = '';

        const canvasToPngBlob = () =>
          new Promise((resolve) => {
            canvas.toBlob((blob) => resolve(blob || null), 'image/png');
          });

        const drawNow = () => {
          const seq = ++renderSeq;
          const isStrava = currentTheme === 'strava' && supportsStrava;
          const renderKey = `${currentTheme}:${spec.month || ''}:${spec.book?.id || ''}`;
          cachedBlob = null;
          cachedBlobKey = '';
          if (stageEl) stageEl.classList.toggle('is-transparent-preview', isStrava);
          canvas.classList.toggle('is-strava', isStrava);
          if (dlLabelEl) {
            dlLabelEl.textContent = isStrava
              ? isId
                ? '↓ Unduh Stiker PNG Transparan'
                : '↓ Download Transparent PNG'
              : isId
                ? '↓ Unduh PNG (9:16)'
                : '↓ Download PNG (9:16)';
          }
          if (hintEl) {
            hintEl.textContent = isStrava
              ? isId
                ? 'Background PNG 100% transparan — di iPhone pilih "Simpan ke File" lalu di IG Story ketuk menu Stiker → Tambah Foto (jangan Copy-Paste).'
                : '100% transparent PNG sticker — on iPhone choose "Save to Files", then in IG Story tap Stickers → Photo (avoid Copy-Paste).'
              : isId
                ? 'Resolusi 1080×1920px (rasio 9:16), siap unggah ke WhatsApp Status & Instagram Story.'
                : '1080×1920px (9:16 ratio), ready for Instagram Story & WhatsApp Status.';
          }

          currentRenderPromise = (async () => {
            try {
              await renderReceiptToCanvas(canvas, spec, currentTheme);
              if (seq !== renderSeq) return;
              const blob = await canvasToPngBlob();
              if (seq === renderSeq && blob) {
                cachedBlob = blob;
                cachedBlobKey = renderKey;
              }
            } catch {
              // keep previous/fallback state safely
            }
          })();
          return currentRenderPromise;
        };

        drawNow();

        body.querySelectorAll('[data-rcpt-theme]').forEach((btn) => {
          btn.addEventListener('click', () => {
            currentTheme = btn.dataset.rcptTheme;
            body.querySelectorAll('[data-rcpt-theme]').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            drawNow();
          });
        });

        const monthSel = body.querySelector('#rcpt-month-select');
        monthSel?.addEventListener('change', () => {
          spec.month = monthSel.value;
          drawNow();
        });

        const makeFileName = () => {
          const suffix =
            spec.type === 'monthly'
              ? `monthly-${spec.month}`
              : spec.type === 'selasa'
                ? `selasa-${spec.session?.session_date || 'session'}`
                : spec.type === 'library_visit'
                  ? `visit-${String(spec.visit?.grade_class || 'class').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${spec.visit?.visit_date || 'date'}`
                  : `book-${spec.book?.id || 'read'}`;
          return `rabbit-receipt-${suffix}${currentTheme === 'strava' ? '-strava' : ''}.png`;
        };

        const getReadyBlob = async () => {
          const activeKey = `${currentTheme}:${spec.month || ''}:${spec.book?.id || ''}`;
          if (cachedBlob && cachedBlobKey === activeKey) return cachedBlob;
          await currentRenderPromise;
          if (cachedBlob && cachedBlobKey === activeKey) return cachedBlob;
          return canvasToPngBlob();
        };

        dlBtn?.addEventListener('click', async () => {
          const blob = await getReadyBlob();
          if (!blob) return;
          downloadBlob(blob, makeFileName());
          showToast(isId ? 'Struk PNG berhasil diunduh!' : 'Receipt PNG downloaded!');
        });

        shareBtn?.addEventListener('click', async () => {
          const activeKey = `${currentTheme}:${spec.month || ''}:${spec.book?.id || ''}`;
          const blob = cachedBlob && cachedBlobKey === activeKey ? cachedBlob : await getReadyBlob();
          if (!blob) return;
          const filename = makeFileName();
          const file = new File([blob], filename, { type: 'image/png' });
          if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({
                files: [file],
                title: 'Rabbit Reading Receipt',
                text: isId
                  ? 'Progress membacaku di Rabbit · Perpustakaan Labschool Cibubur!'
                  : 'My reading receipt on Rabbit · Labschool Cibubur Library!',
              });
              return;
            } catch (err) {
              if (err && err.name === 'AbortError') return;
            }
          }
          downloadBlob(blob, filename);
          showToast(
            isId
              ? 'Gambar struk diunduh — tinggal unggah ke WA Status / IG Story!'
              : 'Receipt PNG downloaded — ready to upload to your story!'
          );
        });
      },
    });
  }

  window.RabbitReceipts = {
    openReceiptModal,
    renderReceiptToCanvas,
    renderStarPickerMarkup,
    bindStarPicker,
    renderStarString,
    renderQrToCanvas,
    downloadClassQrPoster,
  };
})();

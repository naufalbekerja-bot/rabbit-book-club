window.RabbitUI = (() => {
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initials(name) {
    const cleaned = String(name || '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatDate(isoDate) {
    if (!isoDate) return '-';
    const [y, m, d] = String(isoDate).slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return isoDate;
    const dt = new Date(Date.UTC(y, m - 1, d));
    const locale = window.RabbitI18n && window.RabbitI18n.getLang() === 'id' ? 'id-ID' : 'en-US';
    return dt.toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function rabbitLogoImg(className = 'brand-logo-img') {
    return `<img src="/assets/rabbit-logo.png" alt="Rabbit — Reading Habit Activity" class="${escapeHtml(className)}" />`;
  }

  const SVG_ICONS = {
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    bookOpen: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    school: '<path d="M3 21h18"/><path d="M5 21V9l7-4 7 4v12"/><path d="M9 21v-6h6v6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    sparkles: '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    zoom: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    graduation: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
    tv: '<rect x="2" y="7" width="20" height="15" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    qrCode: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M19 14h2v2h-2z"/><path d="M14 19h2v2h-2z"/><path d="M18 18h3v3h-3z"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>',
    minimize: '<path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/>',
    filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    chevronDown: '<polyline points="6 9 12 15 18 9"/>',
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    arrowLeft: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  };

  function svgHeartIcon(filled = false, size = 16) {
    return `<span class="rabbit-icon" aria-hidden="true"><svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SVG_ICONS.heart}</svg></span>`;
  }

  function svgIcon(name, size = 18) {
    const inner = SVG_ICONS[name] || SVG_ICONS.book;
    return `<span class="rabbit-icon" aria-hidden="true"><svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg></span>`;
  }

  function renderHeroIllustration() {
    return `
      <div class="hero-art" aria-hidden="true">
        <svg viewBox="0 0 210 155" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="138" cy="84" r="56" fill="rgba(255,255,255,0.08)" />
          <circle cx="182" cy="40" r="22" fill="rgba(255,255,255,0.06)" />
          <!-- Left & Right Rabbit Ears -->
          <path d="M114 66C106 38 113 18 124 20C134 22 135 45 130 65" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.42)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M121 57C117 42 120 30 124 30" stroke="rgba(255,255,255,0.28)" stroke-width="1.8" stroke-linecap="round" />
          <path d="M144 65C145 41 154 21 165 24C175 27 171 50 158 68" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.42)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M153 58C155 43 160 33 163 34" stroke="rgba(255,255,255,0.28)" stroke-width="1.8" stroke-linecap="round" />
          <!-- Soft Rabbit Head -->
          <ellipse cx="138" cy="88" rx="30" ry="25" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.44)" stroke-width="2.2" />
          <!-- Round Glasses -->
          <circle cx="126" cy="85" r="8.5" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.52)" stroke-width="2" />
          <circle cx="150" cy="85" r="8.5" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.52)" stroke-width="2" />
          <path d="M134.5 85H141.5" stroke="rgba(255,255,255,0.52)" stroke-width="2" stroke-linecap="round" />
          <!-- Smiling Eyes, Nose & Cheek -->
          <path d="M123 85C124.5 83 127.5 83 129 85" stroke="rgba(255,255,255,0.72)" stroke-width="1.8" stroke-linecap="round" />
          <path d="M147 85C148.5 83 151.5 83 153 85" stroke="rgba(255,255,255,0.72)" stroke-width="1.8" stroke-linecap="round" />
          <path d="M136 93L138 95.5L140 93" stroke="rgba(255,255,255,0.68)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="117" cy="93" r="3" fill="rgba(255,255,255,0.22)" />
          <circle cx="159" cy="93" r="3" fill="rgba(255,255,255,0.22)" />
          <!-- Open Book in Paws -->
          <path d="M100 132C100 118 116 111 138 118C160 111 176 118 176 132L172 148C156 142 144 143 138 148C132 143 120 142 104 148L100 132Z" fill="rgba(255,255,255,0.2)" stroke="rgba(255,255,255,0.46)" stroke-width="2.2" stroke-linejoin="round" />
          <path d="M138 118V148" stroke="rgba(255,255,255,0.4)" stroke-width="1.8" stroke-linecap="round" />
          <!-- Soft Sparkles -->
          <path d="M72 42L74.5 48.5L81 51L74.5 53.5L72 60L69.5 53.5L63 51L69.5 48.5L72 42Z" fill="rgba(255,255,255,0.44)" />
          <circle cx="92" cy="30" r="3.5" fill="rgba(255,255,255,0.34)" />
        </svg>
      </div>
    `;
  }

  function renderWeeklyBarChart(weeklyActivity = []) {
    if (!weeklyActivity || !weeklyActivity.length) return '';
    const maxPages = Math.max(10, ...weeklyActivity.map((d) => Number(d.pages) || 0));
    const width = 238;
    const height = 66;
    const barW = 20;
    const gap = 14;
    return `
      <div class="weekly-chart-wrap" aria-label="7-day reading chart">
        <svg viewBox="0 0 ${width} ${height}" class="weekly-bar-svg" role="img">
          ${weeklyActivity
            .map((day, idx) => {
              const pages = Number(day.pages) || 0;
              const barH = pages > 0 ? Math.max(7, Math.round((pages / maxPages) * 38)) : 4;
              const x = 6 + idx * (barW + gap);
              const y = 44 - barH;
              const fill = pages > 0 ? (day.isToday ? '#0B5E3E' : '#147A55') : '#DFECE6';
              const shortLbl = String(day.label || '').slice(0, 2);
              return `
                <g>
                  <title>${escapeHtml(day.date)}: ${pages} p</title>
                  <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="6" fill="${fill}" class="weekly-bar-rect"/>
                  <text x="${x + barW / 2}" y="60" text-anchor="middle" class="weekly-bar-lbl${day.isToday ? ' today' : ''}">${escapeHtml(shortLbl)}</text>
                </g>
              `;
            })
            .join('')}
        </svg>
      </div>
    `;
  }

  function celebrateMilestone(message = '') {
    if (message) showToast(message);
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const burst = document.createElement('div');
    burst.className = 'celebration-burst';
    burst.setAttribute('aria-hidden', 'true');
    const colors = ['#147A55', '#0B5E3E', '#D96B27', '#2E6F95', '#F4B400', '#3A7D44'];
    let dotsHtml = '';
    for (let i = 0; i < 20; i++) {
      const left = 10 + Math.round((i / 20) * 80) + (i % 3) * 2;
      const delay = (i % 5) * 60;
      const dx = ((i % 2 === 0 ? 1 : -1) * (16 + (i * 7) % 52));
      const color = colors[i % colors.length];
      dotsHtml += `<span class="confetti-dot" style="left:${left}%;background:${color};animation-delay:${delay}ms;--dx:${dx}px"></span>`;
    }
    burst.innerHTML = dotsHtml;
    document.body.appendChild(burst);
    setTimeout(() => burst.remove(), 2200);
  }

  function compressImageElement(sourceEl, srcW, srcH, maxDim = 520, quality = 0.8) {
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(sourceEl, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  }

  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        return reject(new Error('Please choose an image file.'));
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not read the selected image.'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.readAsDataURL(file);
    });
  }

  function compressImageFile(file) {
    return loadImageFile(file).then((img) =>
      compressImageElement(img, img.naturalWidth, img.naturalHeight)
    );
  }

  function renderBookThumb(coverImage, title, small = false) {
    if (!coverImage) return '';
    return `<img src="${escapeHtml(coverImage)}" alt="${escapeHtml(title || 'Book cover')}" class="book-cover-thumb${small ? ' sm' : ''}" />`;
  }

  function renderAvatarDot(name, color, avatarImage = '', extraClass = '') {
    const bg = escapeHtml(color || '#1F4D3A');
    const cls = extraClass ? ` ${extraClass}` : '';
    if (avatarImage) {
      return `<span class="avatar-dot avatar-photo${cls}" style="background:${bg}"><img src="${escapeHtml(avatarImage)}" alt="${escapeHtml(name || 'User')}" /></span>`;
    }
    return `<span class="avatar-dot${cls}" style="background:${bg}">${escapeHtml(initials(name))}</span>`;
  }

  function renderClanEmblem(name, badgeColor, avatarImage = '', large = false) {
    const bg = escapeHtml(badgeColor || '#1F4D3A');
    const lgCls = large ? ' lg' : '';
    if (avatarImage) {
      return `<div class="clan-emblem${lgCls} has-photo" style="background:${bg}"><img src="${escapeHtml(avatarImage)}" alt="${escapeHtml(name || 'Klan')}" /></div>`;
    }
    return `<div class="clan-emblem${lgCls}" style="background:${bg}"><span>${escapeHtml(initials(name))}</span></div>`;
  }

  function renderPhotoCaptureMarkup({
    prefix,
    label,
    hint = '',
    initialImage = '',
    captureMode = 'environment',
    round = false,
    crop = false,
  }) {
    const { t } = window.RabbitI18n;
    const enableCrop = Boolean(crop || round);
    return `
      <div class="field">
        <label>${escapeHtml(label)}</label>
        <div class="cover-capture-box">
          <div class="cover-capture-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="${prefix}-take-photo-btn">
              ${svgIcon('camera', 15)}
              <span>${escapeHtml(t('btn_take_photo'))}</span>
            </button>
            <input id="${prefix}-cam-input" type="file" accept="image/*" capture="${escapeHtml(captureMode)}" hidden />
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
              ${svgIcon('image', 15)}
              <span>${escapeHtml(t('btn_upload_photo'))}</span>
              <input id="${prefix}-file-input" type="file" accept="image/*" hidden />
            </label>
          </div>

          <div id="${prefix}-camera-stage" class="camera-stage" style="display:none;">
            <video id="${prefix}-camera-video" class="camera-video" autoplay playsinline muted></video>
            <div style="display:flex;gap:8px;justify-content:flex-end;">
              <button type="button" class="btn btn-secondary btn-sm" id="${prefix}-close-cam-btn">${escapeHtml(t('btn_close_camera'))}</button>
              <button type="button" class="btn btn-accent btn-sm" id="${prefix}-snap-btn">${escapeHtml(t('btn_snap_photo'))}</button>
            </div>
          </div>

          ${
            enableCrop
              ? `
          <div id="${prefix}-crop-stage" class="photo-crop-stage" style="display:none;">
            <div class="photo-crop-stage-frame">
              <div id="${prefix}-crop-viewport" class="photo-crop-viewport${round ? ' round' : ''}">
                <img id="${prefix}-crop-img" class="photo-crop-img" alt="Crop preview" draggable="false" />
              </div>
            </div>
            <div class="photo-zoom-controls">
              <button type="button" class="btn btn-secondary btn-sm photo-zoom-step" id="${prefix}-zoom-out" aria-label="${escapeHtml(t('btn_zoom_out'))}" title="${escapeHtml(t('btn_zoom_out'))}">−</button>
              <input id="${prefix}-zoom-range" class="photo-zoom-slider" type="range" min="0.7" max="3" step="0.02" value="1" aria-label="Zoom" />
              <button type="button" class="btn btn-secondary btn-sm photo-zoom-step" id="${prefix}-zoom-in" aria-label="${escapeHtml(t('btn_zoom_in'))}" title="${escapeHtml(t('btn_zoom_in'))}">+</button>
              <span id="${prefix}-zoom-pct" class="photo-zoom-pct">100%</span>
              <button type="button" class="btn btn-ghost btn-sm" id="${prefix}-zoom-reset">${escapeHtml(t('btn_zoom_reset'))}</button>
            </div>
            <div class="photo-crop-footer">
              <span class="field-hint" style="margin:0;">${escapeHtml(t('hint_crop_drag'))}</span>
              <button type="button" class="btn btn-danger btn-sm" id="${prefix}-crop-remove-btn">${escapeHtml(t('btn_remove_photo'))}</button>
            </div>
          </div>
          `
              : ''
          }

          <div id="${prefix}-preview-wrap" class="cover-preview-wrap" style="${initialImage ? '' : 'display:none;'}">
            <img id="${prefix}-preview-img" class="cover-preview-img${round ? ' round' : ''}" src="${escapeHtml(initialImage)}" alt="Preview" />
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              ${
                enableCrop
                  ? `<button type="button" class="btn btn-secondary btn-sm" id="${prefix}-edit-crop-btn">${svgIcon('zoom', 15)} <span>${escapeHtml(t('btn_adjust_zoom'))}</span></button>`
                  : ''
              }
              <button type="button" class="btn btn-danger btn-sm" id="${prefix}-remove-btn">${escapeHtml(t('btn_remove_photo'))}</button>
            </div>
          </div>

          ${hint ? `<span class="field-hint">${escapeHtml(hint)}</span>` : ''}
        </div>
      </div>
    `;
  }

  function bindPhotoCaptureControls(
    body,
    { prefix, initialImage = '', facingMode = 'environment', round = false, crop = false }
  ) {
    const { t } = window.RabbitI18n;
    const enableCrop = Boolean(crop || round);
    const STAGE_SIZE = 184;
    const OUTPUT_SIZE = 320;
    const MIN_ZOOM = 0.7;
    const MAX_ZOOM = 3.0;

    let photoValue = initialImage || '';
    let activeStream = null;
    let cropSourceImg = null;
    let zoom = 1;
    let panX = 0;
    let panY = 0;

    const previewWrap = body.querySelector(`#${prefix}-preview-wrap`);
    const previewImg = body.querySelector(`#${prefix}-preview-img`);
    const camStage = body.querySelector(`#${prefix}-camera-stage`);
    const videoEl = body.querySelector(`#${prefix}-camera-video`);
    const camInput = body.querySelector(`#${prefix}-cam-input`);

    const cropStage = body.querySelector(`#${prefix}-crop-stage`);
    const cropViewport = body.querySelector(`#${prefix}-crop-viewport`);
    const cropImg = body.querySelector(`#${prefix}-crop-img`);
    const zoomRange = body.querySelector(`#${prefix}-zoom-range`);
    const zoomPct = body.querySelector(`#${prefix}-zoom-pct`);

    function stopStream() {
      if (activeStream) {
        activeStream.getTracks().forEach((tr) => tr.stop());
        activeStream = null;
      }
      if (camStage) camStage.style.display = 'none';
    }

    function getCropGeometry() {
      if (!cropSourceImg) return null;
      const natW = cropSourceImg.naturalWidth || cropSourceImg.width || STAGE_SIZE;
      const natH = cropSourceImg.naturalHeight || cropSourceImg.height || STAGE_SIZE;
      const baseScale = Math.max(STAGE_SIZE / natW, STAGE_SIZE / natH);
      const dispW = natW * baseScale * zoom;
      const dispH = natH * baseScale * zoom;
      const maxPanX = Math.abs(dispW - STAGE_SIZE) / 2;
      const maxPanY = Math.abs(dispH - STAGE_SIZE) / 2;
      panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
      panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
      const imgLeft = (STAGE_SIZE - dispW) / 2 + panX;
      const imgTop = (STAGE_SIZE - dispH) / 2 + panY;
      return { dispW, dispH, imgLeft, imgTop };
    }

    function renderCroppedDataUrl() {
      const geo = getCropGeometry();
      if (!geo || !cropSourceImg) return photoValue;
      const ratio = OUTPUT_SIZE / STAGE_SIZE;
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      ctx.drawImage(
        cropSourceImg,
        geo.imgLeft * ratio,
        geo.imgTop * ratio,
        geo.dispW * ratio,
        geo.dispH * ratio
      );
      return canvas.toDataURL('image/jpeg', 0.85);
    }

    function applyCropTransform(commit = false) {
      if (!cropStage || !cropImg || !cropSourceImg) return;
      const geo = getCropGeometry();
      cropImg.style.width = `${geo.dispW}px`;
      cropImg.style.height = `${geo.dispH}px`;
      cropImg.style.transform = `translate(${geo.imgLeft}px, ${geo.imgTop}px)`;
      if (zoomRange) zoomRange.value = String(zoom.toFixed(2));
      if (zoomPct) zoomPct.textContent = `${Math.round(zoom * 100)}%`;
      if (commit) {
        photoValue = renderCroppedDataUrl();
      }
    }

    function openCropperWithImage(imgEl) {
      if (!enableCrop || !cropStage || !cropImg) {
        setPhoto(compressImageElement(imgEl, imgEl.naturalWidth, imgEl.naturalHeight));
        return;
      }
      cropSourceImg = imgEl;
      zoom = 1;
      panX = 0;
      panY = 0;
      cropImg.src = imgEl.src;
      previewWrap.style.display = 'none';
      cropStage.style.display = 'grid';
      applyCropTransform(true);
    }

    function setZoom(nextZoom) {
      zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom) || 1));
      applyCropTransform(true);
    }

    function setPhoto(dataUrl) {
      photoValue = dataUrl || '';
      cropSourceImg = null;
      if (cropStage) cropStage.style.display = 'none';
      if (cropImg) cropImg.removeAttribute('src');
      if (photoValue) {
        previewImg.src = photoValue;
        previewWrap.style.display = 'flex';
      } else {
        previewImg.removeAttribute('src');
        previewWrap.style.display = 'none';
      }
    }

    async function handleFileInput(inputEl) {
      const file = inputEl && inputEl.files && inputEl.files[0];
      if (!file) return;
      try {
        if (enableCrop) {
          const imgEl = await loadImageFile(file);
          openCropperWithImage(imgEl);
        } else {
          const compressed = await compressImageFile(file);
          setPhoto(compressed);
        }
        stopStream();
      } catch (err) {
        showToast(err.message, true);
      } finally {
        inputEl.value = '';
      }
    }

    if (enableCrop && cropViewport) {
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let startPanX = 0;
      let startPanY = 0;

      cropViewport.addEventListener('pointerdown', (e) => {
        if (!cropSourceImg) return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        startPanX = panX;
        startPanY = panY;
        cropViewport.classList.add('dragging');
        try {
          cropViewport.setPointerCapture(e.pointerId);
        } catch {
          // ignore if unavailable
        }
      });

      cropViewport.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        panX = startPanX + (e.clientX - startX);
        panY = startPanY + (e.clientY - startY);
        applyCropTransform(false);
      });

      const endDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        cropViewport.classList.remove('dragging');
        try {
          cropViewport.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        applyCropTransform(true);
      };
      cropViewport.addEventListener('pointerup', endDrag);
      cropViewport.addEventListener('pointercancel', endDrag);
      cropViewport.addEventListener(
        'wheel',
        (e) => {
          if (!cropSourceImg) return;
          e.preventDefault();
          setZoom(zoom - e.deltaY * 0.0015);
        },
        { passive: false }
      );

      zoomRange?.addEventListener('input', () => {
        zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(zoomRange.value) || 1));
        applyCropTransform(false);
      });
      zoomRange?.addEventListener('change', () => applyCropTransform(true));
      body.querySelector(`#${prefix}-zoom-out`)?.addEventListener('click', () => setZoom(zoom - 0.15));
      body.querySelector(`#${prefix}-zoom-in`)?.addEventListener('click', () => setZoom(zoom + 0.15));
      body.querySelector(`#${prefix}-zoom-reset`)?.addEventListener('click', () => {
        zoom = 1;
        panX = 0;
        panY = 0;
        applyCropTransform(true);
      });
      body.querySelector(`#${prefix}-crop-remove-btn`)?.addEventListener('click', () => setPhoto(''));
      body.querySelector(`#${prefix}-edit-crop-btn`)?.addEventListener('click', () => {
        if (!photoValue) return;
        const img = new Image();
        img.onload = () => openCropperWithImage(img);
        img.src = photoValue;
      });
    }

    camInput?.addEventListener('change', (e) => handleFileInput(e.target));
    body.querySelector(`#${prefix}-file-input`)?.addEventListener('change', (e) => handleFileInput(e.target));
    body.querySelector(`#${prefix}-remove-btn`)?.addEventListener('click', () => setPhoto(''));

    const takeBtn = body.querySelector(`#${prefix}-take-photo-btn`);
    if (takeBtn) {
      takeBtn.addEventListener('click', async () => {
        const isMobile =
          /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
          (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
        const supportsLiveCam = Boolean(
          navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'
        );

        // On PC/Desktop: open webcam live; on Mobile: open native phone camera
        if (!isMobile && supportsLiveCam) {
          try {
            stopStream();
            activeStream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: facingMode } },
              audio: false,
            });
            videoEl.srcObject = activeStream;
            camStage.style.display = 'grid';
          } catch {
            showToast(t('err_camera_unavailable'), true);
          }
        } else if (camInput) {
          camInput.click();
        }
      });
    }

    body.querySelector(`#${prefix}-close-cam-btn`)?.addEventListener('click', stopStream);
    body.querySelector(`#${prefix}-snap-btn`)?.addEventListener('click', () => {
      if (!videoEl || !videoEl.videoWidth) return;
      if (enableCrop) {
        const dataUrl = compressImageElement(videoEl, videoEl.videoWidth, videoEl.videoHeight, 900, 0.9);
        const img = new Image();
        img.onload = () => openCropperWithImage(img);
        img.src = dataUrl;
      } else {
        const compressed = compressImageElement(videoEl, videoEl.videoWidth, videoEl.videoHeight);
        setPhoto(compressed);
      }
      stopStream();
    });

    return {
      getPhoto: () => (enableCrop && cropSourceImg ? renderCroppedDataUrl() : photoValue),
      setPhoto,
      stopStream,
    };
  }

  const CHILD_REACTIONS = [
    { val: '😍 5★', emoji: '😍', stars: 5, key: 'mood_star_5' },
    { val: '😊 4★', emoji: '😊', stars: 4, key: 'mood_star_4' },
    { val: '😐 3★', emoji: '😐', stars: 3, key: 'mood_star_3' },
    { val: '😢 2★', emoji: '😢', stars: 2, key: 'mood_star_2' },
    { val: '😞 1★', emoji: '😞', stars: 1, key: 'mood_star_1' },
  ];
  const DEFAULT_CHILD_REACTION = CHILD_REACTIONS[0].val;

  function renderChildReactionPicker({ dataAttr = 'data-mood', selected = DEFAULT_CHILD_REACTION } = {}) {
    const t = window.RabbitI18n.t;
    return `
      <div class="reaction-rating-list" role="radiogroup">
        ${CHILD_REACTIONS.map((item) => {
          const isSel = item.val === selected;
          const filled = '★'.repeat(item.stars);
          const empty = '★'.repeat(5 - item.stars);
          return `
            <button
              type="button"
              class="reaction-rating-card ${isSel ? 'selected' : ''}"
              ${dataAttr}="${escapeHtml(item.val)}"
              aria-pressed="${isSel ? 'true' : 'false'}"
            >
              <span class="reaction-rating-left">
                <span class="reaction-rating-emoji" aria-hidden="true">${item.emoji}</span>
                <span class="reaction-rating-text">
                  <strong>${escapeHtml(t(item.key))}</strong>
                  <small>${escapeHtml(t('lbl_star_rating', { stars: item.stars }))}</small>
                </span>
              </span>
              <span class="reaction-rating-stars" aria-hidden="true">
                ${filled}${empty ? `<span class="stars-dim">${empty}</span>` : ''}
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  function bindChildReactionPicker(container, dataAttr = 'data-mood', initialSelected = DEFAULT_CHILD_REACTION) {
    let selectedMood = initialSelected;
    const buttons = Array.from(container.querySelectorAll(`[${dataAttr}]`));
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMood = btn.getAttribute(dataAttr) || DEFAULT_CHILD_REACTION;
        buttons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('selected', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      });
    });
    return {
      getMood: () => selectedMood,
    };
  }

  function renderSourceBadge(bookSource) {
    if (bookSource !== 'school_library') return '';
    return `<span class="badge badge-library">${svgIcon('school', 13)} ${escapeHtml(window.RabbitI18n.t('badge_school_library'))}</span>`;
  }

  const commentShownCounts = new Map();

  function renderCommentsThreadInner(post, currentUser, targetType) {
    const { t } = window.RabbitI18n;
    const targetId = Number(post.id);
    const key = `${targetType}:${targetId}`;
    const comments = Array.isArray(post.comments) ? post.comments : [];
    if (!comments.length) return '';

    const isCollapsible = comments.length >= 3;
    const defaultShown = isCollapsible ? 3 : comments.length;
    const shown = isCollapsible
      ? Math.min(comments.length, Math.max(3, commentShownCounts.get(key) || defaultShown))
      : comments.length;
    if (isCollapsible && !commentShownCounts.has(key)) {
      commentShownCounts.set(key, shown);
    }

    const visibleComments = comments.slice(0, shown);
    const remaining = Math.max(0, comments.length - shown);
    const nextStep = Math.min(5, remaining);

    const headerHtml = isCollapsible
      ? remaining > 0
        ? `
          <button type="button" class="comments-summary-link" data-expand-comments="${escapeHtml(key)}">
            ${svgIcon('message', 14)}
            <span>${escapeHtml(t('comments_in_activity', { count: comments.length }))} · ${escapeHtml(t('comments_load_more', { step: nextStep, remaining }))}</span>
          </button>
        `
        : `<div class="comments-summary-static">${escapeHtml(t('comments_showing_count', { shown: comments.length, total: comments.length }))}</div>`
      : '';

    const itemsHtml = visibleComments
      .map((c) => {
        const cls = c.author_class ? ` · ${t('role_class_prefix', { cls: c.author_class })}` : '';
        const canDel =
          Boolean(currentUser) &&
          (Number(c.user_id) === Number(currentUser.id) || currentUser.role === 'librarian');
        return `
          <div class="comment-item">
            <div class="comment-item-head">
              <div class="comment-item-author">
                <span>${escapeHtml(c.author_name || 'Member')}</span>
                <span class="comment-item-meta">${escapeHtml(cls)}</span>
              </div>
              ${
                canDel
                  ? `<button type="button" class="btn btn-ghost btn-sm" data-delete-social-comment="${escapeHtml(key)}:${Number(c.id) || 0}" style="color:var(--danger);padding:1px 7px;font-size:0.74rem;">${escapeHtml(t('btn_delete_comment'))}</button>`
                  : ''
              }
            </div>
            <div class="comment-item-text">${escapeHtml(c.comment_text)}</div>
          </div>
        `;
      })
      .join('');

    return `${headerHtml}${itemsHtml}`;
  }

  function renderActivitySocialSection(post, currentUser, options = {}) {
    const { t } = window.RabbitI18n;
    const targetType =
      post.social_target_type || (post.feed_type === 'teacher_session' ? 'teacher_session' : 'reading_log');
    const targetId = Number(post.id);
    const key = `${targetType}:${targetId}`;
    const likesCount = Number(post.likes_count) || 0;
    const likedByMe = Boolean(post.liked_by_me);
    const comments = Array.isArray(post.comments) ? post.comments : [];
    const myComment =
      post.my_comment ||
      (currentUser ? comments.find((c) => Number(c.user_id) === Number(currentUser.id)) : null);
    const ownerId = targetType === 'teacher_session' ? Number(post.teacher_id) : Number(post.user_id);
    const isOwn = Boolean(currentUser && ownerId === Number(currentUser.id));
    const allowCommentBtn = options.allowComment !== false && !isOwn;

    return `
      <div class="social-bar-wrap">
        <div class="social-actions-row">
          <div class="social-left-btns">
            <button
              type="button"
              class="like-btn ${likedByMe ? 'liked' : ''}"
              data-social-like="${escapeHtml(key)}"
              aria-pressed="${likedByMe ? 'true' : 'false'}"
            >
              ${svgHeartIcon(likedByMe, 15)}
              <span>${escapeHtml(likedByMe ? t('btn_liked') : t('btn_like'))}</span>
              ${likesCount > 0 ? `<span data-like-count="1">(${likesCount})</span>` : '<span data-like-count="1" style="display:none">(0)</span>'}
            </button>
            ${
              allowCommentBtn
                ? `
                  <button type="button" class="btn ${myComment ? 'btn-secondary' : 'btn-accent'} btn-sm" data-social-comment="${escapeHtml(key)}">
                    ${svgIcon('message', 13)}
                    <span>${escapeHtml(myComment ? t('btn_edit_my_comment') : t('btn_add_peer_comment'))}</span>
                  </button>
                `
                : ''
            }
          </div>
          ${
            comments.length > 0 && comments.length < 3
              ? `<span style="font-size:0.76rem;color:var(--text-muted);font-weight:600;">${comments.length} ${escapeHtml(t('peer_comment_label').toLowerCase())}</span>`
              : ''
          }
        </div>
        <div class="comments-thread" data-comments-box="${escapeHtml(key)}">
          ${renderCommentsThreadInner(post, currentUser, targetType)}
        </div>
      </div>
    `;
  }

  function openActivityCommentModal(post, targetType, onSaved) {
    const { t } = window.RabbitI18n;
    const myText = post.my_comment ? post.my_comment.comment_text : '';
    openModal({
      title: t('modal_peer_comment_title', { name: post.student_name || '' }),
      bodyHtml: `
        <form id="peer-comment-form" class="form-grid">
          <div id="peer-err" class="form-error" style="display:none"></div>
          <div style="background:var(--surface-muted);padding:12px;border-radius:10px;font-size:0.88rem;">
            <strong>${escapeHtml(post.book_title || 'Aktivitas Literasi')}</strong>
            <p style="margin-top:4px;white-space:pre-wrap;">${escapeHtml(post.reflection || t('no_written_reflection'))}</p>
          </div>
          <div class="field">
            <label for="peer-input">${escapeHtml(t('lbl_your_peer_comment'))}</label>
            <textarea id="peer-input" class="textarea" maxlength="400" required placeholder="${escapeHtml(t('ph_peer_comment'))}">${escapeHtml(myText)}</textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="submit" class="btn btn-accent">${escapeHtml(t('btn_post_comment'))}</button>
          </div>
        </form>
      `,
      onMount: (body, close) => {
        const form = body.querySelector('#peer-comment-form');
        const errBox = body.querySelector('#peer-err');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.style.display = 'none';
          try {
            await apiFetch(`/api/club/activities/${encodeURIComponent(targetType)}/${Number(post.id)}/comment`, {
              method: 'POST',
              body: { comment: body.querySelector('#peer-input').value },
            });
            showToast(t('toast_comment_saved'));
            close();
            await onSaved();
          } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        });
      },
    });
  }

  function bindActivitySocialEvents(container, { currentUser, posts = [], onRefresh }) {
    if (!container) return;
    const { t } = window.RabbitI18n;
    const postMap = new Map();
    for (const p of posts) {
      const targetType =
        p.social_target_type || (p.feed_type === 'teacher_session' ? 'teacher_session' : 'reading_log');
      postMap.set(`${targetType}:${Number(p.id)}`, p);
    }

    const bindDeleteHandlers = (scope) => {
      scope.querySelectorAll('[data-delete-social-comment]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const parts = String(btn.dataset.deleteSocialComment || '').split(':');
          const [targetType, targetId, commentId] = parts;
          if (!targetType || !targetId) return;
          try {
            const qs = commentId && Number(commentId) > 0 ? `?commentId=${Number(commentId)}` : '';
            await apiFetch(`/api/club/activities/${encodeURIComponent(targetType)}/${Number(targetId)}/comment${qs}`, {
              method: 'DELETE',
            });
            showToast(t('toast_comment_removed'));
            if (onRefresh) await onRefresh();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    };

    bindDeleteHandlers(container);

    container.querySelectorAll('[data-social-like]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.socialLike;
        const [targetType, targetIdStr] = String(key || '').split(':');
        const targetId = Number(targetIdStr);
        if (!targetType || !targetId) return;
        if (btn.dataset.likeBusy === '1') return;
        btn.dataset.likeBusy = '1';

        const p = postMap.get(key);
        const prevLiked = p ? Boolean(p.liked_by_me) : btn.classList.contains('liked');
        const prevCount = p ? Number(p.likes_count) || 0 : 0;
        const paintLike = (liked, count, animate) => {
          btn.classList.toggle('liked', liked);
          btn.setAttribute('aria-pressed', liked ? 'true' : 'false');
          btn.classList.remove('pop');
          if (animate) {
            void btn.offsetWidth;
            btn.classList.add('pop');
          }
          btn.innerHTML = `
            ${svgHeartIcon(liked, 15)}
            <span>${escapeHtml(liked ? t('btn_liked') : t('btn_like'))}</span>
            ${count > 0 ? `<span data-like-count="1">(${count})</span>` : '<span data-like-count="1" style="display:none">(0)</span>'}
          `;
        };

        // Optimistic UI: update instantly, reconcile with the server response afterwards
        const optimisticLiked = !prevLiked;
        const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));
        if (p) {
          p.liked_by_me = optimisticLiked;
          p.likes_count = optimisticCount;
        }
        paintLike(optimisticLiked, optimisticCount, optimisticLiked);

        try {
          const res = await apiFetch(`/api/club/activities/${encodeURIComponent(targetType)}/${targetId}/like`, {
            method: 'POST',
            quiet: true,
          });
          const serverLiked = Boolean(res.liked);
          const serverCount = Number(res.likes_count) || 0;
          if (p) {
            p.liked_by_me = serverLiked;
            p.likes_count = serverCount;
          }
          if (serverLiked !== optimisticLiked || serverCount !== optimisticCount) {
            paintLike(serverLiked, serverCount, false);
          }
        } catch (err) {
          if (p) {
            p.liked_by_me = prevLiked;
            p.likes_count = prevCount;
          }
          paintLike(prevLiked, prevCount, false);
          showToast(err.message, true);
        } finally {
          btn.dataset.likeBusy = '0';
        }
      });
    });

    container.querySelectorAll('[data-social-comment]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.socialComment;
        const [targetType] = String(key || '').split(':');
        const p = postMap.get(key);
        if (p && onRefresh) {
          openActivityCommentModal(p, targetType, onRefresh);
        }
      });
    });

    const wireExpandButtons = (scope) => {
      scope.querySelectorAll('[data-expand-comments]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.expandComments;
          const [targetType] = String(key || '').split(':');
          const p = postMap.get(key);
          if (!p) return;
          const cur = commentShownCounts.get(key) || 3;
          commentShownCounts.set(key, cur + 5);
          const box = container.querySelector(`[data-comments-box="${key}"]`);
          if (box) {
            box.innerHTML = renderCommentsThreadInner(p, currentUser, targetType);
            bindDeleteHandlers(box);
            wireExpandButtons(box);
          }
        });
      });
    };
    wireExpandButtons(container);
  }

  function renderPeerCommentBox(post, currentUser, canRemove) {
    if (!post.peer_comment) return '';
    const authorName = post.peer_comment_author || 'Club Member';
    const cls = post.peer_comment_class ? ` · ${window.RabbitI18n.t('role_class_prefix', { cls: post.peer_comment_class })}` : '';
    return `
      <div class="peer-reply">
        <div class="peer-reply-head">
          <div class="peer-reply-label">
            ${svgIcon('message', 14)}
            <span>${escapeHtml(window.RabbitI18n.t('peer_comment_label'))} · ${escapeHtml(authorName)}${escapeHtml(cls)}</span>
          </div>
          ${
            canRemove
              ? `<button type="button" class="btn btn-ghost btn-sm" data-delete-peer-comment="${post.id}" style="color:var(--danger);padding:2px 8px;">${escapeHtml(window.RabbitI18n.t('btn_delete_comment'))}</button>`
              : ''
          }
        </div>
        <div>${escapeHtml(post.peer_comment)}</div>
      </div>
    `;
  }

  function openPeerCommentModal(post, onSaved) {
    const { t } = window.RabbitI18n;
    openModal({
      title: t('modal_peer_comment_title', { name: post.student_name || '' }),
      bodyHtml: `
        <form id="peer-comment-form" class="form-grid">
          <div id="peer-err" class="form-error" style="display:none"></div>
          <div style="background:var(--surface-muted);padding:12px;border-radius:10px;font-size:0.88rem;">
            <strong>${escapeHtml(post.book_title)}</strong>
            <p style="margin-top:4px;white-space:pre-wrap;">${escapeHtml(post.reflection || t('no_written_reflection'))}</p>
          </div>
          <div class="field">
            <label for="peer-input">${escapeHtml(t('lbl_your_peer_comment'))}</label>
            <textarea id="peer-input" class="textarea" maxlength="400" required placeholder="${escapeHtml(t('ph_peer_comment'))}">${escapeHtml(post.peer_comment || '')}</textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="submit" class="btn btn-accent">${escapeHtml(t('btn_post_comment'))}</button>
          </div>
        </form>
      `,
      onMount: (body, close) => {
        const form = body.querySelector('#peer-comment-form');
        const errBox = body.querySelector('#peer-err');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.style.display = 'none';
          try {
            await apiFetch(`/api/club/posts/${post.id}/comment`, {
              method: 'POST',
              body: { comment: body.querySelector('#peer-input').value },
            });
            showToast(t('toast_comment_saved'));
            close();
            await onSaved();
          } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        });
      },
    });
  }

  let activeLoadCount = 0;
  let loaderShownAt = 0;
  let loaderHideTimer = null;
  const lazyCounts = new Map();

  function setLoaderText(text) {
    const labelEl = document.getElementById('global-loader-text');
    if (labelEl) {
      const fallback =
        window.RabbitI18n && window.RabbitI18n.t ? window.RabbitI18n.t('loader_default') : 'Loading...';
      labelEl.textContent = text || fallback;
    }
  }

  function startLoading(text) {
    activeLoadCount += 1;
    if (loaderHideTimer) {
      clearTimeout(loaderHideTimer);
      loaderHideTimer = null;
    }
    const el = document.getElementById('global-loader');
    if (!el) return;
    setLoaderText(text);
    if (!el.classList.contains('visible')) {
      loaderShownAt = Date.now();
      el.classList.add('visible');
      el.setAttribute('aria-hidden', 'false');
    }
  }

  function stopLoading() {
    activeLoadCount = Math.max(0, activeLoadCount - 1);
    if (activeLoadCount > 0) return;
    const el = document.getElementById('global-loader');
    if (!el) return;
    const elapsed = Date.now() - loaderShownAt;
    const minVisibleMs = 280;
    const delay = Math.max(0, minVisibleMs - elapsed);
    loaderHideTimer = setTimeout(() => {
      if (activeLoadCount === 0) {
        el.classList.remove('visible');
        el.setAttribute('aria-hidden', 'true');
      }
      loaderHideTimer = null;
    }, delay);
  }

  function flashLoader(text, durationMs = 1500) {
    startLoading(text);
    setTimeout(() => stopLoading(), durationMs);
  }

  function resetLazyCount(stateKey) {
    if (stateKey) lazyCounts.delete(stateKey);
  }

  function initLazyReflections(container, options = {}) {
    if (!container) return;
    if (typeof container.__lazyCleanup === 'function') {
      container.__lazyCleanup();
      container.__lazyCleanup = null;
    }

    const {
      listSelector = '.feed-grid, .journal-list',
      itemSelector = '.journal-card',
      initialCount = 3,
      stepCount = 3,
      stateKey = '',
      scrollRoot = null,
    } = options;

    const list = container.querySelector(listSelector);
    if (!list) return;
    const items = Array.from(list.querySelectorAll(itemSelector));
    if (items.length <= initialCount) return;

    const existingSentinel = list.parentNode && list.parentNode.querySelector('.lazy-reflection-sentinel');
    if (existingSentinel) existingSentinel.remove();

    let shown = stateKey && lazyCounts.has(stateKey) ? lazyCounts.get(stateKey) : initialCount;
    shown = Math.max(initialCount, Math.min(items.length, shown));
    if (stateKey) lazyCounts.set(stateKey, shown);

    items.forEach((item, idx) => {
      if (idx >= shown) {
        item.classList.add('lazy-reflection-hidden');
      } else {
        item.classList.remove('lazy-reflection-hidden');
      }
    });

    const sentinel = document.createElement('div');
    sentinel.className = 'lazy-reflection-sentinel';
    list.insertAdjacentElement('afterend', sentinel);

    const { t } = window.RabbitI18n;
    const scrollTarget = scrollRoot || window;
    let lastRevealAt = 0;
    let lastScrollTop = scrollRoot ? scrollRoot.scrollTop : window.scrollY;
    let touchStartY = null;

    function updateSentinelUI() {
      if (shown >= items.length) {
        sentinel.innerHTML = `<span class="lazy-sentinel-done">✓ ${escapeHtml(
          t('lazy_all_loaded', { total: items.length })
        )}</span>`;
        sentinel.classList.add('done');
        return;
      }
      sentinel.classList.remove('done');
      const nextChunk = Math.min(stepCount, items.length - shown);
      sentinel.innerHTML = `
        <div class="lazy-sentinel-meta">${escapeHtml(
          t('lazy_showing_status', { shown, total: items.length })
        )}</div>
        <button type="button" class="btn btn-secondary btn-sm lazy-next-btn">
          <span>↓</span>
          <span>${escapeHtml(t('lazy_btn_next', { step: nextChunk }))}</span>
        </button>
      `;
      const btn = sentinel.querySelector('.lazy-next-btn');
      if (btn) {
        btn.addEventListener('click', () => revealNext(true));
      }
    }

    function isSentinelNearBottom() {
      const rect = sentinel.getBoundingClientRect();
      if (scrollRoot) {
        const rootRect = scrollRoot.getBoundingClientRect();
        return rect.top <= rootRect.bottom + 80;
      }
      const viewH = window.innerHeight || document.documentElement.clientHeight;
      return rect.top <= viewH + 80;
    }

    function revealNext(immediate = false) {
      if (shown >= items.length) return;
      const now = Date.now();
      if (!immediate && now - lastRevealAt < 260) return;
      lastRevealAt = now;

      const nextEnd = Math.min(items.length, shown + stepCount);
      for (let i = shown; i < nextEnd; i++) {
        items[i].classList.remove('lazy-reflection-hidden');
        items[i].classList.add('lazy-reflection-reveal');
      }
      shown = nextEnd;
      if (stateKey) lazyCounts.set(stateKey, shown);
      updateSentinelUI();
    }

    const onScroll = () => {
      const curTop = scrollRoot ? scrollRoot.scrollTop : window.scrollY;
      const movedDown = curTop > lastScrollTop + 4;
      lastScrollTop = curTop;
      if (movedDown && isSentinelNearBottom()) {
        revealNext(false);
      }
    };

    const onWheel = (e) => {
      if (e.deltaY > 8 && isSentinelNearBottom()) {
        revealNext(false);
      }
    };

    const onTouchStart = (e) => {
      if (e.touches && e.touches.length) {
        touchStartY = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e) => {
      if (touchStartY === null || !e.touches || !e.touches.length) return;
      const deltaY = touchStartY - e.touches[0].clientY;
      if (deltaY > 22 && isSentinelNearBottom()) {
        touchStartY = e.touches[0].clientY;
        revealNext(false);
      }
    };

    scrollTarget.addEventListener('scroll', onScroll, { passive: true });
    scrollTarget.addEventListener('wheel', onWheel, { passive: true });
    scrollTarget.addEventListener('touchstart', onTouchStart, { passive: true });
    scrollTarget.addEventListener('touchmove', onTouchMove, { passive: true });

    updateSentinelUI();

    container.__lazyCleanup = () => {
      scrollTarget.removeEventListener('scroll', onScroll);
      scrollTarget.removeEventListener('wheel', onWheel);
      scrollTarget.removeEventListener('touchstart', onTouchStart);
      scrollTarget.removeEventListener('touchmove', onTouchMove);
    };
  }

  async function apiFetch(url, options = {}) {
    const config = {
      method: options.method || 'GET',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
      credentials: 'same-origin',
      signal: options.signal,
      body: options.body ? JSON.stringify(options.body) : undefined,
    };

    if (!options.quiet) startLoading(options.loadingText);
    try {
      const res = await fetch(url, config);
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await res.json() : null;

      if (!res.ok) {
        const msg = (data && data.error) || `Request failed (${res.status})`;
        const err = new Error(msg);
        err.status = res.status;
        throw err;
      }
      if (config.method !== 'GET' && !url.includes('/notifications/read') && !url.includes('/auth/logout')) {
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('rabbit-activity-pulse'));
        }, 120);
      }
      return data;
    } finally {
      if (!options.quiet) stopLoading();
    }
  }

  function showToast(message, isError = false) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast${isError ? ' error' : ''}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3400);
  }

  function openModal({ title, bodyHtml, wide = false, closable = true, onMount, onClose }) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" ${closable ? 'data-close-backdrop="true"' : ''}>
        <div class="modal-panel${wide ? ' wide' : ''}" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h3>${escapeHtml(title)}</h3>
            ${closable ? '<button type="button" class="btn btn-ghost btn-sm" data-close-modal="true" aria-label="Close">✕</button>' : ''}
          </div>
          <div class="modal-body">${bodyHtml}</div>
        </div>
      </div>
    `;

    const close = () => {
      const bodyEl = root.querySelector('.modal-body');
      if (bodyEl && typeof bodyEl.__lazyCleanup === 'function') {
        bodyEl.__lazyCleanup();
        bodyEl.__lazyCleanup = null;
      }
      if (onClose) {
        try {
          onClose();
        } catch {
          // ignore
        }
      }
      root.innerHTML = '';
    };

    if (closable) {
      root.querySelector('[data-close-modal]')?.addEventListener('click', close);
      root.querySelector('[data-close-backdrop]')?.addEventListener('click', (e) => {
        if (e.target.dataset.closeBackdrop === 'true') close();
      });
    }

    if (onMount) {
      onMount(root.querySelector('.modal-body'), close);
    }
    return close;
  }

  function openSubModal({ title, bodyHtml, onMount, onClose }) {
    const root = document.getElementById('submodal-root') || document.body;
    const host = document.createElement('div');
    host.className = 'submodal-backdrop';
    host.setAttribute('data-close-subbackdrop', 'true');
    host.innerHTML = `
      <div class="submodal-panel" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${escapeHtml(title)}</h3>
          <button type="button" class="btn btn-ghost btn-sm" data-close-submodal="true" aria-label="Close">✕</button>
        </div>
        <div class="submodal-body">${bodyHtml}</div>
      </div>
    `;
    root.appendChild(host);

    const close = () => {
      if (onClose) {
        try {
          onClose();
        } catch {
          // ignore
        }
      }
      host.remove();
    };

    host.querySelector('[data-close-submodal]')?.addEventListener('click', close);
    host.addEventListener('click', (e) => {
      if (e.target && e.target.dataset && e.target.dataset.closeSubbackdrop === 'true') {
        close();
      }
    });

    if (onMount) {
      onMount(host.querySelector('.submodal-body'), close);
    }
    return close;
  }

  function openChangePasswordModal() {
    const { t } = window.RabbitI18n;
    openModal({
      title: t('modal_change_pw'),
      bodyHtml: `
        <form id="change-pw-form" class="form-grid">
          <div id="pw-error" class="form-error" style="display:none"></div>
          <div class="field">
            <label for="cur-pw">${escapeHtml(t('lbl_current_pw'))}</label>
            <input id="cur-pw" class="input" type="password" required />
          </div>
          <div class="field">
            <label for="new-pw">${escapeHtml(t('lbl_new_pw'))}</label>
            <input id="new-pw" class="input" type="password" minlength="6" required placeholder="${escapeHtml(t('ph_min6'))}" />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px;">
            <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_password'))}</button>
          </div>
        </form>
      `,
      onMount: (body, close) => {
        const form = body.querySelector('#change-pw-form');
        const errBox = body.querySelector('#pw-error');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.style.display = 'none';
          try {
            await apiFetch('/api/auth/password', {
              method: 'POST',
              body: {
                current_password: body.querySelector('#cur-pw').value,
                new_password: body.querySelector('#new-pw').value,
              },
            });
            showToast(t('toast_pw_updated'));
            close();
          } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        });
      },
    });
  }

  const AVATAR_SWATCHES = ['#1F4D3A', '#D96B27', '#2E6F95', '#7B4B94', '#B84A39', '#3A7D44', '#8C5E3C'];
  let lastTopbarUser = null;

  const READING_QUOTES = [
    {
      author: 'Mohammad Hatta',
      role_id: 'Proklamator RI',
      role_en: 'Indonesian Statesman',
      id: 'Aku rela di penjara asalkan bersama buku, karena dengan buku aku bebas.',
      en: 'I would gladly be imprisoned as long as I am with books, because with books I am free.',
    },
    {
      author: 'Malala Yousafzai',
      role_id: 'Tokoh Pendidikan Dunia',
      role_en: 'Education Advocate',
      id: 'Satu anak, satu guru, satu buku, dan satu pena dapat mengubah dunia.',
      en: 'One child, one teacher, one book, and one pen can change the world.',
    },
    {
      author: 'Carl Sagan',
      role_id: 'Ilmuwan & Astronom',
      role_en: 'Scientist & Astronomer',
      id: 'Membaca adalah perjalanan menembus waktu bersama pemikiran terbaik manusia.',
      en: 'To read is to voyage through time, hearing the minds of people across centuries.',
    },
    {
      author: 'Walt Disney',
      role_id: 'Seniman & Animator',
      role_en: 'Artist & Filmmaker',
      id: 'Ada lebih banyak harta karun di dalam buku daripada semua harta bajak laut.',
      en: 'There is more treasure in books than in all the pirate loot on Treasure Island.',
    },
    {
      author: 'Dr. Seuss',
      role_id: 'Penulis & Ilustrator',
      role_en: 'Author & Illustrator',
      id: 'Semakin banyak kamu membaca, semakin banyak hal yang kamu ketahui.',
      en: 'The more that you read, the more things you will know.',
    },
    {
      author: 'Jorge Luis Borges',
      role_id: 'Sastrawan',
      role_en: 'Author & Poet',
      id: 'Saya selalu membayangkan surga sebagai semacam perpustakaan.',
      en: 'I have always imagined that Paradise will be a kind of library.',
    },
    {
      author: 'Nelson Mandela',
      role_id: 'Tokoh Sejarah',
      role_en: 'Historical Leader',
      id: 'Pendidikan adalah senjata paling ampuh yang dapat kamu gunakan untuk mengubah dunia.',
      en: 'Education is the most powerful weapon which you can use to change the world.',
    },
    {
      author: 'J.K. Rowling',
      role_id: 'Penulis',
      role_en: 'Author',
      id: 'Jika kamu tidak suka membaca, artinya kamu hanya belum menemukan buku yang tepat.',
      en: 'If you do not like to read, you just have not found the right book yet.',
    },
    {
      author: 'Najwa Shihab',
      role_id: 'Duta Baca Indonesia',
      role_en: 'Reading Ambassador',
      id: 'Cuma perlu satu buku untuk jatuh cinta pada membaca. Cari buku itu, mari jatuh cinta.',
      en: 'You only need one book to fall in love with reading. Find that book and fall in love.',
    },
    {
      author: 'Roald Dahl',
      role_id: 'Penulis Cerita Anak',
      role_en: 'Children’s Author',
      id: 'Jika kamu ingin melangkah jauh dan bermimpi besar, perbanyaklah membaca buku.',
      en: 'If you are going to get anywhere in life you have to read a lot of books.',
    },
    {
      author: 'Ki Hajar Dewantara',
      role_id: 'Bapak Pendidikan RI',
      role_en: 'Indonesian Educator',
      id: 'Setiap orang menjadi guru, setiap rumah menjadi sekolah.',
      en: 'Every person is a teacher, and every home is a school.',
    },
    {
      author: 'Albert Einstein',
      role_id: 'Ilmuwan Fisika',
      role_en: 'Theoretical Physicist',
      id: 'Satu-satunya hal yang benar-benar wajib kamu ketahui adalah di mana letak perpustakaan.',
      en: 'The only thing that you absolutely have to know, is the location of the library.',
    },
    {
      author: 'Barack Obama',
      role_id: 'Tokoh Sejarah',
      role_en: 'Historical Leader',
      id: 'Membaca itu sangat penting. Jika kamu gemar membaca, seluruh dunia akan terbuka di hadapanmu.',
      en: 'Reading is important. If you know how to read, then the whole world opens up to you.',
    },
  ];
  let activeQuoteIdx = new Date().getDate() % READING_QUOTES.length;

  function getActiveReadingQuote() {
    const lang = window.RabbitI18n.getLang() === 'id' ? 'id' : 'en';
    const q = READING_QUOTES[activeQuoteIdx % READING_QUOTES.length];
    return {
      text: q[lang],
      author: q.author,
      role: lang === 'id' ? q.role_id : q.role_en,
    };
  }

  function openEditProfileModal(user) {
    if (!user) return;
    const { t } = window.RabbitI18n;
    let selectedColor = user.avatar_color || AVATAR_SWATCHES[0];
    let photoCtrl = null;

    openModal({
      title: t('modal_edit_profile'),
      onClose: () => {
        if (photoCtrl) photoCtrl.stopStream();
      },
      bodyHtml: `
        <form id="edit-profile-form" class="form-grid">
          <div id="prof-err" class="form-error" style="display:none"></div>
          ${renderPhotoCaptureMarkup({
            prefix: 'prof',
            label: t('lbl_profile_photo'),
            hint: t('hint_profile_photo'),
            initialImage: user.avatar_image || '',
            captureMode: 'user',
            round: true,
          })}
          <div class="field">
            <label for="prof-name">${escapeHtml(t('lbl_full_name'))}</label>
            <input id="prof-name" class="input" type="text" required minlength="2" maxlength="80" value="${escapeHtml(user.full_name || '')}" />
          </div>
          ${
            user.role === 'student'
              ? `
            <div class="form-row-2">
              <div class="field">
                <label for="prof-class">${escapeHtml(t('lbl_grade_class'))}</label>
                <input id="prof-class" class="input" type="text" disabled value="${escapeHtml(user.grade_class || '')}" />
                <span class="field-hint">${escapeHtml(t('hint_class_locked'))}</span>
              </div>
              <div class="field">
                <label for="prof-email">${escapeHtml(t('lbl_email_opt'))}</label>
                <input id="prof-email" class="input" type="email" value="${escapeHtml(user.email || '')}" placeholder="${escapeHtml(t('ph_email_opt'))}" />
              </div>
            </div>
          `
              : `
            <div class="field">
              <label for="prof-email">${escapeHtml(t('lbl_email_opt'))}</label>
              <input id="prof-email" class="input" type="email" value="${escapeHtml(user.email || '')}" placeholder="${escapeHtml(t('ph_email_opt'))}" />
            </div>
          `
          }
          <div class="field">
            <label>${escapeHtml(t('lbl_avatar_color'))}</label>
            <div class="color-swatches">
              ${AVATAR_SWATCHES.map(
                (c) => `<button type="button" class="swatch-btn ${c === selectedColor ? 'selected' : ''}" data-prof-color="${c}" style="background:${c}"></button>`
              ).join('')}
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px;">
            <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_profile'))}</button>
          </div>
        </form>
      `,
      onMount: (body, close) => {
        photoCtrl = bindPhotoCaptureControls(body, {
          prefix: 'prof',
          initialImage: user.avatar_image || '',
          facingMode: 'user',
          round: true,
          crop: true,
        });

        body.querySelectorAll('[data-prof-color]').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedColor = btn.dataset.profColor;
            body.querySelectorAll('[data-prof-color]').forEach((b) => b.classList.remove('selected'));
            btn.classList.add('selected');
          });
        });

        const errBox = body.querySelector('#prof-err');
        body.querySelector('#edit-profile-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.style.display = 'none';
          try {
            const payload = {
              full_name: body.querySelector('#prof-name').value,
              email: body.querySelector('#prof-email').value,
              avatar_color: selectedColor,
              avatar_image: photoCtrl.getPhoto(),
            };
            const clsEl = body.querySelector('#prof-class');
            if (clsEl && !clsEl.disabled) payload.grade_class = clsEl.value;

            const res = await apiFetch('/api/auth/profile', {
              method: 'PATCH',
              body: payload,
            });
            showToast(t('toast_profile_saved'));
            close();
            window.dispatchEvent(new CustomEvent('rabbit-user-updated', { detail: res.user }));
          } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        });
      },
    });
  }

  function renderTopbar(user, clubInfo) {
    lastTopbarUser = user;
    const { t, renderLangToggle } = window.RabbitI18n;
    const roleLabel =
      user.role === 'librarian'
        ? t('role_librarian')
        : user.role === 'teacher'
          ? t('role_teacher_prefix', { cls: user.grade_class || '-' })
          : t('role_class_prefix', { cls: user.grade_class || '-' });

    return `
      <header class="topbar">
        <div class="topbar-inner">
          <div class="brand">
            <div class="brand-mark">${rabbitLogoImg('brand-logo-img')}</div>
            <div>
              <div class="brand-title">Rabbit</div>
              <div class="brand-sub">${escapeHtml(clubInfo.school_name)} · ${escapeHtml(clubInfo.club_name)}</div>
            </div>
          </div>
          <div class="topbar-actions">
            ${renderLangToggle()}
            <button type="button" class="user-chip user-chip-btn" id="btn-chip-profile" title="${escapeHtml(t('modal_edit_profile'))}">
              ${renderAvatarDot(user.full_name, user.avatar_color, user.avatar_image)}
              <span>${escapeHtml(user.full_name)}</span>
              <span class="badge ${user.role === 'librarian' ? 'badge-green' : 'badge-orange'}">
                ${escapeHtml(roleLabel)}
              </span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-edit-profile">${escapeHtml(t('btn_profile'))}</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-change-pw">${escapeHtml(t('btn_password'))}</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-logout">${escapeHtml(t('btn_sign_out'))}</button>
          </div>
        </div>
      </header>
    `;
  }

  function bindTopbarEvents(container, onLogout, explicitUser = null) {
    window.RabbitI18n.bindLangToggle(container);
    const activeUser = explicitUser || lastTopbarUser;
    const profBtn = container.querySelector('#btn-edit-profile');
    const chipBtn = container.querySelector('#btn-chip-profile');
    const userMenuWrap = container.querySelector('#user-menu-wrap');
    const userMenuPanel = container.querySelector('#user-profile-menu');
    const menuEditProf = container.querySelector('#menu-edit-profile');
    const menuChangePw = container.querySelector('#menu-change-pw');
    const menuReplayTour = container.querySelector('#menu-replay-tour');
    const railProfBtn = container.querySelector('#rail-edit-profile-btn');
    const pwBtn = container.querySelector('#btn-change-pw');
    const outBtn = container.querySelector('#btn-logout');

    const closeUserMenu = () => {
      userMenuPanel?.classList.remove('open');
      chipBtn?.setAttribute('aria-expanded', 'false');
    };

    const doSignOut = async () => {
      closeUserMenu();
      stopLiveActivityMonitors();
      lazyCounts.clear();
      sessionStorage.removeItem('rabbit_student_tab');
      sessionStorage.removeItem('rabbit_teacher_tab');
      sessionStorage.removeItem('rabbit_librarian_tab');
      sessionStorage.removeItem('rabbit_student_mview');
      sessionStorage.removeItem('rabbit_teacher_mview');
      sessionStorage.removeItem('rabbit_lib_mview');
      await apiFetch('/api/auth/logout', { method: 'POST' });
      onLogout();
    };

    if (profBtn && activeUser) profBtn.addEventListener('click', () => openEditProfileModal(activeUser));
    if (railProfBtn && activeUser) railProfBtn.addEventListener('click', () => openEditProfileModal(activeUser));
    if (pwBtn) pwBtn.addEventListener('click', openChangePasswordModal);

    if (chipBtn && activeUser) {
      if (userMenuPanel) {
        chipBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          container.querySelectorAll('.notif-dropdown').forEach((d) => d.classList.remove('open'));
          const willOpen = !userMenuPanel.classList.contains('open');
          userMenuPanel.classList.toggle('open', willOpen);
          chipBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
      } else {
        chipBtn.addEventListener('click', () => openEditProfileModal(activeUser));
      }
    }

    menuEditProf?.addEventListener('click', () => {
      closeUserMenu();
      if (activeUser) openEditProfileModal(activeUser);
    });
    menuChangePw?.addEventListener('click', () => {
      closeUserMenu();
      openChangePasswordModal();
    });
    menuReplayTour?.addEventListener('click', () => {
      closeUserMenu();
      if (activeUser) startOnboardingTour(activeUser);
    });

    if (liveState.userMenuDocCleanup) {
      liveState.userMenuDocCleanup();
      liveState.userMenuDocCleanup = null;
    }
    if (userMenuWrap && userMenuPanel) {
      const onDocUserClick = (e) => {
        if (!userMenuWrap.contains(e.target)) {
          closeUserMenu();
        }
      };
      document.addEventListener('click', onDocUserClick);
      liveState.userMenuDocCleanup = () => document.removeEventListener('click', onDocUserClick);
    }

    if (outBtn) {
      outBtn.addEventListener('click', doSignOut);
    }
  }

  function iconForActivityType(eventType) {
    if (eventType === 'book_review' || eventType === 'library_reading') return 'bookOpen';
    if (eventType === 'reading_log' || eventType === 'teacher_checkin') return 'book';
    if (eventType === 'add_book') return 'plus';
    if (eventType === 'peer_comment') return 'message';
    if (eventType === 'clan_create' || eventType === 'clan_join' || eventType === 'clan_request') return 'shield';
    if (eventType === 'selasa_literasi') return 'megaphone';
    return 'sparkles';
  }

  function formatRelativeActivityTime(isoStr) {
    const { t } = window.RabbitI18n;
    if (!isoStr) return t('time_just_now');
    const normalized = String(isoStr).includes('T') ? isoStr : `${String(isoStr).replace(' ', 'T')}Z`;
    const ts = Date.parse(normalized);
    if (Number.isNaN(ts)) return t('time_just_now');
    const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (diffMin < 1) return t('time_just_now');
    if (diffMin < 60) return t('time_mins_ago', { m: diffMin });
    const diffHrs = Math.floor(diffMin / 60);
    if (diffHrs < 24) return t('time_hours_ago', { h: diffHrs });
    return formatDate(isoStr);
  }

  // Persistent real-time polling state for Librarian notifications & Student/Teacher ticker
  const liveState = {
    role: null,
    userId: null,
    notifTimer: null,
    notifItems: [],
    notifUnread: 0,
    notifLatestId: 0,
    notifDocCleanup: null,
    pollAbortCtrl: null,
    tickerTimer: null,
    tickerItems: [],
    tickerLatestId: 0,
    popupQueue: [],
    popupShowing: false,
    popupTimer: null,
    pulseBound: false,
    visibilityBound: false,
    lastTickerSig: '',
    quoteTimer: null,
  };

  function advanceReadingQuote() {
    activeQuoteIdx = (activeQuoteIdx + 1) % READING_QUOTES.length;
    const q = getActiveReadingQuote();
    const textEl = document.getElementById('sidebar-quote-text');
    const authEl = document.getElementById('sidebar-quote-author');
    if (textEl) textEl.classList.add('is-fading');
    if (authEl) authEl.classList.add('is-fading');
    setTimeout(() => {
      if (textEl) {
        textEl.textContent = `“${q.text}”`;
        textEl.classList.remove('is-fading');
      }
      if (authEl) {
        authEl.innerHTML = `— ${escapeHtml(q.author)} · <span>${escapeHtml(q.role)}</span>`;
        authEl.classList.remove('is-fading');
      }
    }, 170);
  }

  function resetQuoteAutoRefresh() {
    if (liveState.quoteTimer) {
      clearInterval(liveState.quoteTimer);
    }
    liveState.quoteTimer = setInterval(advanceReadingQuote, 30000);
  }

  function stopLiveActivityMonitors() {
    tourSessionStartedFor = null;
    document.getElementById('rabbit-tour-root')?.remove();
    if (liveState.userMenuDocCleanup) {
      liveState.userMenuDocCleanup();
      liveState.userMenuDocCleanup = null;
    }
    if (liveState.notifTimer) {
      clearInterval(liveState.notifTimer);
      liveState.notifTimer = null;
    }
    if (liveState.notifDocCleanup) {
      liveState.notifDocCleanup();
      liveState.notifDocCleanup = null;
    }
    if (liveState.tickerTimer) {
      clearInterval(liveState.tickerTimer);
      liveState.tickerTimer = null;
    }
    if (liveState.popupTimer) {
      clearTimeout(liveState.popupTimer);
      liveState.popupTimer = null;
    }
    if (liveState.quoteTimer) {
      clearInterval(liveState.quoteTimer);
      liveState.quoteTimer = null;
    }
    if (liveState.pollAbortCtrl) {
      liveState.pollAbortCtrl.abort();
      liveState.pollAbortCtrl = null;
    }
    liveState.role = null;
    liveState.userId = null;
    liveState.notifItems = [];
    liveState.notifUnread = 0;
    liveState.notifLatestId = 0;
    liveState.tickerItems = [];
    liveState.tickerLatestId = 0;
    liveState.popupQueue = [];
    liveState.popupShowing = false;
    liveState.lastTickerSig = '';

    document.body.classList.remove('has-live-ticker');
    const host = document.getElementById('live-activity-root');
    if (host) host.innerHTML = '';
    syncAppIconBadge(0);
  }

  function syncAppIconBadge(count) {
    try {
      const n = Math.max(0, Number(count) || 0);
      if (n > 0) {
        if (typeof navigator.setAppBadge === 'function') {
          navigator.setAppBadge(n).catch(() => {});
        }
      } else if (typeof navigator.clearAppBadge === 'function') {
        navigator.clearAppBadge().catch(() => {});
      }
      if ('serviceWorker' in navigator) {
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'RABBIT_SET_BADGE', count: n });
        } else {
          navigator.serviceWorker.ready
            .then((reg) => {
              if (reg && reg.active) reg.active.postMessage({ type: 'RABBIT_SET_BADGE', count: n });
            })
            .catch(() => {});
        }
      }
    } catch {
      // Ignore if Badging API unavailable
    }
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  let pushSyncRunning = false;
  let pushSwMsgBound = false;

  function bindPushServiceWorkerMessages() {
    if (pushSwMsgBound || !('serviceWorker' in navigator)) return;
    pushSwMsgBound = true;
    navigator.serviceWorker.addEventListener('message', (event) => {
      const msg = event && event.data;
      if (msg && msg.type === 'RABBIT_PUSH_RECEIVED') {
        syncNotifications();
      }
    });
  }

  async function subscribeCurrentDevicePush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return { unsupported: true };
    }
    const reg = await navigator.serviceWorker.ready;
    if (!reg || !reg.pushManager) return { unsupported: true };

    const keyRes = await apiFetch('/api/push/public-key', { quiet: true });
    if (!keyRes || !keyRes.publicKey) {
      throw new Error('Push key unavailable');
    }
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyRes.publicKey),
      });
    }
    await apiFetch('/api/push/subscribe', {
      method: 'POST',
      quiet: true,
      body: { subscription: sub.toJSON ? sub.toJSON() : sub },
    });
    return { subscribed: true };
  }

  async function syncPushIfGranted() {
    if (pushSyncRunning) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    pushSyncRunning = true;
    try {
      await subscribeCurrentDevicePush();
    } catch {
      // silent retry on next poll/open
    } finally {
      pushSyncRunning = false;
    }
  }

  async function enablePushNotifications() {
    const { t } = window.RabbitI18n;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast(isIos && !isStandalone ? t('push_sub_ios_hint') : t('push_sub_blocked'), true);
      return false;
    }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') {
      showToast(t('push_sub_blocked'), true);
      refreshPushStatusButtons(document);
      return false;
    }
    try {
      await subscribeCurrentDevicePush();
      await apiFetch('/api/push/test', { method: 'POST', quiet: true }).catch(() => {});
      showToast(t('push_enabled_toast'));
      refreshPushStatusButtons(document);
      return true;
    } catch (err) {
      showToast(err.message || t('push_sub_blocked'), true);
      return false;
    }
  }

  async function disablePushNotifications() {
    const { t } = window.RabbitI18n;
    try {
      let endpoint = '';
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
        if (sub) {
          endpoint = sub.endpoint || '';
          await sub.unsubscribe().catch(() => {});
        }
      }
      await apiFetch('/api/push/subscribe', {
        method: 'DELETE',
        quiet: true,
        body: endpoint ? { endpoint } : {},
      });
      showToast(t('push_disabled_toast'));
      refreshPushStatusButtons(document);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function refreshPushStatusButtons(container = document) {
    const { t } = window.RabbitI18n;
    const granted = typeof Notification !== 'undefined' && Notification.permission === 'granted';
    const denied = typeof Notification !== 'undefined' && Notification.permission === 'denied';

    container.querySelectorAll('[data-push-enable-btn]').forEach((btn) => {
      if (granted) {
        btn.textContent = t('push_btn_active');
        btn.classList.remove('btn-accent');
        btn.classList.add('btn-ghost');
      } else {
        btn.textContent = btn.dataset.compactLabel || t('push_btn_enable');
      }
    });
    container.querySelectorAll('[data-push-status-sub]').forEach((el) => {
      el.textContent = denied ? t('push_sub_blocked') : granted ? t('push_sub_on') : t('push_sub_off');
    });
    container.querySelectorAll('[data-push-pill-wrap]').forEach((wrap) => {
      if (granted) wrap.style.display = 'none';
    });
  }

  function renderLibrarianNotifMarkup(container = document) {
    const { t, getLang } = window.RabbitI18n;
    const lang = getLang() === 'id' ? 'id' : 'en';
    container.querySelectorAll('#lib-notif-dot, #m-notif-dot').forEach((dot) => {
      dot.style.display = liveState.notifUnread > 0 ? 'block' : 'none';
    });
    const listEls = container.querySelectorAll('#lib-notif-list, #m-notif-list');
    if (!listEls.length) return;
    const html = !liveState.notifItems.length
      ? `<div class="notif-empty">${escapeHtml(t('notif_empty'))}</div>`
      : liveState.notifItems
          .map((n, idx) => {
            const msg = lang === 'id' ? n.message_id : n.message_en;
            return `
              <button type="button" class="notif-item notif-item-btn${n.is_unread ? ' is-unread' : ''}" data-notif-idx="${idx}">
                <span class="notif-item-icon">${svgIcon(iconForActivityType(n.event_type), 15)}</span>
                <div class="notif-item-body">
                  <div class="notif-item-msg">${escapeHtml(msg)}</div>
                  <div class="notif-item-time">${escapeHtml(formatRelativeActivityTime(n.created_at))}</div>
                </div>
                ${n.is_unread ? '<span class="notif-unread-pip" aria-hidden="true"></span>' : ''}
              </button>
            `;
          })
          .join('');
    listEls.forEach((el) => {
      el.innerHTML = html;
    });
  }

  async function syncNotifications() {
    if (!liveState.role) return;
    try {
      const endpoint =
        liveState.role === 'librarian' ? '/api/librarian/notifications' : '/api/club/notifications';
      const res = await apiFetch(endpoint, {
        quiet: true,
        signal: liveState.pollAbortCtrl ? liveState.pollAbortCtrl.signal : undefined,
      });
      if (!liveState.role) return;
      liveState.notifItems = res.notifications || [];
      liveState.notifUnread = Number(res.unread_count) || 0;
      liveState.notifLatestId = Number(res.latest_id) || 0;
      renderLibrarianNotifMarkup(document);
      syncAppIconBadge(liveState.notifUnread);
    } catch (err) {
      if (err && (err.name === 'AbortError' || err.status === 401 || err.status === 403)) {
        if (err.status === 401) stopLiveActivityMonitors();
      }
      // keep silent during background polling
    }
  }

  async function markNotificationsRead(clearRowHighlight = false) {
    if (!liveState.role) return;
    try {
      const endpoint =
        liveState.role === 'librarian'
          ? '/api/librarian/notifications/read'
          : '/api/club/notifications/read';
      await apiFetch(endpoint, {
        method: 'POST',
        quiet: true,
        body: liveState.role === 'librarian' ? { last_id: liveState.notifLatestId } : {},
      });
      liveState.notifUnread = 0;
      if (clearRowHighlight) {
        liveState.notifItems = liveState.notifItems.map((n) => ({ ...n, is_unread: false }));
      }
      renderLibrarianNotifMarkup(document);
      syncAppIconBadge(0);
    } catch {
      // ignore transient errors
    }
  }

  function renderDesktopTickerMarkup() {
    const host = document.getElementById('live-activity-root');
    if (!host) return;

    let bar = host.querySelector('#live-ticker-bar');
    if (!bar) {
      host.innerHTML = `
        <div class="live-ticker-bar" id="live-ticker-bar" role="region" aria-label="Live Reading Activity">
          <div class="live-ticker-badge">
            <span class="live-pulse-dot" aria-hidden="true"></span>
            ${svgIcon('megaphone', 14)}
            <span>${escapeHtml(window.RabbitI18n.t('live_ticker_badge'))}</span>
          </div>
          <div class="live-ticker-viewport">
            <div class="live-ticker-track" id="live-ticker-track"></div>
          </div>
        </div>
        <div class="mobile-activity-popup" id="mobile-activity-popup" role="status" aria-live="polite"></div>
      `;
      bar = host.querySelector('#live-ticker-bar');
    }

    const track = host.querySelector('#live-ticker-track');
    if (!track) return;

    const lang = window.RabbitI18n.getLang() === 'id' ? 'id' : 'en';
    if (!liveState.tickerItems.length) {
      bar.style.display = 'none';
      document.body.classList.remove('has-live-ticker');
      liveState.lastTickerSig = '';
      return;
    }

    bar.style.display = '';
    document.body.classList.add('has-live-ticker');

    const sig = `${lang}:${liveState.tickerItems.map((ev) => ev.id).join(',')}`;
    if (liveState.lastTickerSig === sig && track.children.length > 0) {
      return;
    }
    liveState.lastTickerSig = sig;

    const chunkHtml = liveState.tickerItems
      .map((ev) => {
        const msg = lang === 'id' ? ev.message_id : ev.message_en;
        return `
          <span class="live-ticker-item">
            ${svgIcon(iconForActivityType(ev.event_type), 14)}
            <span>${escapeHtml(msg)}</span>
          </span>
        `;
      })
      .join('<span class="live-ticker-sep" aria-hidden="true">•</span>');

    // Duplicate items cleanly in track so marquee scrolls gently and stays comfortable to read
    const totalChars = liveState.tickerItems.reduce((sum, ev) => {
      const msg = lang === 'id' ? ev.message_id : ev.message_en;
      return sum + String(msg || '').length + 8;
    }, 0);
    const durationSec = Math.max(55, Math.round(totalChars * 0.22));
    track.style.animationDuration = `${durationSec}s`;
    track.innerHTML = `<div class="live-ticker-group">${chunkHtml}<span class="live-ticker-sep" aria-hidden="true">•</span></div><div class="live-ticker-group" aria-hidden="true">${chunkHtml}<span class="live-ticker-sep">•</span></div>`;
  }

  function showNextMobileChatPopup() {
    if (window.__rabbitFocusActive || liveState.popupShowing || !liveState.popupQueue.length) return;
    const popupEl = document.getElementById('mobile-activity-popup');
    if (!popupEl) {
      liveState.popupQueue = [];
      return;
    }

    const ev = liveState.popupQueue.shift();
    const lang = window.RabbitI18n.getLang() === 'id' ? 'id' : 'en';
    const msg = lang === 'id' ? ev.message_id : ev.message_en;

    liveState.popupShowing = true;
    popupEl.innerHTML = `
      <span class="mobile-chat-icon">${svgIcon(iconForActivityType(ev.event_type), 14)}</span>
      <span class="mobile-chat-text">${escapeHtml(msg)}</span>
    `;
    popupEl.classList.add('visible');

    liveState.popupTimer = setTimeout(() => {
      popupEl.classList.remove('visible');
      liveState.popupTimer = setTimeout(() => {
        liveState.popupShowing = false;
        showNextMobileChatPopup();
      }, 320);
    }, 5000);
  }

  async function syncActivityStream() {
    if (liveState.role !== 'student' && liveState.role !== 'teacher') return;
    try {
      const isInitial = liveState.tickerLatestId === 0;
      const res = await apiFetch(
        `/api/club/activity-stream?sinceId=${encodeURIComponent(liveState.tickerLatestId)}&limit=10`,
        {
          quiet: true,
          signal: liveState.pollAbortCtrl ? liveState.pollAbortCtrl.signal : undefined,
        }
      );
      if (!liveState.role) return;
      const incoming = res.events || [];
      if (res.latest_id && res.latest_id > liveState.tickerLatestId) {
        liveState.tickerLatestId = Number(res.latest_id);
      }

      if (incoming.length > 0) {
        const seenIds = new Set(liveState.tickerItems.map((it) => Number(it.id)));
        const fresh = incoming.filter((it) => !seenIds.has(Number(it.id)));
        if (fresh.length > 0) {
          liveState.tickerItems = [...liveState.tickerItems, ...fresh].slice(-12);
          renderDesktopTickerMarkup();

          if (isInitial) {
            liveState.popupQueue.push(fresh[fresh.length - 1]);
          } else {
            liveState.popupQueue.push(...fresh);
          }
          showNextMobileChatPopup();
        }
      } else if (isInitial) {
        renderDesktopTickerMarkup();
      }
    } catch (err) {
      if (err && err.status === 401) stopLiveActivityMonitors();
      // silent during polling
    }
  }

  function startActiveTimersForRole(role) {
    if (document.visibilityState === 'hidden') return;
    if (!liveState.pollAbortCtrl || liveState.pollAbortCtrl.signal.aborted) {
      liveState.pollAbortCtrl = new AbortController();
    }
    if (liveState.notifTimer === null) {
      syncNotifications();
      bindPushServiceWorkerMessages();
      syncPushIfGranted();
      liveState.notifTimer = setInterval(syncNotifications, 15000);
    }
  }

  function ensureLiveActivityMonitors(user) {
    if (!user) return;
    if (liveState.role !== user.role || liveState.userId !== user.id) {
      stopLiveActivityMonitors();
      liveState.role = user.role;
      liveState.userId = user.id;
    }

    if (!liveState.pulseBound) {
      liveState.pulseBound = true;
      window.addEventListener('rabbit-activity-pulse', () => {
        syncNotifications();
      });
    }

    if (!liveState.visibilityBound) {
      liveState.visibilityBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          if (liveState.notifTimer) {
            clearInterval(liveState.notifTimer);
            liveState.notifTimer = null;
          }
          if (liveState.tickerTimer) {
            clearInterval(liveState.tickerTimer);
            liveState.tickerTimer = null;
          }
          if (liveState.quoteTimer) {
            clearInterval(liveState.quoteTimer);
            liveState.quoteTimer = null;
          }
        } else if (liveState.role) {
          if (!liveState.quoteTimer) resetQuoteAutoRefresh();
          startActiveTimersForRole(liveState.role);
        }
      });
    }

    if (!liveState.quoteTimer && document.visibilityState !== 'hidden') {
      resetQuoteAutoRefresh();
    }

    document.body.classList.remove('has-live-ticker');
    const host = document.getElementById('live-activity-root');
    if (host) host.innerHTML = '';
    startActiveTimersForRole(user.role);
  }

  function renderMedalBadge(medal, size = 'sm', withText = false) {
    if (!medal || (medal !== 'bronze' && medal !== 'silver' && medal !== 'gold')) return '';
    const { t } = window.RabbitI18n;
    const label = t(`medal_${medal}`);
    const px = size === 'lg' ? 30 : size === 'md' ? 23 : 19;
    const palette =
      medal === 'gold'
        ? { outer: '#C58600', light: '#FFE787', mid: '#F6BA19', dark: '#C88400', star: '#FFF9D6', ribbonA: '#0E6042', ribbonB: '#1AA06E' }
        : medal === 'silver'
          ? { outer: '#6D7E8F', light: '#F4F8FC', mid: '#C5D2DF', dark: '#7D8E9F', star: '#FFFFFF', ribbonA: '#147A55', ribbonB: '#2E9870' }
          : { outer: '#8E4E1A', light: '#F3B47C', mid: '#CD7F32', dark: '#9A541C', star: '#FFE8D2', ribbonA: '#147A55', ribbonB: '#D96B27' };
    const gradId = `rabbit-mdl-${medal}-${size}`;
    const svg = `
      <svg width="${px}" height="${px}" viewBox="0 0 28 32" fill="none" xmlns="http://www.w3.org/2000/svg" class="medal-svg">
        <defs>
          <linearGradient id="${gradId}" x1="4" y1="8" x2="24" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${palette.light}"/>
            <stop offset="52%" stop-color="${palette.mid}"/>
            <stop offset="100%" stop-color="${palette.dark}"/>
          </linearGradient>
        </defs>
        <path d="M8 1L12.5 11H8.2L4.2 1H8Z" fill="${palette.ribbonA}"/>
        <path d="M20 1L15.5 11H19.8L23.8 1H20Z" fill="${palette.ribbonB}"/>
        <path d="M12.5 1L14 10L15.5 1H12.5Z" fill="#FFF7EB"/>
        <circle cx="14" cy="19.5" r="10" fill="url(#${gradId})" stroke="${palette.outer}" stroke-width="1.4"/>
        <circle cx="14" cy="19.5" r="7.2" fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="1"/>
        <path d="M14 14.3L15.5 17.5L19 18L16.4 20.4L17 23.8L14 22.1L11 23.8L11.6 20.4L9 18L12.5 17.5L14 14.3Z" fill="${palette.star}"/>
      </svg>
    `;
    return `<span class="medal-badge medal-${medal}${withText ? ' with-text' : ''}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${svg}${withText ? `<span>${escapeHtml(label)}</span>` : ''}</span>`;
  }

  function renderBadgeArtwork(badgeId) {
    const icons = {
      finisher: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="m10 10 2 2 4-4"/>',
      streak: '<path d="M12 2c1.5 3 4.5 5 4.5 9a4.5 4.5 0 1 1-9 0c0-2 .9-3.8 2.2-5.2-.1 1.6.9 2.7 2.3 2.7 0-2.1 0-4.2 0-6.5z"/><path d="M8 20h8"/>',
      pages: '<path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/><path d="M5 9h3M16 9h3M5 13h3M16 13h3"/>',
      sessions: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/><path d="m9 15 2 2 4-4"/>',
      bookshelf: '<path d="M4 19h16"/><rect x="5" y="6" width="4" height="13" rx="1"/><rect x="10" y="4" width="4" height="15" rx="1"/><rect x="15" y="7" width="4" height="12" rx="1"/>',
      monthly: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 7v5l3 2"/>',
      clan_members: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20v-1.5a4.5 4.5 0 0 1 9 0V20"/><circle cx="16.5" cy="9" r="2.8"/><path d="M15 15.5a4 4 0 0 1 6 3.5v1"/>',
      clan_pages: '<path d="M4 17V7l8-4 8 4v10l-8 4-8-4z"/><path d="M12 11v10"/><path d="M4 7l8 4 8-4"/>',
      clan_books: '<path d="M12 2 15 8l6 1-4.4 4.2L17.8 20 12 16.8 6.2 20l1.2-6.8L3 9l6-1z"/>',
      clan_sessions: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
      clan_active: '<path d="M12 3l7 4v5c0 4.5-3 8.2-7 9.5-4-1.3-7-5-7-9.5V7l7-4z"/><path d="m9.5 12.2 1.8 1.8 3.5-3.8"/>',
      clan_social: '<path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/><path d="M8.5 10h7M8.5 13h4.5"/>',
    };
    const path = icons[badgeId] || icons.finisher;
    return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  }

  function renderTieredBadgesSection({ title, badges = [], medalSummary = null, isClan = false }) {
    if (!badges || !badges.length) return '';
    const { t } = window.RabbitI18n;
    const summary = medalSummary || {
      highest_medal: null,
      current_tier: 'bronze',
      earned_medals: { bronze: false, silver: false, gold: false },
      unlocked_in_tier: badges.filter((b) => b.unlocked).length,
      total_badges: badges.length,
    };
    const tierHintKey = summary.earned_medals?.gold
      ? 'tier_all_gold_done'
      : `tier_next_hint_${summary.current_tier || 'bronze'}`;
    const unlockedCount = badges.filter((b) => b.unlocked).length;
    const prefix = isClan ? 'cbadge_' : 'badge_';

    return `
      <section class="card card-pad badges-panel">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h2 class="section-title section-heading-row">
              ${svgIcon('award', 19)}
              <span>${escapeHtml(title)}</span>
              ${summary.highest_medal ? renderMedalBadge(summary.highest_medal, 'md') : ''}
            </h2>
            <p style="font-size:0.84rem;color:var(--text-muted);margin-top:3px;">${escapeHtml(t(tierHintKey))}</p>
          </div>
          <div class="badges-head-pills">
            <span class="badge tier-pill tier-${escapeHtml(summary.current_tier || 'bronze')}">${escapeHtml(t(`tier_${summary.current_tier || 'bronze'}`))}</span>
            <span class="badge badge-green">${escapeHtml(t('badges_unlocked_count', { unlocked: unlockedCount, total: badges.length }))}</span>
          </div>
        </div>

        <div class="medal-shelf">
          ${['bronze', 'silver', 'gold']
            .map((lvl) => {
              const hasIt = Boolean(summary.earned_medals && summary.earned_medals[lvl]);
              return `
                <div class="medal-shelf-chip ${hasIt ? 'earned' : 'locked'}">
                  ${renderMedalBadge(lvl, 'md', true)}
                  ${!hasIt ? `<span class="medal-shelf-lock" title="${escapeHtml(t('badge_locked_label'))}">${svgIcon('lock', 12)}</span>` : '<span class="medal-shelf-check">✓</span>'}
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="badges-grid">
          ${badges
            .map((b) => {
              const titleText = t(`${prefix}${b.id}_title`);
              const descText = t(`${prefix}${b.id}_desc`, { target: b.target });
              const pct = Math.min(100, Math.round(((Number(b.progress) || 0) / Math.max(1, b.target)) * 100));
              return `
                <div class="badge-tile ${b.unlocked ? 'unlocked' : 'locked'} tier-${escapeHtml(b.tier || summary.current_tier || 'bronze')}">
                  <div class="badge-tile-icon-wrap">
                    <span class="badge-tile-icon">${renderBadgeArtwork(b.id)}</span>
                    ${
                      !b.unlocked
                        ? `<span class="badge-lock-overlay" title="${escapeHtml(t('badge_locked_label'))}" aria-label="${escapeHtml(t('badge_locked_label'))}">${svgIcon('lock', 16)}</span>`
                        : `<span class="badge-unlocked-check" aria-hidden="true">✓</span>`
                    }
                  </div>
                  <div style="flex:1;min-width:0;">
                    <div class="badge-tile-title">${escapeHtml(titleText)}</div>
                    <div class="badge-tile-desc">${escapeHtml(descText)}</div>
                    <div class="badge-tile-meter">
                      <div class="badge-tile-bar"><span style="width:${pct}%"></span></div>
                      <span class="badge-tile-progress">${b.progress}/${b.target}</span>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  function renderRightProfileCard(user, roleLabel, metrics = []) {
    const { t } = window.RabbitI18n;
    const bg = escapeHtml(user.avatar_color || '#147A55');
    const avatarHtml = user.avatar_image
      ? `<img src="${escapeHtml(user.avatar_image)}" alt="${escapeHtml(user.full_name)}" />`
      : `<span>${escapeHtml(initials(user.full_name))}</span>`;

    return `
      <div class="rail-profile-card">
        <div class="rail-profile-top">
          <span class="rail-profile-tag">${escapeHtml(t('rail_my_profile'))}</span>
          <button type="button" class="rail-profile-edit-btn" id="rail-edit-profile-btn" title="${escapeHtml(t('modal_edit_profile'))}">
            ${svgIcon('edit', 13)} ${escapeHtml(t('rail_edit_profile'))}
          </button>
        </div>
        <div class="rail-profile-avatar-wrap">
          <div class="rail-profile-avatar${user.avatar_image ? ' has-photo' : ''}" style="background:${bg}">
            ${avatarHtml}
          </div>
        </div>
        <div class="rail-profile-name">${escapeHtml(user.full_name)} ${renderMedalBadge(user.medal, 'md')}</div>
        <div class="rail-profile-role">${escapeHtml(roleLabel)}</div>
        ${
          metrics.length
            ? `
          <div class="rail-profile-stats">
            ${metrics
              .map(
                (m) => `
              <div class="rail-profile-stat">
                <strong>${escapeHtml(m.value)}</strong>
                <span>${escapeHtml(m.label)}</span>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }
      </div>
    `;
  }

  function renderRightProgressCard({ title, subtitle, value, max, barLabel, actionHtml = '' }) {
    const safeMax = Math.max(1, Number(max) || 1);
    const pct = Math.min(100, Math.max(0, Math.round(((Number(value) || 0) / safeMax) * 100)));
    const r = 17;
    const c = Math.round(2 * Math.PI * r);
    const dashOffset = Math.round(c * (1 - pct / 100));
    return `
      <div class="card rail-card">
        <div class="rail-card-head">
          <h4>${escapeHtml(title)}</h4>
          <div class="rail-donut-wrap" aria-label="${pct}%">
            <svg width="42" height="42" viewBox="0 0 42 42" class="rail-donut-svg">
              <circle cx="21" cy="21" r="${r}" fill="none" stroke="#E6F1EC" stroke-width="4.5" />
              <circle
                cx="21" cy="21" r="${r}" fill="none" stroke="#147A55" stroke-width="4.5"
                stroke-linecap="round"
                stroke-dasharray="${c}"
                stroke-dashoffset="${dashOffset}"
                transform="rotate(-90 21 21)"
              />
            </svg>
            <span class="rail-donut-num">${pct}%</span>
          </div>
        </div>
        <p class="rail-card-sub">${escapeHtml(subtitle)}</p>
        <div class="progress-track rail-progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <div class="rail-card-foot-row">
          ${barLabel ? `<span class="rail-card-foot">${escapeHtml(barLabel)}</span>` : '<span></span>'}
          ${actionHtml}
        </div>
      </div>
    `;
  }

  function renderAppShell({
    user,
    clubInfo,
    greetingTitle,
    greetingSub,
    navItems = [],
    activeNav = '',
    featureItems = [],
    mainHtml = '',
    rightRailHtml = '',
    mobileBottomItems = [],
    hideAccountNav = false,
    hideSidebarQuote = false,
  }) {
    lastTopbarUser = user;
    const { t, renderLangToggle } = window.RabbitI18n;
    const roleLabel =
      user.role === 'librarian'
        ? t('role_librarian')
        : user.role === 'teacher'
          ? t('role_teacher_prefix', { cls: user.grade_class || '-' })
          : t('role_class_prefix', { cls: user.grade_class || '-' });

    return `
      <div class="app-shell">
        <div class="shell-backdrop" id="shell-backdrop"></div>

        <aside class="app-sidebar" id="app-sidebar" aria-label="Sidebar Navigation">
          <div class="sidebar-top">
            <div class="sidebar-brand">
              <div class="brand-mark">${rabbitLogoImg('brand-logo-img')}</div>
              <div style="min-width:0;">
                <div class="brand-title">Rabbit</div>
                <div class="brand-sub">${escapeHtml(clubInfo.school_name)}</div>
              </div>
            </div>
            <button type="button" class="sidebar-close-btn" id="shell-sidebar-close" aria-label="Close">✕</button>
          </div>

          <div class="sidebar-scroll">
            <div class="sidebar-section">
              <div class="sidebar-section-label">${escapeHtml(t('nav_group_menu'))}</div>
              <nav class="sidebar-nav">
                ${navItems
                  .map(
                    (item) => `
                  <button
                    type="button"
                    class="sidebar-link ${activeNav === item.id ? 'active' : ''}"
                    data-shell-nav="${escapeHtml(item.id)}"
                  >
                    <span class="sidebar-icon" aria-hidden="true">${item.icon ? svgIcon(item.icon, 18) : ''}</span>
                    <span class="sidebar-label">${escapeHtml(item.label)}</span>
                    ${
                      item.badge !== undefined && item.badge !== null && item.badge !== ''
                        ? `<span class="sidebar-badge">${escapeHtml(item.badge)}</span>`
                        : ''
                    }
                  </button>
                `
                  )
                  .join('')}
              </nav>
            </div>

            ${
              featureItems.length
                ? `
              <div class="sidebar-section">
                <div class="sidebar-section-label">${escapeHtml(t('nav_group_features'))}</div>
                <div class="sidebar-nav">
                  ${featureItems
                    .map((act) =>
                      act.href
                        ? `
                      <a class="sidebar-action${act.accent ? ' accent' : ''}" href="${escapeHtml(act.href)}" data-shell-link="1">
                        <span class="sidebar-icon" aria-hidden="true">${svgIcon(act.icon || 'plus', 18)}</span>
                        <span class="sidebar-label">${escapeHtml(act.label)}</span>
                      </a>
                    `
                        : `
                      <button
                        type="button"
                        class="sidebar-action${act.accent ? ' accent' : ''}"
                        data-shell-action="${escapeHtml(act.id)}"
                      >
                        <span class="sidebar-icon" aria-hidden="true">${svgIcon(act.icon || 'plus', 18)}</span>
                        <span class="sidebar-label">${escapeHtml(act.label)}</span>
                      </button>
                    `
                    )
                    .join('')}
                </div>
              </div>
            `
                : ''
            }

            ${
              hideAccountNav
                ? ''
                : `
            <div class="sidebar-section">
              <div class="sidebar-section-label">${escapeHtml(t('nav_group_account'))}</div>
              <div class="sidebar-nav">
                <button type="button" class="sidebar-link" id="btn-edit-profile">
                  <span class="sidebar-icon" aria-hidden="true">${svgIcon('user', 18)}</span>
                  <span class="sidebar-label">${escapeHtml(t('modal_edit_profile'))}</span>
                </button>
                <button type="button" class="sidebar-link" id="btn-change-pw">
                  <span class="sidebar-icon" aria-hidden="true">${svgIcon('lock', 18)}</span>
                  <span class="sidebar-label">${escapeHtml(t('btn_password'))}</span>
                </button>
              </div>
            </div>
            `
            }
          </div>

          ${
            hideSidebarQuote
              ? ''
              : `
          <div class="sidebar-footer">
            ${(() => {
              const q = getActiveReadingQuote();
              return `
                <div class="sidebar-quote-card" id="sidebar-quote-card">
                  <div class="sidebar-quote-head">
                    <span class="sidebar-promo-pill" style="display:inline-flex;align-items:center;gap:5px;">${svgIcon('sparkles', 13)} ${escapeHtml(t('sidebar_quote_badge'))}</span>
                    <button
                      type="button"
                      class="sidebar-quote-next"
                      id="btn-next-quote"
                      title="${escapeHtml(t('sidebar_next_quote'))}"
                      aria-label="${escapeHtml(t('sidebar_next_quote'))}"
                    >↻</button>
                  </div>
                  <blockquote class="sidebar-quote-text" id="sidebar-quote-text">“${escapeHtml(q.text)}”</blockquote>
                  <div class="sidebar-quote-author" id="sidebar-quote-author">— ${escapeHtml(q.author)} · <span>${escapeHtml(q.role)}</span></div>
                </div>
              `;
            })()}
          </div>
          `
          }
        </aside>

        <div class="app-workspace">
          <header class="shell-header">
            <div class="shell-header-left">
              <button
                type="button"
                class="shell-menu-btn"
                id="shell-menu-btn"
                aria-label="${escapeHtml(t('menu_toggle_label'))}"
              >
                ☰
              </button>
              <div class="shell-header-titles">
                <div class="shell-greeting">${escapeHtml(greetingTitle)}</div>
                <div class="shell-sub">${escapeHtml(greetingSub)}</div>
              </div>
            </div>
            <div class="shell-header-right">
              <div class="notif-wrap" id="lib-notif-wrap">
                <button
                  type="button"
                  class="notif-bell-btn"
                  id="btn-lib-notif"
                  aria-label="${escapeHtml(t('notif_bell_label'))}"
                  aria-expanded="false"
                >
                  ${svgIcon('bell', 18)}
                  <span class="notif-red-dot" id="lib-notif-dot" style="display:${liveState.notifUnread > 0 ? 'block' : 'none'};"></span>
                </button>
                <div class="notif-dropdown" id="lib-notif-panel" role="region" aria-label="${escapeHtml(t('notif_title'))}">
                  <div class="notif-head">
                    <strong>${escapeHtml(t('notif_title'))}</strong>
                    <div style="display:flex;align-items:center;gap:6px;">
                      <span data-push-pill-wrap>
                        <button type="button" class="btn btn-accent btn-sm" data-push-enable-btn data-compact-label="${escapeHtml(t('push_banner_cta'))}">${escapeHtml(t('push_banner_cta'))}</button>
                      </span>
                      <button type="button" class="btn btn-ghost btn-sm" id="btn-lib-notif-read">${escapeHtml(t('notif_mark_read'))}</button>
                    </div>
                  </div>
                  <div class="notif-list" id="lib-notif-list"></div>
                </div>
              </div>
              ${renderLangToggle()}
              <div class="user-menu-wrap" id="user-menu-wrap">
                <button
                  type="button"
                  class="user-chip user-chip-btn"
                  id="btn-chip-profile"
                  title="${escapeHtml(t('modal_edit_profile'))}"
                  aria-expanded="false"
                  aria-haspopup="menu"
                >
                  ${renderAvatarDot(user.full_name, user.avatar_color, user.avatar_image)}
                  <span class="user-chip-name">${escapeHtml(user.full_name)}</span>
                  ${renderMedalBadge(user.medal, 'sm')}
                  <span class="badge ${user.role === 'librarian' ? 'badge-green' : 'badge-orange'} user-chip-role">
                    ${escapeHtml(roleLabel)}
                  </span>
                  <span class="user-chip-caret" aria-hidden="true">${svgIcon('chevronDown', 14)}</span>
                </button>
                <div class="user-dropdown" id="user-profile-menu" role="menu">
                  <div class="user-dropdown-head">
                    <strong>${escapeHtml(user.full_name)}</strong>
                    <span>${escapeHtml(roleLabel)}</span>
                  </div>
                  <button type="button" class="user-dropdown-item" id="menu-edit-profile" role="menuitem">
                    ${svgIcon('user', 16)} <span>${escapeHtml(t('modal_edit_profile'))}</span>
                  </button>
                  <button type="button" class="user-dropdown-item" id="menu-change-pw" role="menuitem">
                    ${svgIcon('lock', 16)} <span>${escapeHtml(t('btn_password'))}</span>
                  </button>
                  <button type="button" class="user-dropdown-item" id="menu-replay-tour" role="menuitem">
                    ${svgIcon('sparkles', 16)} <span>${escapeHtml(t('tour_replay_btn'))}</span>
                  </button>
                  <div class="user-dropdown-sep"></div>
                  <button type="button" class="user-dropdown-item danger" id="btn-logout" role="menuitem">
                    ${svgIcon('logout', 16)} <span>${escapeHtml(t('btn_sign_out'))}</span>
                  </button>
                </div>
              </div>
            </div>
          </header>

          <header class="mobile-app-header" aria-label="Mobile Header">
            <button
              type="button"
              class="m-head-avatar-btn"
              id="m-topbar-profile"
              title="${escapeHtml(t('modal_edit_profile'))}"
              aria-label="${escapeHtml(t('modal_edit_profile'))}"
            >
              ${renderAvatarDot(user.full_name, user.avatar_color, user.avatar_image)}
            </button>

            <button type="button" class="m-head-logo-btn" id="m-topbar-home" aria-label="Rabbit Home">
              <img src="/assets/rabbit-logo.png" alt="Rabbit" class="m-head-logo-img" />
              <span class="m-head-logo-text">Rabbit</span>
            </button>

            <div class="notif-wrap" id="m-notif-wrap">
              <button
                type="button"
                class="notif-bell-btn"
                id="m-btn-notif"
                aria-label="${escapeHtml(t('notif_bell_label'))}"
                aria-expanded="false"
              >
                ${svgIcon('bell', 18)}
                <span class="notif-red-dot" id="m-notif-dot" style="display:${liveState.notifUnread > 0 ? 'block' : 'none'};"></span>
              </button>
              <div class="notif-dropdown" id="m-notif-panel" role="region" aria-label="${escapeHtml(t('notif_title'))}">
                <div class="notif-head">
                  <strong>${escapeHtml(t('notif_title'))}</strong>
                  <div style="display:flex;align-items:center;gap:6px;">
                    <span data-push-pill-wrap>
                      <button type="button" class="btn btn-accent btn-sm" data-push-enable-btn data-compact-label="${escapeHtml(t('push_banner_cta'))}">${escapeHtml(t('push_banner_cta'))}</button>
                    </span>
                    <button type="button" class="btn btn-ghost btn-sm" id="m-btn-notif-read">${escapeHtml(t('notif_mark_read'))}</button>
                  </div>
                </div>
                <div class="notif-list" id="m-notif-list"></div>
              </div>
            </div>
          </header>

          <nav class="mobile-quick-tabs" aria-label="Quick navigation">
            ${navItems
              .map(
                (item) => `
              <button
                type="button"
                class="mobile-quick-tab ${activeNav === item.id ? 'active' : ''}"
                data-shell-nav="${escapeHtml(item.id)}"
              >
                <span>${item.icon ? svgIcon(item.icon, 15) : ''}</span>
                <span>${escapeHtml(item.label)}</span>
              </button>
            `
              )
              .join('')}
          </nav>

          <main class="shell-main-wrap">
            <div class="shell-content-grid${rightRailHtml ? '' : ' single'}">
              <div class="shell-main-col">
                ${mainHtml}
              </div>
              ${rightRailHtml ? `<aside class="shell-right-rail">${rightRailHtml}</aside>` : ''}
            </div>
          </main>

          ${
            mobileBottomItems && mobileBottomItems.length
              ? `
            <nav class="mobile-bottom-nav" aria-label="Mobile Bottom Navigation">
              ${mobileBottomItems
                .map((item) =>
                  item.centerFab || item.isFab
                    ? `
                  <button type="button" class="m-bottom-fab" data-m-bottom="${escapeHtml(item.id)}">
                    <span class="m-bottom-fab-pill">${svgIcon(item.icon || 'plus', 22)}</span>
                    <span>${escapeHtml(item.label)}</span>
                  </button>
                `
                    : `
                  <button
                    type="button"
                    class="m-bottom-btn ${item.active ? 'active' : ''}"
                    data-m-bottom="${escapeHtml(item.id)}"
                  >
                    ${svgIcon(item.icon || 'home', 20)}
                    <span>${escapeHtml(item.label)}</span>
                  </button>
                `
                )
                .join('')}
            </nav>
          `
              : ''
          }
        </div>
      </div>
    `;
  }

  function bindAppShell(container, onLogout, user, { onNav, onAction, onNotifClick, onMobileBottom, onMobileHome } = {}) {
    bindTopbarEvents(container, onLogout, user);

    const sidebar = container.querySelector('#app-sidebar');
    const backdrop = container.querySelector('#shell-backdrop');
    const openBtn = container.querySelector('#shell-menu-btn');
    const closeBtn = container.querySelector('#shell-sidebar-close');

    const closeDrawer = () => {
      sidebar?.classList.remove('open');
      backdrop?.classList.remove('open');
    };
    const openDrawer = () => {
      sidebar?.classList.add('open');
      backdrop?.classList.add('open');
    };

    openBtn?.addEventListener('click', openDrawer);
    closeBtn?.addEventListener('click', closeDrawer);
    backdrop?.addEventListener('click', closeDrawer);

    container.querySelector('#m-topbar-profile')?.addEventListener('click', () => {
      if (user) openEditProfileModal(user);
    });
    container.querySelector('#m-topbar-home')?.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (onMobileHome) onMobileHome();
      else if (onNav && user) onNav(user.role === 'librarian' ? 'roster' : user.role === 'teacher' ? 'selasa' : 'journal');
    });

    container.querySelectorAll('[data-m-bottom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'auto' });
        if (onMobileBottom) onMobileBottom(btn.dataset.mBottom);
      });
    });

    container.querySelectorAll('[data-shell-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeDrawer();
        window.scrollTo({ top: 0, behavior: 'auto' });
        if (onNav) onNav(btn.dataset.shellNav);
      });
    });

    container.querySelectorAll('[data-shell-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeDrawer();
        if (onAction) onAction(btn.dataset.shellAction, btn);
      });
    });

    container.querySelectorAll('[data-shell-link]').forEach((link) => {
      link.addEventListener('click', () => {
        closeDrawer();
        if (link.href && link.href.includes('/export.')) {
          flashLoader(window.RabbitI18n.t('loader_exporting'), 1800);
        }
      });
    });

    const nextQuoteBtn = container.querySelector('#btn-next-quote');
    if (nextQuoteBtn) {
      nextQuoteBtn.addEventListener('click', () => {
        advanceReadingQuote();
        resetQuoteAutoRefresh();
      });
    }

    ensureLiveActivityMonitors(user);

    renderLibrarianNotifMarkup(container);
    refreshPushStatusButtons(container);
    container.querySelectorAll('[data-push-enable-btn]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          disablePushNotifications();
        } else {
          enablePushNotifications();
        }
      });
    });
    const wireNotifPair = (wrapSel, bellSel, panelSel, readSel, listSel) => {
      const wrap = container.querySelector(wrapSel);
      const bellBtn = container.querySelector(bellSel);
      const panel = container.querySelector(panelSel);
      const markReadBtn = container.querySelector(readSel);
      const listEl = container.querySelector(listSel);

      if (bellBtn && panel) {
        bellBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = !panel.classList.contains('open');
          container.querySelectorAll('.notif-dropdown').forEach((d) => d.classList.remove('open'));
          panel.classList.toggle('open', willOpen);
          bellBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
          if (willOpen) {
            renderLibrarianNotifMarkup(container);
            if (liveState.notifUnread > 0) {
              markNotificationsRead(false);
            }
          }
        });
      }

      markReadBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        markNotificationsRead(true);
      });

      listEl?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-notif-idx]');
        if (!btn) return;
        const idx = Number.parseInt(btn.dataset.notifIdx, 10);
        const item = liveState.notifItems[idx];
        if (!item) return;
        panel?.classList.remove('open');
        bellBtn?.setAttribute('aria-expanded', 'false');
        if (onNotifClick) onNotifClick(item);
      });
      return { wrap, panel, bellBtn };
    };

    const notifPairs = [
      wireNotifPair('#lib-notif-wrap', '#btn-lib-notif', '#lib-notif-panel', '#btn-lib-notif-read', '#lib-notif-list'),
      wireNotifPair('#m-notif-wrap', '#m-btn-notif', '#m-notif-panel', '#m-btn-notif-read', '#m-notif-list'),
    ];

    if (liveState.notifDocCleanup) {
      liveState.notifDocCleanup();
    }
    const onDocClick = (e) => {
      for (const pair of notifPairs) {
        if (pair.wrap && !pair.wrap.contains(e.target) && pair.panel) {
          pair.panel.classList.remove('open');
          pair.bellBtn?.setAttribute('aria-expanded', 'false');
        }
      }
    };
    document.addEventListener('click', onDocClick);
    liveState.notifDocCleanup = () => document.removeEventListener('click', onDocClick);

    maybeStartOnboardingTour(user);
  }

  function renderMobileSwitchPill({
    activeSwitch = 'literasi',
    leftLabel,
    rightLabel,
    rightDot = false,
  }) {
    const isRight = activeSwitch === 'aktivitas';
    return `
      <div class="mobile-switch-pill ${isRight ? 'is-right' : ''}" id="mobile-switch-pill" role="tablist">
        <div class="mobile-switch-thumb" aria-hidden="true"></div>
        <button type="button" class="mobile-switch-btn ${!isRight ? 'active' : ''}" data-m-switch="literasi" role="tab" aria-selected="${!isRight ? 'true' : 'false'}">
          <span>${escapeHtml(leftLabel)}</span>
        </button>
        <button type="button" class="mobile-switch-btn ${isRight ? 'active' : ''}" data-m-switch="aktivitas" role="tab" aria-selected="${isRight ? 'true' : 'false'}">
          <span>${escapeHtml(rightLabel)}</span>
          ${rightDot ? '<span class="mobile-switch-dot" aria-hidden="true"></span>' : ''}
        </button>
      </div>
    `;
  }

  function bindMobileSwitchAndSwipe(container, { getActive, onSwitch } = {}) {
    if (!container || !onSwitch) return;
    container.querySelectorAll('[data-m-switch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.mSwitch === 'aktivitas' ? 'aktivitas' : 'literasi';
        if (getActive && getActive() === next) return;
        onSwitch(next);
      });
    });

    const surface = container.querySelector('.mobile-swipe-surface');
    if (surface) {
      let sx = 0;
      let sy = 0;
      surface.addEventListener(
        'touchstart',
        (e) => {
          if (e.touches && e.touches.length === 1) {
            sx = e.touches[0].clientX;
            sy = e.touches[0].clientY;
          }
        },
        { passive: true }
      );
      surface.addEventListener(
        'touchend',
        (e) => {
          if (!sx || !e.changedTouches || !e.changedTouches.length) return;
          const dx = e.changedTouches[0].clientX - sx;
          const dy = e.changedTouches[0].clientY - sy;
          sx = 0;
          sy = 0;
          if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
          const cur = getActive ? getActive() : 'literasi';
          if (dx < -60 && cur !== 'aktivitas') onSwitch('aktivitas');
          if (dx > 60 && cur !== 'literasi') onSwitch('literasi');
        },
        { passive: true }
      );
    }
  }

  function renderMobileMenuGrid({ title, items = [] }) {
    const isTwoCol = items.length === 2 || items.length === 4;
    const colsCls = isTwoCol
      ? ' is-cols-2'
      : items.length === 3 || items.length === 6
        ? ' is-cols-3'
        : '';
    const iconPx = isTwoCol ? 28 : 23;
    return `
      <section class="mobile-menu-section">
        ${
          title
            ? `<div class="mobile-menu-head">
          <h3 class="mobile-menu-title">${escapeHtml(title)}</h3>
        </div>`
            : ''
        }
        <div class="mobile-menu-grid${colsCls}">
          ${items
            .map(
              (item) => `
            <button type="button" class="m-menu-tile" data-m-tile="${escapeHtml(item.id)}">
              <span class="m-menu-icon-box">
                ${svgIcon(item.icon || 'book', iconPx)}
                ${
                  item.badge !== undefined && item.badge !== null && item.badge !== '' && Number(item.badge) > 0
                    ? `<span class="m-menu-badge">${escapeHtml(item.badge)}</span>`
                    : ''
                }
              </span>
              <span class="m-menu-label">${escapeHtml(item.label)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </section>
    `;
  }

  function renderMobileFirstStepBanner(text) {
    if (!text) return '';
    return `
      <div class="mobile-first-step-tip" role="note">
        <span style="flex-shrink:0;margin-top:1px;">${svgIcon('sparkles', 16)}</span>
        <div>${escapeHtml(text)}</div>
      </div>
    `;
  }

  function renderMobileSubpageBar(title) {
    const { t } = window.RabbitI18n;
    return `
      <div class="mobile-subpage-bar">
        <button type="button" class="mobile-back-btn" id="m-btn-back-home">
          ${svgIcon('arrowLeft', 15)}
          <span>${escapeHtml(t('m_back_home'))}</span>
        </button>
        <div class="mobile-subpage-title">${escapeHtml(title)}</div>
      </div>
    `;
  }

  function renderMobileQuoteCompact() {
    const q = getActiveReadingQuote();
    const { t } = window.RabbitI18n;
    return `
      <div class="card card-pad" style="margin-top:8px;background:linear-gradient(135deg,#f3faf6 0%,#ffffff 100%);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
          <span class="badge badge-green">${svgIcon('sparkles', 13)} ${escapeHtml(t('sidebar_quote_badge'))}</span>
        </div>
        <blockquote style="margin:0;font-size:0.84rem;line-height:1.45;font-weight:600;color:var(--text);">“${escapeHtml(q.text)}”</blockquote>
        <div style="margin-top:5px;font-size:0.74rem;color:var(--text-muted);font-weight:600;">— ${escapeHtml(q.author)} · ${escapeHtml(q.role)}</div>
      </div>
    `;
  }

  let deferredPwaPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPwaPrompt = e;
  });

  async function openPwaInstallModal() {
    const { t } = window.RabbitI18n;
    if (deferredPwaPrompt) {
      try {
        deferredPwaPrompt.prompt();
        await deferredPwaPrompt.userChoice;
        deferredPwaPrompt = null;
        return;
      } catch {
        // fallback to guide modal
      }
    }
    const formatSteps = (str) => escapeHtml(str).replace(/\n/g, '<br/>');
    openModal({
      title: t('m_pwa_guide_title'),
      bodyHtml: `
        <div style="display:grid;gap:12px;">
          <div class="card card-pad" style="background:var(--primary-soft);border-color:#bfe0cf;">
            <strong style="display:block;margin-bottom:6px;color:var(--primary);">${escapeHtml(t('m_pwa_ios_title'))}</strong>
            <div style="font-size:0.86rem;line-height:1.55;">${formatSteps(t('m_pwa_ios_steps'))}</div>
          </div>
          <div class="card card-pad">
            <strong style="display:block;margin-bottom:6px;color:var(--primary);">${escapeHtml(t('m_pwa_android_title'))}</strong>
            <div style="font-size:0.86rem;line-height:1.55;">${formatSteps(t('m_pwa_android_steps'))}</div>
          </div>
        </div>
      `,
    });
  }

  function renderMobileSettingsView(user, { roleLabel, extraCardsHtml = '' } = {}) {
    const { t, renderLangToggle } = window.RabbitI18n;
    return `
      <section class="mobile-screen-enter">
        <div class="card card-pad" style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
          ${renderAvatarDot(user.full_name, user.avatar_color, user.avatar_image)}
          <div style="min-width:0;flex:1;">
            <div style="font-weight:800;font-size:1rem;">${escapeHtml(user.full_name)} ${renderMedalBadge(user.medal, 'sm')}</div>
            <div style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(roleLabel)}</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="m-set-edit-profile">${escapeHtml(t('rail_edit_profile'))}</button>
        </div>

        ${extraCardsHtml}

        <div class="mobile-settings-stack">
          <div class="mobile-settings-btn" style="cursor:default;">
            <div class="mobile-settings-left">
              <span class="mobile-settings-icon">${svgIcon('sparkles', 18)}</span>
              <div>
                <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(t('m_settings_lang'))}</div>
              </div>
            </div>
            ${renderLangToggle()}
          </div>

          <button type="button" class="mobile-settings-btn" id="m-set-push">
            <div class="mobile-settings-left">
              <span class="mobile-settings-icon">${svgIcon('bell', 18)}</span>
              <div>
                <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(t('push_title'))}</div>
                <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;" data-push-status-sub>${escapeHtml(t('push_sub_off'))}</div>
              </div>
            </div>
            <span class="badge badge-orange" id="m-push-state-badge">${escapeHtml(t('push_btn_enable'))}</span>
          </button>

          <button type="button" class="mobile-settings-btn" id="m-set-pwa-install">
            <div class="mobile-settings-left">
              <span class="mobile-settings-icon">${svgIcon('download', 18)}</span>
              <div>
                <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(t('m_pwa_install_title'))}</div>
                <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(t('m_pwa_install_sub'))}</div>
              </div>
            </div>
            <span class="badge badge-green">${escapeHtml(t('m_pwa_install_btn'))}</span>
          </button>

          <button type="button" class="mobile-settings-btn" id="m-set-replay-tour">
            <div class="mobile-settings-left">
              <span class="mobile-settings-icon">${svgIcon('bookOpen', 18)}</span>
              <div>
                <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(t('tour_replay_btn'))}</div>
              </div>
            </div>
            <span style="color:var(--text-muted);">→</span>
          </button>

          <button type="button" class="mobile-settings-btn" id="m-set-password">
            <div class="mobile-settings-left">
              <span class="mobile-settings-icon">${svgIcon('lock', 18)}</span>
              <div>
                <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(t('modal_change_pw'))}</div>
              </div>
            </div>
            <span style="color:var(--text-muted);">→</span>
          </button>

          <button type="button" class="mobile-settings-btn danger" id="m-set-logout">
            <div class="mobile-settings-left">
              <span class="mobile-settings-icon">${svgIcon('logout', 18)}</span>
              <div>
                <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(t('btn_sign_out'))}</div>
              </div>
            </div>
            <span>→</span>
          </button>
        </div>
      </section>
    `;
  }

  function bindMobileSettingsView(container, user, onLogout) {
    window.RabbitI18n.bindLangToggle(container);
    const { t } = window.RabbitI18n;
    const pushBtn = container.querySelector('#m-set-push');
    const pushBadge = container.querySelector('#m-push-state-badge');
    const pushSub = pushBtn ? pushBtn.querySelector('[data-push-status-sub]') : null;
    const syncSettingPushLabel = () => {
      const granted = typeof Notification !== 'undefined' && Notification.permission === 'granted';
      const denied = typeof Notification !== 'undefined' && Notification.permission === 'denied';
      if (pushSub) pushSub.textContent = denied ? t('push_sub_blocked') : granted ? t('push_sub_on') : t('push_sub_off');
      if (pushBadge) {
        pushBadge.textContent = granted ? t('push_btn_active') : t('push_btn_enable');
        pushBadge.className = `badge ${granted ? 'badge-green' : 'badge-orange'}`;
      }
    };
    syncSettingPushLabel();
    pushBtn?.addEventListener('click', async () => {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        await disablePushNotifications();
      } else {
        await enablePushNotifications();
      }
      syncSettingPushLabel();
    });
    container.querySelector('#m-set-edit-profile')?.addEventListener('click', () => openEditProfileModal(user));
    container.querySelector('#m-set-pwa-install')?.addEventListener('click', openPwaInstallModal);
    container.querySelector('#m-set-replay-tour')?.addEventListener('click', () => {
      if (user) startOnboardingTour(user);
    });
    container.querySelector('#m-set-password')?.addEventListener('click', openChangePasswordModal);
    container.querySelector('#m-set-logout')?.addEventListener('click', async () => {
      stopLiveActivityMonitors();
      lazyCounts.clear();
      sessionStorage.removeItem('rabbit_student_tab');
      sessionStorage.removeItem('rabbit_teacher_tab');
      sessionStorage.removeItem('rabbit_librarian_tab');
      sessionStorage.removeItem('rabbit_student_mview');
      sessionStorage.removeItem('rabbit_teacher_mview');
      sessionStorage.removeItem('rabbit_lib_mview');
      await apiFetch('/api/auth/logout', { method: 'POST' });
      onLogout();
    });
  }

  let tourSessionStartedFor = null;

  function buildTourStepsForUser(user) {
    const { t } = window.RabbitI18n;
    const role = (user && user.role) || 'student';
    if (role === 'teacher') {
      return [
        {
          desktopSel: '#btn-t-session, [data-shell-nav="selasa"]',
          mobileSel: '[data-m-bottom="fab-teacher"]',
          title: t('tour_t1_title'),
          desc: t('tour_t1_desc'),
        },
        {
          desktopSel: '[data-checkin-student], [data-shell-nav="students"]',
          mobileSel: '[data-m-tile="checkin"]',
          title: t('tour_t2_title'),
          desc: t('tour_t2_desc'),
        },
        {
          desktopSel: '[data-shell-nav="cart"], [data-shell-nav="students"]',
          mobileSel: '[data-m-tile="cart"], [data-m-bottom="students"]',
          title: t('tour_t3_title'),
          desc: t('tour_t3_desc'),
        },
        {
          desktopSel: '[data-shell-nav="wall"], [data-shell-nav="teacher-corner"]',
          mobileSel: '[data-m-bottom="wall"], [data-m-tile="teacher-corner"]',
          title: t('tour_t4_title'),
          desc: t('tour_t4_desc'),
        },
        {
          desktopSel: '#btn-chip-profile',
          mobileSel: '[data-m-bottom="settings"]',
          title: t('tour_t5_title'),
          desc: t('tour_t5_desc'),
        },
      ];
    }
    if (role === 'librarian') {
      return [
        {
          desktopSel: '#btn-hero-log-reading, #btn-hero-library-visit',
          mobileSel: '[data-m-bottom="fab-lib"]',
          title: t('tour_l1_title'),
          desc: t('tour_l1_desc'),
        },
        {
          desktopSel: '[data-shell-nav="classes"]',
          mobileSel: '[data-m-bottom="classes"]',
          title: t('tour_l2_title'),
          desc: t('tour_l2_desc'),
        },
        {
          desktopSel: '[data-shell-nav="feed"]',
          mobileSel: '[data-m-switch="aktivitas"]',
          title: t('tour_l3_title'),
          desc: t('tour_l3_desc'),
        },
        {
          desktopSel: '[data-shell-nav="rankings"]',
          mobileSel: '[data-m-tile="rankings"]',
          title: t('tour_l4_title'),
          desc: t('tour_l4_desc'),
        },
        {
          desktopSel: '#btn-chip-profile',
          mobileSel: '[data-m-bottom="m-settings"]',
          title: t('tour_l5_title'),
          desc: t('tour_l5_desc'),
        },
      ];
    }
    return [
      {
        desktopSel: '#btn-log-reading, [data-shell-nav="journal"]',
        mobileSel: '[data-m-bottom="fab-log"]',
        title: t('tour_s1_title'),
        desc: t('tour_s1_desc'),
      },
      {
        desktopSel: '#btn-add-book, [data-shell-nav="journal"]',
        mobileSel: '[data-m-bottom="books"]',
        title: t('tour_s2_title'),
        desc: t('tour_s2_desc'),
      },
      {
        desktopSel: '[data-shell-nav="feed"]',
        mobileSel: '[data-m-switch="aktivitas"]',
        title: t('tour_s3_title'),
        desc: t('tour_s3_desc'),
      },
      {
        desktopSel: '[data-shell-nav="rankings"]',
        mobileSel: '[data-m-tile="rankings"]',
        title: t('tour_s4_title'),
        desc: t('tour_s4_desc'),
      },
      {
        desktopSel: '#btn-chip-profile',
        mobileSel: '[data-m-bottom="settings"]',
        title: t('tour_s5_title'),
        desc: t('tour_s5_desc'),
      },
    ];
  }

  function startOnboardingTour(user, { onFinish } = {}) {
    const { t } = window.RabbitI18n;
    const steps = buildTourStepsForUser(user);
    if (!steps.length) return;

    document.getElementById('rabbit-tour-root')?.remove();
    document.querySelectorAll('.rabbit-tour-target-bright').forEach((el) => {
      el.classList.remove('rabbit-tour-target-bright');
    });

    const rootEl = document.createElement('div');
    rootEl.id = 'rabbit-tour-root';
    rootEl.className = 'rabbit-tour-overlay';
    rootEl.setAttribute('role', 'dialog');
    rootEl.setAttribute('aria-modal', 'true');
    rootEl.innerHTML = `
      <div class="rabbit-tour-backdrop-click"></div>
      <div class="rabbit-tour-spotlight" id="rabbit-tour-spotlight"></div>
      <div class="rabbit-tour-card" id="rabbit-tour-card"></div>
    `;
    document.body.appendChild(rootEl);

    const spotlight = rootEl.querySelector('#rabbit-tour-spotlight');
    const card = rootEl.querySelector('#rabbit-tour-card');
    let currentIdx = 0;
    let highlightedEl = null;

    const findVisibleTarget = (step) => {
      const isMobile = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
      const selOrder = isMobile ? [step.mobileSel, step.desktopSel] : [step.desktopSel, step.mobileSel];
      for (const sel of selOrder) {
        if (!sel) continue;
        const candidates = document.querySelectorAll(sel);
        for (const el of candidates) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) return el;
        }
      }
      return null;
    };

    const completeTour = async () => {
      if (highlightedEl) highlightedEl.classList.remove('rabbit-tour-target-bright');
      window.removeEventListener('resize', positionStep);
      window.removeEventListener('scroll', positionStep, true);
      rootEl.remove();
      if (user) {
        user.onboarding_seen = 1;
        localStorage.setItem(`rabbit_tour_done_${user.id}`, '1');
      }
      try {
        await apiFetch('/api/auth/onboarding-complete', { method: 'POST', quiet: true });
      } catch {
        // ignore network hiccup
      }
      if (onFinish) onFinish();
    };

    const positionStep = () => {
      const step = steps[currentIdx];
      if (!step) return;
      const target = findVisibleTarget(step);
      if (highlightedEl && highlightedEl !== target) {
        highlightedEl.classList.remove('rabbit-tour-target-bright');
      }
      highlightedEl = target;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cardWidth = Math.min(360, vw - 28);

      if (target) {
        target.classList.add('rabbit-tour-target-bright');
        const rect = target.getBoundingClientRect();
        const pad = 7;
        const sx = Math.max(4, rect.left - pad);
        const sy = Math.max(4, rect.top - pad);
        const sw = Math.min(vw - sx - 4, rect.width + pad * 2);
        const sh = Math.min(vh - sy - 4, rect.height + pad * 2);
        spotlight.style.left = `${sx}px`;
        spotlight.style.top = `${sy}px`;
        spotlight.style.width = `${sw}px`;
        spotlight.style.height = `${sh}px`;
        spotlight.style.opacity = '1';

        const cardH = card.offsetHeight || 195;
        const spaceBelow = vh - (sy + sh + 14);
        const spaceAbove = sy - 14;
        let topPos = spaceBelow >= cardH || spaceBelow >= spaceAbove ? sy + sh + 14 : sy - cardH - 14;
        topPos = Math.max(14, Math.min(vh - cardH - 14, topPos));

        let leftPos = sx + sw / 2 - cardWidth / 2;
        leftPos = Math.max(14, Math.min(vw - cardWidth - 14, leftPos));

        card.style.left = `${leftPos}px`;
        card.style.top = `${topPos}px`;
      } else {
        spotlight.style.left = `${vw / 2}px`;
        spotlight.style.top = `${vh / 2}px`;
        spotlight.style.width = '0px';
        spotlight.style.height = '0px';
        spotlight.style.opacity = '0';
        card.style.left = `${Math.max(14, (vw - cardWidth) / 2)}px`;
        card.style.top = `${Math.max(24, (vh - (card.offsetHeight || 200)) / 2)}px`;
      }
    };

    const renderStep = () => {
      const step = steps[currentIdx];
      const isLast = currentIdx === steps.length - 1;
      const target = findVisibleTarget(step);
      if (target) {
        try {
          target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        } catch {
          // ignore
        }
      }

      card.innerHTML = `
        <div class="rabbit-tour-top">
          <span class="badge badge-green">${escapeHtml(t('tour_step_of', { step: currentIdx + 1, total: steps.length }))}</span>
          <button type="button" class="btn btn-ghost btn-sm" id="tour-btn-skip">${escapeHtml(t('tour_skip'))}</button>
        </div>
        <h3 class="rabbit-tour-title">${escapeHtml(step.title)}</h3>
        <p class="rabbit-tour-desc">${escapeHtml(step.desc)}</p>
        <div class="rabbit-tour-foot">
          <div class="rabbit-tour-dots">
            ${steps.map((_, i) => `<span class="rabbit-tour-dot ${i === currentIdx ? 'active' : ''}"></span>`).join('')}
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="tour-btn-next">
            ${escapeHtml(isLast ? t('tour_finish') : t('tour_next'))}
          </button>
        </div>
      `;

      card.querySelector('#tour-btn-skip')?.addEventListener('click', completeTour);
      card.querySelector('#tour-btn-next')?.addEventListener('click', () => {
        if (isLast) {
          completeTour();
          return;
        }
        currentIdx += 1;
        renderStep();
      });

      requestAnimationFrame(() => {
        positionStep();
        setTimeout(positionStep, 220);
      });
    };

    window.addEventListener('resize', positionStep);
    window.addEventListener('scroll', positionStep, true);
    renderStep();
  }

  function maybeStartOnboardingTour(user) {
    if (!user || !user.id) return;
    if (Number(user.onboarding_seen) === 1) return;
    if (localStorage.getItem(`rabbit_tour_done_${user.id}`) === '1') return;
    if (tourSessionStartedFor === Number(user.id)) return;
    if (document.querySelector('.modal-backdrop')) return;
    tourSessionStartedFor = Number(user.id);
    setTimeout(() => {
      if (document.querySelector('.modal-backdrop')) {
        tourSessionStartedFor = null;
        return;
      }
      startOnboardingTour(user);
    }, 380);
  }

  function renderCollapseCard({ id, icon = 'book', title, subtitle = '', badge = '', open = false, bodyHtml = '' }) {
    return `
      <div class="rabbit-collapse ${open ? 'is-open' : ''}" data-collapse-wrap="${escapeHtml(id)}">
        <button type="button" class="rabbit-collapse-trigger" data-collapse-btn="${escapeHtml(id)}" aria-expanded="${open ? 'true' : 'false'}">
          <div class="rabbit-collapse-left">
            <span class="rabbit-collapse-icon">${svgIcon(icon, 17)}</span>
            <div style="min-width:0;">
              <div class="rabbit-collapse-title">${escapeHtml(title)}</div>
              ${subtitle ? `<div class="rabbit-collapse-sub">${escapeHtml(subtitle)}</div>` : ''}
            </div>
          </div>
          <div class="rabbit-collapse-right">
            ${badge !== '' && badge !== null && badge !== undefined ? `<span class="badge badge-neutral">${escapeHtml(badge)}</span>` : ''}
            <span class="rabbit-collapse-chevron">${svgIcon('chevronDown', 15)}</span>
          </div>
        </button>
        <div class="rabbit-collapse-panel">
          <div class="rabbit-collapse-inner">
            <div class="rabbit-collapse-body">${bodyHtml}</div>
          </div>
        </div>
      </div>
    `;
  }

  function bindCollapseCards(container, openStateMap = null) {
    if (!container) return;
    container.querySelectorAll('[data-collapse-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.collapseBtn;
        const wrap = container.querySelector(`[data-collapse-wrap="${id}"]`);
        if (!wrap) return;
        const nextOpen = !wrap.classList.contains('is-open');
        wrap.classList.toggle('is-open', nextOpen);
        btn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        if (openStateMap && typeof openStateMap === 'object') {
          openStateMap[id] = nextOpen;
        }
      });
    });
  }

  function renderPeriodFilterPills(activePeriod = 'month', attrName = 'data-rank-period') {
    const { t } = window.RabbitI18n;
    const opts = [
      { id: 'week', label: t('period_week') },
      { id: 'month', label: t('period_month') },
      { id: 'all', label: t('period_all') },
    ];
    return `
      <div class="tabs period-pills">
        ${opts
          .map(
            (o) => `
          <button type="button" class="tab-btn ${activePeriod === o.id ? 'active' : ''}" ${attrName}="${o.id}">
            ${escapeHtml(o.label)}
          </button>
        `
          )
          .join('')}
      </div>
    `;
  }

  function medalForRank(rank) {
    if (rank === 1) return `<span class="wall-rank-pill top-1">${svgIcon('trophy', 14)}</span>`;
    if (rank === 2 || rank === 3) return `<span class="wall-rank-pill top-${rank}">#${rank}</span>`;
    return `<span class="wall-rank-pill">#${rank}</span>`;
  }

  function renderLeaderboardRows(rows, metricKey, unitKey, currentUserId = null) {
    const { t } = window.RabbitI18n;
    if (!rows || rows.length === 0) {
      return `<p style="color:var(--text-muted);font-size:0.88rem;padding:8px 0;">${escapeHtml(t('rank_empty'))}</p>`;
    }
    return `
      <div class="rank-list">
        ${rows
          .map((r) => {
            const isMe = currentUserId && Number(r.id) === Number(currentUserId);
            return `
              <div class="rank-row ${isMe ? 'me' : ''}">
                <span class="wall-rank">${medalForRank(r.rank)}</span>
                ${renderAvatarDot(r.full_name, r.avatar_color, r.avatar_image)}
                <div style="flex:1;min-width:0;">
                  <div class="rank-name-row">
                    <strong>${escapeHtml(r.full_name)}</strong>
                    ${renderMedalBadge(r.medal, 'sm')}
                    <span class="badge badge-neutral">${escapeHtml(t('role_class_prefix', { cls: r.grade_class || '-' }))}</span>
                    ${
                      r.clan_name
                        ? `<span class="badge" style="background:${escapeHtml(r.clan_badge_color || '#1F4D3A')}18;color:${escapeHtml(r.clan_badge_color || '#1F4D3A')};">${escapeHtml(r.clan_name)}</span>`
                        : ''
                    }
                  </div>
                  ${
                    metricKey === 'points'
                      ? `<div class="clan-sub-line" style="margin-top:2px;"><span>${escapeHtml(t('rank_unit_books', { count: r.books_finished || 0 }))}</span><span>·</span><span>${escapeHtml(t('rank_unit_pages', { count: r.pages_read || 0 }))}</span>${(r.library_visits_count || r.class_visits_count) ? `<span>·</span><span>${escapeHtml(t('lib_visit_stat', { count: r.library_visits_count || r.class_visits_count }))}</span>` : ''}</div>`
                      : ''
                  }
                </div>
                <span class="badge ${metricKey === 'points' || metricKey === 'books_finished' ? 'badge-green' : 'badge-orange'} rank-score-pill">
                  ${escapeHtml(t(unitKey, { count: r[metricKey] || 0 }))}
                </span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderDualStudentLeaderboards({ topByBooks = [], topByPages = [], topByPoints = [], currentUserId = null }) {
    const { t } = window.RabbitI18n;
    const usePoints = Boolean((topByPoints && topByPoints.length) || (topByPages && topByPages[0] && topByPages[0].points !== undefined));
    const pointRows = topByPoints && topByPoints.length ? topByPoints : topByPages;
    return `
      <div class="ranking-dual-grid">
        <div class="card card-pad">
          <h3 class="rank-card-title section-heading-row">${svgIcon('award', 18)} <span>${escapeHtml(t(usePoints ? 'rank_by_points' : 'rank_board_pages'))}</span></h3>
          ${renderLeaderboardRows(pointRows, usePoints ? 'points' : 'pages_read', usePoints ? 'rank_unit_points' : 'rank_unit_pages', currentUserId)}
        </div>
        <div class="card card-pad">
          <h3 class="rank-card-title section-heading-row">${svgIcon('book', 18)} <span>${escapeHtml(t('rank_board_books'))}</span></h3>
          ${renderLeaderboardRows(topByBooks, 'books_finished', 'rank_unit_books', currentUserId)}
        </div>
      </div>
    `;
  }

  function renderClanLeaderboardCards({ clans = [], myClanId = null, renderActions = null }) {
    const { t } = window.RabbitI18n;
    if (!clans || clans.length === 0) {
      return `<div class="card empty-state"><h4>${escapeHtml(t('clan_empty_directory'))}</h4></div>`;
    }
    return `
      <div class="clan-list">
        ${clans
          .map((c) => {
            const isMine = myClanId && Number(c.id) === Number(myClanId);
            const actionHtml = renderActions ? renderActions(c, isMine) : '';
            return `
              <article class="card clan-card ${isMine ? 'mine' : ''}">
                ${renderClanEmblem(c.name, c.badge_color, c.avatar_image)}
                <div style="flex:1;min-width:0;">
                  <div class="clan-card-head">
                    <div>
                      <div class="clan-name-line">
                        <span class="clan-rank-tag">${medalForRank(c.rank)}</span>
                        <strong>${escapeHtml(c.name)}</strong>
                        ${renderMedalBadge(c.medal, 'md')}
                        ${isMine ? `<span class="badge badge-success">✓ Klan</span>` : ''}
                      </div>
                      <div class="clan-sub-line">
                        <span>${escapeHtml(t('clan_leader_label', { name: c.leader_name }))}</span>
                        <span>·</span>
                        <span>${escapeHtml(t('clan_members_stat', { count: c.member_count, active: c.active_members }))}</span>
                      </div>
                    </div>
                    ${actionHtml ? `<div class="clan-card-actions">${actionHtml}</div>` : ''}
                  </div>
                  ${c.description ? `<p class="clan-desc">${escapeHtml(c.description)}</p>` : ''}
                  <div class="clan-metrics-row">
                    <span class="badge badge-green">${svgIcon('award', 13)} ${escapeHtml(t('rank_unit_points', { count: c.total_points || 0 }))}</span>
                    <span class="badge badge-orange">${svgIcon('bookOpen', 13)} ${escapeHtml(t('rank_unit_pages', { count: c.total_pages }))}</span>
                    <span class="badge badge-neutral">${svgIcon('book', 13)} ${escapeHtml(t('rank_unit_books', { count: c.total_books_finished }))}</span>
                    <span class="badge badge-neutral">${escapeHtml(t('clan_avg_stat', { avg: c.avg_pages_per_member }))}</span>
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderElementaryLeaderboardList({ classes = [], highlightClass = '' }) {
    const { t } = window.RabbitI18n;
    if (!classes || classes.length === 0) {
      return `<p style="color:var(--text-muted);font-size:0.88rem;">${escapeHtml(t('rank_empty'))}</p>`;
    }
    const cleanHighlight = String(highlightClass || '').trim().toLowerCase();
    return `
      <div class="rank-list">
        ${classes
          .map((c) => {
            const isMine = cleanHighlight && c.grade_class.trim().toLowerCase() === cleanHighlight;
            return `
              <div class="rank-row ${isMine ? 'me' : ''}">
                <span class="wall-rank">${medalForRank(c.rank)}</span>
                <div style="flex:1;min-width:0;">
                  <div class="rank-name-row">
                    <strong>${escapeHtml(t('role_class_prefix', { cls: c.grade_class }))}</strong>
                    ${isMine ? `<span class="badge badge-success">${escapeHtml(t('rank_sd_your_class'))}</span>` : ''}
                    <span class="badge badge-neutral">${escapeHtml(c.teacher_names)}</span>
                  </div>
                  <div class="clan-sub-line">
                    <span>${escapeHtml(t('rank_sd_active_unit', { active: c.active_students, total: c.total_students }))}</span>
                    <span>·</span>
                    <span>${escapeHtml(t('rank_sd_sessions_unit', { count: c.storytelling_sessions }))}</span>
                    <span>·</span>
                    <span>${escapeHtml(t('rank_sd_avg_unit', { avg: c.avg_pages_per_student }))}</span>
                  </div>
                </div>
                <div class="sd-rank-badges">
                  <span class="badge badge-green">${svgIcon('award', 13)} ${escapeHtml(t('rank_unit_points', { count: c.total_points || 0 }))}</span>
                  <span class="badge badge-orange">${svgIcon('bookOpen', 13)} ${escapeHtml(t('rank_unit_pages', { count: c.total_pages }))}</span>
                  <span class="badge badge-neutral">${svgIcon('book', 13)} ${escapeHtml(t('rank_unit_books', { count: c.books_finished }))}</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderTeacherLeaderboardList({ teachers = [], currentUserId = null } = {}) {
    const { t } = window.RabbitI18n;
    if (!teachers || teachers.length === 0) {
      return `<p style="color:var(--text-muted);font-size:0.88rem;padding:8px 0;">${escapeHtml(t('rank_lib_teachers_empty'))}</p>`;
    }
    return `
      <div class="rank-list">
        ${teachers
          .map((tc) => {
            const isMe = currentUserId && Number(tc.id) === Number(currentUserId);
            return `
              <div class="rank-row ${isMe ? 'me' : ''}">
                <span class="wall-rank">${medalForRank(tc.rank)}</span>
                ${renderAvatarDot(tc.full_name, tc.avatar_color, tc.avatar_image)}
                <div style="flex:1;min-width:0;">
                  <div class="rank-name-row">
                    <strong>${escapeHtml(tc.full_name)}</strong>
                    ${renderMedalBadge(tc.medal, 'sm')}
                    <span class="badge badge-neutral">${escapeHtml(tc.grade_class ? t('role_teacher_prefix', { cls: tc.grade_class }) : t('role_teacher_short'))}</span>
                  </div>
                  <div class="clan-sub-line" style="margin-top:2px;">
                    <span>${escapeHtml(t('rank_unit_books', { count: tc.books_finished || 0 }))}</span>
                    <span>·</span>
                    <span>${escapeHtml(t('rank_unit_pages', { count: tc.pages_read || 0 }))}</span>
                    ${(tc.library_visits_count || tc.class_visits_count) ? `<span>·</span><span>${escapeHtml(t('lib_visit_stat', { count: tc.library_visits_count || tc.class_visits_count }))}</span>` : ''}
                  </div>
                </div>
                <span class="badge badge-green rank-score-pill">
                  ${escapeHtml(t('rank_unit_points', { count: tc.points || 0 }))}
                </span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderElementaryGradeBoard({
    classes = [],
    byGrade = [],
    highlightClass = '',
    mode = 'all',
    selectedGrade = 1,
    modeAttr = 'data-sd-mode',
    gradeAttr = 'data-sd-grade',
  }) {
    const { t } = window.RabbitI18n;
    const activeMode = mode === 'grade' ? 'grade' : 'all';
    const availableGrades = [1, 2, 3, 4, 5, 6];
    const currentGradeObj = byGrade.find((g) => Number(g.grade) === Number(selectedGrade)) || null;
    const gradeClasses = currentGradeObj
      ? currentGradeObj.classes.map((c) => ({ ...c, rank: c.grade_rank || c.rank }))
      : [];

    return `
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div class="segmented" style="max-width:440px;">
            <button type="button" class="${activeMode === 'all' ? 'active' : ''}" ${modeAttr}="all">
              ${escapeHtml(t('rank_sd_view_all'))}
            </button>
            <button type="button" class="${activeMode === 'grade' ? 'active' : ''}" ${modeAttr}="grade">
              ${escapeHtml(t('rank_sd_view_grade'))}
            </button>
          </div>
        </div>
        ${
          activeMode === 'grade'
            ? `
              <div class="grade-filter-pills">
                ${availableGrades
                  .map(
                    (g) => `
                  <button type="button" class="grade-pill-btn ${Number(selectedGrade) === g ? 'active' : ''}" ${gradeAttr}="${g}">
                    ${escapeHtml(t('rank_sd_grade_pill', { n: g }))}
                  </button>
                `
                  )
                  .join('')}
              </div>
              <div class="sd-board-fade">
                ${
                  gradeClasses.length === 0
                    ? `<p style="color:var(--text-muted);font-size:0.88rem;padding:8px 0;">${escapeHtml(t('rank_sd_grade_empty', { n: selectedGrade }))}</p>`
                    : renderElementaryLeaderboardList({ classes: gradeClasses, highlightClass })
                }
              </div>
            `
            : `<div class="sd-board-fade">${renderElementaryLeaderboardList({ classes, highlightClass })}</div>`
        }
      </div>
    `;
  }

  function renderFeedNarrativeHtml(item) {
    const { t } = window.RabbitI18n;
    if (!item) return '';
    const refl = String(item.reflection || '').trim();
    if (item.feed_type === 'teacher_session' || item.activity_mode === 'storytelling') {
      return `<p class="journal-reflection">${escapeHtml(refl || t('logged_no_note'))}</p>`;
    }
    const name = item.student_name || '';
    const title = item.book_title || '';
    const pageFrom = Number(item.page_from) || 0;
    const pageTo = Number(item.page_to) || 0;
    const pagesRead = Number(item.pages_read) || 0;
    const isNewBook =
      item.activity_mode === 'new_book' ||
      (pageFrom === 0 && pagesRead > 0 && item.activity_mode !== 'library_visit');

    let summary;
    if (isNewBook) {
      summary =
        pagesRead > 0
          ? t('feed_narrative_new_book', { name, title, pages: pagesRead })
          : t('feed_narrative_new_book_zero', { name, title });
    } else if (pagesRead > 0) {
      summary = t('feed_narrative_continue_pages', {
        name,
        title,
        pages: pagesRead,
        from: pageFrom,
        to: pageTo,
      });
    } else {
      summary = t('feed_narrative_continue_review', { name, title, to: pageTo });
    }

    return `
      <p class="journal-narrative">${escapeHtml(summary)}</p>
      ${refl ? `<p class="journal-reflection">“${escapeHtml(refl)}”</p>` : ''}
    `;
  }

  const READING_TARGET_PRESETS = {
    personal: [
      { id: 'light', labelKey: 'target_preset_light', daily_goal_pages: 10, weekly_goal_pages: 60, monthly_goal_books: 1, yearly_goal_books: 12 },
      { id: 'regular', labelKey: 'target_preset_regular', daily_goal_pages: 15, weekly_goal_pages: 100, monthly_goal_books: 2, yearly_goal_books: 24 },
      { id: 'challenge', labelKey: 'target_preset_challenge', daily_goal_pages: 30, weekly_goal_pages: 200, monthly_goal_books: 4, yearly_goal_books: 40 },
    ],
    class: [
      { id: 'light', labelKey: 'target_preset_light', daily_goal_pages: 8, weekly_goal_pages: 40, monthly_goal_books: 1, yearly_goal_books: 12 },
      { id: 'regular', labelKey: 'target_preset_regular', daily_goal_pages: 10, weekly_goal_pages: 60, monthly_goal_books: 2, yearly_goal_books: 20 },
      { id: 'challenge', labelKey: 'target_preset_challenge', daily_goal_pages: 20, weekly_goal_pages: 120, monthly_goal_books: 3, yearly_goal_books: 30 },
    ],
  };

  function normalizeTargetsObj(raw = {}, fallback = {}) {
    return {
      daily_goal_pages: Number(raw.daily_goal_pages) || Number(fallback.daily_goal_pages) || 15,
      weekly_goal_pages: Number(raw.weekly_goal_pages) || Number(fallback.weekly_goal_pages) || 100,
      monthly_goal_books: Number(raw.monthly_goal_books) || Number(fallback.monthly_goal_books) || 2,
      yearly_goal_books: Number(raw.yearly_goal_books) || Number(fallback.yearly_goal_books) || 24,
    };
  }

  function renderReadingTargetsPanel({
    title,
    subtitle,
    targets = {},
    stats = {},
    editButtonId = 'btn-edit-goal',
    classTarget = null,
    compact = false,
  }) {
    const { t } = window.RabbitI18n;
    const tgt = normalizeTargetsObj(targets);
    const metrics = [
      {
        label: t('target_daily_pages_lbl'),
        done: Number(stats.pages_today) || 0,
        goal: tgt.daily_goal_pages,
        unit: t('target_unit_pages'),
      },
      {
        label: t('target_weekly_pages_lbl'),
        done: Number(stats.pages_this_week) || 0,
        goal: tgt.weekly_goal_pages,
        unit: t('target_unit_pages'),
      },
      {
        label: t('target_monthly_books_lbl'),
        done: Number(stats.books_finished_this_month) || 0,
        goal: tgt.monthly_goal_books,
        unit: t('target_unit_books'),
      },
      {
        label: t('target_yearly_books_lbl'),
        done: Number(stats.books_finished_this_year) || 0,
        goal: tgt.yearly_goal_books,
        unit: t('target_unit_books'),
      },
    ];

    const classStripHtml = classTarget
      ? `
        <div class="target-class-strip">
          <div class="target-class-strip-head">
            <strong>${svgIcon('school', 14)} <span>${escapeHtml(t('target_class_strip_title', { cls: classTarget.grade_class || '-' }))}</span></strong>
            ${
              classTarget.updated_by_name
                ? `<span class="target-class-strip-by">${escapeHtml(t('target_class_strip_by', { teacher: classTarget.updated_by_name }))}</span>`
                : ''
            }
          </div>
          <div class="target-class-chips">
            <span class="badge ${Number(stats.pages_today || 0) >= Number(classTarget.daily_goal_pages || 10) ? 'badge-success' : 'badge-neutral'}">
              ${Number(stats.pages_today || 0)}/${Number(classTarget.daily_goal_pages || 10)} ${escapeHtml(t('target_unit_pages'))}/hr
            </span>
            <span class="badge ${Number(stats.pages_this_week || 0) >= Number(classTarget.weekly_goal_pages || 60) ? 'badge-success' : 'badge-neutral'}">
              ${Number(stats.pages_this_week || 0)}/${Number(classTarget.weekly_goal_pages || 60)} ${escapeHtml(t('target_unit_pages'))}/mgg
            </span>
            <span class="badge ${Number(stats.books_finished_this_month || 0) >= Number(classTarget.monthly_goal_books || 2) ? 'badge-success' : 'badge-neutral'}">
              ${Number(stats.books_finished_this_month || 0)}/${Number(classTarget.monthly_goal_books || 2)} ${escapeHtml(t('target_unit_books'))}/bln
            </span>
            <span class="badge ${Number(stats.books_finished_this_year || 0) >= Number(classTarget.yearly_goal_books || 20) ? 'badge-success' : 'badge-neutral'}">
              ${Number(stats.books_finished_this_year || 0)}/${Number(classTarget.yearly_goal_books || 20)} ${escapeHtml(t('target_unit_books'))}/thn
            </span>
          </div>
        </div>
      `
      : '';

    return `
      <section class="card target-panel ${compact ? 'compact' : ''}">
        <div class="target-panel-head">
          <div>
            <h3 class="section-heading-row" style="margin:0;font-size:${compact ? '0.96rem' : '1.04rem'};">
              ${svgIcon('target', 17)} <span>${escapeHtml(title || t('target_panel_title'))}</span>
            </h3>
            ${subtitle ? `<p class="target-panel-sub">${escapeHtml(subtitle)}</p>` : ''}
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="${escapeHtml(editButtonId)}">
            ${svgIcon('edit', 13)} <span>${escapeHtml(t('goal_edit_btn'))}</span>
          </button>
        </div>
        <div class="target-metrics-grid">
          ${metrics
            .map((m) => {
              const safeGoal = Math.max(1, m.goal);
              const pct = Math.min(100, Math.round((m.done / safeGoal) * 100));
              const met = m.done >= safeGoal;
              return `
                <div class="target-metric-card ${met ? 'met' : ''}">
                  <div class="target-metric-top">
                    <span class="target-metric-lbl">${escapeHtml(m.label)}</span>
                    <span class="target-metric-pct ${met ? 'met' : ''}">${met ? '✓ ' : ''}${pct}%</span>
                  </div>
                  <div class="target-metric-val">
                    <strong>${m.done}</strong><span>/ ${m.goal} ${escapeHtml(m.unit)}</span>
                  </div>
                  <div class="progress-track" style="height:6px;">
                    <div class="progress-fill ${met ? 'finished' : ''}" style="width:${pct}%"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
        ${classStripHtml}
      </section>
    `;
  }

  function renderTeacherClassTargetPanel({
    gradeClass,
    classTarget = {},
    summary = {},
    editButtonId = 'btn-t-edit-class-goal',
  }) {
    const { t } = window.RabbitI18n;
    const tgt = normalizeTargetsObj(classTarget, {
      daily_goal_pages: 10,
      weekly_goal_pages: 60,
      monthly_goal_books: 2,
      yearly_goal_books: 20,
    });
    const total = Number(summary.total_students) || 0;
    const items = [
      { label: t('target_daily_pages_lbl'), goalText: `${tgt.daily_goal_pages} ${t('target_unit_pages')}`, met: Number(summary.students_met_daily) || 0 },
      { label: t('target_weekly_pages_lbl'), goalText: `${tgt.weekly_goal_pages} ${t('target_unit_pages')}`, met: Number(summary.students_met_weekly) || 0 },
      { label: t('target_monthly_books_lbl'), goalText: `${tgt.monthly_goal_books} ${t('target_unit_books')}`, met: Number(summary.students_met_monthly_books) || 0 },
      { label: t('target_yearly_books_lbl'), goalText: `${tgt.yearly_goal_books} ${t('target_unit_books')}`, met: Number(summary.students_met_yearly_books) || 0 },
    ];
    return `
      <section class="card target-panel">
        <div class="target-panel-head">
          <div>
            <h3 class="section-heading-row" style="margin:0;font-size:1.02rem;">
              ${svgIcon('target', 17)} <span>${escapeHtml(t('target_class_panel_title', { cls: gradeClass || '-' }))}</span>
            </h3>
            <p class="target-panel-sub">
              ${escapeHtml(
                classTarget.is_configured
                  ? t('target_class_panel_sub', { cls: gradeClass || '-' })
                  : t('target_class_default_hint')
              )}
            </p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="${escapeHtml(editButtonId)}">
            ${svgIcon('edit', 13)} <span>${escapeHtml(t('target_class_edit_btn'))}</span>
          </button>
        </div>
        <div class="target-metrics-grid">
          ${items
            .map((item) => {
              const pct = total ? Math.min(100, Math.round((item.met / total) * 100)) : 0;
              return `
                <div class="target-metric-card">
                  <div class="target-metric-top">
                    <span class="target-metric-lbl">${escapeHtml(item.label)}</span>
                    <span class="target-metric-pct">${pct}%</span>
                  </div>
                  <div class="target-metric-val"><strong>${escapeHtml(item.goalText)}</strong></div>
                  <div class="progress-track" style="height:6px;margin-bottom:4px;">
                    <div class="progress-fill" style="width:${pct}%"></div>
                  </div>
                  <div style="font-size:0.74rem;color:var(--text-muted);">
                    ${escapeHtml(t('target_class_met_count', { met: item.met, total }))}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  function openReadingTargetsModal({
    mode = 'personal',
    endpoint,
    initialTargets = {},
    title = '',
    gradeClass = '',
    onSaved,
  }) {
    const { t } = window.RabbitI18n;
    const presets = READING_TARGET_PRESETS[mode] || READING_TARGET_PRESETS.personal;
    const cur = normalizeTargetsObj(
      initialTargets,
      mode === 'class' ? READING_TARGET_PRESETS.class[1] : READING_TARGET_PRESETS.personal[1]
    );
    const modalTitle =
      title ||
      (mode === 'class' ? t('target_class_modal_title', { cls: gradeClass || '-' }) : t('goal_modal_title'));

    openModal({
      title: modalTitle,
      bodyHtml: `
        <form id="reading-targets-form" class="form-grid">
          <div id="rt-err" class="form-error" style="display:none"></div>
          <div>
            <div style="font-size:0.82rem;font-weight:700;color:var(--text-muted);margin-bottom:8px;">
              ${escapeHtml(t('target_presets_lbl'))}
            </div>
            <div class="target-preset-row">
              ${presets
                .map(
                  (p) => `
                <button type="button" class="target-preset-btn" data-rt-preset="${p.id}">
                  <strong>${escapeHtml(t(p.labelKey))}</strong>
                  <small>${p.daily_goal_pages} hal/hr · ${p.weekly_goal_pages} hal/mgg · ${p.monthly_goal_books} buku/bln · ${p.yearly_goal_books} buku/thn</small>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
          <div class="target-form-grid">
            <div class="field">
              <label for="rt-daily">${escapeHtml(t('target_inp_daily'))}</label>
              <input id="rt-daily" class="input" type="number" min="1" max="1000" required value="${cur.daily_goal_pages}" />
            </div>
            <div class="field">
              <label for="rt-weekly">${escapeHtml(t('target_inp_weekly'))}</label>
              <input id="rt-weekly" class="input" type="number" min="5" max="5000" required value="${cur.weekly_goal_pages}" />
            </div>
            <div class="field">
              <label for="rt-monthly-books">${escapeHtml(t('target_inp_monthly_books'))}</label>
              <input id="rt-monthly-books" class="input" type="number" min="1" max="100" required value="${cur.monthly_goal_books}" />
            </div>
            <div class="field">
              <label for="rt-yearly-books">${escapeHtml(t('target_inp_yearly_books'))}</label>
              <input id="rt-yearly-books" class="input" type="number" min="1" max="500" required value="${cur.yearly_goal_books}" />
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_changes'))}</button>
          </div>
        </form>
      `,
      onMount: (body, close) => {
        const errBox = body.querySelector('#rt-err');
        const dailyInp = body.querySelector('#rt-daily');
        const weeklyInp = body.querySelector('#rt-weekly');
        const mBooksInp = body.querySelector('#rt-monthly-books');
        const yBooksInp = body.querySelector('#rt-yearly-books');

        const syncPresetHighlight = () => {
          const d = Number.parseInt(dailyInp.value, 10);
          const w = Number.parseInt(weeklyInp.value, 10);
          const m = Number.parseInt(mBooksInp.value, 10);
          const y = Number.parseInt(yBooksInp.value, 10);
          body.querySelectorAll('[data-rt-preset]').forEach((btn) => {
            const p = presets.find((item) => item.id === btn.dataset.rtPreset);
            const active =
              p &&
              d === p.daily_goal_pages &&
              w === p.weekly_goal_pages &&
              m === p.monthly_goal_books &&
              y === p.yearly_goal_books;
            btn.classList.toggle('active', Boolean(active));
          });
        };
        syncPresetHighlight();

        body.querySelectorAll('[data-rt-preset]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const p = presets.find((item) => item.id === btn.dataset.rtPreset);
            if (!p) return;
            dailyInp.value = p.daily_goal_pages;
            weeklyInp.value = p.weekly_goal_pages;
            mBooksInp.value = p.monthly_goal_books;
            yBooksInp.value = p.yearly_goal_books;
            syncPresetHighlight();
          });
        });
        [dailyInp, weeklyInp, mBooksInp, yBooksInp].forEach((inp) =>
          inp.addEventListener('input', syncPresetHighlight)
        );

        body.querySelector('#reading-targets-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.style.display = 'none';
          try {
            const res = await apiFetch(endpoint, {
              method: 'PATCH',
              body: {
                daily_goal_pages: Number.parseInt(dailyInp.value, 10),
                weekly_goal_pages: Number.parseInt(weeklyInp.value, 10),
                monthly_goal_books: Number.parseInt(mBooksInp.value, 10),
                yearly_goal_books: Number.parseInt(yBooksInp.value, 10),
              },
            });
            showToast(
              mode === 'class'
                ? t('target_class_saved_toast', { cls: gradeClass || '-' })
                : t('goal_saved_toast')
            );
            close();
            if (onSaved) await onSaved(res);
          } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        });
      },
    });
  }

  function formatClockMmSs(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function formatReadableDuration(totalSec) {
    const isId = window.RabbitI18n.getLang() === 'id';
    const s = Math.max(0, Math.round(Number(totalSec) || 0));
    if (s < 60) return isId ? `${s} dtk` : `${s}s`;
    const mins = Math.floor(s / 60);
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hrs > 0) {
      return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
    }
    return isId ? `${mins} mnt` : `${mins}m`;
  }

  function playSoftFocusChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.16;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.52);
      });
    } catch {
      // ignore audio context restrictions
    }
  }

  function getFocusStorageKey(user) {
    const uid = user && user.id ? user.id : 'anon';
    return `rabbit_focus_session_${uid}`;
  }

  function readSavedFocusSession(user) {
    try {
      const raw = localStorage.getItem(getFocusStorageKey(user));
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || !obj.startedAtMs || !obj.targetMs) return null;
      return obj;
    } catch {
      return null;
    }
  }

  function clearSavedFocusSession(user) {
    try {
      localStorage.removeItem(getFocusStorageKey(user));
    } catch {
      // ignore
    }
  }

  let activeFocusCleanup = null;

  function launchFocusOverlay({ user, session, onComplete }) {
    const { t } = window.RabbitI18n;
    if (activeFocusCleanup) {
      activeFocusCleanup();
      activeFocusCleanup = null;
    }
    try {
      localStorage.setItem(getFocusStorageKey(user), JSON.stringify(session));
    } catch {
      // ignore
    }

    window.__rabbitFocusActive = true;
    document.getElementById('rabbit-focus-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'rabbit-focus-overlay';
    overlay.className = 'rabbit-focus-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    const radius = 104;
    const circum = Math.round(2 * Math.PI * radius);

    overlay.innerHTML = `
      <div class="focus-shell">
        <div class="focus-top-meta">
          <span class="focus-pill">${svgIcon('bookOpen', 14)} <span>${escapeHtml(t('focus_badge'))}</span></span>
          ${session.bookTitle ? `<div class="focus-book-name">${escapeHtml(session.bookTitle)}</div>` : ''}
        </div>

        <div class="focus-clock-ring-wrap">
          <svg class="focus-ring-svg" viewBox="0 0 240 240" aria-hidden="true">
            <circle cx="120" cy="120" r="${radius}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="10" />
            <circle id="focus-ring-arc" cx="120" cy="120" r="${radius}" fill="none" stroke="#FF8A3D" stroke-width="10"
              stroke-linecap="round" stroke-dasharray="${circum}" stroke-dashoffset="0"
              transform="rotate(-90 120 120)" />
          </svg>
          <div class="focus-clock-center">
            <div class="focus-countdown" id="focus-countdown">00:00</div>
            <div class="focus-elapsed" id="focus-elapsed">${escapeHtml(t('focus_elapsed_lbl'))}: 00:00</div>
          </div>
        </div>

        <div class="focus-done-banner" id="focus-done-banner" style="display:none;">
          ✓ ${escapeHtml(t('focus_done_badge'))}
        </div>

        <div class="focus-reassure-pill">
          ${svgIcon('lock', 14)} <span>${escapeHtml(t('focus_screen_off_ok'))}</span>
        </div>

        <label class="focus-wakelock-toggle">
          <input type="checkbox" id="focus-wakelock-chk" />
          <span>${escapeHtml(t('focus_keep_awake'))}</span>
        </label>

        <div class="focus-actions">
          <button type="button" class="btn btn-accent focus-btn-finish" id="focus-btn-finish">
            <span>✓ ${escapeHtml(t('focus_btn_finish'))}</span>
          </button>
          <button type="button" class="btn focus-btn-cancel" id="focus-btn-cancel">
            ${escapeHtml(t('focus_btn_cancel'))}
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const countdownEl = overlay.querySelector('#focus-countdown');
    const elapsedEl = overlay.querySelector('#focus-elapsed');
    const arcEl = overlay.querySelector('#focus-ring-arc');
    const doneBanner = overlay.querySelector('#focus-done-banner');
    const wakeChk = overlay.querySelector('#focus-wakelock-chk');

    let wakeLockSentinel = null;
    let chimed = false;

    const releaseWakeLock = async () => {
      if (wakeLockSentinel) {
        try {
          await wakeLockSentinel.release();
        } catch {
          // ignore
        }
        wakeLockSentinel = null;
      }
    };

    const requestWakeLock = async () => {
      if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
      try {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
      } catch {
        // ignore if unsupported or battery saver active
      }
    };

    wakeChk?.addEventListener('change', () => {
      if (wakeChk.checked) requestWakeLock();
      else releaseWakeLock();
    });

    const syncClock = () => {
      const elapsedMs = Math.max(0, Date.now() - session.startedAtMs);
      const remainingMs = Math.max(0, session.targetMs - elapsedMs);
      const remainingSec = Math.ceil(remainingMs / 1000);
      const elapsedSec = Math.floor(elapsedMs / 1000);

      if (countdownEl) countdownEl.textContent = formatClockMmSs(remainingSec);
      if (elapsedEl) elapsedEl.textContent = `${t('focus_elapsed_lbl')}: ${formatClockMmSs(elapsedSec)}`;

      if (arcEl) {
        const progress = Math.min(1, elapsedMs / Math.max(1000, session.targetMs));
        arcEl.setAttribute('stroke-dashoffset', String(Math.round(circum * (1 - progress))));
        if (remainingMs === 0) arcEl.setAttribute('stroke', '#38D399');
      }

      if (remainingMs === 0) {
        if (doneBanner) doneBanner.style.display = 'inline-flex';
        if (!chimed) {
          chimed = true;
          playSoftFocusChime();
          if (navigator.vibrate) navigator.vibrate([160, 80, 160]);
        }
      }
    };

    syncClock();
    const tickTimer = setInterval(syncClock, 1000);
    const onVisChange = () => {
      syncClock();
      if (!document.hidden && wakeChk?.checked && !wakeLockSentinel) {
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('pageshow', onVisChange);

    const teardown = () => {
      clearInterval(tickTimer);
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('pageshow', onVisChange);
      releaseWakeLock();
      window.__rabbitFocusActive = false;
      overlay.remove();
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      activeFocusCleanup = null;
    };
    activeFocusCleanup = teardown;

    overlay.querySelector('#focus-btn-finish')?.addEventListener('click', () => {
      const durationSeconds = Math.max(10, Math.round((Date.now() - session.startedAtMs) / 1000));
      clearSavedFocusSession(user);
      teardown();
      if (onComplete) {
        onComplete({
          bookId: session.bookId ? Number(session.bookId) : null,
          durationSeconds,
        });
      }
    });

    overlay.querySelector('#focus-btn-cancel')?.addEventListener('click', () => {
      if (!confirm(t('focus_confirm_cancel'))) return;
      clearSavedFocusSession(user);
      teardown();
    });
  }

  function resumeFocusSessionIfActive({ user, onComplete } = {}) {
    if (!user || window.__rabbitFocusActive) return false;
    const saved = readSavedFocusSession(user);
    if (!saved) return false;
    launchFocusOverlay({ user, session: saved, onComplete });
    return true;
  }

  function openFocusReadSetupModal({ user, books = [], onDirectLog, onComplete } = {}) {
    const { t } = window.RabbitI18n;
    if (resumeFocusSessionIfActive({ user, onComplete })) return;

    const readingFirst = books.find((b) => b.status === 'reading') || books[0] || null;
    let selectedMin = 30;

    openModal({
      title: t('focus_choose_title'),
      bodyHtml: `
        <div style="display:grid;gap:14px;">
          <button type="button" class="card card-pad focus-choice-direct" id="fc-btn-direct">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;">
              <div style="display:flex;align-items:center;gap:11px;text-align:left;">
                <span class="focus-choice-ico">${svgIcon('edit', 18)}</span>
                <div>
                  <strong style="display:block;font-size:0.94rem;color:var(--text);">${escapeHtml(t('focus_opt_direct_title'))}</strong>
                  <small style="color:var(--text-muted);font-size:0.78rem;">${escapeHtml(t('focus_opt_direct_sub'))}</small>
                </div>
              </div>
              <span style="color:var(--text-muted);font-weight:700;">→</span>
            </div>
          </button>

          <form id="fc-timer-form" class="card card-pad focus-setup-card" style="display:grid;gap:12px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="focus-choice-ico primary">${svgIcon('bookOpen', 18)}</span>
              <div>
                <strong style="display:block;font-size:0.96rem;color:var(--primary);">${escapeHtml(t('focus_opt_timer_title'))}</strong>
                <small style="color:var(--text-muted);font-size:0.78rem;">${escapeHtml(t('focus_opt_timer_sub'))}</small>
              </div>
            </div>

            ${
              books.length
                ? `
              <div class="field">
                <label for="fc-book">${escapeHtml(t('focus_lbl_book'))}</label>
                <select id="fc-book" class="select">
                  <option value="">${escapeHtml(t('focus_opt_pick_later'))}</option>
                  ${books
                    .map(
                      (b) => `
                    <option value="${b.id}" ${readingFirst && b.id === readingFirst.id ? 'selected' : ''}>
                      ${escapeHtml(b.title)} (${b.current_page}/${b.total_pages})
                    </option>
                  `
                    )
                    .join('')}
                </select>
              </div>
            `
                : ''
            }

            <div class="field">
              <label>${escapeHtml(t('focus_lbl_duration'))}</label>
              <div class="focus-duration-pills">
                ${[15, 30, 45, 60]
                  .map(
                    (m) => `
                  <button type="button" class="focus-min-pill ${m === selectedMin ? 'active' : ''}" data-fc-min="${m}">
                    ${m} ${window.RabbitI18n.getLang() === 'id' ? 'mnt' : 'min'}
                  </button>
                `
                  )
                  .join('')}
              </div>
              <div style="display:flex;align-items:center;gap:8px;margin-top:8px;">
                <input id="fc-custom-min" class="input" type="number" min="5" max="180" value="${selectedMin}" style="max-width:120px;" />
                <span class="field-hint">${escapeHtml(t('focus_custom_min'))}</span>
              </div>
            </div>

            <div class="focus-dnd-note">
              ${svgIcon('bell', 15)} <span>${escapeHtml(t('focus_dnd_tip'))}</span>
            </div>

            <button type="submit" class="btn btn-accent" style="width:100%;">
              ${svgIcon('bookOpen', 16)} <span>${escapeHtml(t('focus_btn_start'))}</span>
            </button>
          </form>
        </div>
      `,
      onMount: (body, close) => {
        body.querySelector('#fc-btn-direct')?.addEventListener('click', () => {
          close();
          if (onDirectLog) onDirectLog();
        });

        const customInp = body.querySelector('#fc-custom-min');
        const syncPills = (val) => {
          body.querySelectorAll('[data-fc-min]').forEach((btn) => {
            btn.classList.toggle('active', Number(btn.dataset.fcMin) === Number(val));
          });
        };

        body.querySelectorAll('[data-fc-min]').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedMin = Number(btn.dataset.fcMin);
            if (customInp) customInp.value = selectedMin;
            syncPills(selectedMin);
          });
        });

        customInp?.addEventListener('input', () => {
          const parsed = Number.parseInt(customInp.value, 10);
          if (Number.isInteger(parsed)) syncPills(parsed);
        });

        body.querySelector('#fc-timer-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const mins = Math.max(5, Math.min(180, Number.parseInt(customInp?.value || '30', 10) || 30));
          const bookSel = body.querySelector('#fc-book');
          const bookId = bookSel && bookSel.value ? Number(bookSel.value) : null;
          const bookObj = bookId ? books.find((b) => Number(b.id) === bookId) : null;

          close();
          if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {});
          }
          launchFocusOverlay({
            user,
            session: {
              userId: user?.id || null,
              role: user?.role || 'student',
              bookId,
              bookTitle: bookObj ? bookObj.title : '',
              targetMinutes: mins,
              targetMs: mins * 60 * 1000,
              startedAtMs: Date.now(),
            },
            onComplete,
          });
        });
      },
    });
  }

  return {
    escapeHtml,
    initials,
    formatDate,
    todayISO,
    rabbitLogoImg,
    svgIcon,
    compressImageElement,
    compressImageFile,
    renderBookThumb,
    renderAvatarDot,
    renderClanEmblem,
    renderPhotoCaptureMarkup,
    bindPhotoCaptureControls,
    DEFAULT_CHILD_REACTION,
    renderChildReactionPicker,
    bindChildReactionPicker,
    renderSourceBadge,
    renderFeedNarrativeHtml,
    renderPeerCommentBox,
    openPeerCommentModal,
    renderActivitySocialSection,
    bindActivitySocialEvents,
    openEditProfileModal,
    renderPeriodFilterPills,
    renderDualStudentLeaderboards,
    renderClanLeaderboardCards,
    renderElementaryLeaderboardList,
    renderElementaryGradeBoard,
    renderTeacherLeaderboardList,
    apiFetch,
    startLoading,
    stopLoading,
    stopLiveActivityMonitors,
    flashLoader,
    initLazyReflections,
    resetLazyCount,
    showToast,
    openModal,
    openSubModal,
    openChangePasswordModal,
    renderTopbar,
    bindTopbarEvents,
    renderRightProfileCard,
    renderRightProgressCard,
    renderReadingTargetsPanel,
    renderTeacherClassTargetPanel,
    openReadingTargetsModal,
    renderMedalBadge,
    renderBadgeArtwork,
    renderTieredBadgesSection,
    renderHeroIllustration,
    renderWeeklyBarChart,
    celebrateMilestone,
    renderAppShell,
    bindAppShell,
    renderMobileSwitchPill,
    bindMobileSwitchAndSwipe,
    renderMobileMenuGrid,
    renderMobileFirstStepBanner,
    renderMobileSubpageBar,
    renderMobileQuoteCompact,
    renderMobileSettingsView,
    bindMobileSettingsView,
    openPwaInstallModal,
    startOnboardingTour,
    maybeStartOnboardingTour,
    renderCollapseCard,
    bindCollapseCards,
    openFocusReadSetupModal,
    resumeFocusSessionIfActive,
    formatReadableDuration,
  };
})();

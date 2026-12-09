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
              ${escapeHtml(t('btn_take_photo'))}
            </button>
            <input id="${prefix}-cam-input" type="file" accept="image/*" capture="${escapeHtml(captureMode)}" hidden />
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
              ${escapeHtml(t('btn_upload_photo'))}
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
                  ? `<button type="button" class="btn btn-secondary btn-sm" id="${prefix}-edit-crop-btn">${escapeHtml(t('btn_adjust_zoom'))}</button>`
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
        const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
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
    return `<span class="badge badge-library">${escapeHtml(window.RabbitI18n.t('badge_school_library'))}</span>`;
  }

  function renderPeerCommentBox(post, currentUser, canRemove) {
    if (!post.peer_comment) return '';
    const authorName = post.peer_comment_author || 'Club Member';
    const cls = post.peer_comment_class ? ` · ${window.RabbitI18n.t('role_class_prefix', { cls: post.peer_comment_class })}` : '';
    return `
      <div class="peer-reply">
        <div class="peer-reply-head">
          <div class="peer-reply-label">
            <span>💬</span>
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
      initialCount = 1,
      stepCount = 1,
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
      sentinel.innerHTML = `
        <div class="lazy-sentinel-meta">${escapeHtml(
          t('lazy_showing_status', { shown, total: items.length })
        )}</div>
        <button type="button" class="btn btn-secondary btn-sm lazy-next-btn">
          <span>↓</span>
          <span>${escapeHtml(t('lazy_btn_next'))}</span>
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
      body: options.body ? JSON.stringify(options.body) : undefined,
    };

    startLoading(options.loadingText);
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
      return data;
    } finally {
      stopLoading();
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

  function openModal({ title, bodyHtml, wide = false, onMount, onClose }) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" data-close-backdrop="true">
        <div class="modal-panel${wide ? ' wide' : ''}" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h3>${escapeHtml(title)}</h3>
            <button type="button" class="btn btn-ghost btn-sm" data-close-modal="true" aria-label="Close">✕</button>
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

    root.querySelector('[data-close-modal]').addEventListener('click', close);
    root.querySelector('[data-close-backdrop]').addEventListener('click', (e) => {
      if (e.target.dataset.closeBackdrop === 'true') close();
    });

    if (onMount) {
      onMount(root.querySelector('.modal-body'), close);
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
                <input id="prof-class" class="input" type="text" required maxlength="24" value="${escapeHtml(user.grade_class || '')}" />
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
            if (clsEl) payload.grade_class = clsEl.value;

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
    const pwBtn = container.querySelector('#btn-change-pw');
    const outBtn = container.querySelector('#btn-logout');
    if (profBtn && activeUser) profBtn.addEventListener('click', () => openEditProfileModal(activeUser));
    if (chipBtn && activeUser) chipBtn.addEventListener('click', () => openEditProfileModal(activeUser));
    if (pwBtn) pwBtn.addEventListener('click', openChangePasswordModal);
    if (outBtn) {
      outBtn.addEventListener('click', async () => {
        await apiFetch('/api/auth/logout', { method: 'POST' });
        onLogout();
      });
    }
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
    if (rank === 1) return '🏆';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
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
                    <span class="badge badge-neutral">${escapeHtml(t('role_class_prefix', { cls: r.grade_class || '-' }))}</span>
                    ${
                      r.clan_name
                        ? `<span class="badge" style="background:${escapeHtml(r.clan_badge_color || '#1F4D3A')}18;color:${escapeHtml(r.clan_badge_color || '#1F4D3A')};">${escapeHtml(r.clan_name)}</span>`
                        : ''
                    }
                  </div>
                </div>
                <span class="badge ${metricKey === 'books_finished' ? 'badge-green' : 'badge-orange'} rank-score-pill">
                  ${escapeHtml(t(unitKey, { count: r[metricKey] || 0 }))}
                </span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderDualStudentLeaderboards({ topByBooks = [], topByPages = [], currentUserId = null }) {
    const { t } = window.RabbitI18n;
    return `
      <div class="ranking-dual-grid">
        <div class="card card-pad">
          <h3 class="rank-card-title">📚 ${escapeHtml(t('rank_board_books'))}</h3>
          ${renderLeaderboardRows(topByBooks, 'books_finished', 'rank_unit_books', currentUserId)}
        </div>
        <div class="card card-pad">
          <h3 class="rank-card-title">📖 ${escapeHtml(t('rank_board_pages'))}</h3>
          ${renderLeaderboardRows(topByPages, 'pages_read', 'rank_unit_pages', currentUserId)}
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
                    <span class="badge badge-orange">📖 ${escapeHtml(t('rank_unit_pages', { count: c.total_pages }))}</span>
                    <span class="badge badge-green">📚 ${escapeHtml(t('rank_unit_books', { count: c.total_books_finished }))}</span>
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
                  <span class="badge badge-orange">📖 ${escapeHtml(t('rank_unit_pages', { count: c.total_pages }))}</span>
                  <span class="badge badge-green">📚 ${escapeHtml(t('rank_unit_books', { count: c.books_finished }))}</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  return {
    escapeHtml,
    initials,
    formatDate,
    todayISO,
    rabbitLogoImg,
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
    renderPeerCommentBox,
    openPeerCommentModal,
    openEditProfileModal,
    renderPeriodFilterPills,
    renderDualStudentLeaderboards,
    renderClanLeaderboardCards,
    renderElementaryLeaderboardList,
    apiFetch,
    startLoading,
    stopLoading,
    flashLoader,
    initLazyReflections,
    resetLazyCount,
    showToast,
    openModal,
    openChangePasswordModal,
    renderTopbar,
    bindTopbarEvents,
  };
})();

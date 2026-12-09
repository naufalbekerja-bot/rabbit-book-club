window.RabbitStudentView = (() => {
  const {
    escapeHtml,
    initials,
    formatDate,
    todayISO,
    renderBookThumb,
    renderSourceBadge,
    renderPeerCommentBox,
    openPeerCommentModal,
    compressImageElement,
    compressImageFile,
    apiFetch,
    initLazyReflections,
    resetLazyCount,
    showToast,
    openModal,
    renderTopbar,
    bindTopbarEvents,
  } = window.RabbitUI;
  const { t, translateTag, translateDay } = window.RabbitI18n;

  const SPINE_COLORS = ['#1F4D3A', '#D96B27', '#2E6F95', '#7B4B94', '#B84A39', '#3A7D44', '#8C5E3C'];
  const TAG_OPTIONS = [
    'Reflection',
    'Favorite Quote',
    'Club Discussion Idea',
    'Plot Twist',
    'New Vocabulary',
    'Book Finished',
  ];

  function statusBadge(status) {
    if (status === 'finished') return { text: t('status_finished'), cls: 'badge-success' };
    if (status === 'want_to_read') return { text: t('status_want_to_read'), cls: 'badge-neutral' };
    return { text: t('status_reading'), cls: 'badge-orange' };
  }

  function render(root, user, clubInfo, onLogout) {
    let state = { stats: null, books: [], logs: [], feedPosts: [] };
    let studentTab = sessionStorage.getItem('rabbit_student_tab') || 'journal';
    let shelfFilter = 'all';
    let feedQuery = '';
    let feedSourceFilter = 'all';

    async function load() {
      const [dash, feed] = await Promise.all([
        apiFetch('/api/student/dashboard'),
        apiFetch('/api/club/feed'),
      ]);
      state = {
        ...dash,
        feedPosts: feed.posts || [],
      };
      draw();
    }

    function openBookModal(existingBook = null) {
      const isEdit = Boolean(existingBook);
      let selectedColor = existingBook ? existingBook.cover_color : SPINE_COLORS[0];
      let coverImage = existingBook ? existingBook.cover_image || '' : '';
      let activeStream = null;
      let scanStream = null;
      let scanTimer = null;

      function stopCamera() {
        if (activeStream) {
          activeStream.getTracks().forEach((tr) => tr.stop());
          activeStream = null;
        }
      }

      function stopBarcodeScan() {
        if (scanTimer) {
          clearInterval(scanTimer);
          scanTimer = null;
        }
        if (scanStream) {
          scanStream.getTracks().forEach((tr) => tr.stop());
          scanStream = null;
        }
      }

      function stopAllMedia() {
        stopCamera();
        stopBarcodeScan();
      }

      const supportsLiveCam = Boolean(
        navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'
      );

      openModal({
        title: isEdit ? t('modal_edit_book') : t('modal_add_book'),
        onClose: stopAllMedia,
        bodyHtml: `
          <form id="book-form" class="form-grid">
            <div id="book-err" class="form-error" style="display:none"></div>

            <div class="isbn-box">
              <label for="b-isbn" style="font-size:0.84rem;font-weight:700;color:var(--primary);">${escapeHtml(t('lbl_isbn_lookup'))}</label>
              <div class="isbn-row">
                <input id="b-isbn" class="input" type="text" maxlength="20" value="${escapeHtml(existingBook?.isbn || '')}" placeholder="${escapeHtml(t('ph_isbn'))}" />
                <button type="button" class="btn btn-primary btn-sm" id="b-isbn-find">${escapeHtml(t('btn_find_isbn'))}</button>
                <button type="button" class="btn btn-secondary btn-sm" id="b-scan-btn">📷 ${escapeHtml(t('btn_scan_barcode'))}</button>
              </div>
              <div id="b-scan-stage" class="camera-stage" style="display:none;">
                <div style="color:#fff;font-size:0.82rem;">${escapeHtml(t('lbl_scan_pointing'))}</div>
                <video id="b-scan-video" class="camera-video" autoplay playsinline muted></video>
                <div style="display:flex;justify-content:flex-end;">
                  <button type="button" class="btn btn-secondary btn-sm" id="b-scan-stop">${escapeHtml(t('btn_stop_scan'))}</button>
                </div>
              </div>
              <span class="field-hint">${escapeHtml(t('hint_isbn'))}</span>
            </div>

            <div class="field">
              <label for="b-title">${escapeHtml(t('lbl_book_title'))}</label>
              <input id="b-title" class="input" type="text" required maxlength="140" value="${escapeHtml(existingBook?.title || '')}" placeholder="${escapeHtml(t('ph_book_title'))}" />
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="b-author">${escapeHtml(t('lbl_author'))}</label>
                <input id="b-author" class="input" type="text" maxlength="100" value="${escapeHtml(existingBook?.author || '')}" placeholder="${escapeHtml(t('ph_author'))}" />
              </div>
              <div class="field">
                <label for="b-genre">${escapeHtml(t('lbl_genre'))}</label>
                <input id="b-genre" class="input" type="text" maxlength="50" value="${escapeHtml(existingBook?.genre || 'Fiction')}" placeholder="${escapeHtml(t('ph_genre'))}" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="b-total">${escapeHtml(t('lbl_total_pages'))}</label>
                <input id="b-total" class="input" type="number" min="1" max="20000" required value="${escapeHtml(existingBook?.total_pages || '')}" placeholder="e.g. 320" />
              </div>
              <div class="field">
                <label for="b-current">${escapeHtml(t('lbl_current_page'))}</label>
                <input id="b-current" class="input" type="number" min="0" max="20000" value="${escapeHtml(existingBook?.current_page ?? 0)}" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="b-status">${escapeHtml(t('lbl_reading_status'))}</label>
                <select id="b-status" class="select">
                  <option value="reading" ${(existingBook?.status || 'reading') === 'reading' ? 'selected' : ''}>${escapeHtml(t('status_currently_reading'))}</option>
                  <option value="want_to_read" ${existingBook?.status === 'want_to_read' ? 'selected' : ''}>${escapeHtml(t('status_want_to_read'))}</option>
                  <option value="finished" ${existingBook?.status === 'finished' ? 'selected' : ''}>${escapeHtml(t('status_finished'))}</option>
                </select>
              </div>
              <div class="field">
                <label for="b-source">${escapeHtml(t('lbl_book_source'))}</label>
                <select id="b-source" class="select">
                  <option value="personal" ${(existingBook?.book_source || 'personal') === 'personal' ? 'selected' : ''}>${escapeHtml(t('source_personal'))}</option>
                  <option value="school_library" ${existingBook?.book_source === 'school_library' ? 'selected' : ''}>${escapeHtml(t('source_school_library'))}</option>
                </select>
              </div>
            </div>

            <div class="field">
              <label>${escapeHtml(t('lbl_cover_photo'))}</label>
              <div class="cover-capture-box">
                <div class="cover-capture-actions">
                  <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                    ${escapeHtml(t('btn_take_photo'))}
                    <input id="b-cam-input" type="file" accept="image/*" capture="environment" hidden />
                  </label>
                  <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                    ${escapeHtml(t('btn_upload_photo'))}
                    <input id="b-file-input" type="file" accept="image/*" hidden />
                  </label>
                  ${
                    supportsLiveCam
                      ? `<button type="button" class="btn btn-secondary btn-sm" id="b-live-cam-btn">${escapeHtml(t('btn_live_camera'))}</button>`
                      : ''
                  }
                </div>

                <div id="b-camera-stage" class="camera-stage" style="display:none;">
                  <video id="b-camera-video" class="camera-video" autoplay playsinline muted></video>
                  <div style="display:flex;gap:8px;justify-content:flex-end;">
                    <button type="button" class="btn btn-secondary btn-sm" id="b-close-cam-btn">${escapeHtml(t('btn_close_camera'))}</button>
                    <button type="button" class="btn btn-accent btn-sm" id="b-snap-btn">${escapeHtml(t('btn_snap_photo'))}</button>
                  </div>
                </div>

                <div id="b-cover-preview" class="cover-preview-wrap" style="${coverImage ? '' : 'display:none;'}">
                  <img id="b-cover-img" class="cover-preview-img" src="${escapeHtml(coverImage)}" alt="Book cover preview" />
                  <button type="button" class="btn btn-danger btn-sm" id="b-remove-cover">${escapeHtml(t('btn_remove_photo'))}</button>
                </div>

                <span class="field-hint">${escapeHtml(t('hint_cover_photo'))}</span>
              </div>
            </div>

            <div class="field">
              <label>${escapeHtml(t('lbl_spine_color'))}</label>
              <div class="color-swatches" id="swatch-group">
                ${SPINE_COLORS.map(
                  (c) => `
                  <button type="button" class="swatch-btn ${c === selectedColor ? 'selected' : ''}" data-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>
                `
                ).join('')}
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px;">
              <button type="submit" class="btn btn-primary">${escapeHtml(isEdit ? t('btn_save_changes') : t('btn_add_book_submit'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const errBox = body.querySelector('#book-err');
          const previewWrap = body.querySelector('#b-cover-preview');
          const previewImg = body.querySelector('#b-cover-img');
          const camStage = body.querySelector('#b-camera-stage');
          const videoEl = body.querySelector('#b-camera-video');
          const isbnInput = body.querySelector('#b-isbn');
          const isbnFindBtn = body.querySelector('#b-isbn-find');
          const scanBtn = body.querySelector('#b-scan-btn');
          const scanStage = body.querySelector('#b-scan-stage');
          const scanVideo = body.querySelector('#b-scan-video');
          const scanStopBtn = body.querySelector('#b-scan-stop');

          function setCoverPreview(dataUrl) {
            coverImage = dataUrl || '';
            if (coverImage) {
              previewImg.src = coverImage;
              previewWrap.style.display = 'flex';
            } else {
              previewImg.removeAttribute('src');
              previewWrap.style.display = 'none';
            }
          }

          async function lookupByIsbn(rawCode) {
            const clean = String(rawCode || '').trim();
            if (!clean) return;
            errBox.style.display = 'none';
            isbnFindBtn.disabled = true;
            isbnFindBtn.textContent = t('btn_finding_isbn');
            try {
              const data = await apiFetch(`/api/books/isbn/${encodeURIComponent(clean)}`);
              const info = data.book;
              if (info) {
                isbnInput.value = info.isbn || clean;
                if (info.title) body.querySelector('#b-title').value = info.title;
                if (info.author) body.querySelector('#b-author').value = info.author;
                if (info.genre) body.querySelector('#b-genre').value = info.genre;
                if (info.total_pages) body.querySelector('#b-total').value = info.total_pages;
                if (!coverImage && info.cover_image) {
                  setCoverPreview(info.cover_image);
                }
                showToast(t('toast_isbn_found'));
              }
            } catch (err) {
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            } finally {
              isbnFindBtn.disabled = false;
              isbnFindBtn.textContent = t('btn_find_isbn');
            }
          }

          isbnFindBtn.addEventListener('click', () => lookupByIsbn(isbnInput.value));
          isbnInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              lookupByIsbn(isbnInput.value);
            }
          });

          scanStopBtn.addEventListener('click', () => {
            stopBarcodeScan();
            scanStage.style.display = 'none';
          });

          scanBtn.addEventListener('click', async () => {
            errBox.style.display = 'none';
            if (!supportsLiveCam || !('BarcodeDetector' in window)) {
              errBox.textContent = t('err_barcode_unsupported');
              errBox.style.display = 'block';
              return;
            }
            try {
              stopAllMedia();
              camStage.style.display = 'none';
              const detector = new window.BarcodeDetector({
                formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'],
              });
              scanStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' } },
                audio: false,
              });
              scanVideo.srcObject = scanStream;
              scanStage.style.display = 'grid';

              scanTimer = setInterval(async () => {
                if (scanVideo.readyState < 2) return;
                try {
                  const codes = await detector.detect(scanVideo);
                  if (codes && codes.length > 0 && codes[0].rawValue) {
                    const detected = codes[0].rawValue;
                    stopBarcodeScan();
                    scanStage.style.display = 'none';
                    isbnInput.value = detected;
                    await lookupByIsbn(detected);
                  }
                } catch {
                  // ignore frame decode miss
                }
              }, 350);
            } catch {
              stopBarcodeScan();
              scanStage.style.display = 'none';
              errBox.textContent = t('err_barcode_unsupported');
              errBox.style.display = 'block';
            }
          });

          async function handleFileInput(inputEl) {
            const file = inputEl.files && inputEl.files[0];
            if (!file) return;
            errBox.style.display = 'none';
            try {
              const compressed = await compressImageFile(file);
              setCoverPreview(compressed);
            } catch (err) {
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          }

          body.querySelector('#b-cam-input').addEventListener('change', (e) => handleFileInput(e.target));
          body.querySelector('#b-file-input').addEventListener('change', (e) => handleFileInput(e.target));

          body.querySelector('#b-remove-cover').addEventListener('click', () => {
            setCoverPreview('');
            body.querySelector('#b-cam-input').value = '';
            body.querySelector('#b-file-input').value = '';
          });

          const liveCamBtn = body.querySelector('#b-live-cam-btn');
          if (liveCamBtn) {
            liveCamBtn.addEventListener('click', async () => {
              errBox.style.display = 'none';
              try {
                stopCamera();
                activeStream = await navigator.mediaDevices.getUserMedia({
                  video: { facingMode: { ideal: 'environment' } },
                  audio: false,
                });
                videoEl.srcObject = activeStream;
                camStage.style.display = 'grid';
              } catch {
                errBox.textContent = t('err_camera_unavailable');
                errBox.style.display = 'block';
              }
            });

            body.querySelector('#b-close-cam-btn').addEventListener('click', () => {
              stopCamera();
              camStage.style.display = 'none';
            });

            body.querySelector('#b-snap-btn').addEventListener('click', () => {
              if (!videoEl.videoWidth || !videoEl.videoHeight) return;
              const compressed = compressImageElement(
                videoEl,
                videoEl.videoWidth,
                videoEl.videoHeight
              );
              setCoverPreview(compressed);
              stopCamera();
              camStage.style.display = 'none';
            });
          }

          body.querySelectorAll('.swatch-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              selectedColor = btn.dataset.color;
              body.querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('selected'));
              btn.classList.add('selected');
            });
          });

          const form = body.querySelector('#book-form');
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            const payload = {
              title: body.querySelector('#b-title').value,
              author: body.querySelector('#b-author').value,
              genre: body.querySelector('#b-genre').value,
              total_pages: Number.parseInt(body.querySelector('#b-total').value, 10),
              current_page: Number.parseInt(body.querySelector('#b-current').value || '0', 10),
              status: body.querySelector('#b-status').value,
              book_source: body.querySelector('#b-source').value,
              isbn: isbnInput.value,
              cover_color: selectedColor,
              cover_image: coverImage,
            };

            try {
              if (isEdit) {
                await apiFetch(`/api/student/books/${existingBook.id}`, {
                  method: 'PATCH',
                  body: payload,
                });
                showToast(t('toast_book_updated'));
              } else {
                await apiFetch('/api/student/books', {
                  method: 'POST',
                  body: payload,
                });
                showToast(t('toast_book_added'));
              }
              stopAllMedia();
              close();
              await load();
            } catch (err) {
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          });
        },
      });
    }

    function openLogModal(preselectedBookId = null) {
      if (!state.books.length) {
        showToast(t('toast_need_book_first'), true);
        openBookModal();
        return;
      }

      const defaultBook =
        state.books.find((b) => b.id === preselectedBookId) ||
        state.books.find((b) => b.status === 'reading') ||
        state.books[0];

      openModal({
        title: t('modal_log_reading'),
        bodyHtml: `
          <form id="log-form" class="form-grid">
            <div id="log-err" class="form-error" style="display:none"></div>
            <div class="field">
              <label for="l-book">${escapeHtml(t('lbl_book'))}</label>
              <select id="l-book" class="select">
                ${state.books
                  .map(
                    (b) => `
                  <option value="${b.id}" ${b.id === defaultBook.id ? 'selected' : ''}>
                    ${escapeHtml(t('option_currently_page', { title: b.title, cur: b.current_page, total: b.total_pages }))}
                  </option>
                `
                  )
                  .join('')}
              </select>
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="l-page">${escapeHtml(t('lbl_page_reached'))}</label>
                <input id="l-page" class="input" type="number" min="0" max="${defaultBook.total_pages}" required value="${defaultBook.current_page}" />
                <span class="field-hint" id="l-page-hint">${escapeHtml(t('hint_prev_bookmark', { cur: defaultBook.current_page, total: defaultBook.total_pages }))}</span>
              </div>
              <div class="field">
                <label for="l-date">${escapeHtml(t('lbl_date'))}</label>
                <input id="l-date" class="input" type="date" required value="${todayISO()}" />
              </div>
            </div>
            <div class="field">
              <label for="l-tag">${escapeHtml(t('lbl_entry_tag'))}</label>
              <select id="l-tag" class="select">
                ${TAG_OPTIONS.map((tag) => `<option value="${escapeHtml(tag)}">${escapeHtml(translateTag(tag))}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="l-reflection">${escapeHtml(t('lbl_reflection_prompt'))}</label>
              <textarea id="l-reflection" class="textarea" placeholder="${escapeHtml(t('ph_reflection'))}"></textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px;">
              <button type="submit" class="btn btn-accent">${escapeHtml(t('btn_save_entry'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const bookSelect = body.querySelector('#l-book');
          const pageInput = body.querySelector('#l-page');
          const hint = body.querySelector('#l-page-hint');

          bookSelect.addEventListener('change', () => {
            const chosen = state.books.find((b) => b.id === Number(bookSelect.value));
            if (chosen) {
              pageInput.max = chosen.total_pages;
              pageInput.value = chosen.current_page;
              hint.textContent = t('hint_prev_bookmark', {
                cur: chosen.current_page,
                total: chosen.total_pages,
              });
            }
          });

          const form = body.querySelector('#log-form');
          const errBox = body.querySelector('#log-err');
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            try {
              await apiFetch('/api/student/logs', {
                method: 'POST',
                body: {
                  book_id: Number(bookSelect.value),
                  page_to: Number.parseInt(pageInput.value, 10),
                  log_date: body.querySelector('#l-date').value,
                  tag: body.querySelector('#l-tag').value,
                  reflection: body.querySelector('#l-reflection').value,
                },
              });
              showToast(t('toast_log_saved'));
              close();
              await load();
            } catch (err) {
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          });
        },
      });
    }

    function openEditLogModal(log) {
      openModal({
        title: t('modal_edit_log', { title: log.book_title }),
        bodyHtml: `
          <form id="edit-log-form" class="form-grid">
            <div id="edit-log-err" class="form-error" style="display:none"></div>
            <div class="form-row-2">
              <div class="field">
                <label for="el-date">${escapeHtml(t('lbl_date'))}</label>
                <input id="el-date" class="input" type="date" required value="${escapeHtml(log.log_date)}" />
              </div>
              <div class="field">
                <label for="el-tag">${escapeHtml(t('lbl_entry_tag'))}</label>
                <select id="el-tag" class="select">
                  ${TAG_OPTIONS.map(
                    (tag) => `<option value="${escapeHtml(tag)}" ${tag === log.tag ? 'selected' : ''}>${escapeHtml(translateTag(tag))}</option>`
                  ).join('')}
                </select>
              </div>
            </div>
            <div class="field">
              <label for="el-reflection">${escapeHtml(t('lbl_reflection'))}</label>
              <textarea id="el-reflection" class="textarea">${escapeHtml(log.reflection || '')}</textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_changes'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const form = body.querySelector('#edit-log-form');
          const errBox = body.querySelector('#edit-log-err');
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            try {
              await apiFetch(`/api/student/logs/${log.id}`, {
                method: 'PATCH',
                body: {
                  log_date: body.querySelector('#el-date').value,
                  tag: body.querySelector('#el-tag').value,
                  reflection: body.querySelector('#el-reflection').value,
                },
              });
              showToast(t('toast_log_updated'));
              close();
              await load();
            } catch (err) {
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          });
        },
      });
    }

    function filteredFeedPosts() {
      const q = feedQuery.trim().toLowerCase();
      return state.feedPosts.filter((p) => {
        if (feedSourceFilter === 'school_library' && p.book_source !== 'school_library') {
          return false;
        }
        if (!q) return true;
        return (
          p.book_title.toLowerCase().includes(q) ||
          (p.book_author || '').toLowerCase().includes(q) ||
          p.student_name.toLowerCase().includes(q) ||
          (p.reflection || '').toLowerCase().includes(q)
        );
      });
    }

    function draw() {
      const { stats, books, logs, feedPosts } = state;
      const filteredBooks =
        shelfFilter === 'all' ? books : books.filter((b) => b.status === shelfFilter);
      const visibleFeed = filteredFeedPosts();

      const streakMsg =
        stats.streak_days > 0
          ? t('student_streak_active', { days: stats.streak_days })
          : t('student_streak_start');

      root.innerHTML = `
        ${renderTopbar(user, clubInfo)}
        <main class="container">
          <section class="hero-banner">
            <div>
              <h1>${escapeHtml(t('student_greeting', { name: user.full_name.split(' ')[0] }))}</h1>
              <p>${escapeHtml(streakMsg)}</p>
            </div>
            <div class="hero-cta">
              <button type="button" class="btn btn-accent" id="btn-log-reading">${escapeHtml(t('btn_log_reading'))}</button>
              <button type="button" class="btn btn-secondary" id="btn-add-book">${escapeHtml(t('btn_add_book'))}</button>
            </div>
          </section>

          <nav class="nav-tabs">
            <button type="button" class="nav-tab ${studentTab === 'journal' ? 'active' : ''}" data-student-tab="journal">
              ${escapeHtml(t('student_tab_journal'))}
            </button>
            <button type="button" class="nav-tab ${studentTab === 'feed' ? 'active' : ''}" data-student-tab="feed">
              ${escapeHtml(t('student_tab_feed', { count: feedPosts.length }))}
            </button>
          </nav>

          ${
            studentTab === 'journal'
              ? `
            <section class="kpi-grid">
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_streak'))}</div>
                <div class="kpi-value">${stats.streak_days} <span style="font-size:1rem;font-weight:600;">${escapeHtml(stats.streak_days === 1 ? t('unit_day') : t('unit_days'))}</span></div>
                <div class="kpi-sub">${escapeHtml(t('sub_logs_week', { count: stats.logs_this_week, unit: stats.logs_this_week === 1 ? t('unit_log') : t('unit_logs') }))}</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_pages_week'))}</div>
                <div class="kpi-value">${stats.pages_this_week}</div>
                <div class="kpi-sub">${escapeHtml(t('sub_last_7_days'))}</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_books_finished'))}</div>
                <div class="kpi-value">${stats.books_finished}</div>
                <div class="kpi-sub">${escapeHtml(t('sub_currently_reading', { count: stats.books_reading }))}</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_total_pages'))}</div>
                <div class="kpi-value">${stats.total_pages_logged}</div>
                <div class="kpi-sub">${escapeHtml(t('sub_journal_entries', { count: stats.total_logs }))}</div>
              </div>
            </section>

            <section class="card habit-strip">
              <div>
                <strong style="display:block;font-size:0.98rem;">${escapeHtml(t('habit_title'))}</strong>
                <span style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(t('habit_sub'))}</span>
              </div>
              <div class="habit-days">
                ${stats.weekly_activity
                  .map(
                    (d) => `
                  <div class="habit-day" title="${escapeHtml(d.date)}: ${d.pages}">
                    <div class="habit-dot ${d.logged ? 'active' : ''} ${d.isToday ? 'today' : ''}">
                      ${d.logged ? (d.pages > 0 ? `+${d.pages}` : '✓') : '·'}
                    </div>
                    <span class="habit-day-label">${escapeHtml(translateDay(d.label))}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </section>

            <div class="student-layout">
              <section>
                <div class="section-header">
                  <h2 class="section-title">${escapeHtml(t('shelf_title', { count: books.length }))}</h2>
                  <div class="tabs">
                    ${[
                      { id: 'all', label: t('filter_all') },
                      { id: 'reading', label: t('status_reading') },
                      { id: 'finished', label: t('status_finished') },
                      { id: 'want_to_read', label: t('status_want_to_read') },
                    ]
                      .map(
                        (tab) => `
                      <button type="button" class="tab-btn ${shelfFilter === tab.id ? 'active' : ''}" data-shelf-filter="${tab.id}">
                        ${escapeHtml(tab.label)}
                      </button>
                    `
                      )
                      .join('')}
                  </div>
                </div>

                ${
                  filteredBooks.length === 0
                    ? `
                  <div class="card empty-state">
                    <h4>${escapeHtml(t('empty_shelf_title'))}</h4>
                    <p style="margin-bottom:14px;">${escapeHtml(t('empty_shelf_desc'))}</p>
                    <button type="button" class="btn btn-primary btn-sm" id="btn-empty-add-book">${escapeHtml(t('btn_empty_add_book'))}</button>
                  </div>
                `
                    : `
                  <div class="book-list">
                    ${filteredBooks
                      .map((b) => {
                        const pct = Math.min(100, Math.round((b.current_page / b.total_pages) * 100));
                        const badge = statusBadge(b.status);
                        return `
                          <article class="card book-card">
                            <div class="book-spine" style="background:${escapeHtml(b.cover_color)}"></div>
                            <div class="book-body">
                              <div class="book-card-row">
                                ${renderBookThumb(b.cover_image, b.title, false)}
                                <div style="flex:1;min-width:0;">
                                  <div class="book-top">
                                    <div>
                                      <div class="book-title">${escapeHtml(b.title)}</div>
                                      <div class="book-author">
                                        ${b.author ? `${escapeHtml(b.author)} · ` : ''}${escapeHtml(b.genre)}
                                      </div>
                                    </div>
                                    <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                                      ${renderSourceBadge(b.book_source)}
                                      <span class="badge ${badge.cls}">${escapeHtml(badge.text)}</span>
                                    </div>
                                  </div>

                                  <div class="progress-wrap">
                                    <div class="progress-meta">
                                      <span>${escapeHtml(t('page_of_total', { cur: b.current_page, total: b.total_pages }))}</span>
                                      <span>${pct}%</span>
                                    </div>
                                    <div class="progress-track">
                                      <div class="progress-fill ${b.status === 'finished' ? 'finished' : ''}" style="width:${pct}%"></div>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div class="book-actions">
                                <button type="button" class="btn btn-accent btn-sm" data-log-book="${b.id}">
                                  ${escapeHtml(t('btn_log_card'))}
                                </button>
                                <div style="display:flex;gap:6px;">
                                  <button type="button" class="btn btn-ghost btn-sm" data-edit-book="${b.id}">${escapeHtml(t('btn_edit'))}</button>
                                  <button type="button" class="btn btn-ghost btn-sm" data-delete-book="${b.id}" style="color:var(--danger)">${escapeHtml(t('btn_delete'))}</button>
                                </div>
                              </div>
                            </div>
                          </article>
                        `;
                      })
                      .join('')}
                  </div>
                `
                }
              </section>

              <section>
                <div class="section-header">
                  <h2 class="section-title">${escapeHtml(t('journal_title', { count: logs.length }))}</h2>
                </div>

                ${
                  logs.length === 0
                    ? `
                  <div class="card empty-state">
                    <h4>${escapeHtml(t('empty_journal_title'))}</h4>
                    <p>${escapeHtml(t('empty_journal_desc'))}</p>
                  </div>
                `
                    : `
                  <div class="journal-list">
                    ${logs
                      .map(
                        (l) => `
                      <article class="card journal-card">
                        <div class="book-card-row">
                          ${renderBookThumb(l.book_cover_image, l.book_title, true)}
                          <div style="flex:1;min-width:0;">
                            <div class="journal-head">
                              <div>
                                <div class="journal-book">${escapeHtml(l.book_title)} ${escapeHtml(l.mood_reaction || '')}</div>
                                <div class="journal-meta">
                                  <span>${escapeHtml(formatDate(l.log_date))}</span>
                                  <span>·</span>
                                  <span>${escapeHtml(t('pages_jump', { from: l.page_from, to: l.page_to, read: l.pages_read }))}</span>
                                  ${l.activity_mode === 'library_visit' ? `<span class="badge badge-library">${escapeHtml(t('badge_library_visit'))}</span>` : ''}
                                  <span class="badge badge-green">${escapeHtml(translateTag(l.tag))}</span>
                                </div>
                              </div>
                              <div style="display:flex;gap:4px;">
                                <button type="button" class="btn btn-ghost btn-sm" data-edit-log="${l.id}">${escapeHtml(t('btn_edit'))}</button>
                                <button type="button" class="btn btn-ghost btn-sm" data-delete-log="${l.id}" style="color:var(--danger)">${escapeHtml(t('btn_delete'))}</button>
                              </div>
                            </div>

                            ${
                              l.reflection
                                ? `<p class="journal-reflection">${escapeHtml(l.reflection)}</p>`
                                : `<p class="journal-reflection" style="color:var(--text-muted);font-style:italic;">${escapeHtml(t('no_written_note'))}</p>`
                            }

                            ${
                              l.librarian_note || l.librarian_reaction
                                ? `
                              <div class="librarian-reply">
                                <div class="librarian-reply-label">
                                  <span>${escapeHtml(l.librarian_reaction || '📚')}</span>
                                  <span>${escapeHtml(t('librarian_note_label'))}</span>
                                </div>
                                <div>${escapeHtml(l.librarian_note || t('librarian_default_note'))}</div>
                              </div>
                            `
                                : ''
                            }

                            ${renderPeerCommentBox(l, user, l.peer_comment_by === user.id)}
                          </div>
                        </div>
                      </article>
                    `
                      )
                      .join('')}
                  </div>
                `
                }
              </section>
            </div>
          `
              : `
            <section style="margin-bottom:18px;">
              <div class="section-header">
                <div>
                  <h2 class="section-title">${escapeHtml(t('feed_banner_title'))}</h2>
                  <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('feed_banner_sub'))}</p>
                </div>
                <div class="feed-filter-controls">
                  <select id="feed-source" class="select">
                    <option value="all" ${feedSourceFilter === 'all' ? 'selected' : ''}>${escapeHtml(t('filter_feed_all'))}</option>
                    <option value="school_library" ${feedSourceFilter === 'school_library' ? 'selected' : ''}>${escapeHtml(t('filter_feed_library'))}</option>
                  </select>
                  <input id="feed-search" class="input" type="search" placeholder="${escapeHtml(t('ph_search_feed'))}" value="${escapeHtml(feedQuery)}" />
                </div>
              </div>

              ${
                visibleFeed.length === 0
                  ? `<div class="card empty-state"><h4>${escapeHtml(t('empty_feed_title'))}</h4><p>${escapeHtml(t('empty_feed_desc'))}</p></div>`
                  : `
                <div class="feed-grid">
                  ${visibleFeed
                    .map((p) => {
                      const isTeacherSession = p.feed_type === 'teacher_session';
                      const isOwnPost = isTeacherSession || p.user_id === user.id;
                      const isMyComment = !isTeacherSession && p.peer_comment_by === user.id;
                      const hasOtherComment = !isTeacherSession && Boolean(p.peer_comment) && !isMyComment;
                      const pct = p.book_total_pages
                        ? Math.min(100, Math.round((p.book_current_page / p.book_total_pages) * 100))
                        : 0;

                      return `
                        <article class="card journal-card">
                          <div class="book-card-row">
                            ${renderBookThumb(p.book_cover_image, p.book_title, false)}
                            <div style="flex:1;min-width:0;">
                              <div class="journal-head">
                                <div class="student-cell">
                                  <span class="avatar-dot" style="background:${escapeHtml(p.student_color)}">${escapeHtml(initials(p.student_name))}</span>
                                  <div>
                                    <div>
                                      <strong>${escapeHtml(p.student_name)}</strong>
                                      <span class="badge badge-neutral" style="margin-left:4px;">${escapeHtml(t('role_class_prefix', { cls: p.student_class }))}</span>
                                    </div>
                                    <div class="journal-meta">
                                      <span style="font-weight:700;color:var(--primary);">${escapeHtml(p.book_title)}</span>
                                      ${p.book_author ? `<span>(${escapeHtml(p.book_author)})</span>` : ''}
                                      ${renderSourceBadge(p.book_source)}
                                      <span>·</span>
                                      <span>${escapeHtml(formatDate(p.log_date))}</span>
                                      <span>·</span>
                                      ${
                                        isTeacherSession
                                          ? `<span class="badge badge-orange">${escapeHtml(t('t_badge_teacher_readaloud', { count: p.present_count || 0 }))}</span>`
                                          : `<span>${escapeHtml(t('pages_jump', { from: p.page_from, to: p.page_to, read: p.pages_read }))} (${pct}%)</span>
                                             ${p.mood_reaction ? `<span>${escapeHtml(p.mood_reaction)}</span>` : ''}
                                             ${p.activity_mode === 'library_visit' ? `<span class="badge badge-library">${escapeHtml(t('badge_library_visit'))}</span>` : ''}
                                             <span class="badge badge-green">${escapeHtml(translateTag(p.tag))}</span>`
                                      }
                                    </div>
                                  </div>
                                </div>

                                <div style="flex-shrink:0;">
                                  ${
                                    isOwnPost
                                      ? ''
                                      : isMyComment
                                        ? `<button type="button" class="btn btn-secondary btn-sm" data-peer-comment="${p.id}">${escapeHtml(t('btn_edit_my_comment'))}</button>`
                                        : hasOtherComment
                                          ? `<span class="badge badge-neutral">${escapeHtml(t('badge_comment_taken'))}</span>`
                                          : `<button type="button" class="btn btn-accent btn-sm" data-peer-comment="${p.id}">${escapeHtml(t('btn_add_peer_comment'))}</button>`
                                  }
                                </div>
                              </div>

                              <p class="journal-reflection">${escapeHtml(p.reflection || t('logged_no_note'))}</p>

                              ${
                                p.librarian_note || p.librarian_reaction
                                  ? `
                                <div class="librarian-reply">
                                  <div class="librarian-reply-label">${escapeHtml(p.librarian_reaction || '📚')} ${escapeHtml(t('librarian_note_label'))}</div>
                                  <div>${escapeHtml(p.librarian_note || t('librarian_default_note'))}</div>
                                </div>
                              `
                                  : ''
                              }

                              ${renderPeerCommentBox(p, user, isMyComment)}
                            </div>
                          </div>
                        </article>
                      `;
                    })
                    .join('')}
                </div>
              `
              }
            </section>
          `
          }
        </main>
      `;

      bindTopbarEvents(root, onLogout);

      root.querySelector('#btn-log-reading').addEventListener('click', () => openLogModal());
      root.querySelector('#btn-add-book').addEventListener('click', () => openBookModal());

      root.querySelectorAll('[data-student-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          studentTab = btn.dataset.studentTab;
          sessionStorage.setItem('rabbit_student_tab', studentTab);
          draw();
        });
      });

      if (studentTab === 'journal') {
        const emptyBtn = root.querySelector('#btn-empty-add-book');
        if (emptyBtn) emptyBtn.addEventListener('click', () => openBookModal());

        root.querySelectorAll('[data-shelf-filter]').forEach((btn) => {
          btn.addEventListener('click', () => {
            shelfFilter = btn.dataset.shelfFilter;
            draw();
          });
        });

        root.querySelectorAll('[data-log-book]').forEach((btn) => {
          btn.addEventListener('click', () => openLogModal(Number(btn.dataset.logBook)));
        });

        root.querySelectorAll('[data-edit-book]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const book = state.books.find((b) => b.id === Number(btn.dataset.editBook));
            if (book) openBookModal(book);
          });
        });

        root.querySelectorAll('[data-delete-book]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = Number(btn.dataset.deleteBook);
            const book = state.books.find((b) => b.id === id);
            if (!confirm(t('confirm_delete_book', { title: book?.title || '' }))) {
              return;
            }
            try {
              await apiFetch(`/api/student/books/${id}`, { method: 'DELETE' });
              showToast(t('toast_book_removed'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        root.querySelectorAll('[data-edit-log]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const log = state.logs.find((l) => l.id === Number(btn.dataset.editLog));
            if (log) openEditLogModal(log);
          });
        });

        root.querySelectorAll('[data-delete-log]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = Number(btn.dataset.deleteLog);
            if (!confirm(t('confirm_delete_log'))) return;
            try {
              await apiFetch(`/api/student/logs/${id}`, { method: 'DELETE' });
              showToast(t('toast_log_deleted'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        initLazyReflections(root, {
          listSelector: '.journal-list',
          itemSelector: '.journal-card',
          stateKey: 'student_journal',
        });
      }

      if (studentTab === 'feed') {
        root.querySelector('#feed-source').addEventListener('change', (e) => {
          feedSourceFilter = e.target.value;
          resetLazyCount('student_feed');
          draw();
        });

        const searchEl = root.querySelector('#feed-search');
        searchEl.addEventListener('input', (e) => {
          feedQuery = e.target.value;
          resetLazyCount('student_feed');
          const cursorPos = e.target.selectionStart;
          draw();
          const nextEl = root.querySelector('#feed-search');
          nextEl.focus();
          nextEl.setSelectionRange(cursorPos, cursorPos);
        });

        root.querySelectorAll('[data-peer-comment]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const post = state.feedPosts.find((p) => p.id === Number(btn.dataset.peerComment));
            if (post) openPeerCommentModal(post, load);
          });
        });

        root.querySelectorAll('[data-delete-peer-comment]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            if (!confirm(t('confirm_delete_comment'))) return;
            try {
              await apiFetch(`/api/club/posts/${btn.dataset.deletePeerComment}/comment`, {
                method: 'DELETE',
              });
              showToast(t('toast_comment_deleted'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        initLazyReflections(root, {
          listSelector: '.feed-grid',
          itemSelector: '.journal-card',
          stateKey: 'student_feed',
        });
      }
    }

    load().catch((err) => {
      showToast(err.message, true);
    });
  }

  return { render };
})();

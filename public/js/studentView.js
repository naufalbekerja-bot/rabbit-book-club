window.RabbitStudentView = (() => {
  const {
    escapeHtml,
    initials,
    formatDate,
    todayISO,
    rabbitLogoImg,
    svgIcon,
    renderBookThumb,
    renderAvatarDot,
    renderClanEmblem,
    renderPhotoCaptureMarkup,
    bindPhotoCaptureControls,
    renderSourceBadge,
    renderFeedNarrativeHtml,
    renderPeerCommentBox,
    openPeerCommentModal,
    renderActivitySocialSection,
    bindActivitySocialEvents,
    renderPeriodFilterPills,
    renderDualStudentLeaderboards,
    renderClanLeaderboardCards,
    renderElementaryLeaderboardList,
    renderElementaryGradeBoard,
    compressImageElement,
    compressImageFile,
    apiFetch,
    initLazyReflections,
    resetLazyCount,
    showToast,
    openModal,
    renderRightProfileCard,
    renderRightProgressCard,
    renderReadingTargetsPanel,
    openReadingTargetsModal,
    renderMedalBadge,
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
    renderCollapseCard,
    bindCollapseCards,
    openFocusReadSetupModal,
    resumeFocusSessionIfActive,
    formatReadableDuration,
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
    let state = {
      stats: null,
      books: [],
      logs: [],
      feedPosts: [],
      isElementary: false,
      rankings: null,
    };
    let studentTab = sessionStorage.getItem('rabbit_student_tab') || 'journal';
    if (studentTab === 'clan') studentTab = 'feed';
    let journalSubTab = sessionStorage.getItem('rabbit_student_journal_sub') || 'shelf'; // 'shelf' | 'progress'
    let mobileBooksSub = 'shelf'; // 'shelf' | 'logs'
    let shelfFilter = 'all';
    let feedQuery = '';
    let feedSourceFilter = 'all';
    let feedScopeFilter = 'all';
    let rankPeriod = 'month';
    let sdBoardMode = 'all';
    let sdSelectedGrade = (() => {
      const m = String(user.grade_class || '').match(/^(?:kelas\s*|sd\s*)?([1-6])/i);
      return m ? Number(m[1]) : 1;
    })();
    const mqMobile = window.matchMedia('(max-width: 900px)');
    let mobileSwitch = sessionStorage.getItem('rabbit_student_mswitch') || 'literasi';
    let mobileView = sessionStorage.getItem('rabbit_student_mview') || 'hub';
    let mobileSlideDir = '';
    const collapseState = {};

    let lastIsMobile = mqMobile.matches;
    const onViewportChange = () => {
      if (!root.isConnected) {
        mqMobile.removeEventListener('change', onViewportChange);
        return;
      }
      if (mqMobile.matches !== lastIsMobile && state.stats) {
        lastIsMobile = mqMobile.matches;
        draw();
      }
    };
    mqMobile.addEventListener('change', onViewportChange);

    function openForceClassUpdateModal(promptInfo) {
      if (document.querySelector('#stu-confirm-class-form')) return;
      const curClass = String(promptInfo.current_class || user.grade_class || '').trim();
      const filteredOptions = (promptInfo.options || []).filter(
        (c) => String(c || '').trim().toLowerCase() !== curClass.toLowerCase()
      );
      const hasOptions = filteredOptions.length > 0;

      openModal({
        title: t('stu_prompt_class_title'),
        wide: false,
        closable: false,
        bodyHtml: `
          <form id="stu-confirm-class-form" class="form-grid">
            <div id="scu-err" class="form-error" style="display:none"></div>
            <div style="background:#fef3c7;border:1px solid #fcd34d;color:#92400e;border-radius:12px;padding:12px 14px;font-size:0.88rem;line-height:1.45;">
              ${escapeHtml(t('stu_prompt_class_banner'))}
            </div>
            <div style="font-size:0.88rem;color:var(--text-muted);">
              ${escapeHtml(t('stu_prompt_current_cls'))} <strong>${escapeHtml(t('role_class_prefix', { cls: curClass || '-' }))}</strong>
            </div>
            <div class="field">
              <label for="${hasOptions ? 'scu-select' : 'scu-custom'}">${escapeHtml(t('stu_prompt_choose_cls'))}</label>
              ${
                hasOptions
                  ? `
                <select id="scu-select" class="select" required>
                  ${filteredOptions.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(t('role_class_prefix', { cls: c }))}</option>`).join('')}
                  <option value="__other__">${escapeHtml(t('stu_prompt_other_cls'))}</option>
                </select>
                <input id="scu-custom" class="input" type="text" maxlength="40" placeholder="${escapeHtml(t('stu_prompt_custom_ph'))}" style="display:none;margin-top:8px;" />
              `
                  : `<input id="scu-custom" class="input" type="text" required maxlength="40" placeholder="${escapeHtml(t('stu_prompt_custom_ph'))}" />`
              }
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('stu_prompt_save_btn'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const sel = body.querySelector('#scu-select');
          const customInp = body.querySelector('#scu-custom');
          const errBox = body.querySelector('#scu-err');

          sel?.addEventListener('change', () => {
            if (!customInp) return;
            const showCustom = sel.value === '__other__';
            customInp.style.display = showCustom ? 'block' : 'none';
            customInp.required = showCustom;
            if (showCustom) customInp.focus();
          });

          body.querySelector('#stu-confirm-class-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            const chosenClass = sel
              ? sel.value === '__other__'
                ? customInp.value.trim()
                : sel.value.trim()
              : customInp.value.trim();
            try {
              const res = await apiFetch('/api/student/confirm-class', {
                method: 'POST',
                body: { grade_class: chosenClass },
              });
              user.grade_class = res.grade_class;
              showToast(t('stu_prompt_saved_toast', { cls: res.grade_class }));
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

    async function load() {
      const [dash, feed, rankRes] = await Promise.all([
        apiFetch('/api/student/dashboard'),
        apiFetch('/api/club/feed'),
        apiFetch(`/api/club/rankings?period=${encodeURIComponent(rankPeriod)}`),
      ]);
      state = {
        ...dash,
        feedPosts: feed.posts || [],
        isElementary: Boolean(feed.is_elementary ?? dash.user?.is_elementary),
        rankings: rankRes,
      };
      draw();
      resumeFocusSessionIfActive({
        user,
        onComplete: ({ bookId, durationSeconds }) => openLogModal(bookId, { durationSeconds }),
      });
      if (state.class_update_prompt && state.class_update_prompt.required) {
        openForceClassUpdateModal(state.class_update_prompt);
      }
    }

    function openCreateClanModal() {
      let chosenColor = SPINE_COLORS[0];
      openModal({
        title: t('clan_modal_create_title'),
        bodyHtml: `
          <form id="create-clan-form" class="form-grid">
            <div id="clan-err" class="form-error" style="display:none"></div>
            <div class="field">
              <label for="clan-name">${escapeHtml(t('clan_lbl_name'))}</label>
              <input id="clan-name" class="input" type="text" required minlength="3" maxlength="40" placeholder="${escapeHtml(t('clan_ph_name'))}" />
            </div>
            <div class="field">
              <label for="clan-desc">${escapeHtml(t('clan_lbl_desc'))}</label>
              <textarea id="clan-desc" class="textarea" maxlength="200" placeholder="${escapeHtml(t('clan_ph_desc'))}"></textarea>
            </div>
            <div class="field">
              <label>${escapeHtml(t('clan_lbl_badge_color'))}</label>
              <div class="color-swatches">
                ${SPINE_COLORS.map(
                  (c) => `<button type="button" class="swatch-btn ${c === chosenColor ? 'selected' : ''}" data-clan-color="${c}" style="background:${c}"></button>`
                ).join('')}
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('clan_btn_create'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          body.querySelectorAll('[data-clan-color]').forEach((btn) => {
            btn.addEventListener('click', () => {
              chosenColor = btn.dataset.clanColor;
              body.querySelectorAll('[data-clan-color]').forEach((b) => b.classList.remove('selected'));
              btn.classList.add('selected');
            });
          });

          const errBox = body.querySelector('#clan-err');
          body.querySelector('#create-clan-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            try {
              await apiFetch('/api/club/clans', {
                method: 'POST',
                body: {
                  name: body.querySelector('#clan-name').value,
                  description: body.querySelector('#clan-desc').value,
                  badge_color: chosenColor,
                },
              });
              showToast(t('clan_toast_created'));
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

    function openEditClanProfileModal(clan) {
      let selectedColor = clan.badge_color || SPINE_COLORS[0];
      let photoCtrl = null;
      openModal({
        title: t('clan_modal_edit_title', { name: clan.name }),
        onClose: () => {
          if (photoCtrl) photoCtrl.stopStream();
        },
        bodyHtml: `
          <form id="edit-clan-form" class="form-grid">
            <div id="ec-err" class="form-error" style="display:none"></div>
            ${renderPhotoCaptureMarkup({
              prefix: 'ec',
              label: t('clan_lbl_photo'),
              hint: t('clan_hint_photo'),
              initialImage: clan.avatar_image || '',
              captureMode: 'environment',
              crop: true,
            })}
            <div class="field">
              <label for="ec-name">${escapeHtml(t('clan_lbl_name'))}</label>
              <input id="ec-name" class="input" type="text" required minlength="3" maxlength="40" value="${escapeHtml(clan.name)}" />
            </div>
            <div class="field">
              <label for="ec-desc">${escapeHtml(t('clan_lbl_desc'))}</label>
              <textarea id="ec-desc" class="textarea" maxlength="200">${escapeHtml(clan.description || '')}</textarea>
            </div>
            <div class="field">
              <label>${escapeHtml(t('clan_lbl_badge_color'))}</label>
              <div class="color-swatches">
                ${SPINE_COLORS.map(
                  (c) => `<button type="button" class="swatch-btn ${c === selectedColor ? 'selected' : ''}" data-ec-color="${c}" style="background:${c}"></button>`
                ).join('')}
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_changes'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          photoCtrl = bindPhotoCaptureControls(body, {
            prefix: 'ec',
            initialImage: clan.avatar_image || '',
            facingMode: 'environment',
            crop: true,
          });

          body.querySelectorAll('[data-ec-color]').forEach((btn) => {
            btn.addEventListener('click', () => {
              selectedColor = btn.dataset.ecColor;
              body.querySelectorAll('[data-ec-color]').forEach((b) => b.classList.remove('selected'));
              btn.classList.add('selected');
            });
          });

          const errBox = body.querySelector('#ec-err');
          body.querySelector('#edit-clan-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            try {
              await apiFetch(`/api/club/clans/${clan.id}/profile`, {
                method: 'PATCH',
                body: {
                  name: body.querySelector('#ec-name').value,
                  description: body.querySelector('#ec-desc').value,
                  badge_color: selectedColor,
                  avatar_image: photoCtrl.getPhoto(),
                },
              });
              showToast(t('clan_toast_profile_saved'));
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

    function openBookModal(existingBook = null) {
      const isEdit = Boolean(existingBook);
      let selectedColor = existingBook ? existingBook.cover_color : SPINE_COLORS[0];
      const initialCover = existingBook ? existingBook.cover_image || '' : '';
      let photoCtrl = null;

      function stopAllMedia() {
        if (photoCtrl) photoCtrl.stopStream();
      }

      openModal({
        title: isEdit ? t('modal_edit_book') : t('modal_add_book'),
        onClose: stopAllMedia,
        bodyHtml: `
          <form id="book-form" class="form-grid">
            <div id="book-err" class="form-error" style="display:none"></div>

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

            ${renderPhotoCaptureMarkup({
              prefix: 'b',
              label: t('lbl_cover_photo'),
              hint: t('hint_cover_photo'),
              initialImage: initialCover,
              captureMode: 'environment',
            })}

            ${window.RabbitReceipts.renderStarPickerMarkup('b', existingBook?.rating || 0, escapeHtml(t('lbl_book_rating')))}

            <div class="field">
              <label for="b-reflection">${escapeHtml(t('lbl_book_reflection_opt'))}</label>
              <textarea id="b-reflection" class="textarea" rows="2" maxlength="2000" placeholder="${escapeHtml(t('ph_book_reflection_opt'))}"></textarea>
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
          const statusSelect = body.querySelector('#b-status');
          const totalInput = body.querySelector('#b-total');
          const currentInput = body.querySelector('#b-current');

          const syncFinishedPages = () => {
            if (statusSelect.value === 'finished') {
              const tot = Number.parseInt(totalInput.value, 10);
              if (Number.isInteger(tot) && tot > 0) {
                currentInput.value = tot;
              }
            }
          };
          statusSelect.addEventListener('change', syncFinishedPages);
          totalInput.addEventListener('change', syncFinishedPages);

          photoCtrl = bindPhotoCaptureControls(body, {
            prefix: 'b',
            initialImage: initialCover,
            facingMode: 'environment',
          });
          const bookStarCtrl = window.RabbitReceipts.bindStarPicker(body, 'b', existingBook?.rating || 0);

          body.querySelectorAll('.swatch-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              selectedColor = btn.dataset.color;
              body.querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('selected'));
              btn.classList.add('selected');
            });
          });

          const form = body.querySelector('#book-form');
          const submitBtn = form.querySelector('button[type="submit"]');
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (submitBtn?.disabled) return;
            if (submitBtn) submitBtn.disabled = true;
            errBox.style.display = 'none';
            const payload = {
              title: body.querySelector('#b-title').value,
              author: body.querySelector('#b-author').value,
              genre: body.querySelector('#b-genre').value,
              total_pages: Number.parseInt(body.querySelector('#b-total').value, 10),
              current_page: Number.parseInt(body.querySelector('#b-current').value || '0', 10),
              status: body.querySelector('#b-status').value,
              book_source: body.querySelector('#b-source').value,
              isbn: existingBook?.isbn || '',
              rating: bookStarCtrl.getRating(),
              reflection: body.querySelector('#b-reflection')?.value || '',
              cover_color: selectedColor,
              cover_image: photoCtrl.getPhoto(),
            };

            try {
              const prevStatus = existingBook ? existingBook.status : '';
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
              if (payload.status === 'finished' && prevStatus !== 'finished') {
                celebrateMilestone(t('celebrate_book_finished'));
              }
              stopAllMedia();
              close();
              await load();
            } catch (err) {
              if (submitBtn) submitBtn.disabled = false;
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          });
        },
      });
    }

    function openLogModal(preselectedBookId = null, opts = {}) {
      if (!state.books.length) {
        showToast(t('toast_need_book_first'), true);
        openBookModal();
        return;
      }
      const focusDurationSeconds = Math.max(0, Math.round(Number(opts?.durationSeconds) || 0));

      const defaultBook =
        state.books.find((b) => b.id === preselectedBookId) ||
        state.books.find((b) => b.status === 'reading') ||
        state.books[0];
      const readingBooks = state.books.filter((b) => b.status === 'reading');
      const quickPickBooks = readingBooks.length > 0 ? readingBooks : state.books.slice(0, 4);

      openModal({
        title: t('modal_log_reading'),
        bodyHtml: `
          <form id="log-form" class="form-grid">
            <div id="log-err" class="form-error" style="display:none"></div>
            ${
              focusDurationSeconds > 0
                ? `<div class="focus-duration-badge">${svgIcon('bookOpen', 14)} <span>${escapeHtml(t('focus_logged_duration', { label: formatReadableDuration(focusDurationSeconds) }))}</span></div>`
                : ''
            }
            ${
              !preselectedBookId && quickPickBooks.length > 1
                ? `
              <div class="field">
                <label>${escapeHtml(t('m_quick_pick_reading'))}</label>
                <div class="quick-pick-strip">
                  ${quickPickBooks
                    .map(
                      (b) => `
                    <button type="button" class="quick-pick-chip ${b.id === defaultBook.id ? 'is-active' : ''}" data-quick-pick-book="${b.id}">
                      ${renderBookThumb(b.cover_image, b.title, true)}
                      <span class="quick-pick-chip-title">${escapeHtml(b.title)}</span>
                    </button>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `
                : ''
            }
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
            ${window.RabbitReceipts.renderStarPickerMarkup('l', defaultBook.rating || 0, escapeHtml(t('lbl_book_rating')))}
            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px;">
              <button type="submit" class="btn btn-accent">${escapeHtml(t('btn_save_entry'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const bookSelect = body.querySelector('#l-book');
          const pageInput = body.querySelector('#l-page');
          const hint = body.querySelector('#l-page-hint');
          const logStarCtrl = window.RabbitReceipts.bindStarPicker(body, 'l', defaultBook.rating || 0);

          bookSelect.addEventListener('change', () => {
            const chosen = state.books.find((b) => b.id === Number(bookSelect.value));
            if (chosen) {
              pageInput.max = chosen.total_pages;
              pageInput.value = chosen.current_page;
              hint.textContent = t('hint_prev_bookmark', {
                cur: chosen.current_page,
                total: chosen.total_pages,
              });
              logStarCtrl.setRating(chosen.rating || 0);
            }
            body.querySelectorAll('[data-quick-pick-book]').forEach((chip) => {
              chip.classList.toggle('is-active', Number(chip.dataset.quickPickBook) === Number(bookSelect.value));
            });
          });

          body.querySelectorAll('[data-quick-pick-book]').forEach((chip) => {
            chip.addEventListener('click', () => {
              bookSelect.value = chip.dataset.quickPickBook;
              bookSelect.dispatchEvent(new Event('change'));
              pageInput.focus();
            });
          });

          const form = body.querySelector('#log-form');
          const submitBtn = form.querySelector('button[type="submit"]');
          const errBox = body.querySelector('#log-err');
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (submitBtn?.disabled) return;
            if (submitBtn) submitBtn.disabled = true;
            errBox.style.display = 'none';
            try {
              const selectedBookId = Number(bookSelect.value);
              const selectedBookObj = state.books.find((b) => b.id === selectedBookId);
              const pageToNum = Number.parseInt(pageInput.value, 10);
              const willFinish =
                selectedBookObj &&
                selectedBookObj.status !== 'finished' &&
                pageToNum >= selectedBookObj.total_pages;

              await apiFetch('/api/student/logs', {
                method: 'POST',
                body: {
                  book_id: selectedBookId,
                  page_to: pageToNum,
                  log_date: body.querySelector('#l-date').value,
                  tag: body.querySelector('#l-tag').value,
                  reflection: body.querySelector('#l-reflection').value,
                  rating: logStarCtrl.getRating(),
                  duration_seconds: focusDurationSeconds,
                },
              });
              if (willFinish) {
                celebrateMilestone(t('celebrate_book_finished'));
              } else {
                showToast(t('toast_log_saved'));
              }
              close();
              await load();
            } catch (err) {
              if (submitBtn) submitBtn.disabled = false;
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

    function openPersonalTargetsModal() {
      const targets = state.personal_targets || state.user || user;
      openReadingTargetsModal({
        mode: 'personal',
        endpoint: '/api/student/goal',
        initialTargets: targets,
        onSaved: async (res) => {
          Object.assign(user, res);
          await load();
        },
      });
    }

    async function openMemberCardModal() {
      try {
        const res = await apiFetch('/api/student/member-card');
        const c = res.card;
        openModal({
          title: t('card_modal_title'),
          bodyHtml: `
            <div class="qr-card-shell">
              <div class="qr-card-banner">
                <div class="qr-card-head">
                  ${rabbitLogoImg('qr-card-logo')}
                  <div>
                    <div class="qr-card-school">${escapeHtml(c.school_name)}</div>
                    <div class="qr-card-brand">Rabbit · Reading Habit Activity</div>
                  </div>
                </div>
                <div class="qr-card-student">
                  ${renderAvatarDot(c.student.full_name, c.student.avatar_color, c.student.avatar_image)}
                  <div>
                    <strong style="display:block;font-size:1rem;">${escapeHtml(c.student.full_name)}</strong>
                    <span style="font-size:0.84rem;opacity:0.9;">${escapeHtml(t('role_class_prefix', { cls: c.student.grade_class }))} · @${escapeHtml(c.student.username)}</span>
                  </div>
                </div>
              </div>
              <div class="qr-card-code-area">
                <p style="font-size:0.86rem;color:var(--text-muted);margin:0;">${escapeHtml(t('card_modal_sub'))}</p>
                <div class="qr-svg-frame">${c.qr_svg}</div>
                <div class="qr-code-pill">
                  <span>${escapeHtml(t('card_code_label'))}: <strong>${escapeHtml(c.code)}</strong></span>
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-qr-code">${escapeHtml(t('card_copy_code'))}</button>
                </div>
              </div>
            </div>
          `,
          onMount: (body) => {
            body.querySelector('#btn-copy-qr-code').addEventListener('click', async () => {
              try {
                await navigator.clipboard.writeText(c.code);
              } catch {
                // fallback silently
              }
              showToast(t('card_copied'));
            });
          },
        });
      } catch (err) {
        showToast(err.message, true);
      }
    }

    function filteredFeedPosts() {
      const q = feedQuery.trim().toLowerCase();
      const myClsKey = String(user.grade_class || '').trim().toLowerCase();
      return state.feedPosts.filter((p) => {
        if (feedSourceFilter === 'school_library' && p.book_source !== 'school_library') {
          return false;
        }
        if (feedScopeFilter === 'my_class' && String(p.student_class || '').trim().toLowerCase() !== myClsKey) {
          return false;
        }
        if (feedScopeFilter === 'smp' && p.school_unit !== 'SMP') {
          return false;
        }
        if (feedScopeFilter === 'sma' && p.school_unit !== 'SMA') {
          return false;
        }
        if (!q) return true;
        return (
          p.book_title.toLowerCase().includes(q) ||
          (p.book_author || '').toLowerCase().includes(q) ||
          p.student_name.toLowerCase().includes(q) ||
          (p.student_class || '').toLowerCase().includes(q) ||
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

      const isElementaryStudent = Boolean(state.user?.is_elementary || state.isElementary || state.rankings?.is_elementary_student);
      const navItems = [
        { id: 'journal', icon: 'book', label: t('student_tab_journal') },
        { id: 'feed', icon: 'school', label: t('nav_feed_short') },
        { id: 'rankings', icon: 'trophy', label: t('student_tab_rankings') },
      ];
      if (studentTab === 'clan') {
        studentTab = 'feed';
        sessionStorage.setItem('rabbit_student_tab', studentTab);
      }

      const featureItems = [];

      const roleText = t('role_class_prefix', { cls: user.grade_class || '-' });
      const userWithMedal = {
        ...user,
        medal: state.user?.medal || stats.medal || null,
      };
      const loggedDays = (stats.weekly_activity || []).filter((d) => d.logged).length;
      const monthlyGoal = Number(state.user?.monthly_goal_pages || user.monthly_goal_pages) || 200;
      const pagesThisMonth = Number(stats.pages_this_month) || 0;
      const monthlyPct = Math.min(100, Math.round((pagesThisMonth / Math.max(1, monthlyGoal)) * 100));
      const rightRailHtml = '';

      const badgesList = Array.isArray(stats.badges) ? stats.badges : [];
      const isMobile = mqMobile.matches;
      if (isElementaryStudent && mobileView === 'clan') {
        mobileView = 'hub';
        sessionStorage.setItem('rabbit_student_mview', 'hub');
      }

      const habitCardHtml = `
        <section class="card habit-strip">
          <div>
            <strong style="display:block;font-size:0.98rem;">${escapeHtml(t('habit_title'))}</strong>
            <span style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(t('habit_sub'))}</span>
          </div>
          <div class="habit-visuals">
            ${renderWeeklyBarChart(stats.weekly_activity || [])}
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
          </div>
        </section>
      `;

      const badgesSectionHtml = renderTieredBadgesSection({
        title: t('badges_title'),
        badges: badgesList,
        medalSummary: stats.medal_summary || null,
        isClan: false,
      });

      const renderShelfSectionHtml = () => `
              <section>
                <div class="section-header" style="gap:10px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <h2 class="section-title">${escapeHtml(t('shelf_title', { count: books.length }))}</h2>
                    ${
                      isMobile
                        ? ''
                        : `<button type="button" class="btn btn-primary btn-sm" id="btn-add-book">${svgIcon('plus', 14)} <span>${escapeHtml(t('btn_add_book'))}</span></button>`
                    }
                  </div>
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
                                      <div class="book-title">${escapeHtml(b.title)} ${b.rating > 0 ? `<span class="book-stars-inline">${window.RabbitReceipts.renderStarString(b.rating)}</span>` : ''}</div>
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
                                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                  <button type="button" class="btn btn-secondary btn-sm" data-book-receipt="${b.id}">${svgIcon('file', 14)} <span>${escapeHtml(t('btn_book_receipt'))}</span></button>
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
      `;

      const renderLogsSectionHtml = () => `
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
                                  <span>${escapeHtml(l.librarian_reaction || '') || svgIcon('book', 14)}</span>
                                  <span>${escapeHtml(t('librarian_note_label'))}</span>
                                </div>
                                <div>${escapeHtml(l.librarian_note || t('librarian_default_note'))}</div>
                              </div>
                            `
                                : ''
                            }

                            ${renderActivitySocialSection(l, userWithMedal, { allowComment: false })}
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
      `;

      const renderFeedSectionHtml = () => `
            <section style="margin-bottom:18px;">
              <div class="section-header">
                <div>
                  <h2 class="section-title">${escapeHtml(t('feed_banner_title'))}</h2>
                  <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(isElementaryStudent ? t('feed_banner_sub') : t('feed_banner_sub_open'))}</p>
                </div>
                <div class="feed-filter-controls">
                  ${
                    !isElementaryStudent
                      ? `
                    <select id="feed-scope" class="select">
                      <option value="all" ${feedScopeFilter === 'all' ? 'selected' : ''}>${escapeHtml(t('feed_scope_all'))}</option>
                      <option value="my_class" ${feedScopeFilter === 'my_class' ? 'selected' : ''}>${escapeHtml(t('feed_scope_my_class', { cls: user.grade_class || '-' }))}</option>
                      <option value="smp" ${feedScopeFilter === 'smp' ? 'selected' : ''}>${escapeHtml(t('feed_scope_smp'))}</option>
                      <option value="sma" ${feedScopeFilter === 'sma' ? 'selected' : ''}>${escapeHtml(t('feed_scope_sma'))}</option>
                    </select>
                  `
                      : ''
                  }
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
                                  ${renderAvatarDot(p.student_name, p.student_color, p.student_avatar_image)}
                                  <div>
                                    <div>
                                      <strong>${escapeHtml(p.student_name)}</strong>
                                      ${renderMedalBadge(p.student_medal, 'sm')}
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
                              </div>

                              ${renderFeedNarrativeHtml(p)}

                              ${
                                p.librarian_note || p.librarian_reaction
                                  ? `
                                <div class="librarian-reply">
                                  <div class="librarian-reply-label">${escapeHtml(p.librarian_reaction || '') || svgIcon('book', 14)} ${escapeHtml(t('librarian_note_label'))}</div>
                                  <div>${escapeHtml(p.librarian_note || t('librarian_default_note'))}</div>
                                </div>
                              `
                                  : ''
                              }

                              ${renderActivitySocialSection(p, userWithMedal, { allowComment: !isTeacherSession })}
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
      `;

      const renderClanSectionHtml = () => {
        const cd = state.clansData || {};
        if (cd.is_elementary) {
          return `<div class="card empty-state"><p>${escapeHtml(t('clan_sd_notice'))}</p></div>`;
        }
        const myClan = cd.my_clan;
        if (!myClan) {
          const pendingSet = new Set(cd.my_pending_request_clan_ids || []);
          return `
                          <section class="clan-entry-grid">
                            <div class="card card-pad">
                              <h2 class="section-title" style="margin-bottom:6px;">${escapeHtml(t('clan_create_title'))}</h2>
                              <p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:14px;">${escapeHtml(t('clan_create_desc'))}</p>
                              <button type="button" class="btn btn-primary" id="btn-open-create-clan">${escapeHtml(t('clan_btn_create'))}</button>
                            </div>
                            <div class="card card-pad">
                              <h2 class="section-title" style="margin-bottom:6px;">${escapeHtml(t('clan_join_code_title'))}</h2>
                              <p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:12px;">${escapeHtml(t('clan_join_code_desc'))}</p>
                              <form id="join-code-form" class="join-code-row">
                                <input id="clan-invite-input" class="input" type="text" required maxlength="16" placeholder="${escapeHtml(t('clan_ph_invite_code'))}" />
                                <button type="submit" class="btn btn-accent">${escapeHtml(t('clan_btn_join_code'))}</button>
                              </form>
                            </div>
                          </section>

                          <section style="margin-top:24px;">
                            <div class="section-header">
                              <div>
                                <h2 class="section-title">${escapeHtml(t('clan_directory_title', { count: (cd.clans || []).length }))}</h2>
                                <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('clan_directory_sub'))}</p>
                              </div>
                              ${renderPeriodFilterPills(rankPeriod, 'data-rank-period')}
                            </div>
                            ${renderClanLeaderboardCards({
                              clans: cd.clans || [],
                              myClanId: null,
                              renderActions: (c) => {
                                const isPending = pendingSet.has(c.id);
                                return isPending
                                  ? `<button type="button" class="btn btn-secondary btn-sm" data-cancel-clan-req="${c.id}">${escapeHtml(t('clan_btn_pending_cancel'))}</button>`
                                  : `<button type="button" class="btn btn-accent btn-sm" data-req-join-clan="${c.id}">${escapeHtml(t('clan_btn_request_join'))}</button>`;
                              },
                            })}
                          </section>
                        `;
                      }

                      const isLeader = Number(myClan.leader_id) === Number(user.id);
                      const joinReqs = cd.join_requests || [];
                      const members = cd.my_members || [];
                      const clanRank = cd.my_clan_rankings || { by_books: [], by_pages: [] };

                      return `
                        <section class="card clan-hero" style="border-left:6px solid ${escapeHtml(myClan.badge_color || '#1F4D3A')};">
                          <div class="clan-hero-main">
                            ${renderClanEmblem(myClan.name, myClan.badge_color, myClan.avatar_image, true)}
                            <div style="flex:1;min-width:0;">
                              <h2 class="section-title section-heading-row">${escapeHtml(myClan.name)} ${renderMedalBadge(myClan.medal, 'md')}</h2>
                              <p style="font-size:0.9rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(myClan.description || '')}</p>
                              <div class="clan-metrics-row" style="margin-top:10px;">
                                <span class="badge badge-green">${escapeHtml(t('clan_leader_label', { name: myClan.leader_name || '-' }))}</span>
                                <span class="badge badge-neutral">${escapeHtml(t('clan_members_list_title', { count: members.length }))}</span>
                                <span class="badge badge-orange">${escapeHtml(t('clan_invite_code_label'))} <strong>${escapeHtml(myClan.invite_code)}</strong></span>
                              </div>
                            </div>
                          </div>
                          <div style="display:flex;gap:8px;flex-wrap:wrap;">
                            ${
                              isLeader
                                ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-edit-clan-profile">${svgIcon('camera', 15)} <span>${escapeHtml(t('clan_btn_edit_profile'))}</span></button>`
                                : ''
                            }
                            <button type="button" class="btn btn-danger btn-sm" id="btn-leave-clan">${escapeHtml(t('clan_btn_leave'))}</button>
                          </div>
                        </section>

                        ${
                          isLeader && joinReqs.length > 0
                            ? `
                          <section class="card card-pad" style="margin-top:18px;">
                            <h3 class="rank-card-title section-heading-row">${svgIcon('mail', 18)} <span>${escapeHtml(t('clan_requests_title', { count: joinReqs.length }))}</span></h3>
                            <div class="rank-list">
                              ${joinReqs
                                .map(
                                  (r) => `
                                <div class="rank-row">
                                  ${renderAvatarDot(r.full_name, r.avatar_color, r.avatar_image)}
                                  <div style="flex:1;min-width:0;">
                                    <strong>${escapeHtml(r.full_name)}</strong>
                                    <span class="badge badge-neutral" style="margin-left:4px;">${escapeHtml(t('role_class_prefix', { cls: r.grade_class }))}</span>
                                  </div>
                                  <div style="display:flex;gap:6px;">
                                    <button type="button" class="btn btn-primary btn-sm" data-decide-req="${r.id}" data-decide-action="approve">${escapeHtml(t('clan_btn_approve'))}</button>
                                    <button type="button" class="btn btn-ghost btn-sm" data-decide-req="${r.id}" data-decide-action="reject" style="color:var(--danger);">${escapeHtml(t('clan_btn_reject'))}</button>
                                  </div>
                                </div>
                              `
                                )
                                .join('')}
                            </div>
                          </section>
                        `
                            : ''
                        }

                        ${
                          isMobile
                            ? `
                          <div style="margin-top:14px;display:flex;flex-direction:column;gap:10px;">
                            ${renderCollapseCard({
                              id: 'm_clan_badges',
                              icon: 'award',
                              title: t('clan_badges_title'),
                              badge: `${(myClan.badges || []).filter((b) => b.earned).length}/6`,
                              open: Boolean(collapseState.m_clan_badges),
                              bodyHtml: renderTieredBadgesSection({
                                title: t('clan_badges_title'),
                                badges: myClan.badges || [],
                                medalSummary: myClan.medal_summary || null,
                                isClan: true,
                              }),
                            })}
                            ${renderCollapseCard({
                              id: 'm_clan_internal_rank',
                              icon: 'trophy',
                              title: t('rank_my_clan_title', { name: myClan.name }),
                              badge: members.length,
                              open: collapseState.m_clan_internal_rank !== false,
                              bodyHtml: `
                                <div style="margin-bottom:10px;">${renderPeriodFilterPills(rankPeriod, 'data-rank-period')}</div>
                                ${renderDualStudentLeaderboards({
                                  topByPoints: clanRank.by_points || clanRank.by_pages || [],
                                  topByBooks: clanRank.by_books,
                                  topByPages: clanRank.by_pages,
                                  currentUserId: user.id,
                                })}
                              `,
                            })}
                            ${renderCollapseCard({
                              id: 'm_clan_inter_rank',
                              icon: 'shield',
                              title: t('rank_inter_clan_title'),
                              badge: (cd.clans || []).length,
                              open: Boolean(collapseState.m_clan_inter_rank),
                              bodyHtml: renderClanLeaderboardCards({
                                clans: cd.clans || [],
                                myClanId: myClan.id,
                              }),
                            })}
                          </div>
                        `
                            : `
                        <section style="margin-top:18px;">
                          ${renderTieredBadgesSection({
                            title: t('clan_badges_title'),
                            badges: myClan.badges || [],
                            medalSummary: myClan.medal_summary || null,
                            isClan: true,
                          })}
                        </section>

                        <section style="margin-top:22px;">
                          <div class="section-header">
                            <h2 class="section-title">${escapeHtml(t('rank_my_clan_title', { name: myClan.name }))}</h2>
                            ${renderPeriodFilterPills(rankPeriod, 'data-rank-period')}
                          </div>
                          ${renderDualStudentLeaderboards({
                            topByPoints: clanRank.by_points || clanRank.by_pages || [],
                            topByBooks: clanRank.by_books,
                            topByPages: clanRank.by_pages,
                            currentUserId: user.id,
                          })}
                        </section>

                        <section style="margin-top:24px;">
                          <div class="section-header">
                            <div>
                              <h2 class="section-title">${escapeHtml(t('rank_inter_clan_title'))}</h2>
                              <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('rank_inter_clan_sub'))}</p>
                            </div>
                          </div>
                          ${renderClanLeaderboardCards({
                            clans: cd.clans || [],
                            myClanId: myClan.id,
                          })}
                        </section>
                        `
                        }
                      `;
      };

      const renderRankingsSectionHtml = () => {
        const rk = state.rankings || {};
        const myClassRank = rk.my_class_rankings || null;
        const myClassStudents = (myClassRank && myClassRank.students) || [];
        return `
                        <section>
                          <div class="section-header">
                            <div>
                              <h2 class="section-title section-heading-row">${svgIcon('trophy', 20)} <span>${escapeHtml(t('rank_title_school'))}</span></h2>
                              <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('rank_sub_school'))}</p>
                            </div>
                            ${renderPeriodFilterPills(rankPeriod, 'data-rank-period')}
                          </div>
                          ${
                            rk.is_elementary_student
                              ? `<div id="s-sd-board-mount">${renderElementaryGradeBoard({
                                  classes: rk.elementary_classes || [],
                                  byGrade: rk.elementary_by_grade || [],
                                  highlightClass: user.grade_class,
                                  mode: sdBoardMode,
                                  selectedGrade: sdSelectedGrade,
                                  modeAttr: 'data-s-sd-mode',
                                  gradeAttr: 'data-s-sd-grade',
                                })}</div>`
                              : renderDualStudentLeaderboards({
                                  topByPoints: rk.school_top_points || rk.school_top_pages || [],
                                  topByBooks: rk.school_top_books || [],
                                  topByPages: rk.school_top_pages || [],
                                  currentUserId: user.id,
                                })
                          }
                        </section>

                        ${
                          !rk.is_elementary_student && myClassStudents.length > 0
                            ? `
                          <section style="margin-top:26px;">
                            <div class="section-header">
                              <div>
                                <h2 class="section-title section-heading-row">${svgIcon('graduation', 19)} <span>${escapeHtml(t('rank_my_class_title', { cls: myClassRank.grade_class || user.grade_class || '-' }))}</span></h2>
                                <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('rank_my_class_sub', { cls: myClassRank.grade_class || user.grade_class || '-' }))}</p>
                              </div>
                            </div>
                            <div class="card card-pad">
                              <div class="rank-list">
                                ${myClassStudents
                                  .map((st) => {
                                    const isMe = Number(st.id) === Number(user.id);
                                    const pill =
                                      st.rank === 1
                                        ? `<span class="wall-rank-pill top-1">${svgIcon('trophy', 14)}</span>`
                                        : `<span class="wall-rank-pill ${st.rank <= 3 ? `top-${st.rank}` : ''}">#${st.rank}</span>`;
                                    return `
                                      <div class="rank-row ${isMe ? 'me' : ''}">
                                        <span class="wall-rank">${pill}</span>
                                        ${renderAvatarDot(st.full_name, st.avatar_color, st.avatar_image)}
                                        <div style="flex:1;min-width:0;">
                                          <div class="rank-name-row">
                                            <strong>${escapeHtml(st.full_name)}</strong>
                                            ${renderMedalBadge(st.medal, 'sm')}
                                            ${isMe ? `<span class="badge badge-green">${escapeHtml(t('rank_you_badge'))}</span>` : ''}
                                          </div>
                                          <div class="clan-sub-line">
                                            <span>${escapeHtml(t('role_class_prefix', { cls: st.grade_class }))}</span>
                                            <span>·</span>
                                            <span>${escapeHtml(t('rank_unit_pages', { count: st.pages_read || 0 }))}</span>
                                            <span>·</span>
                                            <span>${escapeHtml(t('rank_unit_books', { count: st.books_finished || 0 }))}</span>
                                          </div>
                                        </div>
                                        <span class="badge badge-green">${svgIcon('award', 13)} ${escapeHtml(t('rank_unit_points', { count: st.points || 0 }))}</span>
                                      </div>
                                    `;
                                  })
                                  .join('')}
                              </div>
                            </div>
                          </section>
                        `
                            : ''
                        }
                      `;
      };

      const desktopMainHtml = `
        <section class="hero-banner teacher-calm-hero">
          ${renderHeroIllustration()}
          <div>
            <h1>${escapeHtml(t('student_greeting', { name: user.full_name.split(' ')[0] }))}</h1>
            <p>${escapeHtml(streakMsg)}</p>
          </div>
          <div class="hero-cta">
            <button type="button" class="btn btn-accent" id="btn-log-reading">${svgIcon('bookOpen', 16)} <span>${escapeHtml(t('btn_log_reading'))}</span></button>
            <button type="button" class="btn btn-secondary" id="btn-monthly-receipt">${svgIcon('file', 16)} <span>${escapeHtml(t('btn_monthly_receipt'))}</span></button>
          </div>
        </section>

        <section class="teacher-calm-strip" aria-label="Ringkasan Membaca">
          <div class="teacher-calm-metrics">
            <span class="teacher-calm-pill"><strong>${stats.streak_days} ${escapeHtml(stats.streak_days === 1 ? t('unit_day') : t('unit_days'))}</strong> ${escapeHtml(t('kpi_streak'))}</span>
            <span class="teacher-calm-pill"><strong>${stats.pages_this_week}</strong> Hlm Mgg Ini</span>
            <span class="teacher-calm-pill"><strong>${stats.books_finished}</strong> Tamat (${stats.books_reading} aktif)</span>
            <span class="teacher-calm-pill"><strong>${stats.total_pages_logged}</strong> ${escapeHtml(t('unit_pages'))} · <strong>${stats.points || 0}</strong> Poin</span>
          </div>
          ${
            !isElementaryStudent
              ? `<button type="button" class="teacher-calm-pill is-button" id="rail-open-qr-card">${svgIcon('qrCode', 14)} <span>${escapeHtml(t('m_menu_qr'))}</span></button>`
              : ''
          }
        </section>

        ${
          studentTab === 'journal'
            ? `
            <div class="teacher-corner-tabs" role="tablist" aria-label="${escapeHtml(t('student_tab_journal'))}">
              <button
                type="button"
                role="tab"
                aria-selected="${journalSubTab === 'shelf' ? 'true' : 'false'}"
                class="teacher-corner-tab ${journalSubTab === 'shelf' ? 'active' : ''}"
                data-stu-j-sub="shelf"
              >
                ${svgIcon('book', 14)} <span>${escapeHtml(t('stu_subtab_shelf'))}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="${journalSubTab === 'progress' ? 'true' : 'false'}"
                class="teacher-corner-tab ${journalSubTab === 'progress' ? 'active' : ''}"
                data-stu-j-sub="progress"
              >
                ${svgIcon('award', 14)} <span>${escapeHtml(t('stu_subtab_progress'))}</span>
              </button>
            </div>
            ${
              journalSubTab === 'progress'
                ? `
              ${renderReadingTargetsPanel({
                title: t('target_panel_title'),
                subtitle: t('target_panel_sub'),
                targets: state.personal_targets || state.user || user,
                stats,
                editButtonId: 'btn-edit-goal-panel',
                classTarget: state.class_target || null,
              })}
              ${habitCardHtml}
              ${badgesSectionHtml}
            `
                : `
              <div class="student-layout">
                ${renderShelfSectionHtml()}
                ${renderLogsSectionHtml()}
              </div>
            `
            }
          `
            : studentTab === 'feed'
              ? renderFeedSectionHtml()
              : renderRankingsSectionHtml()
        }
      `;

      const studentMenuItems = [
        { id: 'progress', icon: 'award', label: t('m_menu_stu_progress') },
        { id: 'rankings', icon: 'trophy', label: t('m_menu_rankings') },
        { id: 'receipt', icon: 'file', label: t('m_menu_receipt') },
        ...(!isElementaryStudent
          ? [{ id: 'qr-card', icon: 'qrCode', label: t('m_menu_qr') }]
          : [{ id: 'add-book', icon: 'plus', label: t('m_menu_add_book') }]),
      ];

      const activeBook = books.find((b) => b.status === 'reading') || books[0] || null;
      const activeBookPct = activeBook && activeBook.total_pages
        ? Math.min(100, Math.round((activeBook.current_page / activeBook.total_pages) * 100))
        : 0;

      const renderStudentMobileMain = () => {
        if (mobileView === 'books') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_nav_books_logs'))}
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
                <div class="teacher-corner-tabs" role="tablist" style="margin-bottom:0;">
                  <button type="button" role="tab" aria-selected="${mobileBooksSub === 'shelf' ? 'true' : 'false'}" class="teacher-corner-tab ${mobileBooksSub === 'shelf' ? 'active' : ''}" data-m-stu-books-sub="shelf">
                    ${escapeHtml(t('m_menu_books'))}
                  </button>
                  <button type="button" role="tab" aria-selected="${mobileBooksSub === 'logs' ? 'true' : 'false'}" class="teacher-corner-tab ${mobileBooksSub === 'logs' ? 'active' : ''}" data-m-stu-books-sub="logs">
                    ${escapeHtml(t('m_menu_logs'))}
                  </button>
                </div>
                <button type="button" class="btn btn-primary btn-sm" id="m-btn-add-book-inline">${svgIcon('plus', 14)} <span>${escapeHtml(t('btn_add_book'))}</span></button>
              </div>
              ${mobileBooksSub === 'logs' ? renderLogsSectionHtml() : renderShelfSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'logs') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_logs'))}
              ${renderLogsSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'progress') {
          return `
            <div class="mobile-screen-enter" style="display:grid;gap:14px;">
              ${renderMobileSubpageBar(t('m_menu_stu_progress'))}
              ${renderReadingTargetsPanel({
                title: t('target_panel_title'),
                subtitle: t('target_panel_sub'),
                targets: state.personal_targets || state.user || user,
                stats,
                editButtonId: 'btn-edit-goal-panel',
                classTarget: state.class_target || null,
              })}
              ${habitCardHtml}
              ${badgesSectionHtml}
            </div>
          `;
        }
        if (mobileView === 'badges') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_badges'))}
              ${badgesSectionHtml}
              <div style="margin-top:12px;">
                ${renderCollapseCard({
                  id: 'm_stu_habit',
                  icon: 'calendar',
                  title: t('habit_title'),
                  subtitle: t('habit_sub'),
                  badge: `${loggedDays}/7`,
                  open: Boolean(collapseState.m_stu_habit),
                  bodyHtml: habitCardHtml,
                })}
              </div>
            </div>
          `;
        }
        if (mobileView === 'clan') {
          mobileView = 'hub';
          mobileSwitch = 'aktivitas';
        }
        if (mobileView === 'rankings') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_rankings'))}
              ${renderRankingsSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'targets') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('target_panel_title'))}
              ${renderReadingTargetsPanel({
                title: t('target_panel_title'),
                subtitle: t('target_panel_sub'),
                targets: state.personal_targets || state.user || user,
                stats,
                editButtonId: 'btn-edit-goal-panel',
                classTarget: state.class_target || null,
              })}
            </div>
          `;
        }
        if (mobileView === 'settings') {
          const extraCardsHtml = `
            <div class="card card-pad" style="margin-bottom:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                <strong>${escapeHtml(t('goal_title'))}</strong>
                <button type="button" class="btn btn-ghost btn-sm" id="btn-edit-goal">${escapeHtml(t('goal_edit_btn'))}</button>
              </div>
              <div class="progress-meta" style="margin-bottom:6px;">
                <span>${escapeHtml(t('goal_progress_text', { done: pagesThisMonth, target: monthlyGoal, pct: monthlyPct }))}</span>
                <span>${monthlyPct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${monthlyPct}%"></div></div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
              <button type="button" class="btn btn-secondary btn-sm" id="m-set-receipt" style="flex:1;">${svgIcon('file', 14)} <span>${escapeHtml(t('btn_monthly_receipt'))}</span></button>
              ${!isElementaryStudent ? `<button type="button" class="btn btn-secondary btn-sm" id="rail-open-qr-card" style="flex:1;">${svgIcon('qrCode', 14)} <span>${escapeHtml(t('card_btn_open'))}</span></button>` : ''}
            </div>
          `;
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_nav_settings'))}
              ${renderMobileSettingsView(userWithMedal, { roleLabel: roleText, extraCardsHtml })}
            </div>
          `;
        }

        // Hub view (Literasi / Aktivitas sliding switch + swipe surface)
        const feedSeenKey = `rabbit_stu_feed_seen_${user.id}`;
        const maxFeedId = feedPosts.reduce((mx, p) => Math.max(mx, Number(p.id) || 0), 0);
        if (mobileSwitch === 'aktivitas') {
          localStorage.setItem(feedSeenKey, String(maxFeedId));
        }
        const seenFeedId = Number(localStorage.getItem(feedSeenKey) || 0);
        const hasFeedDot = mobileSwitch !== 'aktivitas' && maxFeedId > seenFeedId;
        const slideCls =
          mobileSlideDir === 'right'
            ? 'mobile-screen-slide-right'
            : mobileSlideDir === 'left'
              ? 'mobile-screen-slide-left'
              : 'mobile-screen-enter';
        mobileSlideDir = '';
        const streakUnit = stats.streak_days === 1 ? t('unit_day') : t('unit_days');

        return `
          ${renderMobileSwitchPill({
            activeSwitch: mobileSwitch,
            leftLabel: t('m_tab_literasi'),
            rightLabel: t('m_tab_aktivitas'),
            rightDot: hasFeedDot,
          })}
          <div class="mobile-swipe-surface">
            ${
              mobileSwitch === 'aktivitas'
                ? `<div class="${slideCls}">${renderFeedSectionHtml()}</div>`
                : `
                <div class="${slideCls}">
                  <section class="card mobile-hub-summary">
                    <div class="mobile-hub-top">
                      <div style="min-width:0;">
                        <div class="mobile-hub-title">${escapeHtml(t('student_greeting', { name: user.full_name.split(' ')[0] }))}</div>
                        <div class="mobile-hub-sub">${escapeHtml(roleText)} · ${pagesThisMonth}/${monthlyGoal} ${escapeHtml(t('unit_pages'))} · <strong>${escapeHtml(t('rank_unit_points', { count: stats.points || 0 }))}</strong></div>
                      </div>
                      ${
                        activeBook
                          ? `<button type="button" class="btn btn-secondary btn-sm" id="m-stu-quick-log">${svgIcon('bookOpen', 13)} <span>${escapeHtml(t('m_stu_log_page_btn'))}</span></button>`
                          : `<button type="button" class="btn btn-secondary btn-sm" id="m-btn-add-book-inline">${svgIcon('plus', 13)} <span>${escapeHtml(t('m_menu_add_book'))}</span></button>`
                      }
                    </div>
                    ${
                      activeBook
                        ? `<div class="mobile-active-book-pill">
                             <span class="mobile-active-book-title">📖 ${escapeHtml(t('m_stu_reading_now', { title: activeBook.title }))}</span>
                             <span style="flex-shrink:0;font-weight:700;">${activeBookPct}%</span>
                           </div>`
                        : `<div class="progress-track" style="height:6px;margin-bottom:10px;"><div class="progress-fill" style="width:${monthlyPct}%"></div></div>`
                    }
                    <div class="mobile-hub-stats">
                      <button type="button" class="mobile-hub-stat" data-m-kpi="streak"><strong>${stats.streak_days} ${escapeHtml(streakUnit)}</strong><span>${escapeHtml(t('kpi_streak'))}</span></button>
                      <button type="button" class="mobile-hub-stat" data-m-kpi="finished"><strong>${stats.books_finished}</strong><span>${escapeHtml(t('kpi_books_finished'))}</span></button>
                      <button type="button" class="mobile-hub-stat" data-m-kpi="pages"><strong>${stats.total_pages_logged}</strong><span>${escapeHtml(t('kpi_total_pages'))}</span></button>
                    </div>
                  </section>
                  ${
                    logs.length === 0
                      ? renderMobileFirstStepBanner(books.length === 0 ? t('m_tip_stu_no_book') : t('m_tip_stu_first_log'))
                      : ''
                  }
                  ${renderMobileMenuGrid({ title: t('m_menu_title'), items: studentMenuItems })}
                  ${renderMobileQuoteCompact()}
                </div>
              `
            }
          </div>
        `;
      };

      const mainHtml = isMobile ? renderStudentMobileMain() : desktopMainHtml;
      const mobileBottomItems = [
        { id: 'home', icon: 'home', label: t('m_nav_home'), active: mobileView === 'hub' && mobileSwitch === 'literasi' },
        { id: 'books', icon: 'book', label: t('m_nav_books_logs'), active: mobileView === 'books' || mobileView === 'logs' },
        { id: 'fab-log', icon: 'plus', label: t('m_fab_log'), isFab: true },
        { id: 'aktivitas', icon: 'school', label: t('m_nav_activity'), active: (mobileView === 'hub' && mobileSwitch === 'aktivitas') || mobileView === 'rankings' },
        { id: 'settings', icon: 'settings', label: t('m_nav_settings'), active: mobileView === 'settings' },
      ];

      root.innerHTML = renderAppShell({
        user: userWithMedal,
        clubInfo,
        greetingTitle: t('student_greeting', { name: user.full_name.split(' ')[0] }),
        greetingSub: `${roleText} · ${clubInfo.school_name}`,
        navItems,
        activeNav: studentTab,
        featureItems,
        mainHtml,
        rightRailHtml,
        mobileBottomItems,
        hideAccountNav: true,
        hideSidebarQuote: true,
      });

      const setStudentMobileView = (view, sw = null) => {
        mobileView = view;
        sessionStorage.setItem('rabbit_student_mview', mobileView);
        if (sw) {
          mobileSwitch = sw;
          sessionStorage.setItem('rabbit_student_mswitch', mobileSwitch);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        draw();
      };

      bindAppShell(root, onLogout, user, {
        onNav: (tabId) => {
          studentTab = tabId;
          sessionStorage.setItem('rabbit_student_tab', studentTab);
          draw();
        },
        onAction: (actionId) => {
          if (actionId === 'log-reading') openLogModal();
          if (actionId === 'add-book') openBookModal();
          if (actionId === 'monthly-receipt') {
            window.RabbitReceipts.openReceiptModal({
              type: 'monthly',
              user: userWithMedal,
              books: state.books,
              logs: state.logs,
              stats: state.stats,
            });
          }
          if (actionId === 'qr-card') openMemberCardModal();
        },
        onMobileHome: () => setStudentMobileView('hub', 'literasi'),
        onMobileBottom: (id) => {
          if (id === 'home') return setStudentMobileView('hub', 'literasi');
          if (id === 'books') return setStudentMobileView('books');
          if (id === 'fab-log') {
            return openFocusReadSetupModal({
              user,
              books: state.books,
              onDirectLog: () => openLogModal(),
              onComplete: ({ bookId, durationSeconds }) => openLogModal(bookId, { durationSeconds }),
            });
          }
          if (id === 'aktivitas') return setStudentMobileView('hub', 'aktivitas');
          if (id === 'settings') return setStudentMobileView('settings');
        },
        onNotifClick: (item) => {
          const tgt = item?.target_tab || 'feed';
          if (isMobile) {
            if (tgt === 'journal' || tgt === 'logs') setStudentMobileView('logs');
            else setStudentMobileView('hub', 'aktivitas');
            return;
          }
          studentTab = tgt === 'journal' ? 'journal' : 'feed';
          sessionStorage.setItem('rabbit_student_tab', studentTab);
          draw();
        },
      });

      if (isMobile) {
        bindMobileSwitchAndSwipe(root, {
          getActive: () => mobileSwitch,
          onSwitch: (next) => {
            mobileSlideDir = next === 'aktivitas' ? 'right' : 'left';
            mobileSwitch = next;
            sessionStorage.setItem('rabbit_student_mswitch', mobileSwitch);
            draw();
          },
        });
        bindCollapseCards(root, collapseState);
        root.querySelector('#m-btn-back-home')?.addEventListener('click', () => setStudentMobileView('hub'));
        root.querySelector('#m-btn-add-book-inline')?.addEventListener('click', () => openBookModal());
        root.querySelector('#m-stu-quick-log')?.addEventListener('click', () => {
          if (activeBook) openLogModal(activeBook.id);
          else openLogModal();
        });
        root.querySelectorAll('[data-m-stu-books-sub]').forEach((btn) => {
          btn.addEventListener('click', () => {
            mobileBooksSub = btn.dataset.mStuBooksSub === 'logs' ? 'logs' : 'shelf';
            draw();
          });
        });
        root.querySelectorAll('[data-m-kpi]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const kpi = btn.dataset.mKpi;
            if (kpi === 'streak') return setStudentMobileView('progress');
            if (kpi === 'finished') {
              shelfFilter = 'finished';
              mobileBooksSub = 'shelf';
              return setStudentMobileView('books');
            }
            if (kpi === 'pages') {
              mobileBooksSub = 'logs';
              return setStudentMobileView('books');
            }
          });
        });
        root.querySelectorAll('[data-m-tile]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tileId = btn.dataset.mTile;
            if (tileId === 'books' || tileId === 'logs' || tileId === 'badges' || tileId === 'rankings' || tileId === 'progress') {
              setStudentMobileView(tileId);
            } else if (tileId === 'receipt') {
              window.RabbitReceipts.openReceiptModal({
                type: 'monthly',
                user: userWithMedal,
                books: state.books,
                logs: state.logs,
                stats: state.stats,
              });
            } else if (tileId === 'goal') {
              setStudentMobileView('targets');
            } else if (tileId === 'qr-card') {
              openMemberCardModal();
            } else if (tileId === 'add-book') {
              openBookModal();
            }
          });
        });
        if (mobileView === 'settings') {
          bindMobileSettingsView(root, userWithMedal, onLogout);
          root.querySelector('#m-set-receipt')?.addEventListener('click', () => {
            window.RabbitReceipts.openReceiptModal({
              type: 'monthly',
              user: userWithMedal,
              books: state.books,
              logs: state.logs,
              stats: state.stats,
            });
          });
        }
      }

      root.querySelector('#btn-log-reading')?.addEventListener('click', () => openLogModal());
      root.querySelector('#btn-add-book')?.addEventListener('click', () => openBookModal());
      root.querySelector('#btn-monthly-receipt')?.addEventListener('click', () => {
        window.RabbitReceipts.openReceiptModal({
          type: 'monthly',
          user: userWithMedal,
          books: state.books,
          logs: state.logs,
          stats: state.stats,
        });
      });
      root.querySelector('#btn-edit-goal')?.addEventListener('click', openPersonalTargetsModal);
      root.querySelector('#btn-edit-goal-panel')?.addEventListener('click', openPersonalTargetsModal);
      root.querySelector('#rail-open-qr-card')?.addEventListener('click', openMemberCardModal);
      root.querySelectorAll('[data-stu-j-sub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          journalSubTab = btn.dataset.stuJSub === 'progress' ? 'progress' : 'shelf';
          sessionStorage.setItem('rabbit_student_journal_sub', journalSubTab);
          draw();
        });
      });

      if ((!isMobile && studentTab === 'journal') || (isMobile && (mobileView === 'books' || mobileView === 'logs'))) {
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

        root.querySelectorAll('[data-book-receipt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const book = state.books.find((b) => b.id === Number(btn.dataset.bookReceipt));
            if (book) {
              window.RabbitReceipts.openReceiptModal({
                type: 'book',
                user: userWithMedal,
                book,
                logs: state.logs,
                stats: state.stats,
              });
            }
          });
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

        bindActivitySocialEvents(root, {
          currentUser: userWithMedal,
          posts: state.logs,
          onRefresh: load,
        });
        initLazyReflections(root, {
          listSelector: '.journal-list',
          itemSelector: '.journal-card',
          stateKey: 'student_journal',
        });
      }

      if ((!isMobile && studentTab === 'feed') || (isMobile && mobileView === 'hub' && mobileSwitch === 'aktivitas')) {
        root.querySelector('#feed-scope')?.addEventListener('change', (e) => {
          feedScopeFilter = e.target.value;
          resetLazyCount('student_feed');
          draw();
        });

        root.querySelector('#feed-source')?.addEventListener('change', (e) => {
          feedSourceFilter = e.target.value;
          resetLazyCount('student_feed');
          draw();
        });

        const searchEl = root.querySelector('#feed-search');
        searchEl?.addEventListener('input', (e) => {
          feedQuery = e.target.value;
          resetLazyCount('student_feed');
          const cursorPos = e.target.selectionStart;
          draw();
          const nextEl = root.querySelector('#feed-search');
          nextEl?.focus();
          nextEl?.setSelectionRange(cursorPos, cursorPos);
        });

        bindActivitySocialEvents(root, {
          currentUser: userWithMedal,
          posts: state.feedPosts,
          onRefresh: load,
        });

        initLazyReflections(root, {
          listSelector: '.feed-grid',
          itemSelector: '.journal-card',
          stateKey: 'student_feed',
        });
      }

      if ((!isMobile && studentTab === 'rankings') || (isMobile && mobileView === 'rankings')) {
        root.querySelectorAll('[data-rank-period]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            rankPeriod = btn.dataset.rankPeriod;
            await load();
          });
        });
        const sSdMount = root.querySelector('#s-sd-board-mount');
        const bindStudentSdControls = () => {
          if (!sSdMount) return;
          sSdMount.querySelectorAll('[data-s-sd-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
              sdBoardMode = btn.dataset.sSdMode === 'grade' ? 'grade' : 'all';
              rerenderStudentSdMount();
            });
          });
          sSdMount.querySelectorAll('[data-s-sd-grade]').forEach((btn) => {
            btn.addEventListener('click', () => {
              sdSelectedGrade = Number(btn.dataset.sSdGrade) || 1;
              rerenderStudentSdMount();
            });
          });
        };
        const rerenderStudentSdMount = () => {
          if (!sSdMount) return;
          const rk = state.rankings || {};
          sSdMount.innerHTML = renderElementaryGradeBoard({
            classes: rk.elementary_classes || [],
            byGrade: rk.elementary_by_grade || [],
            highlightClass: user.grade_class,
            mode: sdBoardMode,
            selectedGrade: sdSelectedGrade,
            modeAttr: 'data-s-sd-mode',
            gradeAttr: 'data-s-sd-grade',
          });
          bindStudentSdControls();
        };
        bindStudentSdControls();
      }

      if ((!isMobile && studentTab === 'clan') || (isMobile && mobileView === 'clan')) {
        const createBtn = root.querySelector('#btn-open-create-clan');
        if (createBtn) createBtn.addEventListener('click', openCreateClanModal);

        const joinCodeForm = root.querySelector('#join-code-form');
        if (joinCodeForm) {
          joinCodeForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              await apiFetch('/api/club/clans/join-code', {
                method: 'POST',
                body: { invite_code: root.querySelector('#clan-invite-input').value },
              });
              showToast(t('clan_toast_joined'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        }

        root.querySelectorAll('[data-req-join-clan]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              await apiFetch(`/api/club/clans/${btn.dataset.reqJoinClan}/request`, {
                method: 'POST',
                body: {},
              });
              showToast(t('clan_toast_requested'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        root.querySelectorAll('[data-cancel-clan-req]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              await apiFetch(`/api/club/clans/${btn.dataset.cancelClanReq}/request`, {
                method: 'DELETE',
              });
              showToast(t('clan_toast_req_cancelled'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        root.querySelectorAll('[data-decide-req]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              const action = btn.dataset.decideAction;
              await apiFetch(`/api/club/clans/requests/${btn.dataset.decideReq}/decide`, {
                method: 'POST',
                body: { action },
              });
              showToast(action === 'approve' ? t('clan_toast_req_approved') : t('clan_toast_req_rejected'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        const editClanBtn = root.querySelector('#btn-edit-clan-profile');
        if (editClanBtn && state.clansData?.my_clan) {
          editClanBtn.addEventListener('click', () => openEditClanProfileModal(state.clansData.my_clan));
        }

        const leaveBtn = root.querySelector('#btn-leave-clan');
        if (leaveBtn) {
          leaveBtn.addEventListener('click', async () => {
            if (!confirm(t('clan_confirm_leave'))) return;
            try {
              await apiFetch('/api/club/clans/leave', { method: 'POST' });
              showToast(t('clan_toast_left'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        }
      }
    }

    load().catch((err) => {
      showToast(err.message, true);
    });
  }

  return { render };
})();

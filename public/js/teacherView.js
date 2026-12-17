window.RabbitTeacherView = (() => {
  const {
    escapeHtml,
    initials,
    formatDate,
    todayISO,
    svgIcon,
    renderBookThumb,
    renderAvatarDot,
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
    apiFetch,
    initLazyReflections,
    renderPeriodFilterPills,
    renderElementaryLeaderboardList,
    renderElementaryGradeBoard,
    renderTeacherLeaderboardList,
    showToast,
    openModal,
    openSubModal,
    renderRightProfileCard,
    renderRightProgressCard,
    renderReadingTargetsPanel,
    renderTeacherClassTargetPanel,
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

  function render(root, user, clubInfo, onLogout) {
    let data = null;
    let activeTab = sessionStorage.getItem('rabbit_teacher_tab') || 'selasa'; // 'selasa' | 'cart' | 'students' | 'wall'
    let wallPeriod = 'month';
    let sdBoardMode = 'grade';
    let sdSelectedGrade = (() => {
      const m = String(user.grade_class || '').match(/^(?:kelas\s*|sd\s*)?([1-6])/i);
      return m ? Number(m[1]) : 1;
    })();
    let projectorActive = false;
    let projectorStep = 0;
    let studentSearchQuery = '';
    let checkinSearchQuery = '';
    let checkinListOpen = true;
    let myLogFilter = 'all';
    let cartSearchQuery = '';
    let parentReportFilter = 'all';
    const mqMobile = window.matchMedia('(max-width: 900px)');
    let mobileSwitch = sessionStorage.getItem('rabbit_teacher_mswitch') || 'literasi';
    let mobileView = sessionStorage.getItem('rabbit_teacher_mview') || 'hub';
    let mobileSlideDir = '';
    const collapseState = {};

    let lastIsMobile = mqMobile.matches;
    const onViewportChange = () => {
      if (!root.isConnected) {
        mqMobile.removeEventListener('change', onViewportChange);
        return;
      }
      if (mqMobile.matches !== lastIsMobile && data) {
        lastIsMobile = mqMobile.matches;
        draw();
      }
    };
    mqMobile.addEventListener('change', onViewportChange);

    async function load() {
      data = await apiFetch(`/api/teacher/dashboard?period=${encodeURIComponent(wallPeriod)}`);
      draw();
    }

    // Modal 1: Collective Teacher Storytelling / Read Aloud Session (1 click for whole class)
    function openSessionModal(preselectedBook = null) {
      const { students, cart_books, grade_class } = data;
      const defaultBook = preselectedBook || cart_books[0] || null;
      const initialCover = defaultBook ? defaultBook.cover_image || '' : '';
      let photoCtrl = null;
      let activityPhotoCtrl = null;

      openModal({
        title: t('t_modal_session_title', { cls: grade_class }),
        wide: true,
        onClose: () => {
          if (photoCtrl) photoCtrl.stopStream();
          if (activityPhotoCtrl) activityPhotoCtrl.stopStream();
        },
        bodyHtml: `
          <form id="t-session-form" class="form-grid">
            <div id="ts-err" class="form-error" style="display:none"></div>
            <div class="form-row-2">
              <div class="field">
                <label for="ts-title">${escapeHtml(t('lbl_book_story_title'))}</label>
                <input id="ts-title" class="input" type="text" required value="${escapeHtml(defaultBook ? defaultBook.title : '')}" placeholder="${escapeHtml(t('t_ph_story_book'))}" />
              </div>
              <div class="field">
                <label for="ts-date">${escapeHtml(t('lbl_date'))}</label>
                <input id="ts-date" class="input" type="date" required value="${todayISO()}" />
              </div>
            </div>

            ${
              cart_books.length > 0
                ? `
              <div class="form-row-2">
                <div class="field">
                  <label for="ts-cart-pick">${escapeHtml(t('t_lbl_pick_from_cart'))}</label>
                  <select id="ts-cart-pick" class="select">
                    <option value="">${escapeHtml(t('t_opt_custom_book'))}</option>
                    ${cart_books
                      .map(
                        (b) => `
                      <option value="${b.id}" ${defaultBook && Number(b.id) === Number(defaultBook.id) ? 'selected' : ''}>
                        ${escapeHtml(b.title)}${b.author ? ` — ${escapeHtml(b.author)}` : ''}
                      </option>
                    `
                      )
                      .join('')}
                  </select>
                </div>
                <div class="field">
                  <label for="ts-author">${escapeHtml(t('lbl_author'))}</label>
                  <input id="ts-author" class="input" type="text" value="${escapeHtml(defaultBook ? defaultBook.author : '')}" placeholder="${escapeHtml(t('t_ph_story_author'))}" />
                </div>
              </div>
            `
                : `
              <div class="field">
                <label for="ts-author">${escapeHtml(t('lbl_author'))}</label>
                <input id="ts-author" class="input" type="text" value="" placeholder="${escapeHtml(t('t_ph_story_author'))}" />
              </div>
            `
            }

            ${renderPhotoCaptureMarkup({
              prefix: 'ts',
              label: t('lbl_cover_photo'),
              initialImage: initialCover,
              captureMode: 'environment',
            })}

            ${renderPhotoCaptureMarkup({
              prefix: 'ts-act',
              label: t('t_lbl_activity_photo'),
              hint: t('t_hint_activity_photo'),
              initialImage: '',
              captureMode: 'environment',
            })}

            <div class="field">
              <label for="ts-notes">${escapeHtml(t('t_lbl_class_note'))}</label>
              <textarea id="ts-notes" class="textarea" placeholder="${escapeHtml(t('t_ph_class_note'))}"></textarea>
            </div>

            <div class="field">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <label>${escapeHtml(t('t_lbl_attending_students', { count: students.length }))}</label>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-ghost btn-sm" id="ts-check-all">${escapeHtml(t('t_btn_select_all'))}</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="ts-uncheck-all">${escapeHtml(t('t_btn_unselect_all'))}</button>
                </div>
              </div>
              <div class="attendance-grid">
                ${students
                  .map(
                    (s) => `
                  <label class="attendance-chip">
                    <input type="checkbox" class="ts-stu-cb" value="${s.id}" checked />
                    <span>${escapeHtml(s.full_name)}</span>
                  </label>
                `
                  )
                  .join('')}
              </div>
            </div>

            <div style="display:flex;justify-content:flex-end;gap:10px;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('t_btn_save_session'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const pick = body.querySelector('#ts-cart-pick');
          const titleEl = body.querySelector('#ts-title');
          const authorEl = body.querySelector('#ts-author');
          let chosenBook = defaultBook;

          photoCtrl = bindPhotoCaptureControls(body, {
            prefix: 'ts',
            initialImage: initialCover,
            facingMode: 'environment',
          });
          activityPhotoCtrl = bindPhotoCaptureControls(body, {
            prefix: 'ts-act',
            initialImage: '',
            facingMode: 'environment',
          });

          if (pick) {
            pick.addEventListener('change', () => {
              chosenBook = cart_books.find((b) => b.id === Number(pick.value)) || null;
              if (chosenBook) {
                titleEl.value = chosenBook.title;
                authorEl.value = chosenBook.author || '';
                photoCtrl.setPhoto(chosenBook.cover_image || '');
              }
            });
          }

          body.querySelector('#ts-check-all').addEventListener('click', () => {
            body.querySelectorAll('.ts-stu-cb').forEach((cb) => {
              cb.checked = true;
            });
          });
          body.querySelector('#ts-uncheck-all').addEventListener('click', () => {
            body.querySelectorAll('.ts-stu-cb').forEach((cb) => {
              cb.checked = false;
            });
          });

          const form = body.querySelector('#t-session-form');
          const errBox = body.querySelector('#ts-err');
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            const studentIds = Array.from(body.querySelectorAll('.ts-stu-cb:checked')).map((cb) =>
              Number(cb.value)
            );
            try {
              const res = await apiFetch('/api/teacher/sessions', {
                method: 'POST',
                body: {
                  session_date: body.querySelector('#ts-date').value,
                  activity_type: 'storytelling',
                  book_title: titleEl.value,
                  book_author: authorEl.value,
                  total_pages: chosenBook ? chosenBook.total_pages : 32,
                  cover_image: photoCtrl.getPhoto(),
                  activity_photo: activityPhotoCtrl.getPhoto(),
                  cover_color: chosenBook ? chosenBook.cover_color : '#1F4D3A',
                  notes: body.querySelector('#ts-notes').value,
                  student_ids: studentIds,
                },
              });
              showToast(t('t_toast_session_saved', { count: res.logged_students }));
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

    function openEditParentReportModal(report) {
      openModal({
        title: `${t('t_parent_report_edit_modal')} · ${report.student_name}`,
        bodyHtml: `
          <form id="t-edit-pr-form" class="form-grid">
            <div id="tpr-err" class="form-error" style="display:none"></div>
            <div class="field">
              <label for="tpr-title">${escapeHtml(t('lbl_book_title'))}</label>
              <input id="tpr-title" class="input" type="text" required value="${escapeHtml(report.book_title || '')}" />
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="tpr-pages">${escapeHtml(t('t_lbl_pages_read_count'))}</label>
                <input id="tpr-pages" class="input" type="number" min="1" max="2000" required value="${Number(report.pages_read) || 1}" />
              </div>
              <div class="field" style="display:flex;align-items:flex-end;">
                <label class="attendance-chip" style="width:100%;justify-content:center;padding:10px;">
                  <input id="tpr-finished" type="checkbox" ${report.book_status === 'finished' ? 'checked' : ''} />
                  <span>${escapeHtml(t('t_lbl_status_finished'))} (+20 pts)</span>
                </label>
              </div>
            </div>
            <div class="field">
              <label for="tpr-refl">${escapeHtml(t('lbl_reflection'))}</label>
              <textarea id="tpr-refl" class="textarea" rows="3" maxlength="600">${escapeHtml(report.reflection || '')}</textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('t_btn_update_session'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const errBox = body.querySelector('#tpr-err');
          body.querySelector('#t-edit-pr-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            try {
              await apiFetch(`/api/teacher/parent-reports/${report.id}`, {
                method: 'PATCH',
                body: {
                  book_title: body.querySelector('#tpr-title').value,
                  pages_read: Number.parseInt(body.querySelector('#tpr-pages').value, 10) || 1,
                  finished: Boolean(body.querySelector('#tpr-finished').checked),
                  reflection: body.querySelector('#tpr-refl').value,
                },
              });
              showToast(t('t_parent_report_updated'));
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

    function openEditSessionModal(sess) {
      const { students } = data;
      const resolvedIds =
        Array.isArray(sess.attendee_ids) && sess.attendee_ids.length > 0
          ? new Set(sess.attendee_ids.map((n) => Number(n)))
          : Number(sess.present_count) >= students.length
            ? new Set(students.map((s) => Number(s.id)))
            : new Set();
      let covCtrl = null;
      let actCtrl = null;
      openModal({
        title: t('t_modal_edit_session'),
        wide: true,
        onClose: () => {
          if (covCtrl) covCtrl.stopStream();
          if (actCtrl) actCtrl.stopStream();
        },
        bodyHtml: `
          <form id="teacher-edit-session-form" class="form-grid">
            <div id="tse-err" class="form-error" style="display:none"></div>
            <p class="field-hint">${escapeHtml(t('t_hint_session_followup_photo'))}</p>
            <div class="form-row-2">
              <div class="field">
                <label for="tse-title">${escapeHtml(t('lbl_book_story_title'))}</label>
                <input id="tse-title" class="input" type="text" required value="${escapeHtml(sess.book_title || '')}" />
              </div>
              <div class="field">
                <label for="tse-date">${escapeHtml(t('lbl_date'))}</label>
                <input id="tse-date" class="input" type="date" required value="${escapeHtml(sess.session_date || todayISO())}" />
              </div>
            </div>
            <div class="field">
              <label for="tse-author">${escapeHtml(t('lbl_author'))}</label>
              <input id="tse-author" class="input" type="text" value="${escapeHtml(sess.book_author || '')}" />
            </div>
            <div class="form-row-2">
              ${renderPhotoCaptureMarkup({
                prefix: 'tse-cov',
                label: t('lbl_cover_photo'),
                initialImage: sess.cover_image || '',
              })}
              ${renderPhotoCaptureMarkup({
                prefix: 'tse-act',
                label: t('t_lbl_activity_photo'),
                hint: t('t_hint_activity_photo'),
                initialImage: sess.activity_photo || '',
              })}
            </div>
            <div class="field">
              <label for="tse-notes">${escapeHtml(t('t_lbl_class_note'))}</label>
              <textarea id="tse-notes" class="textarea" maxlength="600">${escapeHtml(sess.notes || '')}</textarea>
            </div>
            <div class="field">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <label>${escapeHtml(t('t_lbl_attending_students', { count: students.length }))} · <strong id="tse-selected-count" style="color:var(--primary);">${resolvedIds.size}</strong></label>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-ghost btn-sm" id="tse-check-all">${escapeHtml(t('t_btn_select_all'))}</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="tse-uncheck-all">${escapeHtml(t('t_btn_unselect_all'))}</button>
                </div>
              </div>
              <div class="attendance-grid">
                ${students
                  .map(
                    (s) => `
                  <label class="attendance-chip">
                    <input type="checkbox" class="tse-stu-cb" value="${s.id}" ${resolvedIds.has(Number(s.id)) ? 'checked' : ''} />
                    <span>${escapeHtml(s.full_name)}</span>
                  </label>
                `
                  )
                  .join('')}
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('t_btn_update_session'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          covCtrl = bindPhotoCaptureControls(body, {
            prefix: 'tse-cov',
            initialImage: sess.cover_image || '',
          });
          actCtrl = bindPhotoCaptureControls(body, {
            prefix: 'tse-act',
            initialImage: sess.activity_photo || '',
          });
          const countEl = body.querySelector('#tse-selected-count');
          const syncSelectedCount = () => {
            if (countEl) {
              countEl.textContent = String(body.querySelectorAll('.tse-stu-cb:checked').length);
            }
          };
          body.querySelectorAll('.tse-stu-cb').forEach((cb) => cb.addEventListener('change', syncSelectedCount));
          body.querySelector('#tse-check-all')?.addEventListener('click', () => {
            body.querySelectorAll('.tse-stu-cb').forEach((cb) => {
              cb.checked = true;
            });
            syncSelectedCount();
          });
          body.querySelector('#tse-uncheck-all')?.addEventListener('click', () => {
            body.querySelectorAll('.tse-stu-cb').forEach((cb) => {
              cb.checked = false;
            });
            syncSelectedCount();
          });
          const errBox = body.querySelector('#tse-err');
          body.querySelector('#teacher-edit-session-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            const studentIds = Array.from(body.querySelectorAll('.tse-stu-cb:checked')).map((cb) =>
              Number(cb.value)
            );
            try {
              await apiFetch(`/api/teacher/sessions/${sess.id}`, {
                method: 'PATCH',
                body: {
                  book_title: body.querySelector('#tse-title').value,
                  session_date: body.querySelector('#tse-date').value,
                  book_author: body.querySelector('#tse-author').value,
                  student_ids: studentIds,
                  notes: body.querySelector('#tse-notes').value,
                  cover_image: covCtrl ? covCtrl.getPhoto() : sess.cover_image || '',
                  activity_photo: actCtrl ? actCtrl.getPhoto() : sess.activity_photo || '',
                },
              });
              showToast(t('t_toast_session_updated'));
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

    // Modal 2: "Baca Buku Bersama" — Student reads own book (supports camera cover photo, pages read, child picks mood, and >1 book/day!)
    function openCheckinModal(student) {
      const { cart_books } = data;
      let selectedCartBookId = null;
      let reactionCtrl = null;
      let photoCtrl = null;
      let keepOpenAfterSave = false;

      const todayList = student.today_logs || [];

      openModal({
        title: t('t_modal_checkin_title', { name: student.full_name }),
        wide: true,
        onClose: () => {
          if (photoCtrl) photoCtrl.stopStream();
        },
        bodyHtml: `
          <form id="t-checkin-form" class="form-grid">
            <div id="tc-err" class="form-error" style="display:none"></div>

            ${
              todayList.length > 0
                ? `
              <div style="background:var(--success-soft);border:1px solid #b7dfc6;border-radius:10px;padding:10px 12px;">
                <strong style="font-size:0.84rem;color:var(--success);display:block;margin-bottom:4px;">
                  ${escapeHtml(t('t_lbl_today_already_read', { name: student.full_name, count: todayList.length }))}
                </strong>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  ${todayList
                    .map(
                      (item) => `
                    <span class="badge badge-green">${escapeHtml(item.mood_reaction || '📖')} ${escapeHtml(item.book_title)} (${item.pages_read}p)</span>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `
                : ''
            }

            ${renderPhotoCaptureMarkup({
              prefix: 'tc',
              label: t('lbl_cover_photo'),
              initialImage: '',
              captureMode: 'environment',
            })}

            ${
              cart_books.length > 0
                ? `
              <div class="field">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px;">
                  <label style="margin:0;">${escapeHtml(t('t_lbl_tap_cart_book'))}</label>
                  <button type="button" class="btn btn-secondary btn-sm" id="tc-see-all-cart-books">
                    ${svgIcon('bookOpen', 14)} <span>${escapeHtml(t('t_btn_see_all_cart_books', { count: cart_books.length }))}</span>
                  </button>
                </div>
                <div class="cart-pick-grid" id="tc-cart-preview-grid">
                  ${cart_books
                    .slice(0, 6)
                    .map(
                      (b) => `
                    <button type="button" class="cart-pick-card" data-pick-cart-book="${b.id}">
                      ${
                        b.cover_image
                          ? `<img src="${escapeHtml(b.cover_image)}" alt="${escapeHtml(b.title)}" class="cart-pick-img" />`
                          : `<div class="cart-pick-placeholder" style="background:${escapeHtml(b.cover_color)}">📖</div>`
                      }
                      <span class="cart-pick-title">${escapeHtml(b.title)}</span>
                    </button>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `
                : ''
            }

            <div class="form-row-2">
              <div class="field">
                <label for="tc-custom-title">${escapeHtml(t('t_lbl_or_other_title'))}</label>
                <input id="tc-custom-title" class="input" type="text" placeholder="${escapeHtml(t('t_ph_other_title'))}" />
              </div>
              <div class="field">
                <label for="tc-pages-read">${escapeHtml(t('t_lbl_pages_read_count'))}</label>
                <div style="display:flex;gap:6px;align-items:center;">
                  <input id="tc-pages-read" class="input" type="number" min="1" max="1000" value="10" required />
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-pages="10">+10</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-pages="20">+20</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="tc-btn-finish">${escapeHtml(t('t_btn_quick_finished'))}</button>
                </div>
              </div>
            </div>

            <div class="field">
              <label>${escapeHtml(t('t_lbl_student_mood'))}</label>
              ${renderChildReactionPicker({ dataAttr: 'data-mood', selected: DEFAULT_CHILD_REACTION })}
            </div>

            <div class="form-row-2">
              <div class="field">
                <label for="tc-date">${escapeHtml(t('lbl_date'))}</label>
                <input id="tc-date" class="input" type="date" required value="${todayISO()}" />
              </div>
              <div class="field">
                <label for="tc-note">${escapeHtml(t('t_lbl_optional_note'))}</label>
                <input id="tc-note" class="input" type="text" placeholder="${escapeHtml(t('t_ph_optional_note'))}" />
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
              <label style="display:inline-flex;align-items:center;gap:8px;font-size:0.86rem;font-weight:600;color:var(--primary);cursor:pointer;">
                <input id="tc-open-receipt" type="checkbox" checked />
                <span>${escapeHtml(t('t_open_receipt_after_save'))}</span>
              </label>
              <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
                <button type="submit" class="btn btn-secondary" id="tc-save-another">${escapeHtml(t('t_btn_save_add_another'))}</button>
                <button type="submit" class="btn btn-accent" id="tc-save-close">${escapeHtml(t('t_btn_save_checkin'))}</button>
              </div>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const errBox = body.querySelector('#tc-err');
          const customInput = body.querySelector('#tc-custom-title');
          const pagesInput = body.querySelector('#tc-pages-read');
          let isFinished = false;

          photoCtrl = bindPhotoCaptureControls(body, {
            prefix: 'tc',
            initialImage: '',
            facingMode: 'environment',
          });

          const applySelectedCartBook = (chosen) => {
            if (!chosen) return;
            selectedCartBookId = chosen.id;
            customInput.value = chosen.title;
            if (chosen.cover_image && !photoCtrl.getPhoto()) {
              photoCtrl.setPhoto(chosen.cover_image);
            }
            body.querySelectorAll('[data-pick-cart-book]').forEach((b) => {
              b.classList.toggle('selected', Number(b.dataset.pickCartBook) === Number(chosen.id));
            });
          };

          body.querySelectorAll('[data-pick-cart-book]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const chosen = cart_books.find((b) => b.id === Number(btn.dataset.pickCartBook));
              applySelectedCartBook(chosen);
            });
          });

          body.querySelector('#tc-see-all-cart-books')?.addEventListener('click', () => {
            let modalCartQuery = '';
            openSubModal({
              title: t('t_modal_all_cart_books', { count: cart_books.length }),
              bodyHtml: `
                <div class="field">
                  <input id="tc-all-cart-search" class="input" type="search" placeholder="${escapeHtml(t('t_ph_search_cart_books'))}" />
                </div>
                <div class="cart-modal-grid" id="tc-all-cart-grid"></div>
              `,
              onMount: (subBody, subClose) => {
                const searchEl = subBody.querySelector('#tc-all-cart-search');
                const gridEl = subBody.querySelector('#tc-all-cart-grid');

                const renderGrid = () => {
                  const q = modalCartQuery.trim().toLowerCase();
                  const filtered = cart_books.filter((b) => {
                    if (!q) return true;
                    return (
                      String(b.title || '').toLowerCase().includes(q) ||
                      String(b.author || '').toLowerCase().includes(q)
                    );
                  });
                  if (!filtered.length) {
                    gridEl.innerHTML = `<p style="grid-column:1/-1;color:var(--text-muted);font-size:0.88rem;padding:10px 0;">${escapeHtml(t('rank_empty'))}</p>`;
                    return;
                  }
                  gridEl.innerHTML = filtered
                    .map(
                      (b) => `
                    <button type="button" class="cart-modal-book-btn ${Number(selectedCartBookId) === Number(b.id) ? 'selected' : ''}" data-pick-submodal-book="${b.id}">
                      ${
                        b.cover_image
                          ? `<img src="${escapeHtml(b.cover_image)}" alt="${escapeHtml(b.title)}" class="cart-pick-img" />`
                          : `<div class="cart-pick-placeholder" style="background:${escapeHtml(b.cover_color)}">📖</div>`
                      }
                      <span class="cart-pick-title">${escapeHtml(b.title)}</span>
                      <span class="cart-modal-book-meta">${escapeHtml(b.author || b.genre || '')}${b.total_pages ? ` · ${b.total_pages}p` : ''}</span>
                    </button>
                  `
                    )
                    .join('');

                  gridEl.querySelectorAll('[data-pick-submodal-book]').forEach((cardBtn) => {
                    cardBtn.addEventListener('click', () => {
                      const chosen = cart_books.find((bk) => bk.id === Number(cardBtn.dataset.pickSubmodalBook));
                      applySelectedCartBook(chosen);
                      subClose();
                    });
                  });
                };

                searchEl?.addEventListener('input', (e) => {
                  modalCartQuery = e.target.value;
                  renderGrid();
                });

                renderGrid();
                setTimeout(() => searchEl?.focus(), 40);
              },
            });
          });

          customInput.addEventListener('input', () => {
            const chosen = cart_books.find((b) => b.id === selectedCartBookId);
            if (!chosen || customInput.value.trim() !== chosen.title) {
              selectedCartBookId = null;
              body
                .querySelectorAll('[data-pick-cart-book]')
                .forEach((b) => b.classList.remove('selected'));
            }
          });

          const finishBtn = body.querySelector('#tc-btn-finish');
          const syncFinishBtn = () => {
            if (!finishBtn) return;
            finishBtn.classList.toggle('btn-primary', isFinished);
            finishBtn.classList.toggle('btn-secondary', !isFinished);
            finishBtn.textContent = isFinished ? `✓ ${t('t_btn_quick_finished')}` : t('t_btn_quick_finished');
          };

          body.querySelectorAll('[data-quick-pages]').forEach((btn) => {
            btn.addEventListener('click', () => {
              pagesInput.value = btn.dataset.quickPages;
              isFinished = false;
              syncFinishBtn();
            });
          });

          finishBtn.addEventListener('click', () => {
            isFinished = !isFinished;
            const chosen = cart_books.find((b) => b.id === selectedCartBookId);
            if (isFinished && chosen && chosen.total_pages) {
              pagesInput.value = chosen.total_pages;
            }
            syncFinishBtn();
          });

          reactionCtrl = bindChildReactionPicker(body, 'data-mood', DEFAULT_CHILD_REACTION);

          body.querySelector('#tc-save-another').addEventListener('click', () => {
            keepOpenAfterSave = true;
          });
          body.querySelector('#tc-save-close').addEventListener('click', () => {
            keepOpenAfterSave = false;
          });

          const form = body.querySelector('#t-checkin-form');
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            const openReceiptChecked = Boolean(body.querySelector('#tc-open-receipt')?.checked);
            try {
              const saved = await apiFetch('/api/teacher/checkin', {
                method: 'POST',
                body: {
                  student_id: student.id,
                  cart_book_id: selectedCartBookId,
                  book_title: customInput.value.trim(),
                  pages_read: Number.parseInt(pagesInput.value, 10) || 10,
                  cover_image: photoCtrl.getPhoto(),
                  log_date: body.querySelector('#tc-date').value,
                  finished: isFinished,
                  mood_reaction: reactionCtrl ? reactionCtrl.getMood() : DEFAULT_CHILD_REACTION,
                  note: body.querySelector('#tc-note').value,
                },
              });
              showToast(t('t_toast_checkin_saved', { name: student.full_name }));
              close();
              await load();
              if (keepOpenAfterSave) {
                const refreshed = data.students.find((s) => s.id === student.id);
                if (refreshed) openCheckinModal(refreshed);
              } else if (openReceiptChecked && saved.book && window.RabbitReceipts) {
                window.RabbitReceipts.openReceiptModal({
                  type: 'book',
                  user: saved.student || student,
                  book: saved.book,
                  books: saved.books || [],
                  logs: saved.logs || [],
                  stats: saved.stats || student.stats,
                });
              }
            } catch (err) {
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          });
        },
      });
    }

    function openAddStudentModal() {
      openModal({
        title: t('t_modal_add_student', { cls: data.grade_class }),
        bodyHtml: `
          <form id="t-add-stu-form" class="form-grid">
            <div id="tas-err" class="form-error" style="display:none"></div>
            <div class="field">
              <label for="tas-name">${escapeHtml(t('lbl_full_name'))}</label>
              <input id="tas-name" class="input" type="text" required placeholder="${escapeHtml(t('t_ph_student_name'))}" />
              <span class="field-hint">${escapeHtml(t('t_hint_no_gadget_student'))}</span>
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('t_btn_add_student'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const errBox = body.querySelector('#tas-err');
          body.querySelector('#t-add-stu-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            try {
              await apiFetch('/api/teacher/students', {
                method: 'POST',
                body: { full_name: body.querySelector('#tas-name').value },
              });
              showToast(t('t_toast_student_added'));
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

    async function openStudentHistoryModal(studentId) {
      try {
        const detail = await apiFetch(`/api/teacher/students/${studentId}`);
        const receiptBooks = detail.books || [];
        openModal({
          title: `${detail.student.full_name} — ${detail.student.grade_class}`,
          wide: true,
          bodyHtml: `
            <div class="kpi-grid" style="margin-bottom:16px;">
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_books_finished'))}</div>
                <div class="kpi-value">${detail.stats.books_finished}</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_total_pages'))}</div>
                <div class="kpi-value">${detail.stats.total_pages_logged}</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('t_kpi_total_sessions'))}</div>
                <div class="kpi-value">${detail.stats.total_logs}</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_total_points'))}</div>
                <div class="kpi-value">${detail.stats.points || 0}</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_streak_short'))}</div>
                <div class="kpi-value">${detail.stats.streak_days}d</div>
              </div>
            </div>

            <div class="student-receipt-bar">
              <div style="flex:1;min-width:200px;">
                <strong style="font-size:0.94rem;display:block;color:var(--primary);">${escapeHtml(t('t_stu_receipts_title'))}</strong>
                <span style="font-size:0.79rem;color:var(--text-muted);">${escapeHtml(t('t_stu_receipts_sub'))}</span>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="btn-t-stu-monthly-receipt">
                ${svgIcon('file', 14)} <span>${escapeHtml(t('t_btn_monthly_receipt'))}</span>
              </button>
            </div>

            <div style="margin-bottom:16px;">
              <h4 style="margin-bottom:8px;font-size:0.92rem;">${escapeHtml(t('t_finished_books_receipt_list', { count: receiptBooks.length }))}</h4>
              ${
                receiptBooks.length === 0
                  ? `<p style="color:var(--text-muted);font-size:0.84rem;">${escapeHtml(t('t_no_finished_books_receipt'))}</p>`
                  : `
                <div class="finished-receipt-grid">
                  ${receiptBooks
                    .map(
                      (bk) => `
                    <div class="finished-receipt-row">
                      <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                        ${renderBookThumb(bk.cover_image, bk.title, true)}
                        <div style="min-width:0;">
                          <div style="font-weight:700;font-size:0.88rem;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <span>${escapeHtml(bk.title)}</span>
                            <span class="badge ${bk.status === 'finished' ? 'badge-green' : 'badge-neutral'}">${escapeHtml(bk.status === 'finished' ? t('t_lbl_status_finished') : t('t_lbl_status_reading'))}</span>
                          </div>
                          <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(bk.author ? `${bk.author} · ` : '')}${bk.current_page}/${bk.total_pages} p${bk.finished_at ? ` · ${escapeHtml(formatDate(bk.finished_at))}` : bk.last_log_date ? ` · ${escapeHtml(formatDate(bk.last_log_date))}` : ''}</div>
                        </div>
                      </div>
                      <button type="button" class="btn btn-accent btn-sm" data-t-stu-book-receipt="${bk.id}">
                        ${svgIcon('file', 13)} <span>${escapeHtml(t('t_btn_finished_receipt'))}</span>
                      </button>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              `
              }
            </div>

            <h4 style="margin-bottom:10px;">${escapeHtml(t('lbl_entries_count', { count: detail.logs.length }))}</h4>
            <div class="journal-list">
              ${
                detail.logs.length === 0
                  ? `<p style="color:var(--text-muted);">${escapeHtml(t('no_logs_recorded'))}</p>`
                  : detail.logs
                      .map(
                        (l) => `
                  <div class="card journal-card">
                    <div class="book-card-row">
                      ${renderBookThumb(l.book_cover_image, l.book_title, true)}
                      <div style="flex:1;">
                        <div class="journal-book">${escapeHtml(l.book_title)} ${escapeHtml(l.mood_reaction || '')}</div>
                        <div class="journal-meta">
                          <span>${escapeHtml(formatDate(l.log_date))}</span>
                          <span>·</span>
                          <span>${escapeHtml(t('pages_jump', { from: l.page_from, to: l.page_to, read: l.pages_read }))}</span>
                        </div>
                        <p class="journal-reflection">${escapeHtml(l.reflection || '')}</p>
                      </div>
                    </div>
                  </div>
                `
                      )
                      .join('')
              }
            </div>
          `,
          onMount: (body, close) => {
            body.querySelector('#btn-t-stu-monthly-receipt')?.addEventListener('click', () => {
              close();
              window.RabbitReceipts.openReceiptModal({
                type: 'monthly',
                user: detail.student,
                books: detail.books,
                logs: detail.logs,
                stats: detail.stats,
              });
            });
            body.querySelectorAll('[data-t-stu-book-receipt]').forEach((btn) => {
              btn.addEventListener('click', () => {
                const bk = receiptBooks.find((b) => Number(b.id) === Number(btn.dataset.tStuBookReceipt));
                if (bk) {
                  close();
                  window.RabbitReceipts.openReceiptModal({
                    type: 'book',
                    user: detail.student,
                    book: bk,
                    books: detail.books,
                    logs: detail.logs,
                    stats: detail.stats,
                  });
                }
              });
            });
            initLazyReflections(body, {
              listSelector: '.journal-list',
              itemSelector: '.journal-card',
              scrollRoot: body.closest('.modal-panel'),
              stateKey: `teacher_student_${studentId}`,
            });
          },
        });
      } catch (err) {
        showToast(err.message, true);
      }
    }

    function openPersonalBookModal(existingBook = null) {
      const isEdit = Boolean(existingBook);
      let selectedColor = existingBook ? existingBook.cover_color : SPINE_COLORS[0];
      let photoCtrl = null;
      openModal({
        title: isEdit ? t('modal_edit_book') : t('modal_add_book'),
        onClose: () => {
          if (photoCtrl) photoCtrl.stopStream();
        },
        bodyHtml: `
          <form id="t-pbook-form" class="form-grid">
            <div id="tpb-err" class="form-error" style="display:none"></div>
            <div class="field">
              <label for="tpb-title">${escapeHtml(t('lbl_book_title'))}</label>
              <input id="tpb-title" class="input" type="text" required value="${escapeHtml(existingBook?.title || '')}" placeholder="${escapeHtml(t('ph_book_title'))}" />
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="tpb-author">${escapeHtml(t('lbl_author'))}</label>
                <input id="tpb-author" class="input" type="text" value="${escapeHtml(existingBook?.author || '')}" placeholder="${escapeHtml(t('ph_author'))}" />
              </div>
              <div class="field">
                <label for="tpb-genre">${escapeHtml(t('lbl_genre'))}</label>
                <input id="tpb-genre" class="input" type="text" value="${escapeHtml(existingBook?.genre || 'Pendidikan')}" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="tpb-total">${escapeHtml(t('lbl_total_pages'))}</label>
                <input id="tpb-total" class="input" type="number" min="1" max="20000" required value="${existingBook?.total_pages || 200}" />
              </div>
              <div class="field">
                <label for="tpb-current">${escapeHtml(t('lbl_current_page'))}</label>
                <input id="tpb-current" class="input" type="number" min="0" value="${existingBook?.current_page || 0}" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="tpb-status">${escapeHtml(t('lbl_status'))}</label>
                <select id="tpb-status" class="select">
                  <option value="reading" ${!existingBook || existingBook.status === 'reading' ? 'selected' : ''}>${escapeHtml(t('status_reading'))}</option>
                  <option value="want_to_read" ${existingBook?.status === 'want_to_read' ? 'selected' : ''}>${escapeHtml(t('status_want_to_read'))}</option>
                  <option value="finished" ${existingBook?.status === 'finished' ? 'selected' : ''}>${escapeHtml(t('status_finished'))}</option>
                </select>
              </div>
              <div class="field">
                <label for="tpb-source">${escapeHtml(t('lbl_book_source'))}</label>
                <select id="tpb-source" class="select">
                  <option value="personal" ${!existingBook || existingBook.book_source === 'personal' ? 'selected' : ''}>${escapeHtml(t('src_personal'))}</option>
                  <option value="school_library" ${existingBook?.book_source === 'school_library' ? 'selected' : ''}>${escapeHtml(t('src_school_library'))}</option>
                </select>
              </div>
            </div>
            ${renderPhotoCaptureMarkup({
              prefix: 'tpb',
              label: t('lbl_cover_photo'),
              initialImage: existingBook?.cover_image || '',
              captureMode: 'environment',
            })}
            ${window.RabbitReceipts.renderStarPickerMarkup('tpb', existingBook?.rating || 0, escapeHtml(t('lbl_book_rating')))}
            <div class="field">
              <label for="tpb-reflection">${escapeHtml(t('lbl_book_reflection_opt'))}</label>
              <textarea id="tpb-reflection" class="textarea" rows="2" maxlength="2000" placeholder="${escapeHtml(t('ph_book_reflection_opt'))}"></textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;">
              <button type="submit" class="btn btn-primary">${escapeHtml(isEdit ? t('btn_save_changes') : t('btn_add_to_shelf'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          photoCtrl = bindPhotoCaptureControls(body, {
            prefix: 'tpb',
            initialImage: existingBook?.cover_image || '',
            facingMode: 'environment',
          });
          const tpbStarCtrl = window.RabbitReceipts.bindStarPicker(body, 'tpb', existingBook?.rating || 0);
          const statusSel = body.querySelector('#tpb-status');
          const totalIn = body.querySelector('#tpb-total');
          const curIn = body.querySelector('#tpb-current');
          const syncTeacherFinishedPages = () => {
            if (statusSel.value === 'finished') {
              const tot = Number.parseInt(totalIn.value, 10);
              if (Number.isInteger(tot) && tot > 0) curIn.value = tot;
            }
          };
          statusSel.addEventListener('change', syncTeacherFinishedPages);
          totalIn.addEventListener('change', syncTeacherFinishedPages);
          const errBox = body.querySelector('#tpb-err');
          const tBookForm = body.querySelector('#t-pbook-form');
          const tBookSubmitBtn = tBookForm.querySelector('button[type="submit"]');
          tBookForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (tBookSubmitBtn?.disabled) return;
            if (tBookSubmitBtn) tBookSubmitBtn.disabled = true;
            errBox.style.display = 'none';
            const payload = {
              title: body.querySelector('#tpb-title').value,
              author: body.querySelector('#tpb-author').value,
              genre: body.querySelector('#tpb-genre').value,
              total_pages: Number.parseInt(body.querySelector('#tpb-total').value, 10),
              current_page: Number.parseInt(body.querySelector('#tpb-current').value || '0', 10),
              status: body.querySelector('#tpb-status').value,
              book_source: body.querySelector('#tpb-source').value,
              rating: tpbStarCtrl.getRating(),
              reflection: body.querySelector('#tpb-reflection')?.value || '',
              cover_color: selectedColor,
              cover_image: photoCtrl.getPhoto(),
            };
            try {
              const prevStatus = existingBook ? existingBook.status : '';
              if (isEdit) {
                await apiFetch(`/api/teacher/personal/books/${existingBook.id}`, {
                  method: 'PATCH',
                  body: payload,
                });
                showToast(t('toast_book_updated'));
              } else {
                await apiFetch('/api/teacher/personal/books', {
                  method: 'POST',
                  body: payload,
                });
                showToast(t('toast_book_added'));
              }
              if (payload.status === 'finished' && prevStatus !== 'finished') {
                celebrateMilestone(t('celebrate_book_finished'));
              }
              close();
              await load();
            } catch (err) {
              if (tBookSubmitBtn) tBookSubmitBtn.disabled = false;
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          });
        },
      });
    }

    function openPersonalLogModal(preselectedBookId = null, opts = {}) {
      const myBooks = data.my_books || [];
      if (!myBooks.length) {
        showToast(t('toast_need_book_first'), true);
        openPersonalBookModal();
        return;
      }
      const focusDurationSeconds = Math.max(0, Math.round(Number(opts?.durationSeconds) || 0));
      const defaultBook =
        myBooks.find((b) => b.id === preselectedBookId) ||
        myBooks.find((b) => b.status === 'reading') ||
        myBooks[0];

      openModal({
        title: t('modal_log_reading'),
        bodyHtml: `
          <form id="t-plog-form" class="form-grid">
            <div id="tpl-err" class="form-error" style="display:none"></div>
            ${
              focusDurationSeconds > 0
                ? `<div class="focus-duration-badge">${svgIcon('bookOpen', 14)} <span>${escapeHtml(t('focus_logged_duration', { label: formatReadableDuration(focusDurationSeconds) }))}</span></div>`
                : ''
            }
            <div class="field">
              <label for="tpl-book">${escapeHtml(t('lbl_book'))}</label>
              <select id="tpl-book" class="select">
                ${myBooks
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
                <label for="tpl-page">${escapeHtml(t('lbl_page_reached'))}</label>
                <input id="tpl-page" class="input" type="number" min="0" max="${defaultBook.total_pages}" required value="${defaultBook.current_page}" />
              </div>
              <div class="field">
                <label for="tpl-date">${escapeHtml(t('lbl_date'))}</label>
                <input id="tpl-date" class="input" type="date" required value="${todayISO()}" />
              </div>
            </div>
            <div class="field">
              <label for="tpl-tag">${escapeHtml(t('lbl_entry_tag'))}</label>
              <select id="tpl-tag" class="select">
                ${TAG_OPTIONS.map((tag) => `<option value="${escapeHtml(tag)}">${escapeHtml(translateTag(tag))}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="tpl-reflection">${escapeHtml(t('lbl_reflection_prompt'))}</label>
              <textarea id="tpl-reflection" class="textarea" placeholder="${escapeHtml(t('ph_reflection'))}"></textarea>
            </div>
            ${window.RabbitReceipts.renderStarPickerMarkup('tpl', defaultBook.rating || 0, escapeHtml(t('lbl_book_rating')))}
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-accent">${escapeHtml(t('btn_save_entry'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const bookSelect = body.querySelector('#tpl-book');
          const pageInput = body.querySelector('#tpl-page');
          const tplStarCtrl = window.RabbitReceipts.bindStarPicker(body, 'tpl', defaultBook.rating || 0);
          bookSelect.addEventListener('change', () => {
            const chosen = myBooks.find((b) => b.id === Number(bookSelect.value));
            if (chosen) {
              pageInput.max = chosen.total_pages;
              pageInput.value = chosen.current_page;
              tplStarCtrl.setRating(chosen.rating || 0);
            }
          });
          const errBox = body.querySelector('#tpl-err');
          const tLogForm = body.querySelector('#t-plog-form');
          const tLogSubmitBtn = tLogForm.querySelector('button[type="submit"]');
          tLogForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (tLogSubmitBtn?.disabled) return;
            if (tLogSubmitBtn) tLogSubmitBtn.disabled = true;
            errBox.style.display = 'none';
            try {
              const bid = Number(bookSelect.value);
              const bObj = myBooks.find((b) => b.id === bid);
              const pageToNum = Number.parseInt(pageInput.value, 10);
              const willFinish = bObj && bObj.status !== 'finished' && pageToNum >= bObj.total_pages;
              await apiFetch('/api/teacher/personal/logs', {
                method: 'POST',
                body: {
                  book_id: bid,
                  page_to: pageToNum,
                  log_date: body.querySelector('#tpl-date').value,
                  tag: body.querySelector('#tpl-tag').value,
                  reflection: body.querySelector('#tpl-reflection').value,
                  rating: tplStarCtrl.getRating(),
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
              if (tLogSubmitBtn) tLogSubmitBtn.disabled = false;
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          });
        },
      });
    }

    function openPersonalEditLogModal(log) {
      openModal({
        title: t('modal_edit_log', { title: log.book_title }),
        bodyHtml: `
          <form id="t-pedit-log-form" class="form-grid">
            <div id="tpel-err" class="form-error" style="display:none"></div>
            <div class="form-row-2">
              <div class="field">
                <label for="tpel-date">${escapeHtml(t('lbl_date'))}</label>
                <input id="tpel-date" class="input" type="date" required value="${escapeHtml(log.log_date)}" />
              </div>
              <div class="field">
                <label for="tpel-tag">${escapeHtml(t('lbl_entry_tag'))}</label>
                <select id="tpel-tag" class="select">
                  ${TAG_OPTIONS.map(
                    (tag) => `<option value="${escapeHtml(tag)}" ${tag === log.tag ? 'selected' : ''}>${escapeHtml(translateTag(tag))}</option>`
                  ).join('')}
                </select>
              </div>
            </div>
            <div class="field">
              <label for="tpel-reflection">${escapeHtml(t('lbl_reflection'))}</label>
              <textarea id="tpel-reflection" class="textarea">${escapeHtml(log.reflection || '')}</textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_changes'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const errBox = body.querySelector('#tpel-err');
          body.querySelector('#t-pedit-log-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            try {
              await apiFetch(`/api/teacher/personal/logs/${log.id}`, {
                method: 'PATCH',
                body: {
                  log_date: body.querySelector('#tpel-date').value,
                  tag: body.querySelector('#tpel-tag').value,
                  reflection: body.querySelector('#tpel-reflection').value,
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
      const targets = data.personal_targets || data.teacher || user;
      openReadingTargetsModal({
        mode: 'personal',
        endpoint: '/api/teacher/personal/goal',
        initialTargets: targets,
        onSaved: async (res) => {
          Object.assign(user, res);
          await load();
        },
      });
    }

    function openClassTargetsModal() {
      openReadingTargetsModal({
        mode: 'class',
        endpoint: '/api/teacher/class-target',
        initialTargets: data.class_target || {},
        gradeClass: data.grade_class || user.grade_class,
        onSaved: async () => {
          await load();
        },
      });
    }

    function draw() {
      const { grade_class, summary, students, cart, cart_books, sessions, appreciation } = data;
      const myStats = data.my_stats || {
        streak_days: 0,
        books_finished: 0,
        total_pages_logged: 0,
        pages_this_month: 0,
        weekly_activity: [],
        badges: [],
        medal_summary: null,
        medal: null,
      };
      const myBooks = data.my_books || [];
      const myLogs = data.my_logs || [];
      const teacherFeed = data.teacher_feed || [];
      const userWithMedal = {
        ...user,
        medal: data.teacher?.medal || myStats.medal || null,
      };

      const parentReports = data.parent_reports || [];
      const parentReportsToday = parentReports.filter((r) => r.log_date === todayISO()).length;

      const navItems = [
        { id: 'selasa', icon: 'bookOpen', label: t('t_tab_selasa') },
        { id: 'cart', icon: 'cart', label: t('nav_cart_short'), badge: cart_books.length },
        { id: 'students', icon: 'users', label: t('nav_students_short'), badge: students.length },
        { id: 'parent-reports', icon: 'file', label: t('t_tab_parent_reports'), badge: parentReportsToday || parentReports.length || null },
        { id: 'my-reading', icon: 'award', label: t('t_tab_my_reading') },
        { id: 'teacher-feed', icon: 'message', label: t('t_tab_teacher_feed'), badge: teacherFeed.length },
        { id: 'wall', icon: 'tv', label: t('t_tab_wall') },
      ];
      const featureItems = [
        { id: 'session', icon: 'megaphone', label: t('nav_teacher_session'), accent: true },
        { id: 'log-personal', icon: 'book', label: t('btn_log_reading') },
        { id: 'monthly-receipt', icon: 'file', label: t('btn_monthly_receipt') },
        { id: 'add-student', icon: 'plus', label: t('nav_add_student') },
      ];

      const roleText = t('role_teacher_prefix', { cls: grade_class || '-' });
      const topClassReaders = (appreciation?.top_readers || []).slice(0, 3);
      const myGoalPages = Number(data.teacher?.monthly_goal_pages || user.monthly_goal_pages) || 200;
      const myMonthPages = Number(myStats.pages_this_month) || 0;
      const myMonthPct = Math.min(100, Math.round((myMonthPages / Math.max(1, myGoalPages)) * 100));

      const rightRailHtml = `
        ${renderRightProfileCard(userWithMedal, roleText, [
          { value: summary.total_students, label: t('nav_students_short') },
          { value: `${myStats.streak_days}h`, label: t('kpi_streak') },
        ])}
        ${renderRightProgressCard({
          title: t('t_rail_my_progress'),
          subtitle: t('goal_progress_text', { done: myMonthPages, target: myGoalPages, pct: myMonthPct }),
          value: myMonthPages,
          max: myGoalPages,
          barLabel: `${myStats.books_finished} ${t('kpi_books_finished')} · ${myStats.total_pages_logged} ${t('th_pages')}`,
          actionHtml: `<button type="button" class="btn btn-ghost btn-sm" id="btn-t-edit-goal">${escapeHtml(t('goal_edit_btn'))}</button>`,
        })}
        ${renderRightProgressCard({
          title: t('rail_class_progress'),
          subtitle: t('rail_checked_today', {
            done: summary.logged_today_count,
            total: summary.total_students,
          }),
          value: summary.logged_today_count,
          max: summary.total_students || 1,
          barLabel: t('t_sub_total_pages', { pages: summary.total_pages }),
        })}
        ${
          topClassReaders.length
            ? `
          <div class="card rail-card">
            <div class="rail-card-head">
              <h4 class="section-heading-row">${svgIcon('trophy', 16)} <span>${escapeHtml(t('rail_top_readers'))}</span></h4>
            </div>
            <div class="rail-mini-list">
              ${topClassReaders
                .map(
                  (r, idx) => `
                <div class="rail-mini-row">
                  <span class="wall-rank-pill ${idx < 3 ? `top-${idx + 1}` : ''}">${idx === 0 ? svgIcon('trophy', 13) : `#${idx + 1}`}</span>
                  ${renderAvatarDot(r.full_name, r.avatar_color, r.avatar_image)}
                  <div class="rail-mini-info">
                    <strong>${escapeHtml(r.full_name)} ${renderMedalBadge(r.medal, 'sm')}</strong>
                    <small>${escapeHtml(t('rank_unit_points', { count: r.points || 0 }))} · ${escapeHtml(t('t_wall_reader_stats', { logs: r.total_logs, pages: r.total_pages_logged }))}</small>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </div>
        `
            : ''
        }
      `;

      const isMobile = mqMobile.matches;

      const openTeacherFabChooserModal = () => {
        openModal({
          title: t('m_fab_teacher'),
          bodyHtml: `
            <div style="display:grid;gap:10px;">
              <button type="button" class="btn btn-primary" id="m-fab-t-session" style="justify-content:flex-start;padding:13px 16px;">
                ${svgIcon('megaphone', 18)} <span>${escapeHtml(t('t_btn_storytelling_session'))}</span>
              </button>
              <button type="button" class="btn btn-secondary" id="m-fab-t-checkin" style="justify-content:flex-start;padding:13px 16px;">
                ${svgIcon('edit', 18)} <span>${escapeHtml(t('m_menu_t_checkin'))}</span>
              </button>
              <button type="button" class="btn btn-secondary" id="m-fab-t-personal" style="justify-content:flex-start;padding:13px 16px;">
                ${svgIcon('bookOpen', 18)} <span>${escapeHtml(t('focus_opt_timer_title'))}</span>
              </button>
            </div>
          `,
          onMount: (body, close) => {
            body.querySelector('#m-fab-t-session')?.addEventListener('click', () => {
              close();
              openSessionModal();
            });
            body.querySelector('#m-fab-t-checkin')?.addEventListener('click', () => {
              close();
              mobileView = 'checkin';
              sessionStorage.setItem('rabbit_teacher_mview', 'checkin');
              draw();
            });
            body.querySelector('#m-fab-t-personal')?.addEventListener('click', () => {
              close();
              openFocusReadSetupModal({
                user,
                books: data.my_books || [],
                onDirectLog: () => openPersonalLogModal(),
                onComplete: ({ bookId, durationSeconds }) => openPersonalLogModal(bookId, { durationSeconds }),
              });
            });
          },
        });
      };

      const renderCheckinSectionHtml = () => {
        const qCheck = checkinSearchQuery.trim().toLowerCase();
        const filteredCheckinStudents = qCheck
          ? students.filter((s) => s.full_name.toLowerCase().includes(qCheck))
          : students;
        return `
            <section style="margin-bottom:26px;">
              <div class="section-header" style="gap:10px;">
                <div>
                  <h2 class="section-title">${escapeHtml(t('t_checkin_heading'))}</h2>
                  <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('t_checkin_sub'))}</p>
                </div>
                ${
                  isMobile
                    ? ''
                    : `<button type="button" class="btn btn-ghost btn-sm" id="btn-t-toggle-checkin">
                        ${escapeHtml(checkinListOpen ? t('t_checkin_toggle_hide') : t('t_checkin_toggle_show', { count: students.length }))}
                      </button>`
                }
              </div>

              ${
                checkinListOpen || isMobile
                  ? `
                ${
                  students.length > 6
                    ? `
                  <div style="margin-bottom:12px;max-width:340px;">
                    <input id="t-checkin-search" class="input" type="search" value="${escapeHtml(checkinSearchQuery)}" placeholder="${escapeHtml(t('t_checkin_search_ph'))}" />
                  </div>
                `
                    : ''
                }
                <div class="student-tap-grid">
                  ${filteredCheckinStudents
                    .map(
                      (s) => `
                  <button type="button" class="card student-tap-btn ${s.logged_today ? 'done' : ''}" data-checkin-student="${s.id}">
                    <div style="display:flex;align-items:center;gap:10px;width:100%;">
                      ${renderAvatarDot(s.full_name, s.avatar_color, s.avatar_image)}
                      <div style="text-align:left;flex:1;min-width:0;">
                        <div style="font-weight:700;font-size:0.94rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(s.full_name)}</div>
                        <div style="font-size:0.78rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${
                            s.latest_log
                              ? `${escapeHtml(s.latest_log.mood_reaction || '📖')} ${escapeHtml(s.latest_log.book_title)}`
                              : escapeHtml(t('t_not_logged_yet'))
                          }
                          · <strong>${escapeHtml(t('rank_unit_points', { count: s.stats.points || 0 }))}</strong>
                        </div>
                      </div>
                      <span class="badge ${s.logged_today ? 'badge-success' : 'badge-neutral'}">
                        ${
                          s.today_count > 0
                            ? escapeHtml(
                                t(s.today_count === 1 ? 't_today_books_badge' : 't_today_books_badge_plural', {
                                  count: s.today_count,
                                })
                              )
                            : '+'
                        }
                      </span>
                    </div>
                  </button>
                `
                    )
                    .join('')}
                </div>
              `
                  : ''
              }
            </section>`;
      };

      const renderSelasaSessionsHtml = () => `

            <section>
              <div class="section-header">
                <h2 class="section-title">${escapeHtml(t('t_recent_sessions_title', { count: sessions.length }))}</h2>
              </div>
              ${
                sessions.length === 0
                  ? `<div class="card empty-state"><h4>${escapeHtml(t('t_empty_sessions'))}</h4></div>`
                  : `
                <div class="journal-list">
                  ${sessions
                    .map(
                      (sess) => `
                    <article class="card journal-card">
                      <div class="book-card-row">
                        ${renderBookThumb(sess.activity_photo || sess.cover_image, sess.book_title, true)}
                        <div style="flex:1;min-width:0;">
                          <div class="journal-head">
                            <div>
                              <div class="journal-book">
                                ${escapeHtml(sess.book_title)}
                                ${sess.book_author ? `<span style="font-weight:400;color:var(--text-muted);"> · ${escapeHtml(sess.book_author)}</span>` : ''}
                              </div>
                              <div class="journal-meta">
                                <span>${escapeHtml(formatDate(sess.session_date))}</span>
                                <span>·</span>
                                <span class="badge badge-green">${escapeHtml(sess.activity_type === 'storytelling' ? t('t_act_storytelling') : t('t_act_read_together'))}</span>
                                <span class="badge badge-orange">${escapeHtml(t('t_present_count', { count: sess.present_count }))}</span>
                                ${sess.activity_photo ? `<span class="badge badge-neutral">${escapeHtml(t('t_badge_has_activity_photo'))}</span>` : ''}
                              </div>
                            </div>
                            <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
                              <button type="button" class="btn btn-secondary btn-sm" data-t-edit-session="${sess.id}">
                                ${svgIcon('edit', 13)} <span>${escapeHtml(t('t_btn_edit_session'))}</span>
                              </button>
                              <button type="button" class="btn btn-secondary btn-sm" data-t-session-receipt="${sess.id}">
                                ${svgIcon('file', 14)} <span>${escapeHtml(t('btn_selasa_receipt'))}</span>
                              </button>
                              <button type="button" class="btn btn-ghost btn-sm" data-t-del-session="${sess.id}" style="color:var(--danger);">
                                ${escapeHtml(t('t_btn_del_session'))}
                              </button>
                            </div>
                          </div>
                          ${sess.notes ? `<p class="journal-reflection">${escapeHtml(sess.notes)}</p>` : ''}
                          ${
                            sess.librarian_note || sess.librarian_reaction
                              ? `
                            <div class="librarian-reply">
                              <div class="librarian-reply-label">${escapeHtml(sess.librarian_reaction || '') || svgIcon('book', 14)} ${escapeHtml(t('librarian_note_label'))}</div>
                              <div>${escapeHtml(sess.librarian_note)}</div>
                            </div>
                          `
                              : ''
                          }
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

            <section style="margin-top:24px;">
              <div class="section-header">
                <div>
                  <h2 class="section-title section-heading-row">${svgIcon('school', 20)} <span>${escapeHtml(t('t_visit_section_title'))}</span></h2>
                </div>
                <span class="badge badge-green">${escapeHtml(t('lib_visit_stat', { count: (data.library_visits || []).length }))}</span>
              </div>
              ${
                (data.library_visits || []).length === 0
                  ? `<div class="card empty-state"><p>${escapeHtml(t('t_visit_empty'))}</p></div>`
                  : `
                <div class="journal-list">
                  ${(data.library_visits || [])
                    .map(
                      (v) => `
                    <article class="card journal-card">
                      <div class="book-card-row">
                        ${
                          v.activity_photo
                            ? `<img src="${escapeHtml(v.activity_photo)}" alt="Foto kunjungan" style="width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid var(--border);flex-shrink:0;" />`
                            : `<div style="width:56px;height:56px;border-radius:12px;background:#ecfdf5;color:#1F4D3A;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${svgIcon('school', 24)}</div>`
                        }
                        <div style="flex:1;min-width:0;">
                          <div class="journal-head" style="gap:8px;flex-wrap:wrap;">
                            <div>
                              <div class="journal-book">${escapeHtml(t('lib_visit_btn'))} · ${escapeHtml(t('role_class_prefix', { cls: v.grade_class }))}</div>
                              <div class="journal-meta">
                                <span>${escapeHtml(formatDate(v.visit_date))}${v.visit_time ? ` · ${escapeHtml(v.visit_time)} WIB` : ''}</span>
                                <span>·</span>
                                <span class="badge badge-green">${escapeHtml(t('lib_visit_participants', { count: v.student_count || 0 }))}</span>
                                <span class="badge badge-orange">+15 pts</span>
                              </div>
                            </div>
                            <button type="button" class="btn btn-secondary btn-sm" data-t-visit-receipt="${v.id}">
                              ${svgIcon('file', 13)} <span>${escapeHtml(t('lib_visit_receipt_btn'))}</span>
                            </button>
                          </div>
                          ${v.notes ? `<p class="journal-reflection">${escapeHtml(v.notes)}</p>` : ''}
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

      const renderMyReadingSectionHtml = () => `
            <section style="display:grid;gap:20px;">
              <div class="card card-pad">
                <div class="section-header" style="margin-bottom:8px;">
                  <div>
                    <h2 class="section-title section-heading-row">${svgIcon('award', 19)} <span>${escapeHtml(t('t_my_reading_title'))}</span></h2>
                    <p style="font-size:0.86rem;color:var(--text-muted);">${escapeHtml(t('t_my_reading_sub'))} · <strong>${escapeHtml(t('rank_unit_points', { count: myStats.points || 0 }))}</strong></p>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-accent btn-sm" id="btn-t-log-personal">${svgIcon('bookOpen', 15)} <span>${escapeHtml(t('btn_log_reading'))}</span></button>
                    <button type="button" class="btn btn-secondary btn-sm" id="btn-t-add-personal">${escapeHtml(t('btn_add_book'))}</button>
                    <button type="button" class="btn btn-secondary btn-sm" id="btn-t-monthly-receipt">${svgIcon('file', 15)} <span>${escapeHtml(t('btn_monthly_receipt'))}</span></button>
                  </div>
                </div>
                <div class="habit-visuals" style="margin-top:12px;">
                  ${renderWeeklyBarChart(myStats.weekly_activity || [])}
                  <div class="habit-days">
                    ${(myStats.weekly_activity || [])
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
              </div>

              ${renderReadingTargetsPanel({
                title: t('target_panel_title'),
                subtitle: t('target_panel_sub'),
                targets: data.personal_targets || data.teacher || user,
                stats: myStats,
                editButtonId: 'btn-t-edit-goal-panel',
                compact: isMobile,
              })}

              ${renderTieredBadgesSection({
                title: t('badges_title'),
                badges: myStats.badges || [],
                medalSummary: myStats.medal_summary || null,
                isClan: false,
              })}

              <div class="student-layout">
                <section>
                  <div class="section-header">
                    <h2 class="section-title">${escapeHtml(t('shelf_title', { count: myBooks.length }))}</h2>
                  </div>
                  ${
                    myBooks.length === 0
                      ? `<div class="card empty-state"><h4>${escapeHtml(t('empty_shelf_title'))}</h4><p>${escapeHtml(t('empty_shelf_desc'))}</p></div>`
                      : `
                    <div class="book-list">
                      ${myBooks
                        .map((b) => {
                          const pct = Math.min(100, Math.round((b.current_page / b.total_pages) * 100));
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
                                        <div class="book-author">${b.author ? `${escapeHtml(b.author)} · ` : ''}${escapeHtml(b.genre)}</div>
                                      </div>
                                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                        ${renderSourceBadge(b.book_source)}
                                        <span class="badge ${b.status === 'finished' ? 'badge-success' : 'badge-orange'}">${escapeHtml(t(`status_${b.status}`))}</span>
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
                                  <button type="button" class="btn btn-accent btn-sm" data-tp-log-book="${b.id}">${escapeHtml(t('btn_log_card'))}</button>
                                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                    <button type="button" class="btn btn-secondary btn-sm" data-tp-book-receipt="${b.id}">${svgIcon('file', 14)} <span>${escapeHtml(t('btn_book_receipt'))}</span></button>
                                    <button type="button" class="btn btn-ghost btn-sm" data-tp-edit-book="${b.id}">${escapeHtml(t('btn_edit'))}</button>
                                    <button type="button" class="btn btn-ghost btn-sm" data-tp-del-book="${b.id}" style="color:var(--danger);">${escapeHtml(t('btn_delete'))}</button>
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
                  ${(() => {
                    const libAppCount =
                      myLogs.filter((l) => l.librarian_note || l.librarian_reaction).length +
                      sessions.filter((s) => s.librarian_note || s.librarian_reaction).length;
                    const peerReplyCount = myLogs.filter((l) => l.peer_comment).length;
                    const visibleMyLogs =
                      myLogFilter === 'appreciated'
                        ? myLogs.filter((l) => l.librarian_note || l.librarian_reaction || l.peer_comment)
                        : myLogs;
                    return `
                  <div class="section-header" style="gap:10px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <h2 class="section-title">${escapeHtml(t('journal_title', { count: visibleMyLogs.length }))}</h2>
                      ${
                        libAppCount > 0 || peerReplyCount > 0
                          ? `<span class="badge badge-green">${svgIcon('award', 13)} ${escapeHtml(t('t_appreciation_banner', { libCount: libAppCount, peerCount: peerReplyCount }))}</span>`
                          : ''
                      }
                    </div>
                    <select id="t-mylog-filter" class="select" style="width:auto;min-width:190px;">
                      <option value="all" ${myLogFilter === 'all' ? 'selected' : ''}>${escapeHtml(t('t_filter_logs_all'))}</option>
                      <option value="appreciated" ${myLogFilter === 'appreciated' ? 'selected' : ''}>${escapeHtml(t('t_filter_logs_appreciated'))}</option>
                    </select>
                  </div>
                  ${
                    visibleMyLogs.length === 0
                      ? `<div class="card empty-state"><h4>${escapeHtml(t('empty_journal_title'))}</h4><p>${escapeHtml(t('empty_journal_desc'))}</p></div>`
                      : `
                    <div class="journal-list">
                      ${visibleMyLogs
                        .map(
                          (l) => `
                        <article class="card journal-card">
                          <div class="book-card-row">
                            ${renderBookThumb(l.book_cover_image, l.book_title, true)}
                            <div style="flex:1;min-width:0;">
                              <div class="journal-head">
                                <div>
                                  <div class="journal-book">${escapeHtml(l.book_title)}</div>
                                  <div class="journal-meta">
                                    <span>${escapeHtml(formatDate(l.log_date))}</span>
                                    <span>·</span>
                                    <span>${escapeHtml(t('pages_jump', { from: l.page_from, to: l.page_to, read: l.pages_read }))}</span>
                                    <span class="badge badge-green">${escapeHtml(translateTag(l.tag))}</span>
                                    ${l.librarian_note || l.librarian_reaction ? `<span class="badge badge-orange">${escapeHtml(t('t_badge_librarian_appreciated'))}</span>` : ''}
                                    ${l.peer_comment ? `<span class="badge badge-neutral">${escapeHtml(t('t_badge_peer_replied'))}</span>` : ''}
                                  </div>
                                </div>
                                <div style="display:flex;gap:6px;flex-shrink:0;">
                                  <button type="button" class="btn btn-ghost btn-sm" data-tp-edit-log="${l.id}">${escapeHtml(t('btn_edit'))}</button>
                                  <button type="button" class="btn btn-ghost btn-sm" data-tp-del-log="${l.id}" style="color:var(--danger);">${escapeHtml(t('btn_delete'))}</button>
                                </div>
                              </div>
                              <p class="journal-reflection">${escapeHtml(l.reflection || t('no_written_note'))}</p>
                              ${
                                l.librarian_note || l.librarian_reaction
                                  ? `
                                <div class="librarian-reply">
                                  <div class="librarian-reply-label">${escapeHtml(l.librarian_reaction || '') || svgIcon('book', 14)} ${escapeHtml(t('librarian_note_label'))}</div>
                                  <div>${escapeHtml(l.librarian_note)}</div>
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
                    `;
                  })()}
                </section>
              </div>
            </section>
      `;

      const renderTeacherFeedSectionHtml = () => `
            <section style="display:grid;gap:18px;">
              ${
                isMobile
                  ? renderCollapseCard({
                      id: 'm_t_peer_rank',
                      icon: 'award',
                      title: t('rank_lib_teachers_title'),
                      subtitle: t('rank_points_formula'),
                      badge: (data.teacher_rankings?.teachers || []).length,
                      open: Boolean(collapseState.m_t_peer_rank),
                      bodyHtml: `
                        <div style="margin-bottom:10px;">${renderPeriodFilterPills(wallPeriod, 'data-wall-period')}</div>
                        ${renderTeacherLeaderboardList({
                          teachers: (data.teacher_rankings && data.teacher_rankings.teachers) || [],
                          currentUserId: user.id,
                        })}
                      `,
                    })
                  : `
              <div class="card card-pad">
                <div class="section-header" style="margin-bottom:10px;gap:10px;flex-wrap:wrap;">
                  <div>
                    <h2 class="section-title section-heading-row">${svgIcon('award', 19)} <span>${escapeHtml(t('rank_lib_teachers_title'))}</span></h2>
                    <p style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(t('rank_points_formula'))}</p>
                  </div>
                  ${renderPeriodFilterPills(wallPeriod, 'data-wall-period')}
                </div>
                ${renderTeacherLeaderboardList({
                  teachers: (data.teacher_rankings && data.teacher_rankings.teachers) || [],
                  currentUserId: user.id,
                })}
              </div>
              `
              }

              <div class="section-header">
                <div>
                  <h2 class="section-title section-heading-row">${svgIcon('message', 19)} <span>${escapeHtml(t('t_teacher_feed_title'))}</span></h2>
                  <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('t_teacher_feed_sub'))}</p>
                </div>
              </div>
              ${
                teacherFeed.length === 0
                  ? `<div class="card empty-state"><p>${escapeHtml(t('t_teacher_feed_empty'))}</p></div>`
                  : `
                <div class="feed-grid">
                  ${teacherFeed
                    .map((p) => {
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
                                      <span class="badge badge-orange" style="margin-left:4px;">${escapeHtml(t('role_teacher_prefix', { cls: p.student_class }))}</span>
                                    </div>
                                    <div class="journal-meta">
                                      <span style="font-weight:700;color:var(--primary);">${escapeHtml(p.book_title)}</span>
                                      ${p.book_author ? `<span>(${escapeHtml(p.book_author)})</span>` : ''}
                                      ${renderSourceBadge(p.book_source)}
                                      <span>·</span>
                                      <span>${escapeHtml(formatDate(p.log_date))}</span>
                                      <span>·</span>
                                      <span>${escapeHtml(t('pages_jump', { from: p.page_from, to: p.page_to, read: p.pages_read }))} (${pct}%)</span>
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
                                  <div>${escapeHtml(p.librarian_note)}</div>
                                </div>
                              `
                                  : ''
                              }
                              ${renderActivitySocialSection(p, userWithMedal)}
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

            <section style="margin-top:24px;">
              <div class="section-header">
                <div>
                  <h2 class="section-title section-heading-row">${svgIcon('school', 20)} <span>${escapeHtml(t('t_visit_section_title'))}</span></h2>
                </div>
                <span class="badge badge-green">${escapeHtml(t('lib_visit_stat', { count: (data.library_visits || []).length }))}</span>
              </div>
              ${
                (data.library_visits || []).length === 0
                  ? `<div class="card empty-state"><p>${escapeHtml(t('t_visit_empty'))}</p></div>`
                  : `
                <div class="journal-list">
                  ${(data.library_visits || [])
                    .map(
                      (v) => `
                    <article class="card journal-card">
                      <div class="book-card-row">
                        ${
                          v.activity_photo
                            ? `<img src="${escapeHtml(v.activity_photo)}" alt="Foto kunjungan" style="width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid var(--border);flex-shrink:0;" />`
                            : `<div style="width:56px;height:56px;border-radius:12px;background:#ecfdf5;color:#1F4D3A;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${svgIcon('school', 24)}</div>`
                        }
                        <div style="flex:1;min-width:0;">
                          <div class="journal-head" style="gap:8px;flex-wrap:wrap;">
                            <div>
                              <div class="journal-book">${escapeHtml(t('lib_visit_btn'))} · ${escapeHtml(t('role_class_prefix', { cls: v.grade_class }))}</div>
                              <div class="journal-meta">
                                <span>${escapeHtml(formatDate(v.visit_date))}${v.visit_time ? ` · ${escapeHtml(v.visit_time)} WIB` : ''}</span>
                                <span>·</span>
                                <span class="badge badge-green">${escapeHtml(t('lib_visit_participants', { count: v.student_count || 0 }))}</span>
                                <span class="badge badge-orange">+15 pts</span>
                              </div>
                            </div>
                            <button type="button" class="btn btn-secondary btn-sm" data-t-visit-receipt="${v.id}">
                              ${svgIcon('file', 13)} <span>${escapeHtml(t('lib_visit_receipt_btn'))}</span>
                            </button>
                          </div>
                          ${v.notes ? `<p class="journal-reflection">${escapeHtml(v.notes)}</p>` : ''}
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

      const renderCartSectionHtml = () => {
        const qCart = cartSearchQuery.trim().toLowerCase();
        const filteredCartBooks = qCart
          ? cart_books.filter(
              (b) =>
                String(b.title || '').toLowerCase().includes(qCart) ||
                String(b.author || '').toLowerCase().includes(qCart) ||
                String(b.genre || '').toLowerCase().includes(qCart)
            )
          : cart_books;
        return `
            <section>
              <div class="section-header" style="gap:10px;flex-wrap:wrap;">
                <div>
                  <h2 class="section-title">${escapeHtml(cart ? cart.name : '')} (${filteredCartBooks.length})</h2>
                  <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('t_cart_managed_by_lib'))}</p>
                </div>
                <div style="min-width:220px;flex:1;max-width:340px;">
                  <input id="t-cart-search" class="input" type="search" value="${escapeHtml(cartSearchQuery)}" placeholder="${escapeHtml(t('t_ph_search_cart'))}" />
                </div>
              </div>

              ${
                filteredCartBooks.length === 0
                  ? `<div class="card empty-state"><p>${escapeHtml(t('empty_feed_title'))}</p></div>`
                  : `
              <div class="cart-grid">
                ${filteredCartBooks
                  .map(
                    (b) => `
                  <article class="card book-card cart-readaloud-card" data-cart-readaloud="${b.id}" role="button" tabindex="0" style="cursor:pointer;">
                    <div class="book-spine" style="background:${escapeHtml(b.cover_color)}"></div>
                    <div class="book-body">
                      <div class="book-card-row">
                        ${renderBookThumb(b.cover_image, b.title, false)}
                        <div style="flex:1;min-width:0;">
                          <div class="book-title">${escapeHtml(b.title)}</div>
                          <div class="book-author">${escapeHtml(b.author || '-')} · ${escapeHtml(b.genre)}</div>
                          <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
                            <span class="badge badge-library">${escapeHtml(t('badge_school_library'))}</span>
                            <span class="badge badge-neutral">${b.total_pages} p</span>
                          </div>
                          <div style="margin-top:8px;font-size:0.78rem;font-weight:700;color:var(--primary);">${escapeHtml(t('t_cart_click_readaloud'))}</div>
                        </div>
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
      };

      const renderStudentsSectionHtml = () => {
        const q = studentSearchQuery.trim().toLowerCase();
        const visibleStudents = q
          ? students.filter(
              (s) =>
                String(s.full_name || '').toLowerCase().includes(q) ||
                String(s.username || '').toLowerCase().includes(q)
            )
          : students;

        return `
            <section>
              <div class="section-header">
                <h2 class="section-title">${escapeHtml(t('t_tab_students', { count: students.length }))}</h2>
                <button type="button" class="btn btn-primary btn-sm" id="btn-t-add-student-2">${escapeHtml(t('t_btn_add_student'))}</button>
              </div>

              <form id="t-student-search-form" class="teacher-search-bar">
                <input
                  id="t-student-search"
                  class="input"
                  type="search"
                  placeholder="${escapeHtml(t('ph_search_students'))}"
                  value="${escapeHtml(studentSearchQuery)}"
                />
                <button type="submit" class="btn btn-primary btn-sm" id="t-student-search-btn">
                  ${svgIcon('search', 15)} <span>${escapeHtml(t('btn_search'))}</span>
                </button>
                ${
                  studentSearchQuery
                    ? `<button type="button" class="btn btn-secondary btn-sm" id="t-student-search-reset">${escapeHtml(t('btn_reset_search'))}</button>`
                    : ''
                }
              </form>

              <div class="card table-wrap">
                ${
                  visibleStudents.length === 0
                    ? `<div class="empty-state">
                         <p style="margin-bottom:12px;">${escapeHtml(t('t_empty_student_search', { query: studentSearchQuery }))}</p>
                         <button type="button" class="btn btn-secondary btn-sm" id="t-student-empty-reset">${escapeHtml(t('btn_reset_search'))}</button>
                       </div>`
                    : isMobile
                      ? `
                  <div style="display:grid;gap:10px;padding:12px;">
                    ${visibleStudents
                      .map(
                        (s) => `
                      <div class="card card-pad" style="padding:12px 14px;">
                        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
                          ${renderAvatarDot(s.full_name, s.avatar_color, s.avatar_image)}
                          <div style="min-width:0;flex:1;">
                            <div style="font-weight:700;font-size:0.94rem;">${escapeHtml(s.full_name)} ${renderMedalBadge(s.medal, 'sm')}</div>
                            <div style="font-size:0.78rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                              ${s.latest_log ? `${escapeHtml(s.latest_log.mood_reaction || '')} ${escapeHtml(s.latest_log.book_title)}` : '-'}
                            </div>
                          </div>
                        </div>
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                          <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:0.78rem;">
                            <span class="badge badge-orange">${svgIcon('award', 12)} ${escapeHtml(t('rank_unit_points', { count: s.stats.points || 0 }))}</span>
                            <span class="badge badge-green">${s.stats.books_finished} ${escapeHtml(t('th_finished'))}</span>
                            <span class="badge badge-neutral">${s.stats.total_pages_logged} ${escapeHtml(t('unit_pages'))}</span>
                          </div>
                          <button type="button" class="btn btn-secondary btn-sm" data-t-view-student="${s.id}">${escapeHtml(t('btn_view_journal'))}</button>
                        </div>
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                `
                      : `
                <table class="roster-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('th_student'))}</th>
                      <th>${escapeHtml(t('t_th_latest_book'))}</th>
                      <th>${escapeHtml(t('kpi_total_points'))}</th>
                      <th>${escapeHtml(t('th_finished'))}</th>
                      <th>${escapeHtml(t('kpi_total_pages'))}</th>
                      <th>${escapeHtml(t('th_last_log'))}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${visibleStudents
                      .map(
                        (s) => `
                      <tr>
                        <td>
                          <div class="student-cell">
                            ${renderAvatarDot(s.full_name, s.avatar_color, s.avatar_image)}
                            <strong>${escapeHtml(s.full_name)} ${renderMedalBadge(s.medal, 'sm')}</strong>
                          </div>
                        </td>
                        <td>${s.latest_log ? `${escapeHtml(s.latest_log.mood_reaction || '')} ${escapeHtml(s.latest_log.book_title)}` : '-'}</td>
                        <td><span class="badge badge-green">${svgIcon('award', 13)} ${s.stats.points || 0}</span></td>
                        <td><strong>${s.stats.books_finished}</strong></td>
                        <td><strong>${s.stats.total_pages_logged}</strong></td>
                        <td>${s.stats.last_log_date ? escapeHtml(formatDate(s.stats.last_log_date)) : escapeHtml(t('never'))}</td>
                        <td style="text-align:right;">
                          <button type="button" class="btn btn-secondary btn-sm" data-t-view-student="${s.id}">${escapeHtml(t('btn_view_journal'))}</button>
                        </td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>
                `
                }
              </div>
            </section>
          `;
      };

      const renderParentReportsSectionHtml = () => {
        const pLink = data.parent_link;
        const qrUrl = pLink && window.location ? `${window.location.origin}${pLink.url_path}` : '';
        const todayStr = todayISO();
        const filteredReports =
          parentReportFilter === 'today'
            ? parentReports.filter((r) => r.log_date === todayStr)
            : parentReportFilter === 'finished'
              ? parentReports.filter((r) => r.book_status === 'finished')
              : parentReports;
        const uniqueParentsCount = new Set(parentReports.map((r) => Number(r.user_id))).size;
        const finishedFromHome = parentReports.filter((r) => r.book_status === 'finished').length;

        return `
          <section style="display:grid;gap:18px;">
            <div class="card parent-qr-hero-card">
              <div class="parent-qr-canvas-box">
                <canvas id="t-parent-qr-canvas" width="144" height="144"></canvas>
              </div>
              <div style="flex:1;min-width:240px;">
                <h2 style="font-size:1.15rem;font-weight:800;color:#fff;margin-bottom:4px;">${escapeHtml(t('t_parent_qr_title', { cls: grade_class }))}</h2>
                <p style="font-size:0.86rem;color:#DBF0E4;margin-bottom:10px;line-height:1.45;">${escapeHtml(t('t_parent_qr_sub'))}</p>
                ${
                  qrUrl
                    ? `<div class="parent-qr-link-bar"><span>🔗 ${escapeHtml(qrUrl)}</span><span style="color:#FFE1C9;font-weight:700;">Tanpa PIN · Aktif ✓</span></div>`
                    : ''
                }
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-accent btn-sm" id="btn-t-dl-qr-poster">${svgIcon('file', 14)} <span>${escapeHtml(t('t_btn_download_poster_qr'))}</span></button>
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-t-copy-qr-link">${escapeHtml(t('t_btn_copy_qr_link'))}</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="btn-t-reset-qr-link" style="color:#fff;border-color:rgba(255,255,255,0.3);">${escapeHtml(t('t_btn_reset_qr_link'))}</button>
                </div>
              </div>
            </div>

            <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
              <div class="card kpi-card">
                <div class="kpi-label">Total Laporan Ortu</div>
                <div class="kpi-value">${parentReports.length}</div>
                <div class="kpi-sub">${parentReportsToday} masuk hari ini</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">Siswa Dilaporkan Ortu</div>
                <div class="kpi-value">${uniqueParentsCount} / ${students.length}</div>
                <div class="kpi-sub">Otomatis terintegrasi ke Pustakawan</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">Buku Selesai dari Rumah</div>
                <div class="kpi-value">${finishedFromHome}</div>
                <div class="kpi-sub">Siap unduh struk orang tua</div>
              </div>
            </div>

            <div class="card card-pad">
              <div class="section-header" style="margin-bottom:14px;gap:10px;flex-wrap:wrap;">
                <h3 class="section-title">${escapeHtml(t('t_parent_reports_list_title', { count: filteredReports.length }))}</h3>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="tab-btn ${parentReportFilter === 'all' ? 'active' : ''}" data-pr-filter="all">Semua (${parentReports.length})</button>
                  <button type="button" class="tab-btn ${parentReportFilter === 'today' ? 'active' : ''}" data-pr-filter="today">Hari Ini (${parentReportsToday})</button>
                  <button type="button" class="tab-btn ${parentReportFilter === 'finished' ? 'active' : ''}" data-pr-filter="finished">Buku Selesai (${finishedFromHome})</button>
                </div>
              </div>
              ${
                filteredReports.length === 0
                  ? `<div class="empty-state"><p>${escapeHtml(t('t_parent_reports_empty'))}</p></div>`
                  : `
                <div class="journal-list">
                  ${filteredReports
                    .map(
                      (r) => `
                    <article class="card journal-card">
                      <div class="book-card-row">
                        ${renderBookThumb(r.book_cover_image, r.book_title, true)}
                        <div style="flex:1;min-width:0;">
                          <div class="journal-head" style="gap:8px;flex-wrap:wrap;">
                            <div>
                              <div class="journal-book">${escapeHtml(r.student_name)} · ${escapeHtml(r.book_title)} ${escapeHtml(r.mood_reaction || '')}</div>
                              <div class="journal-meta">
                                <span>${escapeHtml(formatDate(r.log_date))}</span>
                                <span>·</span>
                                <span class="badge badge-green">${escapeHtml(t('badge_parent_report'))}: ${escapeHtml(r.logged_by_parent || 'Orang Tua')}</span>
                                <span>·</span>
                                <span>+${Number(r.pages_read) || 0} hlm</span>
                                <span class="badge ${r.book_status === 'finished' ? 'badge-green' : 'badge-neutral'}">${escapeHtml(r.book_status === 'finished' ? t('t_lbl_status_finished') : t('t_lbl_status_reading'))}</span>
                                <span class="badge badge-orange">+${Number(r.estimated_points) || 0} pts</span>
                              </div>
                            </div>
                            <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
                              <button type="button" class="btn btn-secondary btn-sm" data-pr-receipt="${r.id}">${svgIcon('file', 13)} <span>${escapeHtml(t('btn_book_receipt'))}</span></button>
                              <button type="button" class="btn btn-secondary btn-sm" data-pr-edit="${r.id}">${svgIcon('edit', 13)} <span>${escapeHtml(t('t_btn_edit_session'))}</span></button>
                              <button type="button" class="btn btn-ghost btn-sm" data-pr-del="${r.id}" style="color:var(--danger);">${escapeHtml(t('t_btn_del_session'))}</button>
                            </div>
                          </div>
                          ${r.reflection ? `<p class="journal-reflection">${escapeHtml(r.reflection)}</p>` : ''}
                        </div>
                      </div>
                    </article>
                  `
                    )
                    .join('')}
                </div>
              `
              }
            </div>
          </section>
        `;
      };

      const renderWallSectionHtml = () => {
                      const topBooks = appreciation.top_books || [];
                      const topReaders = appreciation.top_readers || [];
                      const readerCount = topReaders.length;
                      // Countdown reveal order: Juara 5 -> 4 -> 3 -> 2 -> 1, then favorite books!
                      const readerRevealOrder = (idx) => readerCount - 1 - idx;
                      const bookRevealOrder = (idx) => readerCount + idx;
                      const totalSteps = readerCount + topBooks.length;
                      const revealLabels = [];
                      for (let r = readerCount - 1; r >= 0; r--) {
                        revealLabels.push(`Juara #${r + 1} ${t('t_wall_top_readers')}`);
                      }
                      for (let b = 0; b < topBooks.length; b++) {
                        revealLabels.push(`#${b + 1} ${t('t_wall_fav_books')}`);
                      }
                      const nextLabel = revealLabels[projectorStep] || '';
                      const stageMsg =
                        projectorStep >= totalSteps
                          ? t('wall_stage_done')
                          : projectorStep === 0
                            ? t('wall_stage_ready')
                            : t('wall_stage_step', { step: projectorStep, total: totalSteps, label: nextLabel });

                      return `
            <section class="wall-board card ${projectorActive ? 'wall-projector-mode' : ''}" id="wall-board-panel">
              <div class="wall-head">
                <div>
                  <span class="badge badge-orange" style="margin-bottom:8px;">${escapeHtml(clubInfo.school_name)} · ${escapeHtml(t('t_wall_badge'))}</span>
                  <h2>${escapeHtml(t('t_wall_title', { cls: grade_class }))}</h2>
                  <p>${escapeHtml(t('t_wall_sub'))}</p>
                </div>
                <div class="wall-head-actions">
                  <div class="wall-stats">
                    <div class="wall-stat-pill">
                      <strong>${summary.total_logs}</strong>
                      <span>${escapeHtml(t('t_wall_stat_logs'))}</span>
                    </div>
                    <div class="wall-stat-pill">
                      <strong>${summary.total_books_finished}</strong>
                      <span>${escapeHtml(t('kpi_books_finished'))}</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm wall-fullscreen-btn" id="btn-wall-fullscreen">
                    ${svgIcon(projectorActive ? 'minimize' : 'maximize', 15)} <span>${escapeHtml(t(projectorActive ? 'wall_exit_fullscreen_btn' : 'wall_fullscreen_btn'))}</span>
                  </button>
                </div>
              </div>

              <div class="projector-stage-bar" id="projector-stage-bar">
                <div class="projector-stage-status">
                  <strong>🎬 ${escapeHtml(t('t_tab_wall'))}</strong>
                  <span id="projector-stage-msg">${escapeHtml(stageMsg)}</span>
                </div>
                <div class="projector-stage-controls">
                  <button type="button" class="btn btn-accent btn-sm" id="btn-projector-next" ${projectorStep >= totalSteps ? 'disabled' : ''}>
                    ${escapeHtml(t('wall_btn_next_reveal'))}
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-projector-showall">
                    ${escapeHtml(t('wall_btn_show_all'))}
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-projector-reset">
                    ${escapeHtml(t('wall_btn_reset_reveal'))}
                  </button>
                </div>
              </div>

              <div class="student-layout" style="margin-top:22px;">
                <div>
                  <h3 style="margin-bottom:12px;font-size:1.15rem;">${escapeHtml(t('t_wall_fav_books'))}</h3>
                  <div class="book-list">
                    ${topBooks
                      .map((b, idx) => {
                        const order = bookRevealOrder(idx);
                        const locked = projectorActive && order >= projectorStep;
                        const just = projectorActive && order === projectorStep - 1;
                        return `
                      <div class="card card-pad projector-card-slot ${locked ? 'is-locked' : ''} ${just ? 'just-revealed' : ''}" data-reveal-order="${order}" style="display:flex;align-items:center;gap:14px;">
                        <span class="wall-rank">#${idx + 1}</span>
                        ${renderBookThumb(b.cover_image, b.title, true)}
                        <div style="flex:1;min-width:0;">
                          <div style="font-weight:700;font-size:1.02rem;">${escapeHtml(b.title)}</div>
                          <div style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(b.author || '')}</div>
                        </div>
                        <span class="badge badge-green">${escapeHtml(t('t_wall_reads', { count: b.read_count }))}</span>
                      </div>
                    `;
                      })
                      .join('')}
                  </div>
                </div>

                <div>
                  <h3 style="margin-bottom:12px;font-size:1.15rem;">${escapeHtml(t('t_wall_top_readers'))}</h3>
                  <div class="book-list">
                    ${topReaders
                      .map((r, idx) => {
                        const order = readerRevealOrder(idx);
                        const locked = projectorActive && order >= projectorStep;
                        const just = projectorActive && order === projectorStep - 1;
                        return `
                      <div class="card card-pad projector-card-slot ${locked ? 'is-locked' : ''} ${just ? 'just-revealed' : ''}" data-reveal-order="${order}" style="display:flex;align-items:center;gap:12px;">
                        <span class="wall-rank-pill ${idx < 3 ? `top-${idx + 1}` : ''}">${idx === 0 ? svgIcon('trophy', 14) : `#${idx + 1}`}</span>
                        ${renderAvatarDot(r.full_name, r.avatar_color, r.avatar_image)}
                        <div style="flex:1;">
                          <div style="font-weight:700;">${escapeHtml(r.full_name)} ${renderMedalBadge(r.medal, 'sm')}</div>
                          <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(t('t_wall_reader_stats', { logs: r.total_logs, pages: r.total_pages_logged }))}</div>
                        </div>
                        <span class="badge badge-green">${svgIcon('award', 13)} ${escapeHtml(t('rank_unit_points', { count: r.points || 0 }))}</span>
                      </div>
                    `;
                      })
                      .join('')}
                  </div>
                </div>
              </div>

              <div class="card card-pad" id="t-sd-ranking-card" style="margin-top:22px;background:#fff;">
                <div class="section-header">
                  <div>
                    <h3 class="section-heading-row" style="font-size:1.15rem;">${svgIcon('school', 18)} <span>${escapeHtml(t('rank_sd_title'))}</span></h3>
                    <p style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(t('rank_sd_sub'))}</p>
                  </div>
                  <div id="t-wall-period-wrap">${renderPeriodFilterPills(wallPeriod, 'data-wall-period')}</div>
                </div>
                <div id="t-sd-board-mount">
                  ${renderElementaryGradeBoard({
                    classes: (data.elementary_rankings && data.elementary_rankings.classes) || [],
                    byGrade: (data.elementary_rankings && data.elementary_rankings.by_grade) || [],
                    highlightClass: grade_class,
                    mode: sdBoardMode,
                    selectedGrade: sdSelectedGrade,
                    modeAttr: 'data-t-sd-mode',
                    gradeAttr: 'data-t-sd-grade',
                  })}
                </div>
              </div>
            </section>
          `;
      };

      const desktopMainHtml = `
          <section class="hero-banner">
            ${renderHeroIllustration()}
            <div>
              <h1>${escapeHtml(t('t_banner_title', { cls: grade_class }))}</h1>
              <p>${escapeHtml(t('t_banner_sub', { count: summary.total_students, today: summary.logged_today_count }))}</p>
              ${
                summary.my_class_rank
                  ? `<span class="badge badge-orange" style="margin-top:8px;">${svgIcon('trophy', 13)} ${escapeHtml(t('rank_sd_my_badge', { rank: summary.my_class_rank }))}</span>`
                  : ''
              }
            </div>
            <div class="hero-cta">
              ${
                activeTab === 'my-reading' || activeTab === 'teacher-feed'
                  ? `
                <button type="button" class="btn btn-accent" id="btn-t-hero-log-personal">${svgIcon('bookOpen', 16)} <span>${escapeHtml(t('btn_log_reading'))}</span></button>
                <button type="button" class="btn btn-secondary" id="btn-t-hero-add-personal">${escapeHtml(t('btn_add_book'))}</button>
              `
                  : `
                <button type="button" class="btn btn-accent" id="btn-t-session">${svgIcon('bookOpen', 16)} <span>${escapeHtml(t('t_btn_storytelling_session'))}</span></button>
                <button type="button" class="btn btn-secondary" id="btn-t-add-student">${escapeHtml(t('t_btn_add_student'))}</button>
              `
              }
            </div>
          </section>

          <section class="kpi-grid">
            <div class="card kpi-card">
              <div class="kpi-label">${escapeHtml(t('t_kpi_class_students'))}</div>
              <div class="kpi-value">${summary.total_students}</div>
              <div class="kpi-sub">${escapeHtml(t('t_sub_checked_today', { count: summary.logged_today_count }))}</div>
            </div>
            <div class="card kpi-card">
              <div class="kpi-label">${escapeHtml(t('t_kpi_cart_books'))}</div>
              <div class="kpi-value">${summary.cart_book_count}</div>
              <div class="kpi-sub">${escapeHtml(cart ? cart.name : '')}</div>
            </div>
            <div class="card kpi-card">
              <div class="kpi-label">${escapeHtml(t('t_kpi_total_sessions'))}</div>
              <div class="kpi-value">${summary.total_logs}</div>
              <div class="kpi-sub">${escapeHtml(t('t_sub_storytelling_count', { count: summary.total_sessions }))}</div>
            </div>
            <div class="card kpi-card">
              <div class="kpi-label">${escapeHtml(t('kpi_books_finished'))}</div>
              <div class="kpi-value">${summary.total_books_finished}</div>
              <div class="kpi-sub">${escapeHtml(t('t_sub_total_pages', { pages: summary.total_pages }))}</div>
            </div>
          </section>

          ${
            activeTab === 'selasa'
              ? `${renderTeacherClassTargetPanel({
                  gradeClass: grade_class,
                  classTarget: data.class_target || {},
                  summary: data.class_target_summary || {},
                  editButtonId: 'btn-t-edit-class-goal',
                })}${renderCheckinSectionHtml()}${renderSelasaSessionsHtml()}`
              : activeTab === 'my-reading'
                ? renderMyReadingSectionHtml()
                : activeTab === 'teacher-feed'
                  ? renderTeacherFeedSectionHtml()
                  : activeTab === 'cart'
                    ? renderCartSectionHtml()
                    : activeTab === 'students'
                      ? renderStudentsSectionHtml()
                      : activeTab === 'parent-reports'
                        ? renderParentReportsSectionHtml()
                        : renderWallSectionHtml()
          }
      `;

      const teacherMenuItems = [
        { id: 'checkin', icon: 'edit', label: t('m_menu_t_checkin') },
        { id: 'selasa', icon: 'megaphone', label: t('m_menu_t_selasa'), badge: sessions.length || null },
        { id: 'students', icon: 'users', label: t('m_menu_t_students'), badge: students.length || null },
        { id: 'parent-reports', icon: 'file', label: t('m_menu_t_parent_reports'), badge: parentReportsToday || parentReports.length || null },
        { id: 'cart', icon: 'cart', label: t('m_menu_t_cart'), badge: cart_books.length || null },
        { id: 'wall', icon: 'trophy', label: t('m_menu_t_wall') },
        { id: 'my-reading', icon: 'award', label: t('m_menu_t_my_reading') },
        { id: 'class-target', icon: 'target', label: t('target_class_edit_btn') },
        { id: 'teacher-feed', icon: 'message', label: t('m_menu_t_feed'), badge: teacherFeed.length || null },
        { id: 'receipt', icon: 'file', label: t('m_menu_t_receipt') },
      ];

      const renderTeacherMobileMain = () => {
        if (mobileView === 'checkin') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_t_checkin'))}
              ${renderCheckinSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'selasa') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_t_selasa'))}
              <div style="margin-bottom:12px;display:flex;justify-content:flex-end;">
                <button type="button" class="btn btn-accent btn-sm" id="btn-t-session">${svgIcon('megaphone', 14)} <span>${escapeHtml(t('t_btn_storytelling_session'))}</span></button>
              </div>
              ${renderSelasaSessionsHtml()}
            </div>
          `;
        }
        if (mobileView === 'students') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_t_students'))}
              ${renderStudentsSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'parent-reports') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('t_tab_parent_reports'))}
              ${renderParentReportsSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'cart') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_t_cart'))}
              ${renderCartSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'wall') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_t_wall'))}
              ${renderWallSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'my-reading') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_t_my_reading'))}
              ${renderMyReadingSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'teacher-feed') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_t_feed'))}
              ${renderTeacherFeedSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'class-target') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('target_class_panel_title', { cls: grade_class || '-' }))}
              ${renderTeacherClassTargetPanel({
                gradeClass: grade_class,
                classTarget: data.class_target || {},
                summary: data.class_target_summary || {},
                editButtonId: 'btn-t-edit-class-goal',
              })}
            </div>
          `;
        }
        if (mobileView === 'settings') {
          const extraCardsHtml = `
            <div class="card card-pad" style="margin-bottom:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                <strong>${escapeHtml(t('t_rail_my_progress'))}</strong>
                <button type="button" class="btn btn-ghost btn-sm" id="btn-t-edit-goal">${escapeHtml(t('goal_edit_btn'))}</button>
              </div>
              <div class="progress-meta" style="margin-bottom:6px;">
                <span>${escapeHtml(t('goal_progress_text', { done: myMonthPages, target: myGoalPages, pct: myMonthPct }))}</span>
                <span>${myMonthPct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${myMonthPct}%"></div></div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
              <button type="button" class="btn btn-secondary btn-sm" id="m-t-set-receipt" style="flex:1;">${svgIcon('file', 14)} <span>${escapeHtml(t('btn_monthly_receipt'))}</span></button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-t-add-student" style="flex:1;">${svgIcon('plus', 14)} <span>${escapeHtml(t('t_btn_add_student'))}</span></button>
            </div>
          `;
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_nav_settings'))}
              ${renderMobileSettingsView(userWithMedal, { roleLabel: roleText, extraCardsHtml })}
            </div>
          `;
        }

        const tFeedSeenKey = `rabbit_t_feed_seen_${user.id}`;
        const maxTFeedId = teacherFeed.reduce((mx, p) => Math.max(mx, Number(p.id) || 0), 0);
        if (mobileSwitch === 'aktivitas') {
          localStorage.setItem(tFeedSeenKey, String(maxTFeedId));
        }
        const seenTFeedId = Number(localStorage.getItem(tFeedSeenKey) || 0);
        const hasTFeedDot = mobileSwitch !== 'aktivitas' && maxTFeedId > seenTFeedId;
        const slideCls =
          mobileSlideDir === 'right'
            ? 'mobile-screen-slide-right'
            : mobileSlideDir === 'left'
              ? 'mobile-screen-slide-left'
              : 'mobile-screen-enter';
        mobileSlideDir = '';

        return `
          ${renderMobileSwitchPill({
            activeSwitch: mobileSwitch,
            leftLabel: t('m_tab_literasi'),
            rightLabel: t('m_tab_aktivitas'),
            rightDot: hasTFeedDot,
          })}
          <div class="mobile-swipe-surface">
            ${
              mobileSwitch === 'aktivitas'
                ? `<div class="${slideCls}">${renderTeacherFeedSectionHtml()}</div>`
                : `
                <div class="${slideCls}">
                  <section class="card mobile-hub-summary">
                    <div class="mobile-hub-top">
                      <div>
                        <div class="mobile-hub-title">${escapeHtml(t('t_banner_title', { cls: grade_class }))}</div>
                        <div class="mobile-hub-sub">
                          ${escapeHtml(t('t_banner_sub', { count: summary.total_students, today: summary.logged_today_count }))}
                          ${summary.my_class_rank ? ` · #${summary.my_class_rank}` : ''}
                        </div>
                      </div>
                      <button type="button" class="btn btn-accent btn-sm" id="m-t-quick-session">${svgIcon('megaphone', 13)} <span>Selter</span></button>
                    </div>
                    <div class="mobile-hub-stats">
                      <button type="button" class="mobile-hub-stat" data-m-kpi="students"><strong>${summary.total_students}</strong><span>${escapeHtml(t('nav_students_short'))}</span></button>
                      <button type="button" class="mobile-hub-stat" data-m-kpi="checkin"><strong>${summary.logged_today_count}</strong><span>${escapeHtml(t('m_today_badge'))}</span></button>
                      <button type="button" class="mobile-hub-stat" data-m-kpi="my-reading"><strong>${myStats.total_pages_logged}</strong><span>${escapeHtml(t('m_menu_t_my_reading'))}</span></button>
                    </div>
                  </section>
                  ${renderMobileMenuGrid({ title: t('m_menu_title'), items: teacherMenuItems })}
                  ${renderMobileQuoteCompact()}
                </div>
              `
            }
          </div>
        `;
      };

      const mainHtml = isMobile ? renderTeacherMobileMain() : desktopMainHtml;
      const mobileBottomItems = [
        { id: 'home', icon: 'home', label: t('m_nav_home'), active: mobileView === 'hub' && mobileSwitch === 'literasi' },
        { id: 'students', icon: 'users', label: t('m_nav_students'), active: mobileView === 'students' || mobileView === 'checkin' },
        { id: 'fab-teacher', icon: 'plus', label: t('m_fab_teacher'), isFab: true },
        { id: 'wall', icon: 'trophy', label: t('m_nav_wall'), active: mobileView === 'wall' || (mobileView === 'hub' && mobileSwitch === 'aktivitas') },
        { id: 'settings', icon: 'settings', label: t('m_nav_settings'), active: mobileView === 'settings' },
      ];

      root.innerHTML = renderAppShell({
        user: userWithMedal,
        clubInfo,
        greetingTitle: t('t_banner_title', { cls: grade_class }),
        greetingSub: `${roleText} · ${clubInfo.school_name}`,
        navItems,
        activeNav: activeTab,
        featureItems,
        mainHtml,
        rightRailHtml,
        mobileBottomItems,
      });

      const setTeacherMobileView = (view, sw = null) => {
        mobileView = view;
        sessionStorage.setItem('rabbit_teacher_mview', mobileView);
        if (sw) {
          mobileSwitch = sw;
          sessionStorage.setItem('rabbit_teacher_mswitch', mobileSwitch);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        draw();
      };

      bindAppShell(root, onLogout, user, {
        onNav: (tabId) => {
          activeTab = tabId;
          sessionStorage.setItem('rabbit_teacher_tab', activeTab);
          draw();
        },
        onAction: (actionId) => {
          if (actionId === 'session') openSessionModal();
          if (actionId === 'log-personal') openPersonalLogModal();
          if (actionId === 'monthly-receipt') {
            window.RabbitReceipts.openReceiptModal({
              type: 'monthly',
              user: userWithMedal,
              books: myBooks,
              logs: myLogs,
              stats: myStats,
            });
          }
          if (actionId === 'add-student') openAddStudentModal();
        },
        onMobileHome: () => setTeacherMobileView('hub', 'literasi'),
        onMobileBottom: (id) => {
          if (id === 'home') return setTeacherMobileView('hub', 'literasi');
          if (id === 'students') return setTeacherMobileView('students');
          if (id === 'fab-teacher') return openTeacherFabChooserModal();
          if (id === 'wall') return setTeacherMobileView('wall');
          if (id === 'settings') return setTeacherMobileView('settings');
        },
        onNotifClick: (item) => {
          const tgt = item?.target_tab || 'selasa';
          const mappedTab = tgt === 'teacher-feed' ? 'teacher-feed' : tgt === 'parent-reports' ? 'parent-reports' : 'selasa';
          if (isMobile) {
            setTeacherMobileView(
              mappedTab === 'teacher-feed' ? 'hub' : mappedTab,
              mappedTab === 'teacher-feed' ? 'aktivitas' : 'literasi'
            );
            return;
          }
          activeTab = mappedTab;
          sessionStorage.setItem('rabbit_teacher_tab', activeTab);
          draw();
        },
      });

      if (isMobile) {
        bindMobileSwitchAndSwipe(root, {
          getActive: () => mobileSwitch,
          onSwitch: (next) => {
            mobileSlideDir = next === 'aktivitas' ? 'right' : 'left';
            mobileSwitch = next;
            sessionStorage.setItem('rabbit_teacher_mswitch', mobileSwitch);
            draw();
          },
        });
        bindCollapseCards(root, collapseState);
        root.querySelector('#m-btn-back-home')?.addEventListener('click', () => setTeacherMobileView('hub'));
        root.querySelector('#m-t-quick-session')?.addEventListener('click', openSessionModal);
        root.querySelectorAll('[data-m-kpi]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const kpi = btn.dataset.mKpi;
            if (kpi === 'students' || kpi === 'checkin' || kpi === 'my-reading') setTeacherMobileView(kpi);
          });
        });
        root.querySelectorAll('[data-m-tile]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tileId = btn.dataset.mTile;
            if (tileId === 'receipt') {
              window.RabbitReceipts.openReceiptModal({
                type: 'monthly',
                user: userWithMedal,
                books: myBooks,
                logs: myLogs,
                stats: myStats,
              });
              return;
            }
            setTeacherMobileView(tileId);
          });
        });
        if (mobileView === 'settings') {
          bindMobileSettingsView(root, userWithMedal, onLogout);
          root.querySelector('#m-t-set-receipt')?.addEventListener('click', () => {
            window.RabbitReceipts.openReceiptModal({
              type: 'monthly',
              user: userWithMedal,
              books: myBooks,
              logs: myLogs,
              stats: myStats,
            });
          });
        }
      }

      root.querySelector('#btn-t-session')?.addEventListener('click', openSessionModal);
      root.querySelector('#btn-t-add-student')?.addEventListener('click', openAddStudentModal);
      root.querySelector('#btn-t-hero-log-personal')?.addEventListener('click', () => openPersonalLogModal());
      root.querySelector('#btn-t-hero-add-personal')?.addEventListener('click', () => openPersonalBookModal());
      root.querySelector('#btn-t-edit-goal')?.addEventListener('click', openPersonalTargetsModal);
      root.querySelector('#btn-t-edit-goal-panel')?.addEventListener('click', openPersonalTargetsModal);
      root.querySelector('#btn-t-edit-class-goal')?.addEventListener('click', openClassTargetsModal);

      if ((!isMobile && activeTab === 'selasa') || (isMobile && (mobileView === 'selasa' || mobileView === 'checkin'))) {
        root.querySelector('#btn-t-toggle-checkin')?.addEventListener('click', () => {
          checkinListOpen = !checkinListOpen;
          draw();
        });
        const checkinSearchEl = root.querySelector('#t-checkin-search');
        checkinSearchEl?.addEventListener('input', (e) => {
          checkinSearchQuery = e.target.value;
          const pos = e.target.selectionStart;
          draw();
          const nextEl = root.querySelector('#t-checkin-search');
          if (nextEl) {
            nextEl.focus();
            if (pos !== null) nextEl.setSelectionRange(pos, pos);
          }
        });
        root.querySelectorAll('[data-checkin-student]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const st = students.find((s) => s.id === Number(btn.dataset.checkinStudent));
            if (st) openCheckinModal(st);
          });
        });
        root.querySelectorAll('[data-t-edit-session]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const sess = sessions.find((s) => s.id === Number(btn.dataset.tEditSession));
            if (sess) openEditSessionModal(sess);
          });
        });
        root.querySelectorAll('[data-t-del-session]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = Number(btn.dataset.tDelSession);
            const sess = sessions.find((s) => s.id === id);
            if (!confirm(t('t_confirm_delete_session', { title: sess?.book_title || '' }))) return;
            try {
              await apiFetch(`/api/teacher/sessions/${id}`, { method: 'DELETE' });
              showToast(t('t_toast_session_deleted'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });
        root.querySelectorAll('[data-t-session-receipt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const sess = sessions.find((s) => s.id === Number(btn.dataset.tSessionReceipt));
            if (sess) {
              window.RabbitReceipts.openReceiptModal({
                type: 'selasa',
                user: userWithMedal,
                session: sess,
              });
            }
          });
        });
        root.querySelectorAll('[data-t-visit-receipt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const visit = (data.library_visits || []).find(
              (v) => Number(v.id) === Number(btn.dataset.tVisitReceipt)
            );
            if (visit && window.RabbitReceipts) {
              window.RabbitReceipts.openReceiptModal({
                type: 'library_visit',
                visit,
                user: userWithMedal,
              });
            }
          });
        });
        initLazyReflections(root, {
          listSelector: '.journal-list',
          itemSelector: '.journal-card',
          stateKey: 'teacher_sessions',
        });
      }

      if ((!isMobile && activeTab === 'my-reading') || (isMobile && mobileView === 'my-reading')) {
        root.querySelector('#btn-t-log-personal')?.addEventListener('click', () => openPersonalLogModal());
        root.querySelector('#t-mylog-filter')?.addEventListener('change', (e) => {
          myLogFilter = e.target.value;
          draw();
        });
        root.querySelector('#btn-t-add-personal')?.addEventListener('click', () => openPersonalBookModal());
        root.querySelector('#btn-t-monthly-receipt')?.addEventListener('click', () => {
          window.RabbitReceipts.openReceiptModal({
            type: 'monthly',
            user: userWithMedal,
            books: myBooks,
            logs: myLogs,
            stats: myStats,
          });
        });

        root.querySelectorAll('[data-tp-log-book]').forEach((btn) => {
          btn.addEventListener('click', () => openPersonalLogModal(Number(btn.dataset.tpLogBook)));
        });
        root.querySelectorAll('[data-tp-book-receipt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const bk = (data.my_books || []).find((b) => b.id === Number(btn.dataset.tpBookReceipt));
            if (bk) {
              window.RabbitReceipts.openReceiptModal({
                type: 'book',
                user: userWithMedal,
                book: bk,
                logs: myLogs,
                stats: myStats,
              });
            }
          });
        });
        root.querySelectorAll('[data-tp-edit-book]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const bk = (data.my_books || []).find((b) => b.id === Number(btn.dataset.tpEditBook));
            if (bk) openPersonalBookModal(bk);
          });
        });
        root.querySelectorAll('[data-tp-del-book]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = Number(btn.dataset.tpDelBook);
            const bk = (data.my_books || []).find((b) => b.id === id);
            if (!confirm(t('confirm_delete_book', { title: bk?.title || '' }))) return;
            try {
              await apiFetch(`/api/teacher/personal/books/${id}`, { method: 'DELETE' });
              showToast(t('toast_book_removed'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });
        root.querySelectorAll('[data-tp-edit-log]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const log = (data.my_logs || []).find((l) => l.id === Number(btn.dataset.tpEditLog));
            if (log) openPersonalEditLogModal(log);
          });
        });
        root.querySelectorAll('[data-tp-del-log]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            if (!confirm(t('confirm_delete_log'))) return;
            try {
              await apiFetch(`/api/teacher/personal/logs/${btn.dataset.tpDelLog}`, { method: 'DELETE' });
              showToast(t('toast_log_deleted'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });
        bindActivitySocialEvents(root, {
          currentUser: userWithMedal,
          posts: myLogs,
          onRefresh: load,
        });
        initLazyReflections(root, {
          listSelector: '.journal-list',
          itemSelector: '.journal-card',
          stateKey: 'teacher_personal_journal',
        });
      }

      if ((!isMobile && activeTab === 'teacher-feed') || (isMobile && (mobileView === 'teacher-feed' || (mobileView === 'hub' && mobileSwitch === 'aktivitas')))) {
        root.querySelectorAll('[data-wall-period]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            wallPeriod = btn.dataset.wallPeriod;
            await load();
          });
        });
        bindActivitySocialEvents(root, {
          currentUser: userWithMedal,
          posts: teacherFeed,
          onRefresh: load,
        });
        initLazyReflections(root, {
          listSelector: '.feed-grid',
          itemSelector: '.journal-card',
          stateKey: 'teacher_peer_feed',
        });
      }

      if ((!isMobile && activeTab === 'cart') || (isMobile && mobileView === 'cart')) {
        const cartSearchEl = root.querySelector('#t-cart-search');
        cartSearchEl?.addEventListener('input', (e) => {
          cartSearchQuery = e.target.value;
          const pos = e.target.selectionStart;
          draw();
          const nextEl = root.querySelector('#t-cart-search');
          if (nextEl) {
            nextEl.focus();
            if (pos !== null) nextEl.setSelectionRange(pos, pos);
          }
        });
        root.querySelectorAll('[data-cart-readaloud]').forEach((card) => {
          const trigger = () => {
            const bk = cart_books.find((item) => Number(item.id) === Number(card.dataset.cartReadaloud));
            if (bk) openSessionModal(bk);
          };
          card.addEventListener('click', trigger);
          card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              trigger();
            }
          });
        });
      }

      if ((!isMobile && activeTab === 'students') || (isMobile && mobileView === 'students')) {
        root.querySelector('#btn-t-add-student-2')?.addEventListener('click', openAddStudentModal);

        const searchForm = root.querySelector('#t-student-search-form');
        const searchInput = root.querySelector('#t-student-search');
        if (searchForm && searchInput) {
          searchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            studentSearchQuery = searchInput.value;
            draw();
            const nextInput = root.querySelector('#t-student-search');
            if (nextInput) nextInput.focus();
          });
          searchInput.addEventListener('input', (e) => {
            studentSearchQuery = e.target.value;
            const pos = e.target.selectionStart;
            draw();
            const nextInput = root.querySelector('#t-student-search');
            if (nextInput) {
              nextInput.focus();
              if (pos !== null) nextInput.setSelectionRange(pos, pos);
            }
          });
        }

        const resetSearch = () => {
          studentSearchQuery = '';
          draw();
          const nextInput = root.querySelector('#t-student-search');
          if (nextInput) nextInput.focus();
        };
        root.querySelector('#t-student-search-reset')?.addEventListener('click', resetSearch);
        root.querySelector('#t-student-empty-reset')?.addEventListener('click', resetSearch);

        root.querySelectorAll('[data-t-view-student]').forEach((btn) => {
          btn.addEventListener('click', () => openStudentHistoryModal(Number(btn.dataset.tViewStudent)));
        });
      }

      if ((!isMobile && activeTab === 'parent-reports') || (isMobile && mobileView === 'parent-reports')) {
        const qrCanvas = root.querySelector('#t-parent-qr-canvas');
        const pLink = data.parent_link;
        const qrUrl = pLink && window.location ? `${window.location.origin}${pLink.url_path}` : '';
        if (qrCanvas && qrUrl && window.RabbitReceipts) {
          window.RabbitReceipts.renderQrToCanvas(qrCanvas, qrUrl, '#0E6042', '#FFFFFF');
        }
        root.querySelector('#btn-t-copy-qr-link')?.addEventListener('click', async () => {
          if (!qrUrl) return;
          try {
            await navigator.clipboard.writeText(qrUrl);
          } catch {
            // fallback ok
          }
          showToast(t('t_toast_qr_copied'));
        });
        root.querySelector('#btn-t-dl-qr-poster')?.addEventListener('click', async () => {
          if (!qrUrl || !window.RabbitReceipts) return;
          await window.RabbitReceipts.downloadClassQrPoster({
            className: grade_class,
            teacherName: user.full_name,
            schoolName: clubInfo.school_name || 'Labschool Cibubur',
            qrUrl,
          });
          showToast('Poster QR Siap Share WA berhasil diunduh!');
        });
        root.querySelector('#btn-t-reset-qr-link')?.addEventListener('click', async () => {
          if (!confirm(t('t_confirm_reset_qr'))) return;
          try {
            await apiFetch('/api/teacher/parent-link/reset', { method: 'POST' });
            showToast(t('t_toast_qr_reset'));
            await load();
          } catch (err) {
            showToast(err.message, true);
          }
        });
        root.querySelectorAll('[data-pr-filter]').forEach((btn) => {
          btn.addEventListener('click', () => {
            parentReportFilter = btn.dataset.prFilter || 'all';
            draw();
          });
        });
        root.querySelectorAll('[data-pr-edit]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const rep = parentReports.find((r) => Number(r.id) === Number(btn.dataset.prEdit));
            if (rep) openEditParentReportModal(rep);
          });
        });
        root.querySelectorAll('[data-pr-del]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const rep = parentReports.find((r) => Number(r.id) === Number(btn.dataset.prDel));
            if (!rep) return;
            if (!confirm(t('t_confirm_del_parent_report', { title: rep.book_title, name: rep.student_name }))) return;
            try {
              await apiFetch(`/api/teacher/parent-reports/${rep.id}`, { method: 'DELETE' });
              showToast(t('t_parent_report_deleted'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });
        root.querySelectorAll('[data-pr-receipt]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const rep = parentReports.find((r) => Number(r.id) === Number(btn.dataset.prReceipt));
            if (!rep) return;
            try {
              const detail = await apiFetch(`/api/teacher/students/${rep.user_id}`);
              const bk = (detail.books || []).find((b) => Number(b.id) === Number(rep.book_id)) || detail.books?.[0];
              if (bk && window.RabbitReceipts) {
                window.RabbitReceipts.openReceiptModal({
                  type: 'book',
                  user: detail.student,
                  book: bk,
                  books: detail.books,
                  logs: detail.logs,
                  stats: detail.stats,
                });
              }
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });
      }

      if ((!isMobile && activeTab === 'wall') || (isMobile && mobileView === 'wall')) {
        const wallEl = root.querySelector('#wall-board-panel');
        const sdMount = root.querySelector('#t-sd-board-mount');
        const periodWrap = root.querySelector('#t-wall-period-wrap');

        const bindSdMountControls = () => {
          if (!sdMount) return;
          sdMount.querySelectorAll('[data-t-sd-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
              sdBoardMode = btn.dataset.tSdMode === 'all' ? 'all' : 'grade';
              rerenderSdMount();
            });
          });
          sdMount.querySelectorAll('[data-t-sd-grade]').forEach((btn) => {
            btn.addEventListener('click', () => {
              sdSelectedGrade = Number(btn.dataset.tSdGrade) || 1;
              rerenderSdMount();
            });
          });
        };

        const rerenderSdMount = () => {
          if (!sdMount) return;
          sdMount.innerHTML = renderElementaryGradeBoard({
            classes: (data.elementary_rankings && data.elementary_rankings.classes) || [],
            byGrade: (data.elementary_rankings && data.elementary_rankings.by_grade) || [],
            highlightClass: grade_class,
            mode: sdBoardMode,
            selectedGrade: sdSelectedGrade,
            modeAttr: 'data-t-sd-mode',
            gradeAttr: 'data-t-sd-grade',
          });
          bindSdMountControls();
        };

        const bindWallPeriodControls = () => {
          if (!periodWrap) return;
          periodWrap.querySelectorAll('[data-wall-period]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              const nextPeriod = btn.dataset.wallPeriod;
              if (nextPeriod === wallPeriod) return;
              wallPeriod = nextPeriod;
              try {
                data = await apiFetch(`/api/teacher/dashboard?period=${encodeURIComponent(wallPeriod)}`);
                periodWrap.innerHTML = renderPeriodFilterPills(wallPeriod, 'data-wall-period');
                bindWallPeriodControls();
                rerenderSdMount();
              } catch (err) {
                showToast(err.message, true);
              }
            });
          });
        };

        bindSdMountControls();
        bindWallPeriodControls();

        const fsBtn = root.querySelector('#btn-wall-fullscreen');
        const totalRevealSteps =
          (data.appreciation?.top_readers?.length || 0) + (data.appreciation?.top_books?.length || 0);

        const refreshRevealCards = () => {
          if (!wallEl) return;
          const rCnt = data.appreciation?.top_readers?.length || 0;
          const msgEl = wallEl.querySelector('#projector-stage-msg');
          const nextBtn = wallEl.querySelector('#btn-projector-next');
          if (nextBtn) nextBtn.disabled = projectorStep >= totalRevealSteps;
          wallEl.querySelectorAll('.projector-card-slot').forEach((slot) => {
            const ord = Number(slot.dataset.revealOrder);
            const locked = projectorActive && ord >= projectorStep;
            const just = projectorActive && ord === projectorStep - 1;
            slot.classList.toggle('is-locked', locked);
            slot.classList.toggle('just-revealed', just);
          });
          if (msgEl) {
            if (projectorStep >= totalRevealSteps) {
              msgEl.textContent = t('wall_stage_done');
            } else if (projectorStep === 0) {
              msgEl.textContent = t('wall_stage_ready');
            } else {
              const nextLabel =
                projectorStep < rCnt
                  ? `Juara #${rCnt - projectorStep} ${t('t_wall_top_readers')}`
                  : `#${projectorStep - rCnt + 1} ${t('t_wall_fav_books')}`;
              msgEl.textContent = t('wall_stage_step', { step: projectorStep, total: totalRevealSteps, label: nextLabel });
            }
          }
          if (rCnt > 0 && projectorStep === rCnt) {
            celebrateMilestone('Juara #1 Pembaca Teraktif!');
          }
        };

        wallEl?.querySelector('#btn-projector-next')?.addEventListener('click', () => {
          if (projectorStep < totalRevealSteps) {
            projectorStep += 1;
            refreshRevealCards();
          }
        });
        wallEl?.querySelector('#btn-projector-showall')?.addEventListener('click', () => {
          projectorStep = totalRevealSteps;
          refreshRevealCards();
        });
        wallEl?.querySelector('#btn-projector-reset')?.addEventListener('click', () => {
          projectorStep = 0;
          refreshRevealCards();
        });

        if (fsBtn && wallEl) {
          const syncFsUi = () => {
            const isActive =
              Boolean(document.fullscreenElement === wallEl) ||
              wallEl.classList.contains('wall-projector-mode');
            projectorActive = isActive;
            fsBtn.innerHTML = isActive
              ? `${svgIcon('minimize', 15)} <span>${escapeHtml(t('wall_exit_fullscreen_btn'))}</span>`
              : `${svgIcon('maximize', 15)} <span>${escapeHtml(t('wall_fullscreen_btn'))}</span>`;
          };
          fsBtn.addEventListener('click', async () => {
            const currentlyOn =
              Boolean(document.fullscreenElement === wallEl) ||
              wallEl.classList.contains('wall-projector-mode');
            if (currentlyOn) {
              projectorActive = false;
              wallEl.classList.remove('wall-projector-mode');
              if (document.fullscreenElement && document.exitFullscreen) {
                try {
                  await document.exitFullscreen();
                } catch {
                  // ignore
                }
              }
              syncFsUi();
              refreshRevealCards();
              return;
            }
            projectorActive = true;
            projectorStep = 0;
            wallEl.classList.add('wall-projector-mode');
            refreshRevealCards();
            if (wallEl.requestFullscreen) {
              try {
                await wallEl.requestFullscreen();
              } catch {
                // css projector fallback already active
              }
            }
            syncFsUi();
          });
        }
      }
    }

    load()
      .then(() => {
        resumeFocusSessionIfActive({
          user,
          onComplete: ({ bookId, durationSeconds }) => openPersonalLogModal(bookId, { durationSeconds }),
        });
      })
      .catch((err) => showToast(err.message, true));
  }

  return { render };
})();

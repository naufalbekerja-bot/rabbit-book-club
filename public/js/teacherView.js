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
    apiFetch,
    initLazyReflections,
    renderPeriodFilterPills,
    renderElementaryLeaderboardList,
    showToast,
    openModal,
    renderRightProfileCard,
    renderRightProgressCard,
    renderHeroIllustration,
    renderAppShell,
    bindAppShell,
  } = window.RabbitUI;
  const { t } = window.RabbitI18n;

  function render(root, user, clubInfo, onLogout) {
    let data = null;
    let activeTab = sessionStorage.getItem('rabbit_teacher_tab') || 'selasa'; // 'selasa' | 'cart' | 'students' | 'wall'
    let wallPeriod = 'month';
    let studentSearchQuery = '';

    async function load() {
      data = await apiFetch(`/api/teacher/dashboard?period=${encodeURIComponent(wallPeriod)}`);
      draw();
    }

    // Modal 1: Collective Teacher Storytelling / Read Aloud Session (1 click for whole class)
    function openSessionModal() {
      const { students, cart_books, grade_class } = data;
      const defaultBook = cart_books[0] || null;
      const initialCover = defaultBook ? defaultBook.cover_image || '' : '';
      let photoCtrl = null;

      openModal({
        title: t('t_modal_session_title', { cls: grade_class }),
        wide: true,
        onClose: () => {
          if (photoCtrl) photoCtrl.stopStream();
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
                        (b, i) => `
                      <option value="${b.id}" ${i === 0 ? 'selected' : ''}>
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
                <label>${escapeHtml(t('t_lbl_tap_cart_book'))}</label>
                <div class="cart-pick-grid">
                  ${cart_books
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

            <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
              <button type="submit" class="btn btn-secondary" id="tc-save-another">${escapeHtml(t('t_btn_save_add_another'))}</button>
              <button type="submit" class="btn btn-accent" id="tc-save-close">${escapeHtml(t('t_btn_save_checkin'))}</button>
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

          body.querySelectorAll('[data-pick-cart-book]').forEach((btn) => {
            btn.addEventListener('click', () => {
              selectedCartBookId = Number(btn.dataset.pickCartBook);
              const chosen = cart_books.find((b) => b.id === selectedCartBookId);
              if (chosen) {
                customInput.value = chosen.title;
                if (chosen.cover_image && !photoCtrl.getPhoto()) {
                  photoCtrl.setPhoto(chosen.cover_image);
                }
              }
              body
                .querySelectorAll('[data-pick-cart-book]')
                .forEach((b) => b.classList.remove('selected'));
              btn.classList.add('selected');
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

          body.querySelectorAll('[data-quick-pages]').forEach((btn) => {
            btn.addEventListener('click', () => {
              pagesInput.value = btn.dataset.quickPages;
              isFinished = false;
            });
          });

          body.querySelector('#tc-btn-finish').addEventListener('click', () => {
            isFinished = true;
            const chosen = cart_books.find((b) => b.id === selectedCartBookId);
            if (chosen && chosen.total_pages) {
              pagesInput.value = chosen.total_pages;
            }
            showToast('✓ ' + t('t_btn_quick_finished'));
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
            try {
              await apiFetch('/api/teacher/checkin', {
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
                <div class="kpi-label">${escapeHtml(t('kpi_streak_short'))}</div>
                <div class="kpi-value">${detail.stats.streak_days}d</div>
              </div>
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
          onMount: (body) => {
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

    function draw() {
      const { grade_class, summary, students, cart, cart_books, sessions, appreciation } = data;

      const navItems = [
        { id: 'selasa', icon: 'bookOpen', label: t('t_tab_selasa') },
        { id: 'cart', icon: 'cart', label: t('nav_cart_short'), badge: cart_books.length },
        { id: 'students', icon: 'users', label: t('nav_students_short'), badge: students.length },
        { id: 'wall', icon: 'tv', label: t('t_tab_wall') },
      ];
      const featureItems = [
        { id: 'session', icon: 'megaphone', label: t('nav_teacher_session'), accent: true },
        { id: 'add-student', icon: 'plus', label: t('nav_add_student') },
      ];

      const roleText = t('role_teacher_prefix', { cls: grade_class || '-' });
      const topClassReaders = (appreciation?.top_readers || []).slice(0, 3);
      const rightRailHtml = `
        ${renderRightProfileCard(user, roleText, [
          { value: summary.total_students, label: t('nav_students_short') },
          { value: summary.cart_book_count, label: t('nav_cart_short') },
        ])}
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
                    <strong>${escapeHtml(r.full_name)}</strong>
                    <small>${escapeHtml(t('t_wall_reader_stats', { logs: r.total_logs, pages: r.total_pages_logged }))}</small>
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

      const mainHtml = `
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
              <button type="button" class="btn btn-accent" id="btn-t-session">${svgIcon('bookOpen', 16)} <span>${escapeHtml(t('t_btn_storytelling_session'))}</span></button>
              <button type="button" class="btn btn-secondary" id="btn-t-add-student">${escapeHtml(t('t_btn_add_student'))}</button>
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
              ? `
            <section style="margin-bottom:26px;">
              <div class="section-header">
                <div>
                  <h2 class="section-title">${escapeHtml(t('t_checkin_heading'))}</h2>
                  <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('t_checkin_sub'))}</p>
                </div>
              </div>

              <div class="student-tap-grid">
                ${students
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
            </section>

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
                        ${renderBookThumb(sess.cover_image, sess.book_title, true)}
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
                              </div>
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
          `
              : activeTab === 'cart'
                ? `
            <section>
              <div class="section-header">
                <div>
                  <h2 class="section-title">${escapeHtml(cart ? cart.name : '')}</h2>
                  <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('t_cart_managed_by_lib'))}</p>
                </div>
              </div>

              <div class="cart-grid">
                ${cart_books
                  .map(
                    (b) => `
                  <article class="card book-card">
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
                        </div>
                      </div>
                    </div>
                  </article>
                `
                  )
                  .join('')}
              </div>
            </section>
          `
                : activeTab === 'students'
                  ? (() => {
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
                    : `
                <table class="roster-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('th_student'))}</th>
                      <th>${escapeHtml(t('t_th_latest_book'))}</th>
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
                            <strong>${escapeHtml(s.full_name)}</strong>
                          </div>
                        </td>
                        <td>${s.latest_log ? `${escapeHtml(s.latest_log.mood_reaction || '')} ${escapeHtml(s.latest_log.book_title)}` : '-'}</td>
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
                    })()
                  : `
            <section class="wall-board card" id="wall-board-panel">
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
                    ${svgIcon('maximize', 15)} <span>${escapeHtml(t('wall_fullscreen_btn'))}</span>
                  </button>
                </div>
              </div>

              <div class="student-layout" style="margin-top:22px;">
                <div>
                  <h3 style="margin-bottom:12px;font-size:1.15rem;">${escapeHtml(t('t_wall_fav_books'))}</h3>
                  <div class="book-list">
                    ${appreciation.top_books
                      .map(
                        (b, idx) => `
                      <div class="card card-pad" style="display:flex;align-items:center;gap:14px;">
                        <span class="wall-rank">#${idx + 1}</span>
                        ${renderBookThumb(b.cover_image, b.title, true)}
                        <div style="flex:1;min-width:0;">
                          <div style="font-weight:700;font-size:1.02rem;">${escapeHtml(b.title)}</div>
                          <div style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(b.author || '')}</div>
                        </div>
                        <span class="badge badge-green">${escapeHtml(t('t_wall_reads', { count: b.read_count }))}</span>
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                </div>

                <div>
                  <h3 style="margin-bottom:12px;font-size:1.15rem;">${escapeHtml(t('t_wall_top_readers'))}</h3>
                  <div class="book-list">
                    ${appreciation.top_readers
                      .map(
                        (r, idx) => `
                      <div class="card card-pad" style="display:flex;align-items:center;gap:12px;">
                        <span class="wall-rank-pill ${idx < 3 ? `top-${idx + 1}` : ''}">${idx === 0 ? svgIcon('trophy', 14) : `#${idx + 1}`}</span>
                        ${renderAvatarDot(r.full_name, r.avatar_color, r.avatar_image)}
                        <div style="flex:1;">
                          <div style="font-weight:700;">${escapeHtml(r.full_name)}</div>
                          <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(t('t_wall_reader_stats', { logs: r.total_logs, pages: r.total_pages_logged }))}</div>
                        </div>
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                </div>
              </div>

              <div class="card card-pad" style="margin-top:22px;background:#fff;">
                <div class="section-header">
                  <div>
                    <h3 class="section-heading-row" style="font-size:1.15rem;">${svgIcon('school', 18)} <span>${escapeHtml(t('rank_sd_title'))}</span></h3>
                    <p style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(t('rank_sd_sub'))}</p>
                  </div>
                  ${renderPeriodFilterPills(wallPeriod, 'data-wall-period')}
                </div>
                ${renderElementaryLeaderboardList({
                  classes: (data.elementary_rankings && data.elementary_rankings.classes) || [],
                  highlightClass: grade_class,
                })}
              </div>
            </section>
          `
          }
      `;

      root.innerHTML = renderAppShell({
        user,
        clubInfo,
        greetingTitle: t('t_banner_title', { cls: grade_class }),
        greetingSub: `${roleText} · ${clubInfo.school_name}`,
        navItems,
        activeNav: activeTab,
        featureItems,
        mainHtml,
        rightRailHtml,
      });

      bindAppShell(root, onLogout, user, {
        onNav: (tabId) => {
          activeTab = tabId;
          sessionStorage.setItem('rabbit_teacher_tab', activeTab);
          draw();
        },
        onAction: (actionId) => {
          if (actionId === 'session') openSessionModal();
          if (actionId === 'add-student') openAddStudentModal();
        },
      });

      root.querySelector('#btn-t-session').addEventListener('click', openSessionModal);
      root.querySelector('#btn-t-add-student').addEventListener('click', openAddStudentModal);

      if (activeTab === 'selasa') {
        root.querySelectorAll('[data-checkin-student]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const st = students.find((s) => s.id === Number(btn.dataset.checkinStudent));
            if (st) openCheckinModal(st);
          });
        });
        initLazyReflections(root, {
          listSelector: '.journal-list',
          itemSelector: '.journal-card',
          stateKey: 'teacher_sessions',
        });
      }

      if (activeTab === 'students') {
        root.querySelector('#btn-t-add-student-2').addEventListener('click', openAddStudentModal);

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

      if (activeTab === 'wall') {
        root.querySelectorAll('[data-wall-period]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            wallPeriod = btn.dataset.wallPeriod;
            await load();
          });
        });

        const fsBtn = root.querySelector('#btn-wall-fullscreen');
        const wallEl = root.querySelector('#wall-board-panel');
        if (fsBtn && wallEl) {
          const syncFsUi = () => {
            const isActive =
              Boolean(document.fullscreenElement === wallEl) ||
              wallEl.classList.contains('wall-projector-mode');
            fsBtn.innerHTML = isActive
              ? `${svgIcon('minimize', 15)} <span>${escapeHtml(t('wall_exit_fullscreen_btn'))}</span>`
              : `${svgIcon('maximize', 15)} <span>${escapeHtml(t('wall_fullscreen_btn'))}</span>`;
          };
          fsBtn.addEventListener('click', async () => {
            const currentlyOn =
              Boolean(document.fullscreenElement === wallEl) ||
              wallEl.classList.contains('wall-projector-mode');
            if (currentlyOn) {
              wallEl.classList.remove('wall-projector-mode');
              if (document.fullscreenElement && document.exitFullscreen) {
                try {
                  await document.exitFullscreen();
                } catch {
                  // ignore
                }
              }
              syncFsUi();
              return;
            }
            wallEl.classList.add('wall-projector-mode');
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

    load().catch((err) => showToast(err.message, true));
  }

  return { render };
})();

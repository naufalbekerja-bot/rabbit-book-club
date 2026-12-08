window.RabbitLibrarianView = (() => {
  const {
    escapeHtml,
    initials,
    formatDate,
    renderBookThumb,
    renderSourceBadge,
    renderPeerCommentBox,
    apiFetch,
    showToast,
    openModal,
    renderTopbar,
    bindTopbarEvents,
  } = window.RabbitUI;
  const { t, translateTag, translateDay } = window.RabbitI18n;

  function reactionOptions() {
    return [
      { val: '', label: t('react_none') },
      { val: '👏', label: t('react_great') },
      { val: '⭐', label: t('react_highlight') },
      { val: '💡', label: t('react_insightful') },
      { val: '📖', label: t('react_keep_reading') },
      { val: '🎉', label: t('react_milestone') },
    ];
  }

  function statusLabel(status) {
    if (status === 'finished') return t('status_finished');
    if (status === 'want_to_read') return t('status_want_to_read');
    return t('status_reading');
  }

  function render(root, user, clubInfo, onLogout) {
    let activeTab = sessionStorage.getItem('rabbit_librarian_tab') || 'roster'; // 'roster' | 'feed' | 'settings'
    let overview = null;
    let settings = null;
    let searchQuery = '';
    let classFilter = 'all';
    let activityFilter = 'all';

    async function load() {
      const [ov, st] = await Promise.all([
        apiFetch('/api/librarian/overview'),
        apiFetch('/api/librarian/settings'),
      ]);
      overview = ov;
      settings = st;
      draw();
    }

    function openFeedbackModal(log, onSaved) {
      let chosenReaction = log.librarian_reaction || '';
      openModal({
        title: t('modal_feedback_title', { title: log.book_title }),
        bodyHtml: `
          <form id="feedback-form" class="form-grid">
            <div style="background:var(--surface-muted);padding:12px;border-radius:10px;font-size:0.88rem;">
              <strong>${escapeHtml(t('lbl_student_reflection', { date: formatDate(log.log_date) }))}</strong>
              <p style="margin-top:4px;white-space:pre-wrap;">${escapeHtml(log.reflection || t('no_written_reflection'))}</p>
            </div>
            <div class="field">
              <label>${escapeHtml(t('lbl_reaction_badge'))}</label>
              <div class="reaction-row">
                ${reactionOptions()
                  .map(
                    (r) => `
                  <button type="button" class="reaction-btn ${r.val === chosenReaction ? 'selected' : ''}" data-reaction="${escapeHtml(r.val)}">
                    ${escapeHtml(r.label)}
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>
            <div class="field">
              <label for="fb-note">${escapeHtml(t('lbl_encouragement'))}</label>
              <textarea id="fb-note" class="textarea" maxlength="500" placeholder="${escapeHtml(t('ph_encouragement'))}">${escapeHtml(log.librarian_note || '')}</textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_feedback'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          body.querySelectorAll('[data-reaction]').forEach((btn) => {
            btn.addEventListener('click', () => {
              chosenReaction = btn.dataset.reaction;
              body.querySelectorAll('[data-reaction]').forEach((b) => b.classList.remove('selected'));
              btn.classList.add('selected');
            });
          });

          body.querySelector('#feedback-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              await apiFetch(`/api/librarian/logs/${log.id}/feedback`, {
                method: 'POST',
                body: {
                  reaction: chosenReaction,
                  note: body.querySelector('#fb-note').value,
                },
              });
              showToast(t('toast_feedback_saved'));
              close();
              await onSaved();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        },
      });
    }

    async function openStudentDetail(studentId) {
      try {
        const detail = await apiFetch(`/api/librarian/students/${studentId}`);
        const { student, stats, books, logs } = detail;

        const closeModal = openModal({
          title: t('modal_student_detail', { name: student.full_name, cls: student.grade_class }),
          wide: true,
          bodyHtml: `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:18px;">
              <div class="student-cell">
                <span class="avatar-dot lg" style="background:${escapeHtml(student.avatar_color)}">${escapeHtml(initials(student.full_name))}</span>
                <div>
                  <div style="font-weight:700;font-size:1.05rem;">${escapeHtml(student.full_name)}</div>
                  <div style="font-size:0.84rem;color:var(--text-muted);">
                    @${escapeHtml(student.username)}${student.email ? ` · ${escapeHtml(student.email)}` : ''}
                  </div>
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-reset-student-pw">${escapeHtml(t('btn_reset_pw'))}</button>
                <button type="button" class="btn btn-danger btn-sm" id="btn-delete-student">${escapeHtml(t('btn_remove_student'))}</button>
              </div>
            </div>

            <div class="kpi-grid" style="margin-bottom:18px;">
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_streak_short'))}</div>
                <div class="kpi-value">${stats.streak_days}d</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_this_week_short'))}</div>
                <div class="kpi-value">${stats.pages_this_week} p</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_finished_short'))}</div>
                <div class="kpi-value">${stats.books_finished}</div>
              </div>
              <div class="card kpi-card">
                <div class="kpi-label">${escapeHtml(t('kpi_total_pages_short'))}</div>
                <div class="kpi-value">${stats.total_pages_logged}</div>
              </div>
            </div>

            <div style="margin-bottom:20px;">
              <div class="habit-days">
                ${stats.weekly_activity
                  .map(
                    (d) => `
                  <div class="habit-day">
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

            <h4 style="margin-bottom:10px;">${escapeHtml(t('lbl_bookshelf_count', { count: books.length }))}</h4>
            ${
              books.length === 0
                ? `<p style="color:var(--text-muted);margin-bottom:18px;">${escapeHtml(t('no_books_yet'))}</p>`
                : `
              <div class="book-list" style="margin-bottom:20px;">
                ${books
                  .map((b) => {
                    const pct = Math.min(100, Math.round((b.current_page / b.total_pages) * 100));
                    return `
                      <div class="card" style="padding:12px 14px;">
                        <div class="book-card-row">
                          ${renderBookThumb(b.cover_image, b.title, true)}
                          <div style="flex:1;min-width:0;">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                              <div>
                                <strong>${escapeHtml(b.title)}</strong>
                                <span style="font-size:0.84rem;color:var(--text-muted);">${b.author ? ` · ${escapeHtml(b.author)}` : ''}</span>
                              </div>
                              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                ${renderSourceBadge(b.book_source)}
                                <span class="badge ${b.status === 'finished' ? 'badge-success' : 'badge-orange'}">${escapeHtml(statusLabel(b.status))}</span>
                              </div>
                            </div>
                            <div class="progress-meta" style="margin-top:8px;">
                              <span>${escapeHtml(t('pages_progress', { cur: b.current_page, total: b.total_pages }))}</span>
                              <span>${pct}%</span>
                            </div>
                            <div class="progress-track">
                              <div class="progress-fill ${b.status === 'finished' ? 'finished' : ''}" style="width:${pct}%"></div>
                            </div>
                          </div>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            `
            }

            <h4 style="margin-bottom:10px;">${escapeHtml(t('lbl_entries_count', { count: logs.length }))}</h4>
            ${
              logs.length === 0
                ? `<p style="color:var(--text-muted);">${escapeHtml(t('no_logs_recorded'))}</p>`
                : `
              <div class="journal-list">
                ${logs
                  .map(
                    (l) => `
                  <div class="card journal-card">
                    <div class="journal-head">
                      <div>
                        <div class="journal-book">${escapeHtml(l.book_title)}</div>
                        <div class="journal-meta">
                          <span>${escapeHtml(formatDate(l.log_date))}</span>
                          <span>·</span>
                          <span>${escapeHtml(t('pages_jump', { from: l.page_from, to: l.page_to, read: l.pages_read }))}</span>
                          <span class="badge badge-green">${escapeHtml(translateTag(l.tag))}</span>
                        </div>
                      </div>
                      <button type="button" class="btn btn-secondary btn-sm" data-detail-feedback="${l.id}">
                        ${escapeHtml(l.librarian_note || l.librarian_reaction ? t('btn_edit_note') : t('btn_add_note'))}
                      </button>
                    </div>
                    <p class="journal-reflection">${escapeHtml(l.reflection || t('logged_no_note'))}</p>
                    ${
                      l.librarian_note || l.librarian_reaction
                        ? `
                      <div class="librarian-reply">
                        <div class="librarian-reply-label">${escapeHtml(l.librarian_reaction || '📚')} ${escapeHtml(t('librarian_note_label'))}</div>
                        <div>${escapeHtml(l.librarian_note)}</div>
                      </div>
                    `
                        : ''
                    }
                    ${renderPeerCommentBox(l, user, true)}
                  </div>
                `
                  )
                  .join('')}
              </div>
            `
            }
          `,
          onMount: (body) => {
            body.querySelectorAll('[data-detail-feedback]').forEach((btn) => {
              btn.addEventListener('click', () => {
                const log = logs.find((l) => l.id === Number(btn.dataset.detailFeedback));
                if (log) {
                  openFeedbackModal(log, async () => {
                    await load();
                    await openStudentDetail(studentId);
                  });
                }
              });
            });

            body.querySelectorAll('[data-delete-peer-comment]').forEach((btn) => {
              btn.addEventListener('click', async () => {
                if (!confirm(t('confirm_delete_comment'))) return;
                try {
                  await apiFetch(`/api/club/posts/${btn.dataset.deletePeerComment}/comment`, {
                    method: 'DELETE',
                  });
                  showToast(t('toast_comment_deleted'));
                  await load();
                  await openStudentDetail(studentId);
                } catch (err) {
                  showToast(err.message, true);
                }
              });
            });

            body.querySelector('#btn-reset-student-pw').addEventListener('click', () => {
              openModal({
                title: t('modal_reset_pw', { name: student.full_name }),
                bodyHtml: `
                  <form id="reset-pw-form" class="form-grid">
                    <div class="field">
                      <label for="rst-pw">${escapeHtml(t('lbl_new_pw_for', { username: student.username }))}</label>
                      <input id="rst-pw" class="input" type="text" minlength="6" required placeholder="${escapeHtml(t('ph_temp_pw'))}" />
                      <span class="field-hint">${escapeHtml(t('hint_temp_pw'))}</span>
                    </div>
                    <div style="display:flex;justify-content:flex-end;">
                      <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_update_student_pw'))}</button>
                    </div>
                  </form>
                `,
                onMount: (pwBody, closePw) => {
                  pwBody.querySelector('#reset-pw-form').addEventListener('submit', async (e) => {
                    e.preventDefault();
                    try {
                      await apiFetch(`/api/librarian/students/${studentId}/reset-password`, {
                        method: 'POST',
                        body: { new_password: pwBody.querySelector('#rst-pw').value },
                      });
                      showToast(t('toast_student_pw_reset'));
                      closePw();
                    } catch (err) {
                      showToast(err.message, true);
                    }
                  });
                },
              });
            });

            body.querySelector('#btn-delete-student').addEventListener('click', async () => {
              if (!confirm(t('confirm_remove_student', { name: student.full_name }))) {
                return;
              }
              try {
                await apiFetch(`/api/librarian/students/${studentId}`, { method: 'DELETE' });
                showToast(t('toast_student_removed'));
                closeModal();
                await load();
              } catch (err) {
                showToast(err.message, true);
              }
            });
          },
        });
      } catch (err) {
        showToast(err.message, true);
      }
    }

    function filteredStudents() {
      if (!overview) return [];
      const q = searchQuery.trim().toLowerCase();
      return overview.students.filter((s) => {
        if (
          q &&
          !s.full_name.toLowerCase().includes(q) &&
          !s.username.toLowerCase().includes(q) &&
          !s.grade_class.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (classFilter !== 'all' && s.grade_class !== classFilter) {
          return false;
        }
        if (activityFilter === 'active_week' && s.stats.logs_this_week === 0) {
          return false;
        }
        if (activityFilter === 'needs_checkin' && s.stats.logs_this_week > 0) {
          return false;
        }
        return true;
      });
    }

    function draw() {
      const { summary, classes, recent_logs } = overview;
      const students = filteredStudents();

      root.innerHTML = `
        ${renderTopbar(user, clubInfo)}
        <main class="container">
          <section class="hero-banner">
            <div>
              <h1>${escapeHtml(t('lib_banner_title', { club: settings.club_name }))}</h1>
              <p>
                ${escapeHtml(settings.school_name)} · ${escapeHtml(t('lib_join_code_label'))}
                <strong style="background:rgba(255,255,255,0.16);padding:2px 8px;border-radius:6px;">
                  ${escapeHtml(settings.club_code)}
                </strong>
              </p>
            </div>
            <div class="hero-cta">
              <a class="btn btn-accent" href="/api/librarian/export.xlsx">${escapeHtml(t('btn_export_excel'))}</a>
              <a class="btn btn-secondary" href="/api/librarian/export.csv">${escapeHtml(t('btn_export_csv'))}</a>
            </div>
          </section>

          <section class="kpi-grid">
            <div class="card kpi-card">
              <div class="kpi-label">${escapeHtml(t('kpi_club_members'))}</div>
              <div class="kpi-value">${summary.total_students}</div>
              <div class="kpi-sub">${escapeHtml(t('sub_active_week', { count: summary.active_this_week }))}</div>
            </div>
            <div class="card kpi-card">
              <div class="kpi-label">${escapeHtml(t('kpi_pages_week'))}</div>
              <div class="kpi-value">${summary.pages_this_week}</div>
              <div class="kpi-sub">${escapeHtml(t('sub_reading_logs', { count: summary.logs_this_week }))}</div>
            </div>
            <div class="card kpi-card">
              <div class="kpi-label">${escapeHtml(t('kpi_books_finished'))}</div>
              <div class="kpi-value">${summary.books_finished}</div>
              <div class="kpi-sub">${escapeHtml(t('sub_currently_in_progress', { count: summary.books_reading }))}</div>
            </div>
            <div class="card kpi-card">
              <div class="kpi-label">${escapeHtml(t('kpi_club_total_pages'))}</div>
              <div class="kpi-value">${summary.total_pages_logged}</div>
              <div class="kpi-sub">${escapeHtml(t('sub_all_recorded'))}</div>
            </div>
          </section>

          <nav class="nav-tabs">
            <button type="button" class="nav-tab ${activeTab === 'roster' ? 'active' : ''}" data-tab="roster">
              ${escapeHtml(t('tab_roster', { count: overview.students.length }))}
            </button>
            <button type="button" class="nav-tab ${activeTab === 'feed' ? 'active' : ''}" data-tab="feed">
              ${escapeHtml(t('tab_feed', { count: recent_logs.length }))}
            </button>
            <button type="button" class="nav-tab ${activeTab === 'settings' ? 'active' : ''}" data-tab="settings">
              ${escapeHtml(t('tab_settings'))}
            </button>
          </nav>

          ${
            activeTab === 'roster'
              ? `
            <div class="filter-bar">
              <input id="roster-search" class="input" type="search" placeholder="${escapeHtml(t('ph_search_students'))}" value="${escapeHtml(searchQuery)}" />
              <select id="roster-class" class="select">
                <option value="all">${escapeHtml(t('filter_all_classes'))}</option>
                ${classes
                  .map(
                    (c) => `<option value="${escapeHtml(c)}" ${classFilter === c ? 'selected' : ''}>${escapeHtml(t('filter_class_item', { cls: c }))}</option>`
                  )
                  .join('')}
              </select>
              <select id="roster-activity" class="select">
                <option value="all" ${activityFilter === 'all' ? 'selected' : ''}>${escapeHtml(t('filter_all_activity'))}</option>
                <option value="active_week" ${activityFilter === 'active_week' ? 'selected' : ''}>${escapeHtml(t('filter_active_week'))}</option>
                <option value="needs_checkin" ${activityFilter === 'needs_checkin' ? 'selected' : ''}>${escapeHtml(t('filter_needs_checkin'))}</option>
              </select>
            </div>

            <div class="card table-wrap">
              ${
                students.length === 0
                  ? `<div class="empty-state"><h4>${escapeHtml(t('empty_roster_title'))}</h4><p>${escapeHtml(t('empty_roster_desc'))}</p></div>`
                  : `
                <table class="roster-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('th_student'))}</th>
                      <th>${escapeHtml(t('th_current_book'))}</th>
                      <th>${escapeHtml(t('th_finished'))}</th>
                      <th>${escapeHtml(t('th_pages'))}</th>
                      <th>${escapeHtml(t('th_streak'))}</th>
                      <th>${escapeHtml(t('th_last_log'))}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${students
                      .map((s) => {
                        const b = s.current_book;
                        const pct = b ? Math.min(100, Math.round((b.current_page / b.total_pages) * 100)) : 0;
                        return `
                          <tr>
                            <td>
                              <div class="student-cell">
                                <span class="avatar-dot" style="background:${escapeHtml(s.avatar_color)}">${escapeHtml(initials(s.full_name))}</span>
                                <div>
                                  <div style="font-weight:700;">${escapeHtml(s.full_name)}</div>
                                  <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(t('role_class_prefix', { cls: s.grade_class }))} · @${escapeHtml(s.username)}</div>
                                </div>
                              </div>
                            </td>
                            <td>
                              ${
                                b
                                  ? `
                                <div style="font-weight:600;font-size:0.88rem;">${escapeHtml(b.title)}</div>
                                <div class="mini-progress">
                                  <div class="progress-meta" style="margin:3px 0;">
                                    <span>${b.current_page}/${b.total_pages}</span>
                                    <span>${pct}%</span>
                                  </div>
                                  <div class="progress-track">
                                    <div class="progress-fill ${b.status === 'finished' ? 'finished' : ''}" style="width:${pct}%"></div>
                                  </div>
                                </div>
                              `
                                  : `<span style="color:var(--text-muted);font-size:0.85rem;">${escapeHtml(t('no_books_yet'))}</span>`
                              }
                            </td>
                            <td><strong>${s.stats.books_finished}</strong></td>
                            <td>
                              <strong>${s.stats.pages_this_week}</strong>
                              <span style="color:var(--text-muted);"> / ${s.stats.total_pages_logged}</span>
                            </td>
                            <td>
                              <span class="badge ${s.stats.streak_days > 0 ? 'badge-orange' : 'badge-neutral'}">
                                ${s.stats.streak_days}d
                              </span>
                            </td>
                            <td style="font-size:0.85rem;color:var(--text-muted);">
                              ${s.stats.last_log_date ? escapeHtml(formatDate(s.stats.last_log_date)) : escapeHtml(t('never'))}
                            </td>
                            <td style="text-align:right;">
                              <button type="button" class="btn btn-secondary btn-sm" data-view-student="${s.id}">
                                ${escapeHtml(t('btn_view_journal'))}
                              </button>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              `
              }
            </div>
          `
              : activeTab === 'feed'
                ? `
            <div class="journal-list">
              ${
                recent_logs.length === 0
                  ? `<div class="card empty-state"><h4>${escapeHtml(t('empty_feed_title'))}</h4><p>${escapeHtml(t('empty_feed_desc'))}</p></div>`
                  : recent_logs
                      .map(
                        (l) => `
                  <article class="card journal-card">
                    <div class="book-card-row">
                      ${renderBookThumb(l.book_cover_image, l.book_title, true)}
                      <div style="flex:1;min-width:0;">
                        <div class="journal-head">
                          <div class="student-cell">
                            <span class="avatar-dot" style="background:${escapeHtml(l.student_color)}">${escapeHtml(initials(l.student_name))}</span>
                            <div>
                              <div>
                                <strong>${escapeHtml(l.student_name)}</strong>
                                <span class="badge badge-neutral" style="margin-left:4px;">${escapeHtml(t('role_class_prefix', { cls: l.student_class }))}</span>
                                <span style="color:var(--text-muted);"> · ${escapeHtml(l.book_title)}</span>
                                ${renderSourceBadge(l.book_source)}
                              </div>
                              <div class="journal-meta">
                                <span>${escapeHtml(formatDate(l.log_date))}</span>
                                <span>·</span>
                                <span>${escapeHtml(t('pages_jump', { from: l.page_from, to: l.page_to, read: l.pages_read }))}</span>
                                <span class="badge badge-green">${escapeHtml(translateTag(l.tag))}</span>
                              </div>
                            </div>
                          </div>
                          <button type="button" class="btn btn-secondary btn-sm" data-feed-feedback="${l.id}">
                            ${escapeHtml(l.librarian_note || l.librarian_reaction ? t('btn_edit_note') : t('btn_encourage'))}
                          </button>
                        </div>
                        <p class="journal-reflection">${escapeHtml(l.reflection || t('logged_no_note'))}</p>
                        ${
                          l.librarian_note || l.librarian_reaction
                            ? `
                          <div class="librarian-reply">
                            <div class="librarian-reply-label">${escapeHtml(l.librarian_reaction || '📚')} ${escapeHtml(t('librarian_note_label'))}</div>
                            <div>${escapeHtml(l.librarian_note)}</div>
                          </div>
                        `
                            : ''
                        }
                        ${renderPeerCommentBox(l, user, true)}
                      </div>
                    </div>
                  </article>
                `
                      )
                      .join('')
              }
            </div>
          `
                : `
            <div class="student-layout">
              <section style="display:grid;gap:20px;">
                <div class="card card-pad">
                  <h2 class="section-title" style="margin-bottom:14px;">${escapeHtml(t('settings_profile_title'))}</h2>
                  <form id="profile-name-form" class="form-grid">
                    <div class="field">
                      <label for="my-full-name">${escapeHtml(t('lbl_display_name'))}</label>
                      <input id="my-full-name" class="input" type="text" required maxlength="80" value="${escapeHtml(user.full_name)}" />
                    </div>
                    <div>
                      <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_name'))}</button>
                    </div>
                  </form>
                </div>

                <div class="card card-pad">
                  <h2 class="section-title" style="margin-bottom:14px;">${escapeHtml(t('settings_club_title'))}</h2>
                  <form id="club-settings-form" class="form-grid">
                    <div class="field">
                      <label for="set-school">${escapeHtml(t('lbl_school_name'))}</label>
                      <input id="set-school" class="input" type="text" required value="${escapeHtml(settings.school_name)}" />
                    </div>
                    <div class="field">
                      <label for="set-club">${escapeHtml(t('lbl_club_name'))}</label>
                      <input id="set-club" class="input" type="text" required value="${escapeHtml(settings.club_name)}" />
                    </div>
                    <div class="field">
                      <label for="set-code">${escapeHtml(t('lbl_student_join_code'))}</label>
                      <input id="set-code" class="input" type="text" required value="${escapeHtml(settings.club_code)}" />
                      <span class="field-hint">${escapeHtml(t('hint_join_code'))}</span>
                    </div>
                    <div>
                      <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_club_settings'))}</button>
                    </div>
                  </form>
                </div>

                <div class="card card-pad">
                  <h2 class="section-title" style="margin-bottom:8px;">${escapeHtml(t('settings_demo_title'))}</h2>
                  <p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:14px;">${escapeHtml(t('settings_demo_desc'))}</p>
                  <button type="button" class="btn btn-accent" id="btn-load-demo-nov">${escapeHtml(t('btn_load_demo'))}</button>
                </div>
              </section>

              <section class="card card-pad">
                <h2 class="section-title" style="margin-bottom:14px;">${escapeHtml(t('settings_librarians_title'))}</h2>
                <div style="display:grid;gap:8px;margin-bottom:18px;">
                  ${settings.librarians
                    .map(
                      (lib) => `
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:10px;">
                      <div>
                        <strong>${escapeHtml(lib.full_name)}</strong>
                        <div style="font-size:0.8rem;color:var(--text-muted);">@${escapeHtml(lib.username)}</div>
                      </div>
                      <span class="badge badge-green">${escapeHtml(t('role_librarian'))}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>

                <h3 style="font-size:1.05rem;margin-bottom:10px;">${escapeHtml(t('settings_add_lib_title'))}</h3>
                <form id="add-librarian-form" class="form-grid">
                  <div id="add-lib-err" class="form-error" style="display:none"></div>
                  <div class="field">
                    <label for="lib-name">${escapeHtml(t('lbl_full_name'))}</label>
                    <input id="lib-name" class="input" type="text" required placeholder="${escapeHtml(t('ph_lib_name'))}" />
                  </div>
                  <div class="form-row-2">
                    <div class="field">
                      <label for="lib-user">${escapeHtml(t('lbl_username'))}</label>
                      <input id="lib-user" class="input" type="text" required placeholder="${escapeHtml(t('ph_lib_user'))}" />
                    </div>
                    <div class="field">
                      <label for="lib-pw">${escapeHtml(t('lbl_password'))}</label>
                      <input id="lib-pw" class="input" type="password" minlength="6" required placeholder="${escapeHtml(t('ph_min6_short'))}" />
                    </div>
                  </div>
                  <div>
                    <button type="submit" class="btn btn-secondary">${escapeHtml(t('btn_create_librarian'))}</button>
                  </div>
                </form>
              </section>
            </div>
          `
          }
        </main>
      `;

      bindTopbarEvents(root, onLogout);

      root.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeTab = btn.dataset.tab;
          sessionStorage.setItem('rabbit_librarian_tab', activeTab);
          draw();
        });
      });

      if (activeTab === 'roster') {
        const searchEl = root.querySelector('#roster-search');
        searchEl.addEventListener('input', (e) => {
          searchQuery = e.target.value;
          const cursorPos = e.target.selectionStart;
          draw();
          const nextSearch = root.querySelector('#roster-search');
          nextSearch.focus();
          nextSearch.setSelectionRange(cursorPos, cursorPos);
        });

        root.querySelector('#roster-class').addEventListener('change', (e) => {
          classFilter = e.target.value;
          draw();
        });

        root.querySelector('#roster-activity').addEventListener('change', (e) => {
          activityFilter = e.target.value;
          draw();
        });

        root.querySelectorAll('[data-view-student]').forEach((btn) => {
          btn.addEventListener('click', () => openStudentDetail(Number(btn.dataset.viewStudent)));
        });
      }

      if (activeTab === 'feed') {
        root.querySelectorAll('[data-feed-feedback]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const log = recent_logs.find((l) => l.id === Number(btn.dataset.feedFeedback));
            if (log) openFeedbackModal(log, load);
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
      }

      if (activeTab === 'settings') {
        root.querySelector('#profile-name-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const res = await apiFetch('/api/auth/profile', {
              method: 'PATCH',
              body: { full_name: root.querySelector('#my-full-name').value },
            });
            user.full_name = res.user.full_name;
            showToast(t('toast_name_saved'));
            await load();
          } catch (err) {
            showToast(err.message, true);
          }
        });

        root.querySelector('#btn-load-demo-nov').addEventListener('click', async () => {
          try {
            const res = await apiFetch('/api/librarian/load-demo-november', { method: 'POST' });
            showToast(t('toast_demo_loaded', { count: res.students_restored || 0 }));
            await load();
          } catch (err) {
            showToast(err.message, true);
          }
        });

        root.querySelector('#club-settings-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const updated = await apiFetch('/api/librarian/settings', {
              method: 'PUT',
              body: {
                school_name: root.querySelector('#set-school').value,
                club_name: root.querySelector('#set-club').value,
                club_code: root.querySelector('#set-code').value,
              },
            });
            clubInfo.school_name = updated.school_name;
            clubInfo.club_name = updated.club_name;
            showToast(t('toast_club_saved'));
            await load();
          } catch (err) {
            showToast(err.message, true);
          }
        });

        root.querySelector('#add-librarian-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const errBox = root.querySelector('#add-lib-err');
          errBox.style.display = 'none';
          try {
            await apiFetch('/api/librarian/librarians', {
              method: 'POST',
              body: {
                full_name: root.querySelector('#lib-name').value,
                username: root.querySelector('#lib-user').value,
                password: root.querySelector('#lib-pw').value,
              },
            });
            showToast(t('toast_lib_created'));
            await load();
          } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        });
      }
    }

    load().catch((err) => showToast(err.message, true));
  }

  return { render };
})();

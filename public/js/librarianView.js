window.RabbitLibrarianView = (() => {
  const {
    escapeHtml,
    initials,
    formatDate,
    compressImageFile,
    renderBookThumb,
    renderSourceBadge,
    renderPeerCommentBox,
    apiFetch,
    flashLoader,
    initLazyReflections,
    renderPeriodFilterPills,
    renderDualStudentLeaderboards,
    renderElementaryLeaderboardList,
    showToast,
    openModal,
    renderTopbar,
    bindTopbarEvents,
  } = window.RabbitUI;
  const { t, translateTag, translateDay } = window.RabbitI18n;

  const MOODS = [
    { val: '🤩', key: 'mood_wow' },
    { val: '😊', key: 'mood_happy' },
    { val: '🤔', key: 'mood_curious' },
    { val: '👍', key: 'mood_done' },
  ];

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
    let activeTab = sessionStorage.getItem('rabbit_librarian_tab') || 'roster'; // 'roster' | 'feed' | 'rankings' | 'settings'
    let overview = null;
    let settings = null;
    let searchQuery = '';
    let classFilter = 'all';
    let activityFilter = 'all';
    let rankPeriod = 'month';
    let selectedRankClass = '';

    async function load() {
      const [ov, st] = await Promise.all([
        apiFetch(`/api/librarian/overview?period=${encodeURIComponent(rankPeriod)}`),
        apiFetch('/api/librarian/settings'),
      ]);
      overview = ov;
      settings = st;
      draw();
    }

    function openRenameClanModal(clan) {
      openModal({
        title: t('lib_modal_rename_clan', { name: clan.name }),
        bodyHtml: `
          <form id="rename-clan-form" class="form-grid">
            <div id="rc-err" class="form-error" style="display:none"></div>
            <div class="field">
              <label for="rc-name">${escapeHtml(t('clan_lbl_name'))}</label>
              <input id="rc-name" class="input" type="text" required minlength="3" maxlength="40" value="${escapeHtml(clan.name)}" />
            </div>
            <div class="field">
              <label for="rc-desc">${escapeHtml(t('clan_lbl_desc'))}</label>
              <textarea id="rc-desc" class="textarea" maxlength="200">${escapeHtml(clan.description || '')}</textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_changes'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const errBox = body.querySelector('#rc-err');
          body.querySelector('#rename-clan-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            try {
              await apiFetch(`/api/librarian/clans/${clan.id}`, {
                method: 'PATCH',
                body: {
                  name: body.querySelector('#rc-name').value,
                  description: body.querySelector('#rc-desc').value,
                },
              });
              showToast(t('lib_toast_clan_renamed'));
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

    function openLibraryReadingModal(preselectedStudentId = null, onDoneRefresh = null) {
      const students = overview?.students || [];
      if (!students.length) {
        showToast(t('empty_roster_title'), true);
        return;
      }

      const defaultStudent =
        students.find((s) => s.id === preselectedStudentId) || students[0];
      let selectedMood = '🤩';
      let coverImage = '';
      let isFinished = false;
      let keepOpenAfterSave = false;

      openModal({
        title: t('modal_lib_reading_title'),
        wide: true,
        bodyHtml: `
          <form id="lib-reading-form" class="form-grid">
            <div id="lr-err" class="form-error" style="display:none"></div>
            <p class="field-hint" style="margin:0;">${escapeHtml(t('hint_lib_reading'))}</p>

            <div class="form-row-2">
              <div class="field">
                <label for="lr-student">${escapeHtml(t('lbl_select_student'))}</label>
                <select id="lr-student" class="select" required>
                  ${students
                    .map(
                      (s) => `
                    <option value="${s.id}" ${s.id === defaultStudent.id ? 'selected' : ''}>
                      ${escapeHtml(s.full_name)} (${escapeHtml(s.grade_class)})
                    </option>
                  `
                    )
                    .join('')}
                </select>
              </div>
              <div class="field">
                <label for="lr-date">${escapeHtml(t('lbl_date'))}</label>
                <input id="lr-date" class="input" type="date" required value="${new Date().toISOString().slice(0, 10)}" />
              </div>
            </div>

            <div id="lr-resume-wrap" style="display:none;"></div>

            <div class="form-row-2">
              <div class="field">
                <label for="lr-title">${escapeHtml(t('lbl_book_title'))}</label>
                <input id="lr-title" class="input" type="text" required placeholder="${escapeHtml(t('ph_book_title'))}" />
              </div>
              <div class="field">
                <label for="lr-author">${escapeHtml(t('lbl_author'))}</label>
                <input id="lr-author" class="input" type="text" placeholder="${escapeHtml(t('ph_author'))}" />
              </div>
            </div>

            <div class="form-row-2">
              <div class="field">
                <label for="lr-pages-read">${escapeHtml(t('t_lbl_pages_read_count'))}</label>
                <div style="display:flex;gap:6px;align-items:center;">
                  <input id="lr-pages-read" class="input" type="number" min="1" max="1000" value="10" required />
                  <button type="button" class="btn btn-secondary btn-sm" data-lr-quick="10">+10</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-lr-quick="20">+20</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="lr-btn-finish">${escapeHtml(t('t_btn_quick_finished'))}</button>
                </div>
              </div>
              <div class="field">
                <label>${escapeHtml(t('lbl_cover_photo'))}</label>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                  <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                    ${escapeHtml(t('btn_take_photo'))}
                    <input id="lr-cam" type="file" accept="image/*" capture="environment" hidden />
                  </label>
                  <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                    ${escapeHtml(t('btn_upload_photo'))}
                    <input id="lr-file" type="file" accept="image/*" hidden />
                  </label>
                </div>
              </div>
            </div>

            <div id="lr-preview" class="cover-preview-wrap" style="display:none;">
              <img id="lr-img" class="cover-preview-img" alt="Cover preview" />
              <button type="button" class="btn btn-danger btn-sm" id="lr-remove-cover">${escapeHtml(t('btn_remove_photo'))}</button>
            </div>

            <div class="field">
              <label>${escapeHtml(t('lbl_child_reaction'))}</label>
              <div class="reaction-row">
                ${MOODS.map(
                  (m) => `
                  <button type="button" class="reaction-btn ${m.val === selectedMood ? 'selected' : ''}" data-lr-mood="${m.val}" style="padding:7px 13px;font-size:0.96rem;">
                    ${m.val} ${escapeHtml(t(m.key))}
                  </button>
                `
                ).join('')}
              </div>
            </div>

            <div class="field">
              <label for="lr-note">${escapeHtml(t('t_lbl_optional_note'))}</label>
              <input id="lr-note" class="input" type="text" placeholder="${escapeHtml(t('t_ph_optional_note'))}" />
            </div>

            <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
              <button type="submit" class="btn btn-secondary" id="lr-save-another">${escapeHtml(t('btn_save_another_student'))}</button>
              <button type="submit" class="btn btn-accent" id="lr-save-close">${escapeHtml(t('t_btn_save_checkin'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const errBox = body.querySelector('#lr-err');
          const studentSelect = body.querySelector('#lr-student');
          const resumeWrap = body.querySelector('#lr-resume-wrap');
          const titleInput = body.querySelector('#lr-title');
          const authorInput = body.querySelector('#lr-author');
          const pagesInput = body.querySelector('#lr-pages-read');
          const previewWrap = body.querySelector('#lr-preview');
          const previewImg = body.querySelector('#lr-img');

          const setPreview = (url) => {
            coverImage = url || '';
            if (coverImage) {
              previewImg.src = coverImage;
              previewWrap.style.display = 'flex';
            } else {
              previewImg.removeAttribute('src');
              previewWrap.style.display = 'none';
            }
          };

          const updateResumeChip = () => {
            const st = students.find((s) => s.id === Number(studentSelect.value));
            if (st && st.current_book && st.current_book.status !== 'finished') {
              const b = st.current_book;
              resumeWrap.style.display = 'block';
              resumeWrap.innerHTML = `
                <button type="button" class="btn btn-secondary btn-sm" id="lr-btn-resume">
                  📖 ${escapeHtml(t('btn_resume_book', { title: b.title, cur: b.current_page, total: b.total_pages }))}
                </button>
              `;
              resumeWrap.querySelector('#lr-btn-resume').addEventListener('click', () => {
                titleInput.value = b.title;
                authorInput.value = b.author || '';
                if (b.cover_image && !coverImage) setPreview(b.cover_image);
              });
            } else {
              resumeWrap.style.display = 'none';
              resumeWrap.innerHTML = '';
            }
          };

          updateResumeChip();
          studentSelect.addEventListener('change', updateResumeChip);

          const handleFile = async (el) => {
            const f = el.files && el.files[0];
            if (!f) return;
            try {
              setPreview(await compressImageFile(f));
            } catch (err) {
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          };
          body.querySelector('#lr-cam').addEventListener('change', (e) => handleFile(e.target));
          body.querySelector('#lr-file').addEventListener('change', (e) => handleFile(e.target));
          body.querySelector('#lr-remove-cover').addEventListener('click', () => setPreview(''));

          body.querySelectorAll('[data-lr-quick]').forEach((btn) => {
            btn.addEventListener('click', () => {
              pagesInput.value = btn.dataset.lrQuick;
              isFinished = false;
            });
          });
          body.querySelector('#lr-btn-finish').addEventListener('click', () => {
            isFinished = true;
            showToast('✓ ' + t('t_btn_quick_finished'));
          });

          body.querySelectorAll('[data-lr-mood]').forEach((btn) => {
            btn.addEventListener('click', () => {
              selectedMood = btn.dataset.lrMood;
              body.querySelectorAll('[data-lr-mood]').forEach((b) => b.classList.remove('selected'));
              btn.classList.add('selected');
            });
          });

          body.querySelector('#lr-save-another').addEventListener('click', () => {
            keepOpenAfterSave = true;
          });
          body.querySelector('#lr-save-close').addEventListener('click', () => {
            keepOpenAfterSave = false;
          });

          body.querySelector('#lib-reading-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            try {
              await apiFetch('/api/librarian/library-reading', {
                method: 'POST',
                body: {
                  student_id: Number(studentSelect.value),
                  book_title: titleInput.value,
                  book_author: authorInput.value,
                  pages_read: Number.parseInt(pagesInput.value, 10) || 10,
                  finished: isFinished,
                  mood_reaction: selectedMood,
                  note: body.querySelector('#lr-note').value,
                  log_date: body.querySelector('#lr-date').value,
                  cover_image: coverImage,
                },
              });
              showToast(t('toast_lib_reading_saved'));
              close();
              await load();
              if (onDoneRefresh) {
                await onDoneRefresh();
              } else if (keepOpenAfterSave) {
                openLibraryReadingModal();
              }
            } catch (err) {
              errBox.textContent = err.message;
              errBox.style.display = 'block';
            }
          });
        },
      });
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
              const endpoint =
                log.feed_type === 'teacher_session'
                  ? `/api/librarian/sessions/${log.id}/feedback`
                  : `/api/librarian/logs/${log.id}/feedback`;
              await apiFetch(endpoint, {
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
                <button type="button" class="btn btn-accent btn-sm" id="btn-detail-lib-reading">${escapeHtml(t('btn_log_library_reading'))}</button>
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
                        <div class="journal-book">${escapeHtml(l.book_title)} ${escapeHtml(l.mood_reaction || '')}</div>
                        <div class="journal-meta">
                          <span>${escapeHtml(formatDate(l.log_date))}</span>
                          <span>·</span>
                          <span>${escapeHtml(t('pages_jump', { from: l.page_from, to: l.page_to, read: l.pages_read }))}</span>
                          <span class="badge badge-green">${escapeHtml(translateTag(l.tag))}</span>
                          ${l.activity_mode === 'library_visit' ? `<span class="badge badge-library">${escapeHtml(t('badge_library_visit'))}</span>` : ''}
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
            body.querySelector('#btn-detail-lib-reading').addEventListener('click', () => {
              closeModal();
              openLibraryReadingModal(studentId, () => openStudentDetail(studentId));
            });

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

    async function openManageCartModal(cartId) {
      try {
        const res = await apiFetch(`/api/librarian/carts/${cartId}/books`);
        const { cart, books } = res;
        let coverImage = '';

        openModal({
          title: t('t_modal_manage_cart', { name: cart.name }),
          wide: true,
          bodyHtml: `
            <div style="display:grid;gap:20px;">
              <form id="lib-add-cart-book" class="form-grid" style="background:var(--bg);padding:14px;border-radius:12px;border:1px solid var(--border);">
                <div id="lcb-err" class="form-error" style="display:none"></div>
                <strong style="font-size:0.95rem;">${escapeHtml(t('t_btn_add_cart_book'))}</strong>
                <div class="isbn-row">
                  <input id="lcb-isbn" class="input" type="text" placeholder="${escapeHtml(t('ph_isbn'))}" />
                  <button type="button" class="btn btn-primary btn-sm" id="lcb-isbn-find">${escapeHtml(t('btn_find_isbn'))}</button>
                </div>
                <div class="form-row-2">
                  <div class="field">
                    <label for="lcb-title">${escapeHtml(t('lbl_book_title'))}</label>
                    <input id="lcb-title" class="input" type="text" required placeholder="${escapeHtml(t('t_ph_story_book'))}" />
                  </div>
                  <div class="field">
                    <label for="lcb-author">${escapeHtml(t('lbl_author'))}</label>
                    <input id="lcb-author" class="input" type="text" placeholder="${escapeHtml(t('t_ph_story_author'))}" />
                  </div>
                </div>
                <div class="form-row-2">
                  <div class="field">
                    <label for="lcb-pages">${escapeHtml(t('lbl_total_pages'))}</label>
                    <input id="lcb-pages" class="input" type="number" min="1" max="2000" value="32" required />
                  </div>
                  <div class="field">
                    <label>${escapeHtml(t('lbl_cover_photo'))}</label>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                      <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                        ${escapeHtml(t('btn_take_photo'))}
                        <input id="lcb-cam" type="file" accept="image/*" capture="environment" hidden />
                      </label>
                      <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                        ${escapeHtml(t('btn_upload_photo'))}
                        <input id="lcb-file" type="file" accept="image/*" hidden />
                      </label>
                    </div>
                  </div>
                </div>
                <div id="lcb-preview" class="cover-preview-wrap" style="display:none;">
                  <img id="lcb-img" class="cover-preview-img" alt="Cover preview" />
                  <button type="button" class="btn btn-danger btn-sm" id="lcb-remove">${escapeHtml(t('btn_remove_photo'))}</button>
                </div>
                <div style="display:flex;justify-content:flex-end;">
                  <button type="submit" class="btn btn-accent btn-sm">${escapeHtml(t('t_btn_add_to_cart'))}</button>
                </div>
              </form>

              <div>
                <h4 style="margin-bottom:10px;">${escapeHtml(t('t_tab_cart', { count: books.length }))}</h4>
                <div class="cart-grid">
                  ${books
                    .map(
                      (b) => `
                    <article class="card book-card">
                      <div class="book-spine" style="background:${escapeHtml(b.cover_color)}"></div>
                      <div class="book-body">
                        <div class="book-card-row">
                          ${renderBookThumb(b.cover_image, b.title, true)}
                          <div style="flex:1;min-width:0;">
                            <div style="font-weight:700;">${escapeHtml(b.title)}</div>
                            <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(b.author || '-')} · ${b.total_pages}p</div>
                          </div>
                        </div>
                        <div style="display:flex;justify-content:flex-end;margin-top:8px;">
                          <button type="button" class="btn btn-ghost btn-sm" data-lib-del-cb="${b.id}" style="color:var(--danger);">${escapeHtml(t('btn_delete'))}</button>
                        </div>
                      </div>
                    </article>
                  `
                    )
                    .join('')}
                </div>
              </div>
            </div>
          `,
          onMount: (body, close) => {
            const errBox = body.querySelector('#lcb-err');
            const preview = body.querySelector('#lcb-preview');
            const imgEl = body.querySelector('#lcb-img');

            const setPreview = (url) => {
              coverImage = url || '';
              if (coverImage) {
                imgEl.src = coverImage;
                preview.style.display = 'flex';
              } else {
                imgEl.removeAttribute('src');
                preview.style.display = 'none';
              }
            };

            const handleFile = async (el) => {
              const f = el.files && el.files[0];
              if (!f) return;
              try {
                setPreview(await compressImageFile(f));
              } catch (err) {
                errBox.textContent = err.message;
                errBox.style.display = 'block';
              }
            };

            body.querySelector('#lcb-cam').addEventListener('change', (e) => handleFile(e.target));
            body.querySelector('#lcb-file').addEventListener('change', (e) => handleFile(e.target));
            body.querySelector('#lcb-remove').addEventListener('click', () => setPreview(''));

            const findBtn = body.querySelector('#lcb-isbn-find');
            findBtn.addEventListener('click', async () => {
              const code = body.querySelector('#lcb-isbn').value.trim();
              if (!code) return;
              errBox.style.display = 'none';
              findBtn.disabled = true;
              try {
                const r = await apiFetch(`/api/books/isbn/${encodeURIComponent(code)}`);
                if (r.book) {
                  if (r.book.title) body.querySelector('#lcb-title').value = r.book.title;
                  if (r.book.author) body.querySelector('#lcb-author').value = r.book.author;
                  if (r.book.total_pages) body.querySelector('#lcb-pages').value = r.book.total_pages;
                  if (r.book.cover_image && !coverImage) setPreview(r.book.cover_image);
                  showToast(t('toast_isbn_found'));
                }
              } catch (err) {
                errBox.textContent = err.message;
                errBox.style.display = 'block';
              } finally {
                findBtn.disabled = false;
              }
            });

            body.querySelector('#lib-add-cart-book').addEventListener('submit', async (e) => {
              e.preventDefault();
              errBox.style.display = 'none';
              try {
                await apiFetch(`/api/librarian/carts/${cartId}/books`, {
                  method: 'POST',
                  body: {
                    isbn: body.querySelector('#lcb-isbn').value,
                    title: body.querySelector('#lcb-title').value,
                    author: body.querySelector('#lcb-author').value,
                    total_pages: Number.parseInt(body.querySelector('#lcb-pages').value, 10) || 32,
                    cover_image: coverImage,
                  },
                });
                showToast(t('t_toast_cart_book_added'));
                close();
                await load();
                await openManageCartModal(cartId);
              } catch (err) {
                errBox.textContent = err.message;
                errBox.style.display = 'block';
              }
            });

            body.querySelectorAll('[data-lib-del-cb]').forEach((btn) => {
              btn.addEventListener('click', async () => {
                if (!confirm(t('t_confirm_del_cart_book'))) return;
                try {
                  await apiFetch(`/api/librarian/carts/${cartId}/books/${btn.dataset.libDelCb}`, {
                    method: 'DELETE',
                  });
                  showToast(t('toast_book_removed'));
                  close();
                  await load();
                  await openManageCartModal(cartId);
                } catch (err) {
                  showToast(err.message, true);
                }
              });
            });

            initLazyReflections(body, {
              listSelector: '.journal-list',
              itemSelector: '.journal-card',
              scrollRoot: body.closest('.modal-panel'),
              stateKey: `lib_student_${studentId}`,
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
              <button type="button" class="btn btn-accent" id="btn-log-library-reading">${escapeHtml(t('btn_log_library_reading'))}</button>
              <a class="btn btn-secondary" href="/api/librarian/export.xlsx">${escapeHtml(t('btn_export_excel'))}</a>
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
            <button type="button" class="nav-tab ${activeTab === 'rankings' ? 'active' : ''}" data-tab="rankings">
              🏆 ${escapeHtml(t('lib_tab_rankings'))}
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
                                ${
                                  l.feed_type === 'teacher_session'
                                    ? `<span class="badge badge-orange">${escapeHtml(t('t_badge_teacher_readaloud', { count: l.present_count || 0 }))}</span>`
                                    : `<span>${escapeHtml(t('pages_jump', { from: l.page_from, to: l.page_to, read: l.pages_read }))}</span>
                                       ${l.mood_reaction ? `<span>${escapeHtml(l.mood_reaction)}</span>` : ''}
                                       ${l.activity_mode === 'library_visit' ? `<span class="badge badge-library">${escapeHtml(t('badge_library_visit'))}</span>` : ''}
                                       <span class="badge badge-green">${escapeHtml(translateTag(l.tag))}</span>`
                                }
                              </div>
                            </div>
                          </div>
                          <button type="button" class="btn btn-secondary btn-sm" data-feed-feedback="${escapeHtml(l.feed_type || 'student_log')}:${l.id}">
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
                : activeTab === 'rankings'
                  ? (() => {
                      const rk = overview.rankings || {};
                      const clans = overview.clans || [];
                      return `
                        <section style="display:grid;gap:24px;">
                          <div class="section-header" style="margin-bottom:0;">
                            <div>
                              <h2 class="section-title">🏫 ${escapeHtml(t('rank_sd_title'))}</h2>
                              <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('rank_sd_sub'))}</p>
                            </div>
                            ${renderPeriodFilterPills(rankPeriod, 'data-rank-period')}
                          </div>

                          <div class="card card-pad">
                            ${renderElementaryLeaderboardList({
                              classes: rk.elementary_classes || [],
                            })}
                          </div>

                          <div class="card card-pad">
                            ${(() => {
                              const classList = rk.class_rankings || [];
                              if (classList.length === 0) {
                                return `<p style="color:var(--text-muted);">${escapeHtml(t('lib_class_no_students'))}</p>`;
                              }
                              const activeClsObj =
                                classList.find((c) => c.grade_class === selectedRankClass) || classList[0];
                              selectedRankClass = activeClsObj.grade_class;
                              const studentLookup = new Map(
                                (overview.students || []).map((st) => [Number(st.id), st])
                              );

                              return `
                                <div class="section-header" style="margin-bottom:14px;">
                                  <div>
                                    <h2 class="section-title">🎓 ${escapeHtml(t('lib_inclass_title'))}</h2>
                                    <p style="font-size:0.86rem;color:var(--text-muted);">${escapeHtml(t('lib_inclass_sub'))}</p>
                                  </div>
                                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                    <label for="lib-class-rank-select" style="font-size:0.84rem;font-weight:700;color:var(--text-muted);">${escapeHtml(t('lib_select_class'))}:</label>
                                    <select id="lib-class-rank-select" class="select" style="width:auto;min-width:210px;">
                                      ${classList
                                        .map(
                                          (c) => `
                                        <option value="${escapeHtml(c.grade_class)}" ${c.grade_class === activeClsObj.grade_class ? 'selected' : ''}>
                                          ${escapeHtml(t('role_class_prefix', { cls: c.grade_class }))} (${escapeHtml(c.is_elementary ? t('lib_class_sd_tag') : t('lib_class_sec_tag'))} · ${c.total_students})
                                        </option>
                                      `
                                        )
                                        .join('')}
                                    </select>
                                  </div>
                                </div>

                                <div class="clan-metrics-row" style="margin-bottom:14px;">
                                  <span class="badge badge-neutral">${escapeHtml(t('rank_sd_active_unit', { active: activeClsObj.active_students, total: activeClsObj.total_students }))}</span>
                                  <span class="badge badge-orange">📖 ${escapeHtml(t('rank_unit_pages', { count: activeClsObj.total_pages }))}</span>
                                  <span class="badge badge-green">📚 ${escapeHtml(t('rank_unit_books', { count: activeClsObj.books_finished }))}</span>
                                  <span class="badge badge-neutral">${escapeHtml(t('rank_sd_avg_unit', { avg: activeClsObj.avg_pages_per_student }))}</span>
                                  ${activeClsObj.teacher_names ? `<span class="badge badge-green">${escapeHtml(activeClsObj.teacher_names)}</span>` : ''}
                                </div>

                                <div class="rank-list">
                                  ${activeClsObj.students
                                    .map((st) => {
                                      const fullSt = studentLookup.get(Number(st.id));
                                      const curBook = fullSt && fullSt.current_book ? fullSt.current_book : null;
                                      const streak = fullSt ? fullSt.stats.streak_days : 0;
                                      const allTimePages = fullSt ? fullSt.stats.total_pages_logged : st.pages_read;
                                      const medal =
                                        st.rank === 1
                                          ? '🏆'
                                          : st.rank === 2
                                            ? '🥈'
                                            : st.rank === 3
                                              ? '🥉'
                                              : `#${st.rank}`;

                                      return `
                                        <div class="rank-row">
                                          <span class="wall-rank">${medal}</span>
                                          <span class="avatar-dot" style="background:${escapeHtml(st.avatar_color || '#1F4D3A')}">
                                            ${escapeHtml(initials(st.full_name))}
                                          </span>
                                          <div style="flex:1;min-width:0;">
                                            <div class="rank-name-row">
                                              <strong>${escapeHtml(st.full_name)}</strong>
                                              ${
                                                st.clan_name
                                                  ? `<span class="badge" style="background:${escapeHtml(st.clan_badge_color || '#1F4D3A')}18;color:${escapeHtml(st.clan_badge_color || '#1F4D3A')};">${escapeHtml(st.clan_name)}</span>`
                                                  : ''
                                              }
                                              ${
                                                curBook
                                                  ? `<span style="font-size:0.8rem;color:var(--text-muted);">📖 ${escapeHtml(curBook.title)} (${curBook.current_page}/${curBook.total_pages})</span>`
                                                  : `<span style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(t('no_books_yet'))}</span>`
                                              }
                                            </div>
                                            <div class="clan-sub-line">
                                              <span>${escapeHtml(t('lib_student_perf_logs', { count: st.logs_count }))}</span>
                                              <span>·</span>
                                              <span>${escapeHtml(t('lib_student_total_all', { pages: allTimePages, streak }))}</span>
                                            </div>
                                          </div>
                                          <div class="sd-rank-badges">
                                            <span class="badge badge-orange">📖 ${escapeHtml(t('rank_unit_pages', { count: st.pages_read }))}</span>
                                            <span class="badge badge-green">📚 ${escapeHtml(t('rank_unit_books', { count: st.books_finished }))}</span>
                                            <button type="button" class="btn btn-secondary btn-sm" data-rank-view-student="${st.id}">${escapeHtml(t('btn_view_journal'))}</button>
                                          </div>
                                        </div>
                                      `;
                                    })
                                    .join('')}
                                </div>
                              `;
                            })()}
                          </div>

                          <div>
                            <div class="section-header">
                              <div>
                                <h2 class="section-title">🏆 ${escapeHtml(t('rank_title_school'))}</h2>
                                <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('rank_sub_school'))}</p>
                              </div>
                            </div>
                            ${renderDualStudentLeaderboards({
                              topByBooks: rk.school_top_books || [],
                              topByPages: rk.school_top_pages || [],
                            })}
                          </div>

                          <div>
                            <div class="section-header">
                              <div>
                                <h2 class="section-title">🛡️ ${escapeHtml(t('lib_clan_mod_title', { count: clans.length }))}</h2>
                                <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('lib_clan_mod_sub'))}</p>
                              </div>
                            </div>

                            ${
                              clans.length === 0
                                ? `<div class="card empty-state"><p>${escapeHtml(t('clan_empty_directory'))}</p></div>`
                                : `
                              <div class="clan-list">
                                ${clans
                                  .map(
                                    (c) => `
                                  <article class="card clan-card">
                                    <div class="clan-emblem" style="background:${escapeHtml(c.badge_color || '#1F4D3A')}">
                                      <span>${escapeHtml(initials(c.name))}</span>
                                    </div>
                                    <div style="flex:1;min-width:0;">
                                      <div class="clan-card-head">
                                        <div>
                                          <div class="clan-name-line">
                                            <span class="clan-rank-tag">#${c.rank}</span>
                                            <strong>${escapeHtml(c.name)}</strong>
                                            <span class="badge badge-neutral">${escapeHtml(c.invite_code)}</span>
                                          </div>
                                          <div class="clan-sub-line">
                                            <span>${escapeHtml(t('clan_leader_label', { name: c.leader_name }))}</span>
                                            <span>·</span>
                                            <span>${escapeHtml(t('clan_members_stat', { count: c.member_count, active: c.active_members }))}</span>
                                          </div>
                                        </div>
                                        <div class="clan-card-actions">
                                          <button type="button" class="btn btn-secondary btn-sm" data-rename-clan="${c.id}">${escapeHtml(t('lib_btn_rename_clan'))}</button>
                                          <button type="button" class="btn btn-danger btn-sm" data-delete-clan="${c.id}" data-clan-name="${escapeHtml(c.name)}">${escapeHtml(t('lib_btn_delete_clan'))}</button>
                                        </div>
                                      </div>
                                      ${c.description ? `<p class="clan-desc">${escapeHtml(c.description)}</p>` : ''}
                                      <div class="clan-metrics-row" style="margin-bottom:10px;">
                                        <span class="badge badge-orange">📖 ${escapeHtml(t('rank_unit_pages', { count: c.total_pages }))}</span>
                                        <span class="badge badge-green">📚 ${escapeHtml(t('rank_unit_books', { count: c.total_books_finished }))}</span>
                                        <span class="badge badge-neutral">${escapeHtml(t('clan_avg_stat', { avg: c.avg_pages_per_member }))}</span>
                                      </div>
                                      ${
                                        (c.members || []).length > 0
                                          ? `
                                        <div class="clan-members-mod">
                                          ${c.members
                                            .map(
                                              (m) => `
                                            <div class="clan-mod-chip">
                                              <span>${escapeHtml(m.full_name)} (${escapeHtml(m.grade_class)}) ${m.clan_role === 'leader' ? '⭐' : ''}</span>
                                              <button type="button" class="btn btn-ghost btn-sm" data-kick-member="${c.id}:${m.user_id}" data-member-name="${escapeHtml(m.full_name)}" data-clan-name="${escapeHtml(c.name)}" style="padding:2px 6px;color:var(--danger);">${escapeHtml(t('lib_btn_kick_member'))}</button>
                                            </div>
                                          `
                                            )
                                            .join('')}
                                        </div>
                                      `
                                          : ''
                                      }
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
                    })()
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

              <section style="display:grid;gap:20px;">
                <div class="card card-pad">
                  <h2 class="section-title" style="margin-bottom:14px;">${escapeHtml(t('settings_teachers_title'))}</h2>
                  <div style="display:grid;gap:8px;margin-bottom:16px;">
                    ${
                      (settings.teachers || []).length === 0
                        ? `<p style="font-size:0.86rem;color:var(--text-muted);">${escapeHtml(t('settings_no_teachers'))}</p>`
                        : (settings.teachers || [])
                            .map(
                              (tc) => `
                        <div class="settings-row-item" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:10px;gap:8px;">
                          <div>
                            <strong>${escapeHtml(tc.full_name)}</strong>
                            <div style="font-size:0.8rem;color:var(--text-muted);">@${escapeHtml(tc.username)} · ${escapeHtml(t('role_class_prefix', { cls: tc.grade_class }))}</div>
                          </div>
                          <div style="display:flex;gap:6px;align-items:center;">
                            <span class="badge badge-orange">${escapeHtml(t('role_teacher_short'))}</span>
                            <button type="button" class="btn btn-ghost btn-sm" data-del-teacher="${tc.id}" style="color:var(--danger);">${escapeHtml(t('btn_delete'))}</button>
                          </div>
                        </div>
                      `
                            )
                            .join('')
                    }
                  </div>

                  <h3 style="font-size:1.05rem;margin-bottom:10px;">${escapeHtml(t('settings_add_teacher_title'))}</h3>
                  <form id="add-teacher-form" class="form-grid">
                    <div id="add-tc-err" class="form-error" style="display:none"></div>
                    <div class="form-row-2">
                      <div class="field">
                        <label for="tc-name">${escapeHtml(t('lbl_full_name'))}</label>
                        <input id="tc-name" class="input" type="text" required placeholder="${escapeHtml(t('ph_teacher_name'))}" />
                      </div>
                      <div class="field">
                        <label for="tc-class">${escapeHtml(t('lbl_assigned_class'))}</label>
                        <input id="tc-class" class="input" type="text" required placeholder="${escapeHtml(t('ph_assigned_class'))}" />
                      </div>
                    </div>
                    <div class="form-row-2">
                      <div class="field">
                        <label for="tc-user">${escapeHtml(t('lbl_username'))}</label>
                        <input id="tc-user" class="input" type="text" required placeholder="${escapeHtml(t('ph_teacher_user'))}" />
                      </div>
                      <div class="field">
                        <label for="tc-pw">${escapeHtml(t('lbl_password'))}</label>
                        <input id="tc-pw" class="input" type="password" minlength="6" required placeholder="${escapeHtml(t('ph_min6_short'))}" />
                      </div>
                    </div>
                    <div>
                      <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_create_teacher'))}</button>
                    </div>
                  </form>
                </div>

                <div class="card card-pad">
                  <h2 class="section-title" style="margin-bottom:14px;">${escapeHtml(t('settings_carts_title'))}</h2>
                  <div style="display:grid;gap:10px;margin-bottom:16px;">
                    ${
                      (settings.carts || []).length === 0
                        ? `<p style="font-size:0.86rem;color:var(--text-muted);">-</p>`
                        : (settings.carts || [])
                            .map(
                              (c) => `
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--border);border-radius:10px;flex-wrap:wrap;">
                          <div>
                            <strong>${escapeHtml(c.name)}</strong>
                            <div style="font-size:0.8rem;color:var(--text-muted);">${c.book_count} ${escapeHtml(t('t_books_unit'))} · ${escapeHtml(t('lbl_assigned_class'))}: <strong>${escapeHtml(c.assigned_class)}</strong></div>
                          </div>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="btn btn-primary btn-sm" data-manage-cart="${c.id}">
                              ${escapeHtml(t('t_btn_manage_cart_books'))}
                            </button>
                            <button type="button" class="btn btn-secondary btn-sm" data-rotate-cart="${c.id}" data-cart-cls="${escapeHtml(c.assigned_class)}">
                              ${escapeHtml(t('btn_rotate_cart'))}
                            </button>
                          </div>
                        </div>
                      `
                            )
                            .join('')
                    }
                  </div>
                  <form id="add-cart-form" class="form-grid">
                    <div class="form-row-2">
                      <div class="field">
                        <input id="nc-name" class="input" type="text" required placeholder="${escapeHtml(t('t_ph_cart_name'))}" />
                      </div>
                      <div class="field">
                        <input id="nc-cls" class="input" type="text" required placeholder="${escapeHtml(t('ph_assigned_class'))}" />
                      </div>
                    </div>
                    <div>
                      <button type="submit" class="btn btn-secondary btn-sm">${escapeHtml(t('t_btn_new_cart'))}</button>
                    </div>
                  </form>
                </div>

                <div class="card card-pad">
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
                </div>
              </section>
            </div>
          `
          }
        </main>
      `;

      bindTopbarEvents(root, onLogout);

      root
        .querySelector('#btn-log-library-reading')
        .addEventListener('click', () => openLibraryReadingModal());

      root.querySelectorAll('.hero-cta a[href*="/export."]').forEach((link) => {
        link.addEventListener('click', () => {
          flashLoader(t('loader_exporting'), 1800);
        });
      });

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
            const [fType, idStr] = btn.dataset.feedFeedback.split(':');
            const idNum = Number(idStr);
            const log = recent_logs.find(
              (l) => (l.feed_type || 'student_log') === fType && l.id === idNum
            );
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

        initLazyReflections(root, {
          listSelector: '.journal-list',
          itemSelector: '.journal-card',
          stateKey: 'librarian_feed',
        });
      }

      if (activeTab === 'rankings') {
        root.querySelectorAll('[data-rank-period]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            rankPeriod = btn.dataset.rankPeriod;
            await load();
          });
        });

        const classSel = root.querySelector('#lib-class-rank-select');
        if (classSel) {
          classSel.addEventListener('change', (e) => {
            selectedRankClass = e.target.value;
            draw();
          });
        }

        root.querySelectorAll('[data-rank-view-student]').forEach((btn) => {
          btn.addEventListener('click', () => openStudentDetail(Number(btn.dataset.rankViewStudent)));
        });

        root.querySelectorAll('[data-rename-clan]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const clan = (overview.clans || []).find((c) => c.id === Number(btn.dataset.renameClan));
            if (clan) openRenameClanModal(clan);
          });
        });

        root.querySelectorAll('[data-delete-clan]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const cname = btn.dataset.clanName || '';
            if (!confirm(t('lib_confirm_del_clan', { name: cname }))) return;
            try {
              await apiFetch(`/api/librarian/clans/${btn.dataset.deleteClan}`, {
                method: 'DELETE',
              });
              showToast(t('lib_toast_clan_deleted'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        root.querySelectorAll('[data-kick-member]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const [clanId, userId] = btn.dataset.kickMember.split(':');
            const mName = btn.dataset.memberName || '';
            const cName = btn.dataset.clanName || '';
            if (!confirm(t('lib_confirm_kick_member', { name: mName, clan: cName }))) return;
            try {
              await apiFetch(`/api/librarian/clans/${clanId}/members/${userId}`, {
                method: 'DELETE',
              });
              showToast(t('lib_toast_member_kicked'));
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
            showToast(
              t('toast_demo_loaded', {
                count: res.students_restored || 0,
                c1: res.class_1_bintang_students || 0,
              })
            );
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

        root.querySelector('#add-teacher-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const errBox = root.querySelector('#add-tc-err');
          errBox.style.display = 'none';
          try {
            await apiFetch('/api/librarian/teachers', {
              method: 'POST',
              body: {
                full_name: root.querySelector('#tc-name').value,
                grade_class: root.querySelector('#tc-class').value,
                username: root.querySelector('#tc-user').value,
                password: root.querySelector('#tc-pw').value,
              },
            });
            showToast(t('toast_teacher_created'));
            await load();
          } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        });

        root.querySelectorAll('[data-del-teacher]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            if (!confirm(t('confirm_delete_teacher'))) return;
            try {
              await apiFetch(`/api/librarian/teachers/${btn.dataset.delTeacher}`, {
                method: 'DELETE',
              });
              showToast(t('toast_teacher_removed'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        root.querySelectorAll('[data-manage-cart]').forEach((btn) => {
          btn.addEventListener('click', () => openManageCartModal(Number(btn.dataset.manageCart)));
        });

        root.querySelector('#add-cart-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiFetch('/api/librarian/carts', {
              method: 'POST',
              body: {
                name: root.querySelector('#nc-name').value,
                assigned_class: root.querySelector('#nc-cls').value,
              },
            });
            showToast(t('t_toast_cart_created'));
            await load();
          } catch (err) {
            showToast(err.message, true);
          }
        });

        root.querySelectorAll('[data-rotate-cart]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const nextCls = prompt(t('prompt_rotate_cart'), btn.dataset.cartCls || '');
            if (!nextCls || !nextCls.trim()) return;
            try {
              await apiFetch(`/api/librarian/carts/${btn.dataset.rotateCart}`, {
                method: 'PATCH',
                body: { assigned_class: nextCls.trim() },
              });
              showToast(t('toast_cart_rotated'));
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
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

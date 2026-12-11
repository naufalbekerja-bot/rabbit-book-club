window.RabbitLibrarianView = (() => {
  const {
    escapeHtml,
    initials,
    formatDate,
    svgIcon,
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
    renderActivitySocialSection,
    bindActivitySocialEvents,
    apiFetch,
    flashLoader,
    initLazyReflections,
    resetLazyCount,
    renderPeriodFilterPills,
    renderDualStudentLeaderboards,
    renderElementaryLeaderboardList,
    renderElementaryGradeBoard,
    renderTeacherLeaderboardList,
    showToast,
    openModal,
    renderRightProfileCard,
    renderRightProgressCard,
    renderMedalBadge,
    renderHeroIllustration,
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

  function levenshteinDistance(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      let cur = i;
      for (let j = 1; j <= b.length; j += 1) {
        const next =
          a[i - 1] === b[j - 1]
            ? prev[j - 1]
            : Math.min(prev[j - 1], prev[j], cur) + 1;
        prev[j - 1] = cur;
        cur = next;
      }
      prev[b.length] = cur;
    }
    return prev[b.length];
  }

  function isOrderedSubsequence(needle, haystack) {
    let i = 0;
    for (let j = 0; j < haystack.length && i < needle.length; j += 1) {
      if (haystack[j] === needle[i]) i += 1;
    }
    return i === needle.length;
  }

  function scoreStudentMatch(student, rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return 1;

    const name = String(student.full_name || '').toLowerCase();
    const cls = String(student.grade_class || '').toLowerCase();
    const words = name.split(/\s+/).filter(Boolean);
    const combined = `${name} ${cls}`;
    const tokens = q.split(/\s+/).filter(Boolean);

    if (name === q) return 1000;
    if (name.startsWith(q)) return 600;
    if (words.some((w) => w.startsWith(q))) return 420;
    if (name.includes(q)) return 300;
    if (tokens.every((tok) => combined.includes(tok))) {
      const startsBonus = tokens.filter((tok) => words.some((w) => w.startsWith(tok))).length * 40;
      return 200 + startsBonus;
    }

    // Typo & abbreviation fallback (e.g. "adtya" or "adita" -> "Aditya Nugroho")
    if (q.length >= 2) {
      const compactQ = q.replace(/\s+/g, '');
      const compactName = name.replace(/\s+/g, '');
      let best = 0;
      if (isOrderedSubsequence(compactQ, compactName)) {
        best = Math.max(best, 110);
      }
      const maxDist = q.length <= 4 ? 1 : 2;
      for (const word of words) {
        const dist = levenshteinDistance(q, word);
        if (dist <= maxDist) {
          best = Math.max(best, 160 - dist * 30);
        }
        if (word.length >= q.length) {
          const prefixDist = levenshteinDistance(q, word.slice(0, q.length));
          if (prefixDist <= maxDist) {
            best = Math.max(best, 150 - prefixDist * 30);
          }
        }
      }
      return best;
    }
    return 0;
  }

  function rankStudentMatches(students, rawQuery) {
    return students
      .map((s) => ({ student: s, score: scoreStudentMatch(s, rawQuery) }))
      .filter((item) => item.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          String(a.student.full_name || '').localeCompare(String(b.student.full_name || ''))
      )
      .slice(0, 15)
      .map((item) => item.student);
  }

  function highlightMatch(text, rawQuery) {
    const str = String(text || '');
    const q = String(rawQuery || '').trim();
    if (!q) return escapeHtml(str);

    const lower = str.toLowerCase();
    const idx = lower.indexOf(q.toLowerCase());
    if (idx !== -1) {
      return (
        escapeHtml(str.slice(0, idx)) +
        `<mark class="student-match">${escapeHtml(str.slice(idx, idx + q.length))}</mark>` +
        escapeHtml(str.slice(idx + q.length))
      );
    }
    return escapeHtml(str);
  }

  function render(root, user, clubInfo, onLogout) {
    let activeTab = sessionStorage.getItem('rabbit_librarian_tab') || 'roster'; // 'roster' | 'classes' | 'feed' | 'rankings' | 'settings'
    let overview = null;
    let settings = null;
    let classDirectory = [];
    let classDirTeachers = [];
    let classSearchQuery = '';
    let classLevelFilter = 'all';
    let selectedClassName = '';
    let selectedClassDetail = null;
    let teacherSearchQuery = '';
    let searchQuery = '';
    let classFilter = 'all';
    let activityFilter = 'all';
    let clanStatusFilter = 'all';
    let feedSearchQuery = '';
    let feedClassFilter = 'all';
    let feedStatusFilter = 'all';
    let feedRoleFilter = 'all';
    let rankPeriod = 'month';
    let selectedRankClass = '';
    let sdBoardMode = 'all';
    let sdSelectedGrade = 1;
    const openRankSections = {
      sd: false,
      inclass: false,
      school: false,
      solo: false,
      clans: false,
      teachers: false,
    };
    const mqMobile = window.matchMedia('(max-width: 900px)');
    let mobileSwitch = sessionStorage.getItem('rabbit_lib_mswitch') || 'literasi';
    let mobileView = sessionStorage.getItem('rabbit_lib_mview') || 'hub';
    let mobileSlideDir = '';
    const collapseState = {};

    let lastIsMobile = mqMobile.matches;
    const onViewportChange = () => {
      if (!root.isConnected) {
        mqMobile.removeEventListener('change', onViewportChange);
        return;
      }
      if (mqMobile.matches !== lastIsMobile && overview && settings) {
        lastIsMobile = mqMobile.matches;
        draw();
      }
    };
    mqMobile.addEventListener('change', onViewportChange);

    function renderRankAccordion({ id, icon, title, subtitle, countBadge = '', bodyHtml = '' }) {
      const isOpen = Boolean(openRankSections[id]);
      return `
        <div class="card rank-accordion${isOpen ? ' is-open' : ''}" data-acc-wrap="${escapeHtml(id)}">
          <button
            type="button"
            class="rank-accordion-trigger"
            data-rank-acc="${escapeHtml(id)}"
            aria-expanded="${isOpen ? 'true' : 'false'}"
          >
            <div class="rank-accordion-title-wrap">
              <span class="rank-accordion-icon" aria-hidden="true">${svgIcon(icon, 20)}</span>
              <div style="min-width:0;text-align:left;">
                <div class="rank-accordion-title">${escapeHtml(title)}</div>
                <div class="rank-accordion-sub">${escapeHtml(subtitle)}</div>
              </div>
            </div>
            <div class="rank-accordion-right">
              ${countBadge ? `<span class="badge badge-neutral">${escapeHtml(countBadge)}</span>` : ''}
              <span class="rank-accordion-pill">
                <span class="rank-accordion-state" data-acc-state="${escapeHtml(id)}">${escapeHtml(isOpen ? t('acc_close_hint') : t('acc_open_hint'))}</span>
                <span class="rank-accordion-chevron" aria-hidden="true">${svgIcon('chevronDown', 15)}</span>
              </span>
            </div>
          </button>
          <div class="rank-accordion-panel">
            <div class="rank-accordion-inner">
              <div class="rank-accordion-body">
                ${bodyHtml}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    async function load() {
      const [ov, st, clsRes] = await Promise.all([
        apiFetch(`/api/librarian/overview?period=${encodeURIComponent(rankPeriod)}`),
        apiFetch('/api/librarian/settings'),
        apiFetch('/api/librarian/classes'),
      ]);
      overview = ov;
      settings = st;
      classDirectory = clsRes.classes || [];
      classDirTeachers = clsRes.teachers_list || [];
      if (selectedClassName) {
        try {
          selectedClassDetail = await apiFetch(`/api/librarian/classes/${encodeURIComponent(selectedClassName)}`);
        } catch {
          selectedClassName = '';
          selectedClassDetail = null;
        }
      }
      draw();
    }

    async function openClassDetail(gradeClass) {
      try {
        selectedClassName = gradeClass;
        selectedClassDetail = await apiFetch(`/api/librarian/classes/${encodeURIComponent(gradeClass)}`);
        activeTab = 'classes';
        sessionStorage.setItem('rabbit_librarian_tab', activeTab);
        draw();
      } catch (err) {
        showToast(err.message, true);
      }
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

      let selectedStudent = preselectedStudentId
        ? students.find((s) => s.id === preselectedStudentId) || null
        : null;
      let reactionCtrl = null;
      let photoCtrl = null;
      let isFinished = false;
      let keepOpenAfterSave = false;
      let cleanupDocListener = null;

      openModal({
        title: t('modal_lib_reading_title'),
        wide: true,
        onClose: () => {
          if (photoCtrl) photoCtrl.stopStream();
          if (cleanupDocListener) cleanupDocListener();
        },
        bodyHtml: `
          <form id="lib-reading-form" class="form-grid">
            <div id="lr-err" class="form-error" style="display:none"></div>
            <p class="field-hint" style="margin:0;">${escapeHtml(t('hint_lib_reading'))}</p>

            <div class="form-row-2">
              <div class="field">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                  <label for="lr-student-search" style="margin:0;">${escapeHtml(t('lbl_select_student'))}</label>
                  <button type="button" class="btn btn-secondary btn-sm" id="lr-qr-scan-btn">${svgIcon('qrCode', 14)} <span>${escapeHtml(t('lr_scan_qr_btn'))}</span></button>
                </div>
                <div id="lr-qr-box" class="qr-inline-finder" style="display:none;">
                  <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:6px;">${escapeHtml(t('lr_scan_qr_hint'))}</div>
                  <div class="qr-paste-row">
                    <input id="lr-qr-paste" class="input" type="text" placeholder="${escapeHtml(t('lr_scan_qr_ph'))}" />
                    <button type="button" class="btn btn-primary btn-sm" id="lr-qr-cam-start">${svgIcon('camera', 14)}</button>
                    <button type="button" class="btn btn-accent btn-sm" id="lr-qr-apply">${escapeHtml(t('btn_search'))}</button>
                  </div>
                  <div id="lr-qr-video-wrap" class="qr-video-wrap" style="display:none;">
                    <video id="lr-qr-video" autoplay muted playsinline></video>
                    <button type="button" class="btn btn-secondary btn-sm" id="lr-qr-cam-stop">${escapeHtml(t('btn_stop_camera'))}</button>
                  </div>
                </div>
                <div class="student-combobox" id="lr-student-combobox">
                  <div class="student-combobox-input-wrap">
                    <input
                      id="lr-student-search"
                      class="input"
                      type="text"
                      autocomplete="off"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded="false"
                      aria-controls="lr-student-suggest"
                      placeholder="${escapeHtml(t('ph_search_student_name'))}"
                      value="${selectedStudent ? escapeHtml(`${selectedStudent.full_name} (${selectedStudent.grade_class})`) : ''}"
                    />
                    <button
                      type="button"
                      id="lr-student-clear"
                      class="student-combobox-clear"
                      aria-label="${escapeHtml(t('btn_clear_student'))}"
                      style="display:${selectedStudent ? 'inline-flex' : 'none'};"
                    >✕</button>
                  </div>
                  <div id="lr-student-suggest" class="student-suggest-list" role="listbox"></div>
                </div>
                <div id="lr-student-selected" class="student-selected-pill" style="display:${selectedStudent ? 'flex' : 'none'};">
                  ${
                    selectedStudent
                      ? `✓ ${escapeHtml(t('lbl_student_selected'))}: ${escapeHtml(selectedStudent.full_name)} (${escapeHtml(selectedStudent.grade_class)})`
                      : ''
                  }
                </div>
                <span class="field-hint">${escapeHtml(t('hint_select_student_rec'))}</span>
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

            <div class="field">
              <label for="lr-pages-read">${escapeHtml(t('t_lbl_pages_read_count'))}</label>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <input id="lr-pages-read" class="input" style="max-width:160px;" type="number" min="1" max="1000" value="10" required />
                <button type="button" class="btn btn-secondary btn-sm" data-lr-quick="10">+10</button>
                <button type="button" class="btn btn-secondary btn-sm" data-lr-quick="20">+20</button>
                <button type="button" class="btn btn-secondary btn-sm" id="lr-btn-finish">${escapeHtml(t('t_btn_quick_finished'))}</button>
              </div>
            </div>

            ${renderPhotoCaptureMarkup({
              prefix: 'lr',
              label: t('lbl_cover_photo'),
              initialImage: '',
              captureMode: 'environment',
            })}

            <div class="field">
              <label>${escapeHtml(t('lbl_child_reaction'))}</label>
              ${renderChildReactionPicker({ dataAttr: 'data-lr-mood', selected: DEFAULT_CHILD_REACTION })}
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
          const combobox = body.querySelector('#lr-student-combobox');
          const searchInput = body.querySelector('#lr-student-search');
          const clearBtn = body.querySelector('#lr-student-clear');
          const suggestBox = body.querySelector('#lr-student-suggest');
          const selectedPill = body.querySelector('#lr-student-selected');
          const resumeWrap = body.querySelector('#lr-resume-wrap');
          const titleInput = body.querySelector('#lr-title');
          const authorInput = body.querySelector('#lr-author');
          const pagesInput = body.querySelector('#lr-pages-read');

          photoCtrl = bindPhotoCaptureControls(body, {
            prefix: 'lr',
            initialImage: '',
            facingMode: 'environment',
          });

          let matches = [];
          let activeIdx = 0;
          let qrStream = null;
          let qrTimer = null;

          const qrBox = body.querySelector('#lr-qr-box');
          const qrToggleBtn = body.querySelector('#lr-qr-scan-btn');
          const qrPasteInput = body.querySelector('#lr-qr-paste');
          const qrApplyBtn = body.querySelector('#lr-qr-apply');
          const qrCamStartBtn = body.querySelector('#lr-qr-cam-start');
          const qrCamStopBtn = body.querySelector('#lr-qr-cam-stop');
          const qrVideoWrap = body.querySelector('#lr-qr-video-wrap');
          const qrVideoEl = body.querySelector('#lr-qr-video');

          const stopQrCamera = () => {
            if (qrTimer) {
              clearInterval(qrTimer);
              qrTimer = null;
            }
            if (qrStream) {
              qrStream.getTracks().forEach((tr) => tr.stop());
              qrStream = null;
            }
            if (qrVideoWrap) qrVideoWrap.style.display = 'none';
          };

          const findStudentByQrCode = (rawVal) => {
            const clean = String(rawVal || '').trim();
            if (!clean) return null;
            const idMatch = clean.match(/^RABBIT:STUDENT:(\d+)$/i) || clean.match(/^(\d+)$/);
            if (idMatch) {
              const idNum = Number.parseInt(idMatch[1], 10);
              return students.find((s) => Number(s.id) === idNum) || null;
            }
            const cleanUser = clean.replace(/^@/, '').toLowerCase();
            return students.find((s) => String(s.username || '').toLowerCase() === cleanUser) || null;
          };

          const updateResumeChip = () => {
            const st = selectedStudent;
            if (st && st.current_book && st.current_book.status !== 'finished') {
              const b = st.current_book;
              resumeWrap.style.display = 'block';
              resumeWrap.innerHTML = `
                <button type="button" class="btn btn-secondary btn-sm" id="lr-btn-resume">
                  ${svgIcon('bookOpen', 14)} <span>${escapeHtml(t('btn_resume_book', { title: b.title, cur: b.current_page, total: b.total_pages }))}</span>
                </button>
              `;
              resumeWrap.querySelector('#lr-btn-resume').addEventListener('click', () => {
                titleInput.value = b.title;
                authorInput.value = b.author || '';
                if (b.cover_image && !photoCtrl.getPhoto()) photoCtrl.setPhoto(b.cover_image);
              });
            } else {
              resumeWrap.style.display = 'none';
              resumeWrap.innerHTML = '';
            }
          };

          const closeSuggest = () => {
            suggestBox.classList.remove('open');
            searchInput.setAttribute('aria-expanded', 'false');
          };

          const updateSelectedUi = () => {
            clearBtn.style.display = searchInput.value ? 'inline-flex' : 'none';
            if (selectedStudent) {
              selectedPill.style.display = 'flex';
              selectedPill.textContent = `✓ ${t('lbl_student_selected')}: ${selectedStudent.full_name} (${selectedStudent.grade_class})`;
            } else {
              selectedPill.style.display = 'none';
              selectedPill.textContent = '';
            }
            updateResumeChip();
          };

          const selectStudent = (st) => {
            selectedStudent = st;
            searchInput.value = `${st.full_name} (${st.grade_class})`;
            errBox.style.display = 'none';
            updateSelectedUi();
            closeSuggest();
          };

          const renderSuggest = (rawQuery) => {
            const trimmed = String(rawQuery || '').trim();
            if (!trimmed) {
              matches = [];
              closeSuggest();
              return;
            }
            matches = rankStudentMatches(students, trimmed).slice(0, 8);
            activeIdx = 0;
            if (!matches.length) {
              suggestBox.innerHTML = `<div class="student-suggest-empty">${escapeHtml(t('empty_student_suggest'))}</div>`;
            } else {
              suggestBox.innerHTML = matches
                .map(
                  (s, idx) => `
                    <button
                      type="button"
                      class="student-suggest-item ${idx === activeIdx ? 'is-active' : ''}"
                      role="option"
                      data-student-id="${s.id}"
                    >
                      <span class="student-suggest-name">${highlightMatch(s.full_name, trimmed)}</span>
                      <span class="student-suggest-class">${highlightMatch(s.grade_class, trimmed)}</span>
                    </button>
                  `
                )
                .join('');

              suggestBox.querySelectorAll('.student-suggest-item').forEach((btn) => {
                // Handle selection cleanly before any focus/blur shift on touch & desktop
                btn.addEventListener('click', () => {
                  const picked = students.find((s) => s.id === Number(btn.dataset.studentId));
                  if (picked) selectStudent(picked);
                });
              });
            }
            suggestBox.classList.add('open');
            searchInput.setAttribute('aria-expanded', 'true');
          };

          const setActiveItem = (nextIdx) => {
            const items = suggestBox.querySelectorAll('.student-suggest-item');
            if (!items.length) return;
            activeIdx = (nextIdx + items.length) % items.length;
            items.forEach((el, idx) => el.classList.toggle('is-active', idx === activeIdx));
            items[activeIdx].scrollIntoView({ block: 'nearest' });
          };

          searchInput.addEventListener('focus', () => {
            if (!selectedStudent && searchInput.value.trim()) {
              renderSuggest(searchInput.value);
            }
          });

          searchInput.addEventListener('input', () => {
            const expectedLabel = selectedStudent
              ? `${selectedStudent.full_name} (${selectedStudent.grade_class})`
              : '';
            if (searchInput.value !== expectedLabel) {
              selectedStudent = null;
            }
            updateSelectedUi();
            renderSuggest(searchInput.value);
          });

          searchInput.addEventListener('keydown', (e) => {
            if (!suggestBox.classList.contains('open')) {
              if (e.key === 'ArrowDown' && searchInput.value.trim()) {
                e.preventDefault();
                renderSuggest(searchInput.value);
              }
              return;
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveItem(activeIdx + 1);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveItem(activeIdx - 1);
            } else if (e.key === 'Enter') {
              if (matches.length) {
                e.preventDefault();
                selectStudent(matches[activeIdx] || matches[0]);
              }
            } else if (e.key === 'Escape') {
              e.preventDefault();
              closeSuggest();
            }
          });

          clearBtn.addEventListener('click', () => {
            selectedStudent = null;
            searchInput.value = '';
            updateSelectedUi();
            closeSuggest();
            searchInput.focus();
          });

          const onDocPointerDown = (e) => {
            if (!combobox.contains(e.target)) closeSuggest();
          };
          document.addEventListener('pointerdown', onDocPointerDown);
          cleanupDocListener = () => {
            document.removeEventListener('pointerdown', onDocPointerDown);
            stopQrCamera();
          };

          qrToggleBtn.addEventListener('click', () => {
            const show = qrBox.style.display === 'none';
            qrBox.style.display = show ? 'block' : 'none';
            if (show) {
              setTimeout(() => qrPasteInput.focus(), 30);
            } else {
              stopQrCamera();
            }
          });

          const applyQrSelection = (raw) => {
            const found = findStudentByQrCode(raw);
            if (!found) {
              errBox.textContent = t('lr_scan_qr_not_found');
              errBox.style.display = 'block';
              return;
            }
            stopQrCamera();
            qrBox.style.display = 'none';
            selectStudent(found);
            showToast(t('lr_scan_qr_found', { name: found.full_name }));
          };

          qrApplyBtn.addEventListener('click', () => applyQrSelection(qrPasteInput.value));
          qrPasteInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              applyQrSelection(qrPasteInput.value);
            }
          });
          qrCamStopBtn.addEventListener('click', stopQrCamera);
          qrCamStartBtn.addEventListener('click', async () => {
            errBox.style.display = 'none';
            const hasNativeBarcode = 'BarcodeDetector' in window;
            const hasJsQr = typeof window.jsQR === 'function';
            if (!navigator.mediaDevices?.getUserMedia || (!hasNativeBarcode && !hasJsQr)) {
              errBox.textContent = t('err_barcode_unsupported');
              errBox.style.display = 'block';
              return;
            }
            try {
              stopQrCamera();
              const detector = hasNativeBarcode
                ? new window.BarcodeDetector({ formats: ['qr_code'] })
                : null;
              const qrCanvas = detector ? null : document.createElement('canvas');
              const qrCtx = qrCanvas ? qrCanvas.getContext('2d', { willReadFrequently: true }) : null;
              qrStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' } },
                audio: false,
              });
              qrVideoEl.srcObject = qrStream;
              await qrVideoEl.play().catch(() => {});
              qrVideoWrap.style.display = 'grid';
              qrTimer = setInterval(async () => {
                if (qrVideoEl.readyState < 2 || !qrVideoEl.videoWidth || !qrVideoEl.videoHeight) return;
                try {
                  let rawQr = '';
                  if (detector) {
                    const codes = await detector.detect(qrVideoEl);
                    if (codes && codes.length > 0 && codes[0].rawValue) {
                      rawQr = codes[0].rawValue;
                    }
                  } else if (qrCanvas && qrCtx) {
                    const maxDim = 640;
                    const scale = Math.min(1, maxDim / Math.max(qrVideoEl.videoWidth, qrVideoEl.videoHeight));
                    qrCanvas.width = Math.max(1, Math.round(qrVideoEl.videoWidth * scale));
                    qrCanvas.height = Math.max(1, Math.round(qrVideoEl.videoHeight * scale));
                    qrCtx.drawImage(qrVideoEl, 0, 0, qrCanvas.width, qrCanvas.height);
                    const imgData = qrCtx.getImageData(0, 0, qrCanvas.width, qrCanvas.height);
                    const code = window.jsQR(imgData.data, imgData.width, imgData.height, {
                      inversionAttempts: 'attemptBoth',
                    });
                    if (code && code.data) {
                      rawQr = code.data;
                    }
                  }
                  if (rawQr) {
                    qrPasteInput.value = rawQr;
                    applyQrSelection(rawQr);
                  }
                } catch {
                  // ignore frame decode miss
                }
              }, 300);
            } catch {
              stopQrCamera();
              errBox.textContent = t('err_barcode_unsupported');
              errBox.style.display = 'block';
            }
          });

          updateSelectedUi();
          if (!selectedStudent) {
            setTimeout(() => searchInput.focus(), 40);
          }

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

          reactionCtrl = bindChildReactionPicker(body, 'data-lr-mood', DEFAULT_CHILD_REACTION);

          body.querySelector('#lr-save-another').addEventListener('click', () => {
            keepOpenAfterSave = true;
          });
          body.querySelector('#lr-save-close').addEventListener('click', () => {
            keepOpenAfterSave = false;
          });

          body.querySelector('#lib-reading-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';

            if (!selectedStudent) {
              const rawTyped = searchInput.value.trim().toLowerCase();
              const exactMatches = rawTyped
                ? students.filter((s) => String(s.full_name || '').toLowerCase() === rawTyped)
                : [];
              if (exactMatches.length === 1) {
                selectStudent(exactMatches[0]);
              } else {
                errBox.textContent = t('err_pick_student');
                errBox.style.display = 'block';
                renderSuggest(searchInput.value);
                searchInput.focus();
                return;
              }
            }

            try {
              await apiFetch('/api/librarian/library-reading', {
                method: 'POST',
                body: {
                  student_id: selectedStudent.id,
                  book_title: titleInput.value,
                  book_author: authorInput.value,
                  pages_read: Number.parseInt(pagesInput.value, 10) || 10,
                  finished: isFinished,
                  mood_reaction: reactionCtrl ? reactionCtrl.getMood() : DEFAULT_CHILD_REACTION,
                  note: body.querySelector('#lr-note').value,
                  log_date: body.querySelector('#lr-date').value,
                  cover_image: photoCtrl.getPhoto(),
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
                <button type="button" class="btn btn-secondary btn-sm" id="btn-edit-student">${escapeHtml(t('btn_edit_student'))}</button>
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
                        <div class="librarian-reply-label">${escapeHtml(l.librarian_reaction || '') || svgIcon('book', 14)} ${escapeHtml(t('librarian_note_label'))}</div>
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

            body.querySelector('#btn-edit-student').addEventListener('click', () => {
              openModal({
                title: t('modal_edit_student'),
                bodyHtml: `
                  <form id="edit-student-form" class="form-grid">
                    <div id="es-err" class="form-error" style="display:none"></div>
                    <div class="field">
                      <label for="es-name">${escapeHtml(t('lbl_full_name'))}</label>
                      <input id="es-name" class="input" type="text" required minlength="2" maxlength="80" value="${escapeHtml(student.full_name)}" />
                    </div>
                    <div class="field">
                      <label for="es-class">${escapeHtml(t('lbl_student_class'))}</label>
                      <input id="es-class" class="input" type="text" required maxlength="40" value="${escapeHtml(student.grade_class)}" />
                    </div>
                    <div style="display:flex;justify-content:flex-end;">
                      <button type="submit" class="btn btn-primary">${escapeHtml(t('btn_save_changes'))}</button>
                    </div>
                  </form>
                `,
                onMount: (esBody, closeEs) => {
                  const esErr = esBody.querySelector('#es-err');
                  esBody.querySelector('#edit-student-form').addEventListener('submit', async (e) => {
                    e.preventDefault();
                    esErr.style.display = 'none';
                    try {
                      await apiFetch(`/api/librarian/students/${studentId}`, {
                        method: 'PATCH',
                        body: {
                          full_name: esBody.querySelector('#es-name').value,
                          grade_class: esBody.querySelector('#es-class').value,
                        },
                      });
                      showToast(t('toast_student_updated'));
                      closeEs();
                      await load();
                      await openStudentDetail(studentId);
                    } catch (err) {
                      esErr.textContent = err.message;
                      esErr.style.display = 'block';
                    }
                  });
                },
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
        let photoCtrl = null;

        openModal({
          title: t('t_modal_manage_cart', { name: cart.name }),
          wide: true,
          onClose: () => {
            if (photoCtrl) photoCtrl.stopStream();
          },
          bodyHtml: `
            <div style="display:grid;gap:20px;">
              <form id="lib-add-cart-book" class="form-grid" style="background:var(--bg);padding:14px;border-radius:12px;border:1px solid var(--border);">
                <div id="lcb-err" class="form-error" style="display:none"></div>
                <strong style="font-size:0.95rem;">${escapeHtml(t('t_btn_add_cart_book'))}</strong>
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
                <div class="field">
                  <label for="lcb-pages">${escapeHtml(t('lbl_total_pages'))}</label>
                  <input id="lcb-pages" class="input" style="max-width:180px;" type="number" min="1" max="2000" value="32" required />
                </div>
                ${renderPhotoCaptureMarkup({
                  prefix: 'lcb',
                  label: t('lbl_cover_photo'),
                  initialImage: '',
                  captureMode: 'environment',
                })}
                <div style="display:flex;justify-content:flex-end;">
                  <button type="submit" class="btn btn-accent btn-sm">${escapeHtml(t('t_btn_add_to_cart'))}</button>
                </div>
              </form>

              <div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                  <h4 style="margin:0;">${escapeHtml(t('t_tab_cart', { count: books.length }))}</h4>
                  <input id="lcb-search" class="input" type="search" style="max-width:260px;" placeholder="${escapeHtml(t('t_ph_search_cart'))}" />
                </div>
                <div class="cart-grid" id="lcb-books-grid">
                  ${books
                    .map(
                      (b) => `
                    <article class="card book-card" data-lcb-book-title="${escapeHtml(String(b.title || '').toLowerCase())}" data-lcb-book-author="${escapeHtml(String(b.author || '').toLowerCase())}">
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
            photoCtrl = bindPhotoCaptureControls(body, {
              prefix: 'lcb',
              initialImage: '',
              facingMode: 'environment',
            });

            body.querySelector('#lib-add-cart-book').addEventListener('submit', async (e) => {
              e.preventDefault();
              errBox.style.display = 'none';
              try {
                await apiFetch(`/api/librarian/carts/${cartId}/books`, {
                  method: 'POST',
                  body: {
                    isbn: '',
                    title: body.querySelector('#lcb-title').value,
                    author: body.querySelector('#lcb-author').value,
                    total_pages: Number.parseInt(body.querySelector('#lcb-pages').value, 10) || 32,
                    cover_image: photoCtrl.getPhoto(),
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

            body.querySelector('#lcb-search')?.addEventListener('input', (e) => {
              const q = String(e.target.value || '').trim().toLowerCase();
              body.querySelectorAll('#lcb-books-grid [data-lcb-book-title]').forEach((card) => {
                const hay = `${card.dataset.lcbBookTitle || ''} ${card.dataset.lcbBookAuthor || ''}`;
                card.style.display = !q || hay.includes(q) ? '' : 'none';
              });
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
          },
        });
      } catch (err) {
        showToast(err.message, true);
      }
    }

    function openExportModal(defaultFormat = 'xlsx') {
      openModal({
        title: t('export_modal_title'),
        bodyHtml: `
          <form id="export-filter-form" class="form-grid">
            <div class="field">
              <label for="exp-period">${escapeHtml(t('export_period_lbl'))}</label>
              <select id="exp-period" class="select">
                <option value="all">${escapeHtml(t('export_period_all'))}</option>
                <option value="month">${escapeHtml(t('export_period_month'))}</option>
                <option value="semester">${escapeHtml(t('export_period_semester'))}</option>
                <option value="custom">${escapeHtml(t('export_period_custom'))}</option>
              </select>
            </div>
            <div class="form-row-2" id="exp-custom-dates" style="display:none;">
              <div class="field">
                <label for="exp-from">${escapeHtml(t('export_from_lbl'))}</label>
                <input id="exp-from" class="input" type="date" />
              </div>
              <div class="field">
                <label for="exp-to">${escapeHtml(t('export_to_lbl'))}</label>
                <input id="exp-to" class="input" type="date" value="${new Date().toISOString().slice(0, 10)}" />
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:8px;">
              <button type="button" class="btn ${defaultFormat === 'csv' ? 'btn-accent' : 'btn-secondary'}" id="btn-dl-csv">${svgIcon('file', 15)} <span>${escapeHtml(t('export_download_csv'))}</span></button>
              <button type="button" class="btn ${defaultFormat === 'xlsx' ? 'btn-accent' : 'btn-primary'}" id="btn-dl-xlsx">${svgIcon('download', 15)} <span>${escapeHtml(t('export_download_xlsx'))}</span></button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          const periodSel = body.querySelector('#exp-period');
          const customWrap = body.querySelector('#exp-custom-dates');
          periodSel.addEventListener('change', () => {
            customWrap.style.display = periodSel.value === 'custom' ? 'grid' : 'none';
          });
          const buildQuery = () => {
            const p = periodSel.value;
            if (p === 'custom') {
              const f = body.querySelector('#exp-from').value;
              const to = body.querySelector('#exp-to').value;
              const params = new URLSearchParams();
              if (f) params.set('from', f);
              if (to) params.set('to', to);
              const qs = params.toString();
              return qs ? `?${qs}` : '';
            }
            return `?period=${encodeURIComponent(p)}`;
          };
          body.querySelector('#btn-dl-xlsx').addEventListener('click', () => {
            flashLoader(t('loader_exporting'), 1800);
            window.location.href = `/api/librarian/export.xlsx${buildQuery()}`;
            close();
          });
          body.querySelector('#btn-dl-csv').addEventListener('click', () => {
            flashLoader(t('loader_exporting'), 1800);
            window.location.href = `/api/librarian/export.csv${buildQuery()}`;
            close();
          });
        },
      });
    }

    function openBatchAssignModal() {
      const allStudents = (overview && overview.students) || [];
      if (allStudents.length === 0) {
        showToast(t('empty_roster_title'), true);
        return;
      }
      const isId = window.RabbitI18n.getLang() === 'id';
      const gradeNums = Array.from(
        new Set(
          allStudents
            .map((s) => {
              const m = String(s.grade_class || '').trim().match(/^(\d{1,2})/);
              return m ? Number(m[1]) : null;
            })
            .filter((n) => n !== null)
        )
      ).sort((a, b) => a - b);

      const stagedMap = new Map();
      const targetClasses = Array.from(new Set(allStudents.map((s) => s.grade_class).filter(Boolean))).sort();
      const checkedIds = new Set();
      let filterGrade = gradeNums.length ? String(gradeNums[0]) : 'all';
      let searchQ = '';
      let activeBulkTarget = targetClasses[0] || '';

      openModal({
        title: t('settings_batch_title'),
        wide: true,
        bodyHtml: `<div id="ba-root" class="form-grid"></div>`,
        onMount: (body, close) => {
          const rootBox = body.querySelector('#ba-root');

          const getVisibleStudents = () => {
            const q = searchQ.trim().toLowerCase();
            return allStudents.filter((s) => {
              if (filterGrade !== 'all') {
                const m = String(s.grade_class || '').trim().match(/^(\d{1,2})/);
                if (!m || m[1] !== filterGrade) return false;
              }
              if (q) {
                return (
                  String(s.full_name || '').toLowerCase().includes(q) ||
                  String(s.grade_class || '').toLowerCase().includes(q) ||
                  String(s.username || '').toLowerCase().includes(q)
                );
              }
              return true;
            });
          };

          const renderBoard = () => {
            const visible = getVisibleStudents();
            const stagedCount = stagedMap.size;
            const targetCounts = new Map();
            for (const st of allStudents) {
              const effectiveCls = stagedMap.get(st.id) || st.grade_class;
              targetCounts.set(effectiveCls, (targetCounts.get(effectiveCls) || 0) + 1);
            }
            const allVisibleChecked = visible.length > 0 && visible.every((s) => checkedIds.has(s.id));

            rootBox.innerHTML = `
              <div id="ba-err" class="form-error" style="display:none"></div>
              <div class="form-row-2">
                <div class="field">
                  <label for="ba-grade-filter">${escapeHtml(isId ? 'Filter Angkatan Asal' : 'Source Grade Level')}</label>
                  <select id="ba-grade-filter" class="select">
                    <option value="all" ${filterGrade === 'all' ? 'selected' : ''}>${escapeHtml(t('settings_excel_grade_all'))}</option>
                    ${gradeNums
                      .map((n) => `<option value="${n}" ${filterGrade === String(n) ? 'selected' : ''}>${escapeHtml(t('settings_excel_grade_n', { n }))}</option>`)
                      .join('')}
                  </select>
                </div>
                <div class="field">
                  <label for="ba-search">${escapeHtml(isId ? 'Cari Nama / Kelas Siswa' : 'Search Student / Class')}</label>
                  <input id="ba-search" class="input" type="search" value="${escapeHtml(searchQ)}" placeholder="${escapeHtml(t('ph_search_students'))}" />
                </div>
              </div>

              <div class="card" style="padding:12px 14px;background:#f8faf9;border:1px solid var(--border);display:grid;gap:10px;">
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                  <input id="ba-new-target" class="input" type="text" style="flex:1;min-width:190px;" maxlength="40" placeholder="${escapeHtml(isId ? 'Tambah nama kelas baru (mis. 2 Singa, 2 Elang)...' : 'Add new class name (e.g. 2 Singa)...')}" />
                  <button type="button" class="btn btn-secondary btn-sm" id="ba-add-target-btn">${escapeHtml(isId ? '+ Tambah Kelas' : '+ Add Class')}</button>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                  ${targetClasses
                    .map((tc) => {
                      const cnt = targetCounts.get(tc) || 0;
                      const isSel = tc === activeBulkTarget;
                      return `<button type="button" class="badge ${isSel ? 'badge-green' : 'badge-neutral'}" data-ba-chip="${escapeHtml(tc)}" style="cursor:pointer;border:1px solid var(--border);padding:4px 10px;">${escapeHtml(tc)} (${cnt})</button>`;
                    })
                    .join('')}
                </div>
              </div>

              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;background:#fff7ed;border:1px solid #fed7aa;padding:10px 12px;border-radius:10px;">
                <label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;font-weight:600;cursor:pointer;">
                  <input type="checkbox" id="ba-check-all" ${allVisibleChecked ? 'checked' : ''} />
                  <span>${escapeHtml(isId ? `Pilih Semua Terlihat (${visible.length})` : `Select All Visible (${visible.length})`)}</span>
                </label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                  <select id="ba-bulk-target" class="select" style="width:auto;min-width:150px;">
                    ${targetClasses
                      .map((tc) => `<option value="${escapeHtml(tc)}" ${tc === activeBulkTarget ? 'selected' : ''}>${escapeHtml(tc)}</option>`)
                      .join('')}
                  </select>
                  <button type="button" class="btn btn-accent btn-sm" id="ba-apply-checked" ${checkedIds.size === 0 ? 'disabled' : ''}>
                    ${escapeHtml(isId ? `Pindahkan Tercentang (${checkedIds.size})` : `Assign Checked (${checkedIds.size})`)}
                  </button>
                </div>
              </div>

              <div style="max-height:300px;overflow-y:auto;border:1px solid var(--border);border-radius:12px;">
                ${
                  visible.length === 0
                    ? `<p style="padding:16px;color:var(--text-muted);font-size:0.88rem;">${escapeHtml(t('empty_roster_title'))}</p>`
                    : visible
                        .map((s) => {
                          const stagedCls = stagedMap.get(s.id) || '';
                          const isChecked = checkedIds.has(s.id);
                          return `
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-bottom:1px solid var(--border);flex-wrap:wrap;">
                            <label style="display:flex;align-items:center;gap:10px;flex:1;min-width:200px;cursor:pointer;">
                              <input type="checkbox" class="ba-row-chk" data-ba-id="${s.id}" ${isChecked ? 'checked' : ''} />
                              <div>
                                <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(s.full_name)}</div>
                                <div style="font-size:0.78rem;color:var(--text-muted);">
                                  ${escapeHtml(s.grade_class)}
                                  ${stagedCls ? `<span style="color:#15803d;font-weight:700;"> → ${escapeHtml(stagedCls)}</span>` : ''}
                                </div>
                              </div>
                            </label>
                            <select class="select ba-row-select" data-ba-row-select="${s.id}" style="width:auto;min-width:130px;padding:5px 8px;font-size:0.82rem;">
                              <option value="">${escapeHtml(isId ? `Tetap (${s.grade_class})` : `Keep (${s.grade_class})`)}</option>
                              ${targetClasses
                                .filter((tc) => tc !== s.grade_class)
                                .map((tc) => `<option value="${escapeHtml(tc)}" ${stagedCls === tc ? 'selected' : ''}>→ ${escapeHtml(tc)}</option>`)
                                .join('')}
                            </select>
                          </div>
                        `;
                        })
                        .join('')
                }
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <span style="font-size:0.86rem;color:var(--text-muted);">
                  ${escapeHtml(isId ? `${stagedCount} siswa siap dipindahkan kelasnya` : `${stagedCount} students ready to move`)}
                </span>
                <button type="button" class="btn btn-primary" id="ba-save-all" ${stagedCount === 0 ? 'disabled' : ''}>
                  ${escapeHtml(t('settings_batch_save_btn', { count: stagedCount }))}
                </button>
              </div>
            `;

            rootBox.querySelector('#ba-grade-filter')?.addEventListener('change', (e) => {
              filterGrade = e.target.value;
              renderBoard();
            });
            const srchEl = rootBox.querySelector('#ba-search');
            srchEl?.addEventListener('input', (e) => {
              searchQ = e.target.value;
              const pos = e.target.selectionStart;
              renderBoard();
              const nextS = rootBox.querySelector('#ba-search');
              if (nextS) {
                nextS.focus();
                if (pos !== null) nextS.setSelectionRange(pos, pos);
              }
            });

            const addTargetFn = () => {
              const inp = rootBox.querySelector('#ba-new-target');
              const val = String(inp?.value || '').trim();
              if (!val) return;
              if (!targetClasses.includes(val)) {
                targetClasses.unshift(val);
              }
              activeBulkTarget = val;
              renderBoard();
            };
            rootBox.querySelector('#ba-add-target-btn')?.addEventListener('click', addTargetFn);
            rootBox.querySelector('#ba-new-target')?.addEventListener('keydown', (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addTargetFn();
              }
            });

            rootBox.querySelectorAll('[data-ba-chip]').forEach((btn) => {
              btn.addEventListener('click', () => {
                activeBulkTarget = btn.dataset.baChip;
                renderBoard();
              });
            });
            rootBox.querySelector('#ba-bulk-target')?.addEventListener('change', (e) => {
              activeBulkTarget = e.target.value;
            });

            rootBox.querySelector('#ba-check-all')?.addEventListener('change', (e) => {
              for (const s of visible) {
                if (e.target.checked) checkedIds.add(s.id);
                else checkedIds.delete(s.id);
              }
              renderBoard();
            });
            rootBox.querySelectorAll('.ba-row-chk').forEach((chk) => {
              chk.addEventListener('change', () => {
                const sid = Number(chk.dataset.baId);
                if (chk.checked) checkedIds.add(sid);
                else checkedIds.delete(sid);
                renderBoard();
              });
            });

            rootBox.querySelector('#ba-apply-checked')?.addEventListener('click', () => {
              const target = rootBox.querySelector('#ba-bulk-target')?.value || activeBulkTarget;
              if (!target) return;
              for (const sid of checkedIds) {
                const st = allStudents.find((x) => x.id === sid);
                if (st && st.grade_class !== target) stagedMap.set(sid, target);
                else stagedMap.delete(sid);
              }
              checkedIds.clear();
              renderBoard();
            });

            rootBox.querySelectorAll('[data-ba-row-select]').forEach((sel) => {
              sel.addEventListener('change', () => {
                const sid = Number(sel.dataset.baRowSelect);
                const val = sel.value;
                if (val) stagedMap.set(sid, val);
                else stagedMap.delete(sid);
                renderBoard();
              });
            });

            rootBox.querySelector('#ba-save-all')?.addEventListener('click', async () => {
              if (stagedMap.size === 0) return;
              const updates = Array.from(stagedMap.entries()).map(([id, grade_class]) => ({
                id,
                grade_class,
              }));
              try {
                const res = await apiFetch('/api/librarian/students/batch-classes', {
                  method: 'POST',
                  body: { updates },
                });
                showToast(t('settings_excel_done', { count: res.updated_count || updates.length }));
                close();
                await load();
              } catch (err) {
                const errEl = rootBox.querySelector('#ba-err');
                if (errEl) {
                  errEl.textContent = err.message;
                  errEl.style.display = 'block';
                } else {
                  showToast(err.message, true);
                }
              }
            });
          };

          renderBoard();
        },
      });
    }

    function openClassLibraryVisitModal(initialGradeClass = '', existingVisit = null) {
      const isEditing = Boolean(existingVisit && existingVisit.id);
      const classPoolRaw =
        classDirectory && classDirectory.length > 0
          ? classDirectory
          : (overview?.classes || []).map((name) => ({ grade_class: name, student_count: 0, teachers: [] }));
      const classPool = classPoolRaw.map((c) => {
        const stuCount =
          c.student_count !== undefined
            ? Number(c.student_count) || 0
            : (overview?.students || []).filter(
                (st) => String(st.grade_class || '').toLowerCase() === String(c.grade_class || '').toLowerCase()
              ).length;
        const teacherNames = (c.teachers || []).map((tc) => tc.full_name).filter(Boolean).join(', ');
        return {
          ...c,
          student_count: stuCount,
          teacher_names: teacherNames,
        };
      });

      const effectiveInitialClass = existingVisit ? existingVisit.grade_class : initialGradeClass;
      let selectedClassObj = effectiveInitialClass
        ? classPool.find(
            (c) => String(c.grade_class || '').toLowerCase() === String(effectiveInitialClass || '').toLowerCase()
          ) || {
            grade_class: effectiveInitialClass,
            student_count: existingVisit ? Number(existingVisit.student_count) || 0 : 0,
            teacher_names: '',
          }
        : null;

      if (
        selectedClassObj &&
        selectedClassDetail &&
        String(selectedClassDetail.grade_class || '').toLowerCase() ===
          String(selectedClassObj.grade_class || '').toLowerCase()
      ) {
        selectedClassObj = {
          ...selectedClassObj,
          student_count: (selectedClassDetail.students || []).length,
        };
      }

      const teacherPool =
        (selectedClassDetail && selectedClassDetail.all_teachers) ||
        classDirTeachers ||
        (settings && settings.teachers) ||
        [];
      const findHomeroom = (clsName) =>
        teacherPool.find(
          (tc) => String(tc.grade_class || '').toLowerCase() === String(clsName || '').toLowerCase()
        );
      const homeroomMatch =
        isEditing && existingVisit.teacher_id
          ? teacherPool.find((tc) => Number(tc.id) === Number(existingVisit.teacher_id)) || null
          : isEditing
            ? null
            : selectedClassObj
              ? findHomeroom(selectedClassObj.grade_class)
              : null;
      const nowLocal = new Date();
      const localDateIso = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
      const localTimeHHMM = `${String(nowLocal.getHours()).padStart(2, '0')}:${String(nowLocal.getMinutes()).padStart(2, '0')}`;

      let photoCtrl = null;
      let cleanupDocListener = null;
      const isId = window.RabbitI18n.getLang() === 'id';

      openModal({
        title: isEditing
          ? t('lib_visit_modal_edit_title', { cls: existingVisit.grade_class })
          : selectedClassObj
            ? t('lib_visit_modal_title', { cls: selectedClassObj.grade_class })
            : t('lib_visit_btn'),
        wide: true,
        onClose: () => {
          if (photoCtrl) photoCtrl.stopStream();
          if (cleanupDocListener) cleanupDocListener();
        },
        bodyHtml: `
          <form id="lib-class-visit-form" class="form-grid">
            <div id="lv-err" class="form-error" style="display:none"></div>
            <div id="lv-hint-box" class="callout-info" style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:12px 14px;font-size:0.86rem;color:#14532d;">
              ${escapeHtml(t('lib_visit_hint', { count: selectedClassObj ? selectedClassObj.student_count : 0 }))}
            </div>

            ${
              isEditing
                ? `<div class="field"><label>${escapeHtml(t('lib_visit_lbl_class'))}</label><input class="input" type="text" disabled value="${escapeHtml(t('role_class_prefix', { cls: existingVisit.grade_class }))}" /></div>`
                : `
            <div class="field">
              <label for="lv-class-search">${escapeHtml(t('lib_visit_lbl_class'))}</label>
              <div class="student-combobox" id="lv-class-combobox">
                <div class="student-combobox-input-wrap">
                  <input
                    id="lv-class-search"
                    class="input"
                    type="text"
                    autocomplete="off"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded="false"
                    aria-controls="lv-class-suggest"
                    placeholder="${escapeHtml(t('lib_visit_ph_class_search'))}"
                    value="${selectedClassObj ? escapeHtml(t('role_class_prefix', { cls: selectedClassObj.grade_class })) : ''}"
                  />
                  <button
                    type="button"
                    id="lv-class-clear"
                    class="student-combobox-clear"
                    aria-label="${escapeHtml(t('lib_visit_btn_clear_class'))}"
                    style="display:${selectedClassObj ? 'inline-flex' : 'none'};"
                  >✕</button>
                </div>
                <div id="lv-class-suggest" class="student-suggest-list" role="listbox"></div>
              </div>
              <div id="lv-class-selected" class="student-selected-pill" style="display:${selectedClassObj ? 'flex' : 'none'};">
                ${
                  selectedClassObj
                    ? `✓ ${escapeHtml(t('lib_visit_class_selected'))}: ${escapeHtml(t('role_class_prefix', { cls: selectedClassObj.grade_class }))} (${selectedClassObj.student_count} ${isId ? 'siswa' : 'students'})`
                    : ''
                }
              </div>
            </div>
            `
            }

            <div class="form-row-2">
              <div class="field">
                <label for="lv-date">${escapeHtml(t('lib_visit_lbl_date'))}</label>
                <input id="lv-date" class="input" type="date" required value="${escapeHtml(isEditing ? existingVisit.visit_date || localDateIso : localDateIso)}" />
              </div>
              <div class="field">
                <label for="lv-time">${escapeHtml(t('lib_visit_lbl_time'))}</label>
                <input id="lv-time" class="input" type="time" required value="${escapeHtml(isEditing ? existingVisit.visit_time || localTimeHHMM : localTimeHHMM)}" />
              </div>
            </div>

            <div class="field">
              <label for="lv-teacher">${escapeHtml(t('lib_visit_lbl_teacher'))}</label>
              <select id="lv-teacher" class="select">
                <option value="">${escapeHtml(t('lib_visit_no_teacher'))}</option>
                ${teacherPool
                  .map(
                    (tc) => `<option value="${tc.id}" ${homeroomMatch && Number(homeroomMatch.id) === Number(tc.id) ? 'selected' : ''}>${escapeHtml(tc.full_name)}${tc.grade_class ? ` (${escapeHtml(tc.grade_class)})` : ''}</option>`
                  )
                  .join('')}
              </select>
            </div>

            ${renderPhotoCaptureMarkup({
              prefix: 'lv-photo',
              label: t('lib_visit_lbl_photo'),
              initialImage: isEditing ? existingVisit.activity_photo || '' : '',
            })}
            <div class="field">
              <label for="lv-notes">${escapeHtml(t('lib_visit_lbl_notes'))}</label>
              <textarea id="lv-notes" class="textarea" maxlength="600" placeholder="${escapeHtml(t('lib_visit_ph_notes'))}">${escapeHtml(isEditing ? existingVisit.notes || '' : '')}</textarea>
            </div>
            ${
              !isEditing
                ? `
            <label style="display:flex;align-items:center;gap:8px;font-size:0.85rem;color:var(--text-muted);cursor:pointer;">
              <input type="checkbox" id="lv-open-receipt" checked />
              <span>${escapeHtml(isId ? 'Buka Struk Kunjungan (siap bagikan) setelah disimpan' : 'Open Visit Receipt after saving')}</span>
            </label>
            `
                : ''
            }
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t(isEditing ? 'lib_visit_btn_update' : 'lib_visit_btn_save'))}</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          photoCtrl = bindPhotoCaptureControls(body, {
            prefix: 'lv-photo',
            initialImage: isEditing ? existingVisit.activity_photo || '' : '',
          });
          const errBox = body.querySelector('#lv-err');
          const combobox = body.querySelector('#lv-class-combobox');
          const searchInput = body.querySelector('#lv-class-search');
          const clearBtn = body.querySelector('#lv-class-clear');
          const suggestBox = body.querySelector('#lv-class-suggest');
          const selectedPill = body.querySelector('#lv-class-selected');
          const teacherSelect = body.querySelector('#lv-teacher');
          const hintBox = body.querySelector('#lv-hint-box');

          let classMatches = [];
          let activeIdx = 0;

          if (!isEditing && combobox && searchInput && clearBtn && suggestBox && selectedPill) {
            const closeSuggest = () => {
              suggestBox.classList.remove('open');
              searchInput.setAttribute('aria-expanded', 'false');
            };

            const updateSelectedUi = () => {
              clearBtn.style.display = searchInput.value ? 'inline-flex' : 'none';
              if (selectedClassObj) {
                selectedPill.style.display = 'flex';
                selectedPill.textContent = `✓ ${t('lib_visit_class_selected')}: ${t('role_class_prefix', { cls: selectedClassObj.grade_class })} (${selectedClassObj.student_count} ${isId ? 'siswa' : 'students'})`;
                if (hintBox) {
                  hintBox.textContent = t('lib_visit_hint', { count: selectedClassObj.student_count });
                }
              } else {
                selectedPill.style.display = 'none';
                selectedPill.textContent = '';
                if (hintBox) {
                  hintBox.textContent = t('lib_visit_hint', { count: 0 });
                }
              }
            };

            const selectClass = (clsObj) => {
              selectedClassObj = clsObj;
              searchInput.value = t('role_class_prefix', { cls: clsObj.grade_class });
              errBox.style.display = 'none';
              updateSelectedUi();
              closeSuggest();
              const matchedTc = findHomeroom(clsObj.grade_class);
              if (teacherSelect) {
                teacherSelect.value = matchedTc ? String(matchedTc.id) : '';
              }
            };

            const filterClassesForSuggest = (rawQuery) => {
              const q = String(rawQuery || '').trim().toLowerCase().replace(/^kelas\s+/i, '');
              if (!q) return classPool.slice(0, 12);
              return classPool
                .map((c) => {
                  const clsLower = String(c.grade_class || '').toLowerCase();
                  const tLower = String(c.teacher_names || '').toLowerCase();
                  let score = 0;
                  if (clsLower === q) score = 100;
                  else if (clsLower.startsWith(q)) score = 80;
                  else if (clsLower.includes(q)) score = 60;
                  else if (tLower.includes(q)) score = 40;
                  return { c, score };
                })
                .filter((x) => x.score > 0)
                .sort((a, b) => b.score - a.score || a.c.grade_class.localeCompare(b.c.grade_class))
                .slice(0, 12)
                .map((x) => x.c);
            };

            const renderSuggest = (rawQuery) => {
              const trimmed = String(rawQuery || '').trim().replace(/^kelas\s+/i, '');
              classMatches = filterClassesForSuggest(trimmed);
              activeIdx = 0;
              if (!classMatches.length) {
                suggestBox.innerHTML = `<div class="student-suggest-empty">${escapeHtml(t('lib_visit_empty_class_suggest'))}</div>`;
              } else {
                suggestBox.innerHTML = classMatches
                  .map(
                    (c, idx) => `
                  <button
                    type="button"
                    class="student-suggest-item ${idx === activeIdx ? 'is-active' : ''}"
                    role="option"
                    data-cls-name="${escapeHtml(c.grade_class)}"
                  >
                    <span class="student-suggest-name">${highlightMatch(t('role_class_prefix', { cls: c.grade_class }), trimmed)}${c.teacher_names ? ` <small style="font-weight:400;color:var(--text-muted);">· ${highlightMatch(c.teacher_names, trimmed)}</small>` : ''}</span>
                    <span class="student-suggest-class">${c.student_count} ${isId ? 'siswa' : 'students'}</span>
                  </button>
                `
                  )
                  .join('');

                suggestBox.querySelectorAll('.student-suggest-item').forEach((btn) => {
                  btn.addEventListener('click', () => {
                    const picked = classPool.find((c) => c.grade_class === btn.dataset.clsName);
                    if (picked) selectClass(picked);
                  });
                });
              }
              suggestBox.classList.add('open');
              searchInput.setAttribute('aria-expanded', 'true');
            };

            const setActiveItem = (nextIdx) => {
              const items = suggestBox.querySelectorAll('.student-suggest-item');
              if (!items.length) return;
              activeIdx = (nextIdx + items.length) % items.length;
              items.forEach((el, idx) => el.classList.toggle('is-active', idx === activeIdx));
              items[activeIdx].scrollIntoView({ block: 'nearest' });
            };

            searchInput.addEventListener('focus', () => {
              if (!selectedClassObj) {
                renderSuggest(searchInput.value);
              }
            });

            searchInput.addEventListener('click', () => {
              if (!selectedClassObj) {
                renderSuggest(searchInput.value);
              }
            });

            searchInput.addEventListener('input', () => {
              const expectedLabel = selectedClassObj
                ? t('role_class_prefix', { cls: selectedClassObj.grade_class })
                : '';
              if (searchInput.value !== expectedLabel) {
                selectedClassObj = null;
              }
              updateSelectedUi();
              renderSuggest(searchInput.value);
            });

            searchInput.addEventListener('keydown', (e) => {
              if (!suggestBox.classList.contains('open')) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  renderSuggest(searchInput.value);
                }
                return;
              }
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveItem(activeIdx + 1);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveItem(activeIdx - 1);
              } else if (e.key === 'Enter' && classMatches.length) {
                e.preventDefault();
                const picked = classMatches[activeIdx] || classMatches[0];
                if (picked) selectClass(picked);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                closeSuggest();
              }
            });

            clearBtn.addEventListener('click', () => {
              selectedClassObj = null;
              searchInput.value = '';
              updateSelectedUi();
              renderSuggest('');
              searchInput.focus();
            });

            const onDocPointer = (ev) => {
              if (!combobox.contains(ev.target)) {
                closeSuggest();
              }
            };
            document.addEventListener('pointerdown', onDocPointer);
            cleanupDocListener = () => document.removeEventListener('pointerdown', onDocPointer);
          }

          body.querySelector('#lib-class-visit-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            const teacherVal = body.querySelector('#lv-teacher').value;
            const payload = {
              teacher_id: teacherVal ? Number(teacherVal) : null,
              visit_date: body.querySelector('#lv-date').value,
              visit_time: body.querySelector('#lv-time').value,
              notes: body.querySelector('#lv-notes').value,
              activity_photo: photoCtrl ? photoCtrl.getPhoto() : '',
            };
            try {
              if (isEditing) {
                await apiFetch(`/api/librarian/library-visits/${existingVisit.id}`, {
                  method: 'PATCH',
                  body: payload,
                });
                showToast(t('lib_visit_toast_updated'));
                close();
                if (selectedClassName) {
                  selectedClassDetail = await apiFetch(
                    `/api/librarian/classes/${encodeURIComponent(selectedClassName)}`
                  );
                }
                await load();
                return;
              }

              let targetClass = selectedClassObj ? selectedClassObj.grade_class : '';
              if (!targetClass && classMatches.length === 1) {
                targetClass = classMatches[0].grade_class;
              }
              if (!targetClass) {
                errBox.textContent = t('lib_visit_err_pick_class');
                errBox.style.display = 'block';
                searchInput?.focus();
                return;
              }
              const shouldOpenReceipt = Boolean(body.querySelector('#lv-open-receipt')?.checked);
              const res = await apiFetch(
                `/api/librarian/classes/${encodeURIComponent(targetClass)}/library-visit`,
                {
                  method: 'POST',
                  body: payload,
                }
              );
              showToast(t('lib_visit_toast_saved', { cls: targetClass, count: res.attendees_recorded || 0 }));
              close();
              if (selectedClassName && selectedClassName.toLowerCase() === targetClass.toLowerCase()) {
                selectedClassDetail = await apiFetch(
                  `/api/librarian/classes/${encodeURIComponent(selectedClassName)}`
                );
              }
              await load();
              if (shouldOpenReceipt && res.visit && window.RabbitReceipts) {
                window.RabbitReceipts.openReceiptModal({
                  type: 'library_visit',
                  visit: res.visit,
                  user,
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
        if (clanStatusFilter === 'joined' && (s.is_elementary || !s.clan_id)) {
          return false;
        }
        if (clanStatusFilter === 'solo' && (s.is_elementary || Boolean(s.clan_id))) {
          return false;
        }
        return true;
      });
    }

    function draw() {
      const { summary, classes, recent_logs } = overview;
      const students = filteredStudents();
      const unreviewedFeedCount = recent_logs.filter(
        (l) => !l.librarian_note && !l.librarian_reaction
      ).length;

      const navItems = [
        { id: 'roster', icon: 'users', label: t('nav_roster_short'), badge: overview.students.length },
        { id: 'classes', icon: 'school', label: t('nav_classes_short'), badge: classDirectory.length },
        { id: 'feed', icon: 'message', label: t('nav_lib_feed_short'), badge: unreviewedFeedCount > 0 ? unreviewedFeedCount : recent_logs.length },
        { id: 'rankings', icon: 'trophy', label: t('lib_tab_rankings') },
        { id: 'settings', icon: 'settings', label: t('tab_settings') },
      ];
      const isRosterTab = activeTab === 'roster';
      const featureItems = [
        isRosterTab
          ? { id: 'log-library-reading', icon: 'bookOpen', label: t('lib_roster_log_clean_btn'), accent: true }
          : { id: 'class-library-visit', icon: 'school', label: t('lib_visit_btn'), accent: true },
        { id: 'export-xlsx', icon: 'download', label: t('btn_export_excel') },
        { id: 'export-csv', icon: 'file', label: t('btn_export_csv') },
      ];

      const topReaders = (overview.rankings?.school_top_points || overview.rankings?.school_top_pages || []).slice(0, 3);
      const rightRailHtml = `
        ${renderRightProfileCard(user, `${t('role_librarian')} · ${settings.school_name}`, [
          { value: summary.total_students, label: t('kpi_club_members') },
          { value: summary.books_finished, label: t('kpi_books_finished') },
        ])}
        ${renderRightProgressCard({
          title: t('rail_lib_pulse'),
          subtitle: t('rail_active_ratio', {
            active: summary.active_this_week,
            total: summary.total_students,
          }),
          value: summary.active_this_week,
          max: summary.total_students || 1,
          barLabel: t('sub_reading_logs', { count: summary.logs_this_week }),
        })}
        ${
          topReaders.length
            ? `
          <div class="card rail-card">
            <div class="rail-card-head">
              <h4 class="section-heading-row">${svgIcon('trophy', 16)} <span>${escapeHtml(t('rail_top_readers'))}</span></h4>
            </div>
            <div class="rail-mini-list">
              ${topReaders
                .map(
                  (r, idx) => `
                <div class="rail-mini-row">
                  <span class="wall-rank-pill ${idx < 3 ? `top-${idx + 1}` : ''}">${idx === 0 ? svgIcon('trophy', 13) : `#${idx + 1}`}</span>
                  ${renderAvatarDot(r.full_name, r.avatar_color, r.avatar_image)}
                  <div class="rail-mini-info">
                    <strong>${escapeHtml(r.full_name)}</strong>
                    <small>${escapeHtml(t('role_class_prefix', { cls: r.grade_class }))} · ${escapeHtml(t('rank_unit_points', { count: r.points || 0 }))} · ${escapeHtml(t('rank_unit_pages', { count: r.pages_read || 0 }))}</small>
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

      const openLibFabChooserModal = () => {
        openModal({
          title: t('m_fab_library'),
          bodyHtml: `
            <div style="display:grid;gap:10px;">
              <button type="button" class="btn btn-primary" id="m-fab-lib-reading" style="justify-content:flex-start;padding:13px 16px;">
                ${svgIcon('bookOpen', 18)} <span>${escapeHtml(t('lib_roster_log_clean_btn'))}</span>
              </button>
              <button type="button" class="btn btn-secondary" id="m-fab-lib-visit" style="justify-content:flex-start;padding:13px 16px;">
                ${svgIcon('school', 18)} <span>${escapeHtml(t('lib_visit_btn'))}</span>
              </button>
            </div>
          `,
          onMount: (body, close) => {
            body.querySelector('#m-fab-lib-reading')?.addEventListener('click', () => {
              close();
              openLibraryReadingModal();
            });
            body.querySelector('#m-fab-lib-visit')?.addEventListener('click', () => {
              close();
              openClassLibraryVisitModal(selectedClassName || '');
            });
          },
        });
      };

      const renderRosterSectionHtml = () => `
            <div class="section-header" style="margin-bottom:10px;">
              <div>
                <h2 class="section-title section-heading-row">${svgIcon('users', 20)} <span>${escapeHtml(t('lib_roster_title'))}</span></h2>
                <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('lib_roster_sub'))}</p>
              </div>
            </div>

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
              <select id="roster-clan-status" class="select">
                <option value="all" ${clanStatusFilter === 'all' ? 'selected' : ''}>${escapeHtml(t('lib_roster_clan_all'))}</option>
                <option value="joined" ${clanStatusFilter === 'joined' ? 'selected' : ''}>${escapeHtml(t('lib_roster_clan_joined'))}</option>
                <option value="solo" ${clanStatusFilter === 'solo' ? 'selected' : ''}>${escapeHtml(t('lib_roster_clan_solo'))}</option>
              </select>
            </div>

            <div class="card table-wrap">
              ${
                students.length === 0
                  ? `<div class="empty-state"><h4>${escapeHtml(t('empty_roster_title'))}</h4><p>${escapeHtml(t('empty_roster_desc'))}</p></div>`
                  : isMobile
                    ? `
                <div style="display:grid;gap:10px;padding:12px;">
                  ${students
                    .map((s) => {
                      const b = s.current_book;
                      const pct = b ? Math.min(100, Math.round((b.current_page / b.total_pages) * 100)) : 0;
                      return `
                        <div class="card card-pad" style="padding:12px 14px;">
                          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
                            ${renderAvatarDot(s.full_name, s.avatar_color, s.avatar_image)}
                            <div style="min-width:0;flex:1;">
                              <div style="font-weight:700;font-size:0.94rem;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">${escapeHtml(s.full_name)} ${renderMedalBadge(s.medal, 'sm')} ${
                                !s.is_elementary
                                  ? s.clan_name
                                    ? `<span class="badge" style="background:${escapeHtml(s.clan_badge_color || '#1F4D3A')}18;color:${escapeHtml(s.clan_badge_color || '#1F4D3A')};">${svgIcon('shield', 11)} ${escapeHtml(s.clan_name)}</span>`
                                    : `<span class="badge badge-neutral">Solo</span>`
                                  : ''
                              }</div>
                              <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(t('role_class_prefix', { cls: s.grade_class }))} · @${escapeHtml(s.username)}</div>
                            </div>
                            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                              <span class="badge badge-green">${svgIcon('award', 11)} ${escapeHtml(t('rank_unit_points', { count: s.stats.points || 0 }))}</span>
                              <span class="badge ${s.stats.streak_days > 0 ? 'badge-orange' : 'badge-neutral'}">${s.stats.streak_days}d</span>
                            </div>
                          </div>
                          ${
                            b
                              ? `<div style="font-size:0.82rem;font-weight:600;margin-bottom:6px;">${escapeHtml(b.title)} <span style="color:var(--text-muted);">(${b.current_page}/${b.total_pages} · ${pct}%)</span></div>`
                              : `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:6px;">${escapeHtml(t('no_books_yet'))}</div>`
                          }
                          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                            <button type="button" class="btn btn-primary btn-sm" data-roster-log-student="${s.id}">
                              ${svgIcon('bookOpen', 13)} <span>${escapeHtml(t('lib_roster_row_log_btn'))}</span>
                            </button>
                            <button type="button" class="btn btn-secondary btn-sm" data-view-student="${s.id}">
                              ${escapeHtml(t('btn_view_journal'))}
                            </button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              `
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
                                ${renderAvatarDot(s.full_name, s.avatar_color, s.avatar_image)}
                                <div>
                                  <div style="font-weight:700;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">${escapeHtml(s.full_name)} ${renderMedalBadge(s.medal, 'sm')} ${
                                    !s.is_elementary
                                      ? s.clan_name
                                        ? `<span class="badge" style="background:${escapeHtml(s.clan_badge_color || '#1F4D3A')}18;color:${escapeHtml(s.clan_badge_color || '#1F4D3A')};">${svgIcon('shield', 11)} ${escapeHtml(s.clan_name)}</span>`
                                        : `<span class="badge badge-neutral">Solo</span>`
                                      : ''
                                  }</div>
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
                              <div style="margin-top:3px;"><span class="badge badge-green" style="font-size:0.72rem;">${svgIcon('award', 11)} ${escapeHtml(t('rank_unit_points', { count: s.stats.points || 0 }))}</span></div>
                            </td>
                            <td>
                              <span class="badge ${s.stats.streak_days > 0 ? 'badge-orange' : 'badge-neutral'}">
                                ${s.stats.streak_days}d
                              </span>
                            </td>
                            <td style="font-size:0.85rem;color:var(--text-muted);">
                              ${s.stats.last_log_date ? escapeHtml(formatDate(s.stats.last_log_date)) : escapeHtml(t('never'))}
                            </td>
                            <td style="text-align:right;white-space:nowrap;">
                              <div style="display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                                <button type="button" class="btn btn-primary btn-sm" data-roster-log-student="${s.id}">
                                  ${svgIcon('bookOpen', 13)} <span>${escapeHtml(t('lib_roster_row_log_btn'))}</span>
                                </button>
                                <button type="button" class="btn btn-secondary btn-sm" data-view-student="${s.id}">
                                  ${escapeHtml(t('btn_view_journal'))}
                                </button>
                              </div>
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
      `;

      const renderClassesSectionHtml = () => {
                    if (selectedClassName && selectedClassDetail) {
                      const d = selectedClassDetail;
                      return `
                        <section style="display:grid;gap:18px;">
                          <div>
                            <button type="button" class="btn btn-secondary btn-sm" id="btn-class-back">← ${escapeHtml(t('lib_classes_back'))}</button>
                          </div>

                          <div class="card card-pad class-detail-head">
                            <div class="section-header" style="margin-bottom:8px;">
                              <div>
                                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                  <h2 class="section-title">${escapeHtml(t('role_class_prefix', { cls: d.grade_class }))}</h2>
                                  <span class="badge ${d.is_elementary ? 'badge-orange' : 'badge-green'}">${escapeHtml(d.is_elementary ? t('lib_class_sd_tag') : t('lib_class_sec_tag'))}</span>
                                </div>
                                ${
                                  d.teachers && d.teachers.length
                                    ? `<p style="margin-top:6px;font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('lib_classes_homeroom'))} <strong>${escapeHtml(d.teachers.map((tc) => tc.full_name).join(', '))}</strong></p>`
                                    : d.is_elementary
                                      ? `<p style="margin-top:6px;font-size:0.86rem;color:var(--text-muted);">${escapeHtml(t('lib_classes_no_teacher'))}</p>`
                                      : ''
                                }
                              </div>
                              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                                <span class="badge badge-neutral">${escapeHtml(t('lib_classes_students_title', { count: (d.students || []).length }))}</span>
                                ${(d.carts || []).map((ct) => `<span class="badge badge-library">${escapeHtml(ct.name)} (${ct.book_count})</span>`).join('')}
                                <button type="button" class="btn btn-primary btn-sm" id="btn-class-library-visit">
                                  ${svgIcon('award', 14)} <span>${escapeHtml(t('lib_visit_btn'))}</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          <div class="card card-pad">
                            <div class="section-header" style="margin-bottom:12px;">
                              <h3 class="section-title section-heading-row">${svgIcon('award', 18)} <span>${escapeHtml(t('lib_visit_section_title'))}</span></h3>
                              <span class="badge badge-green">${escapeHtml(t('lib_visit_stat', { count: (d.library_visits || []).length }))}</span>
                            </div>
                            ${
                              (d.library_visits || []).length === 0
                                ? `<p style="color:var(--text-muted);font-size:0.9rem;">${escapeHtml(t('lib_visit_empty'))}</p>`
                                : `
                              <div class="journal-list">
                                ${d.library_visits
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
                                              <span>${escapeHtml(v.teacher_name ? `${t('lib_visit_lbl_teacher').split('(')[0].trim()}: ${v.teacher_name}` : t('lib_visit_no_teacher'))}</span>
                                              <span class="badge badge-green">${escapeHtml(t('lib_visit_participants', { count: v.student_count || 0 }))}</span>
                                              <span class="badge badge-orange">+15 pts</span>
                                            </div>
                                          </div>
                                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                            <button type="button" class="btn btn-secondary btn-sm" data-class-visit-edit="${v.id}">
                                              ${svgIcon('camera', 13)} <span>${escapeHtml(t('lib_visit_edit_btn'))}</span>
                                            </button>
                                            <button type="button" class="btn btn-secondary btn-sm" data-class-visit-receipt="${v.id}">
                                              ${svgIcon('file', 13)} <span>${escapeHtml(t('lib_visit_receipt_btn'))}</span>
                                            </button>
                                            <button type="button" class="btn btn-ghost btn-sm" data-class-visit-del="${v.id}" style="color:var(--danger);">
                                              ${escapeHtml(t('t_btn_del_session'))}
                                            </button>
                                          </div>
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
                          </div>

                          ${
                            d.is_elementary
                              ? `
                            <div class="card card-pad">
                              <h3 class="section-title section-heading-row" style="margin-bottom:14px;">${svgIcon('megaphone', 18)} <span>${escapeHtml(t('lib_classes_sd_sessions_title'))}</span></h3>
                              ${
                                (d.sessions || []).length === 0
                                  ? `<p style="color:var(--text-muted);font-size:0.9rem;">${escapeHtml(t('lib_classes_sd_sessions_empty'))}</p>`
                                  : `
                                <div class="journal-list">
                                  ${d.sessions
                                    .map(
                                      (s) => `
                                    <article class="card journal-card">
                                      <div class="book-card-row">
                                        ${renderBookThumb(s.cover_image, s.book_title, true)}
                                        <div style="flex:1;min-width:0;">
                                          <div class="journal-head">
                                            <div>
                                              <div class="journal-book">${escapeHtml(s.book_title)}${s.book_author ? ` · ${escapeHtml(s.book_author)}` : ''}</div>
                                              <div class="journal-meta">
                                                <span>${escapeHtml(formatDate(s.log_date))}</span>
                                                <span>·</span>
                                                <span>${escapeHtml(s.student_name)}</span>
                                                <span class="badge badge-orange">${escapeHtml(t('t_badge_teacher_readaloud', { count: s.present_count || 0 }))}</span>
                                              </div>
                                            </div>
                                            <button type="button" class="btn btn-secondary btn-sm" data-class-session-fb="${s.id}">
                                              ${escapeHtml(s.librarian_note || s.librarian_reaction ? t('btn_edit_note') : t('btn_encourage'))}
                                            </button>
                                          </div>
                                          <p class="journal-reflection">${escapeHtml(s.reflection || t('logged_no_note'))}</p>
                                          ${
                                            s.librarian_note || s.librarian_reaction
                                              ? `
                                            <div class="librarian-reply">
                                              <div class="librarian-reply-label">${escapeHtml(s.librarian_reaction || '') || svgIcon('book', 14)} ${escapeHtml(t('librarian_note_label'))}</div>
                                              <div>${escapeHtml(s.librarian_note)}</div>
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
                            </div>
                          `
                              : ''
                          }

                          <div class="card card-pad">
                            <h3 class="section-title section-heading-row" style="margin-bottom:14px;">${svgIcon('users', 18)} <span>${escapeHtml(t('lib_classes_students_title', { count: (d.students || []).length }))}</span></h3>
                            ${
                              (d.students || []).length === 0
                                ? `<p style="color:var(--text-muted);">${escapeHtml(t('lib_class_no_students'))}</p>`
                                : `
                              <div class="rank-list">
                                ${d.students
                                  .map((st) => {
                                    const b = st.current_book;
                                    const pct = b ? Math.min(100, Math.round((b.current_page / b.total_pages) * 100)) : 0;
                                    return `
                                      <button type="button" class="rank-row class-student-btn" data-class-view-student="${st.id}">
                                        ${renderAvatarDot(st.full_name, st.avatar_color, st.avatar_image)}
                                        <div style="flex:1;min-width:0;text-align:left;">
                                          <div class="rank-name-row">
                                            <strong>${escapeHtml(st.full_name)}</strong>
                                            ${renderMedalBadge(st.medal, 'sm')}
                                            <span style="font-size:0.78rem;color:var(--text-muted);">@${escapeHtml(st.username)}</span>
                                            ${
                                              !d.is_elementary
                                                ? st.clan
                                                  ? `<span class="badge" style="background:${escapeHtml(st.clan.badge_color || '#1F4D3A')}18;color:${escapeHtml(st.clan.badge_color || '#1F4D3A')};">${svgIcon('shield', 12)} ${escapeHtml(st.clan.name)}</span>`
                                                  : `<span class="badge badge-neutral">${escapeHtml(t('lib_classes_no_clan'))}</span>`
                                                : ''
                                            }
                                          </div>
                                          <div class="clan-sub-line">
                                            ${
                                              b
                                                ? `<span>${svgIcon('book', 12)} ${escapeHtml(b.title)} (${b.current_page}/${b.total_pages} · ${pct}%)</span>`
                                                : `<span>${escapeHtml(t('no_books_yet'))}</span>`
                                            }
                                            <span>·</span>
                                            <span>${escapeHtml(t('rank_unit_books', { count: st.stats.books_finished }))}</span>
                                            <span>·</span>
                                            <span>${escapeHtml(t('rank_unit_pages', { count: st.stats.total_pages_logged }))}</span>
                                          </div>
                                        </div>
                                        <span class="btn btn-secondary btn-sm">${escapeHtml(t('btn_view_journal'))}</span>
                                      </button>
                                    `;
                                  })
                                  .join('')}
                              </div>
                            `
                            }
                          </div>
                        </section>
                      `;
                    }

                    const qCls = classSearchQuery.trim().toLowerCase();
                    const visibleClasses = classDirectory.filter((c) => {
                      if (classLevelFilter === 'sd' && !c.is_elementary) return false;
                      if (classLevelFilter === 'sec' && c.is_elementary) return false;
                      if (!qCls) return true;
                      const tNames = (c.teachers || []).map((tc) => tc.full_name.toLowerCase()).join(' ');
                      return c.grade_class.toLowerCase().includes(qCls) || tNames.includes(qCls);
                    });

                    return `
                      <section>
                        <div class="section-header" style="margin-bottom:10px;">
                          <div>
                            <h2 class="section-title section-heading-row">${svgIcon('school', 20)} <span>${escapeHtml(t('lib_classes_title'))}</span></h2>
                            <p style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(t('lib_classes_sub'))}</p>
                          </div>
                        </div>

                        <div class="filter-bar">
                          <input id="lib-classes-search" class="input" type="search" placeholder="${escapeHtml(t('lib_classes_search_ph'))}" value="${escapeHtml(classSearchQuery)}" />
                          <select id="lib-classes-level" class="select">
                            <option value="all" ${classLevelFilter === 'all' ? 'selected' : ''}>${escapeHtml(t('lib_classes_filter_all'))}</option>
                            <option value="sd" ${classLevelFilter === 'sd' ? 'selected' : ''}>${escapeHtml(t('lib_classes_filter_sd'))}</option>
                            <option value="sec" ${classLevelFilter === 'sec' ? 'selected' : ''}>${escapeHtml(t('lib_classes_filter_sec'))}</option>
                          </select>
                        </div>

                        ${
                          visibleClasses.length === 0
                            ? `<div class="card empty-state"><p>${escapeHtml(t('lib_classes_empty'))}</p></div>`
                            : `
                          <div class="class-dir-grid">
                            ${visibleClasses
                              .map(
                                (c) => `
                              <div class="card class-dir-card ${c.is_active ? 'is-active' : 'is-inactive'}" data-open-class="${escapeHtml(c.grade_class)}" role="button" tabindex="0" style="cursor:pointer;">
                                <div class="class-dir-top">
                                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                    <strong class="class-dir-name">${escapeHtml(t('role_class_prefix', { cls: c.grade_class }))}</strong>
                                    <span class="badge ${c.is_elementary ? 'badge-orange' : 'badge-green'}">${escapeHtml(c.is_elementary ? t('lib_class_sd_tag') : t('lib_class_sec_tag'))}</span>
                                  </div>
                                  <span class="badge ${c.is_active ? 'badge-success' : 'badge-neutral'}">
                                    ${escapeHtml(c.is_active ? t('lib_classes_active_badge') : t('lib_classes_inactive_badge'))}
                                  </span>
                                </div>
                                ${
                                  c.is_elementary
                                    ? `<div class="class-dir-teacher">${svgIcon('graduation', 14)} <span>${escapeHtml(c.teachers && c.teachers.length ? `${t('lib_classes_homeroom')} ${c.teachers.map((tc) => tc.full_name).join(', ')}` : t('lib_classes_no_teacher'))}</span></div>`
                                    : ''
                                }
                                <div class="class-dir-metrics">
                                  <span>${svgIcon('users', 13)} ${escapeHtml(t('lib_classes_active_students', { active: c.active_students_week, total: c.student_count }))}</span>
                                  <span>·</span>
                                  <span>${svgIcon('bookOpen', 13)} ${escapeHtml(t('rank_unit_pages', { count: c.pages_week }))}</span>
                                  ${c.is_elementary ? `<span>·</span><span>${escapeHtml(t('lib_classes_sessions_stat', { count: c.sessions_total }))}</span>` : ''}
                                  ${c.visits_total ? `<span>·</span><span>${escapeHtml(t('lib_visit_stat', { count: c.visits_total }))}</span>` : ''}
                                </div>
                                <div class="class-dir-foot" style="gap:8px;flex-wrap:wrap;">
                                  <span>${escapeHtml(t('lib_classes_last_activity'))} ${c.last_activity_date ? escapeHtml(formatDate(c.last_activity_date)) : escapeHtml(t('never'))}</span>
                                  <div style="display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;">
                                    <button type="button" class="btn btn-secondary btn-sm" data-quick-visit="${escapeHtml(c.grade_class)}">
                                      ${svgIcon('award', 13)} <span>${escapeHtml(t('lib_visit_btn'))}</span>
                                    </button>
                                    <span class="class-dir-open">${escapeHtml(t('btn_view_journal'))} →</span>
                                  </div>
                                </div>
                              </div>
                            `
                              )
                              .join('')}
                          </div>
                        `
                        }
                      </section>
                    `;
      };

      const renderFeedSectionHtml = () => {
                    const qFeed = feedSearchQuery.trim().toLowerCase();
                    const visibleFeedLogs = recent_logs.filter((l) => {
                      const isTeacherEntry = l.feed_type === 'teacher_session' || l.student_role === 'teacher';
                      if (feedRoleFilter === 'student' && isTeacherEntry) return false;
                      if (feedRoleFilter === 'teacher' && !isTeacherEntry) return false;
                      if (feedClassFilter !== 'all' && l.student_class !== feedClassFilter) return false;
                      const hasFeedback = Boolean(l.librarian_note || l.librarian_reaction);
                      if (feedStatusFilter === 'unreviewed' && hasFeedback) return false;
                      if (feedStatusFilter === 'reviewed' && !hasFeedback) return false;
                      if (!qFeed) return true;
                      return (
                        String(l.student_name || '').toLowerCase().includes(qFeed) ||
                        String(l.book_title || '').toLowerCase().includes(qFeed) ||
                        String(l.reflection || '').toLowerCase().includes(qFeed)
                      );
                    });

                    return `
            ${
              unreviewedFeedCount > 0 && feedStatusFilter !== 'unreviewed'
                ? `<div style="margin-bottom:10px;"><button type="button" class="badge badge-orange" id="lib-feed-unreviewed-chip" style="border:none;cursor:pointer;padding:6px 12px;">${svgIcon('sparkles', 13)} <span>${escapeHtml(t('lib_feed_unreviewed_pill', { count: unreviewedFeedCount }))}</span></button></div>`
                : ''
            }
            <div class="filter-bar">
              <input id="lib-feed-search" class="input" type="search" placeholder="${escapeHtml(t('feed_filter_search_ph'))}" value="${escapeHtml(feedSearchQuery)}" />
              <select id="lib-feed-role" class="select">
                <option value="all" ${feedRoleFilter === 'all' ? 'selected' : ''}>${escapeHtml(t('feed_filter_all_roles'))}</option>
                <option value="student" ${feedRoleFilter === 'student' ? 'selected' : ''}>${escapeHtml(t('feed_filter_role_student'))}</option>
                <option value="teacher" ${feedRoleFilter === 'teacher' ? 'selected' : ''}>${escapeHtml(t('feed_filter_role_teacher'))}</option>
              </select>
              <select id="lib-feed-class" class="select">
                <option value="all">${escapeHtml(t('feed_filter_all_classes'))}</option>
                ${classes
                  .map(
                    (c) => `<option value="${escapeHtml(c)}" ${feedClassFilter === c ? 'selected' : ''}>${escapeHtml(t('filter_class_item', { cls: c }))}</option>`
                  )
                  .join('')}
              </select>
              <select id="lib-feed-status" class="select">
                <option value="all" ${feedStatusFilter === 'all' ? 'selected' : ''}>${escapeHtml(t('feed_filter_all_status'))}</option>
                <option value="unreviewed" ${feedStatusFilter === 'unreviewed' ? 'selected' : ''}>${escapeHtml(t('feed_filter_unreviewed'))}</option>
                <option value="reviewed" ${feedStatusFilter === 'reviewed' ? 'selected' : ''}>${escapeHtml(t('feed_filter_reviewed'))}</option>
              </select>
            </div>

            <div class="journal-list">
              ${
                visibleFeedLogs.length === 0
                  ? `<div class="card empty-state"><h4>${escapeHtml(t('empty_feed_title'))}</h4><p>${escapeHtml(t('empty_feed_desc'))}</p></div>`
                  : visibleFeedLogs
                      .map(
                        (l) => `
                  <article class="card journal-card">
                    <div class="book-card-row">
                      ${renderBookThumb(l.book_cover_image, l.book_title, true)}
                      <div style="flex:1;min-width:0;">
                        <div class="journal-head">
                          <div class="student-cell">
                            ${renderAvatarDot(l.student_name, l.student_color, l.student_avatar_image)}
                            <div>
                              <div>
                                <strong>${escapeHtml(l.student_name)}</strong>
                                ${renderMedalBadge(l.student_medal, 'sm')}
                                ${
                                  l.feed_type === 'teacher_session' || l.student_role === 'teacher'
                                    ? `<span class="badge badge-orange" style="margin-left:4px;">${escapeHtml(t('role_teacher_prefix', { cls: l.student_class }))}</span>`
                                    : `<span class="badge badge-neutral" style="margin-left:4px;">${escapeHtml(t('role_class_prefix', { cls: l.student_class }))}</span>`
                                }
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
                        ${renderFeedNarrativeHtml(l)}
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
                        ${renderActivitySocialSection(l, user)}
                      </div>
                    </div>
                  </article>
                `
                      )
                      .join('')
              }
            </div>
          `;
      };

      const renderRankingsSectionHtml = () => {
                      const rk = overview.rankings || {};
                      const clans = overview.clans || [];
                      const sdClasses = rk.elementary_classes || [];
                      const classList = rk.class_rankings || [];
                      const activeClsObj =
                        classList.find((c) => c.grade_class === selectedRankClass) || classList[0] || null;
                      if (activeClsObj) selectedRankClass = activeClsObj.grade_class;
                      const studentLookup = new Map(
                        (overview.students || []).map((st) => [Number(st.id), st])
                      );

                      const sdBodyHtml = `<div id="lib-sd-board-mount">${renderElementaryGradeBoard({
                        classes: sdClasses,
                        byGrade: rk.elementary_by_grade || [],
                        mode: sdBoardMode,
                        selectedGrade: sdSelectedGrade,
                        modeAttr: 'data-lib-sd-mode',
                        gradeAttr: 'data-lib-sd-grade',
                      })}</div>`;

                      const inClassBodyHtml = !activeClsObj
                        ? `<p style="color:var(--text-muted);">${escapeHtml(t('lib_class_no_students'))}</p>`
                        : `
                            <div class="section-header" style="margin-bottom:14px;">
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
                              <span class="badge badge-green">${svgIcon('award', 13)} ${escapeHtml(t('rank_unit_points', { count: activeClsObj.total_points || 0 }))}</span>
                              <span class="badge badge-orange">${svgIcon('bookOpen', 13)} ${escapeHtml(t('rank_unit_pages', { count: activeClsObj.total_pages }))}</span>
                              <span class="badge badge-neutral">${escapeHtml(t('rank_unit_books', { count: activeClsObj.books_finished }))}</span>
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
                                      ? `<span class="wall-rank-pill top-1">${svgIcon('trophy', 14)}</span>`
                                      : `<span class="wall-rank-pill ${st.rank <= 3 ? `top-${st.rank}` : ''}">#${st.rank}</span>`;

                                  return `
                                    <div class="rank-row">
                                      <span class="wall-rank">${medal}</span>
                                      ${renderAvatarDot(st.full_name, st.avatar_color, st.avatar_image)}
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
                                              ? `<span style="font-size:0.8rem;color:var(--text-muted);display:inline-flex;align-items:center;gap:4px;">${svgIcon('book', 13)} ${escapeHtml(curBook.title)} (${curBook.current_page}/${curBook.total_pages})</span>`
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
                                        <span class="badge badge-green">${svgIcon('award', 13)} ${escapeHtml(t('rank_unit_points', { count: st.points || 0 }))}</span>
                                        <span class="badge badge-orange">${svgIcon('bookOpen', 13)} ${escapeHtml(t('rank_unit_pages', { count: st.pages_read }))}</span>
                                        <span class="badge badge-neutral">${escapeHtml(t('rank_unit_books', { count: st.books_finished }))}</span>
                                        <button type="button" class="btn btn-secondary btn-sm" data-rank-view-student="${st.id}">${escapeHtml(t('btn_view_journal'))}</button>
                                      </div>
                                    </div>
                                  `;
                                })
                                .join('')}
                            </div>
                          `;

                      const soloSecondary = overview.solo_secondary_students || [];
                      const soloBodyHtml =
                        soloSecondary.length === 0
                          ? `<div class="empty-state"><p>${escapeHtml(t('empty_roster_desc'))}</p></div>`
                          : `
                            <div class="rank-list">
                              ${soloSecondary
                                .map((st, idx) => {
                                  const rankNum = idx + 1;
                                  const curBook = st.current_book || null;
                                  return `
                                    <div class="rank-row">
                                      <span class="wall-rank"><span class="wall-rank-pill ${rankNum <= 3 ? `top-${rankNum}` : ''}">#${rankNum}</span></span>
                                      ${renderAvatarDot(st.full_name, st.avatar_color, st.avatar_image)}
                                      <div style="flex:1;min-width:0;">
                                        <div class="rank-name-row">
                                          <strong>${escapeHtml(st.full_name)}</strong>
                                          ${renderMedalBadge(st.medal, 'sm')}
                                          <span class="badge badge-neutral">${escapeHtml(st.grade_class)} · ${escapeHtml(st.school_unit || '')}</span>
                                          <span class="badge badge-neutral">Solo</span>
                                        </div>
                                        <div class="clan-sub-line">
                                          ${
                                            curBook
                                              ? `<span>${svgIcon('book', 12)} ${escapeHtml(curBook.title)} (${curBook.current_page}/${curBook.total_pages})</span>`
                                              : `<span>${escapeHtml(t('no_books_yet'))}</span>`
                                          }
                                          <span>·</span>
                                          <span>@${escapeHtml(st.username)}</span>
                                        </div>
                                      </div>
                                      <div class="sd-rank-badges">
                                        <span class="badge badge-green">${svgIcon('award', 13)} ${escapeHtml(t('rank_unit_points', { count: st.points || 0 }))}</span>
                                        <span class="badge badge-orange">${svgIcon('bookOpen', 13)} ${escapeHtml(t('rank_unit_pages', { count: st.total_pages_logged || 0 }))}</span>
                                        <span class="badge badge-neutral">${escapeHtml(t('rank_unit_books', { count: st.books_finished || 0 }))}</span>
                                        <button type="button" class="btn btn-secondary btn-sm" data-rank-view-student="${st.id}">${escapeHtml(t('btn_view_journal'))}</button>
                                      </div>
                                    </div>
                                  `;
                                })
                                .join('')}
                            </div>
                          `;

                      const schoolBodyHtml = renderDualStudentLeaderboards({
                        topByPoints: rk.school_top_points || rk.school_top_pages || [],
                        topByBooks: rk.school_top_books || [],
                        topByPages: rk.school_top_pages || [],
                      });

                      const clansBodyHtml =
                        clans.length === 0
                          ? `<div class="empty-state"><p>${escapeHtml(t('clan_empty_directory'))}</p></div>`
                          : `
                            <div class="clan-list">
                              ${clans
                                .map(
                                  (c) => `
                                <article class="card clan-card">
                                  ${renderClanEmblem(c.name, c.badge_color, c.avatar_image)}
                                  <div style="flex:1;min-width:0;">
                                    <div class="clan-card-head">
                                      <div>
                                        <div class="clan-name-line">
                                          <span class="clan-rank-tag">#${c.rank}</span>
                                          <strong>${escapeHtml(c.name)}</strong>
                                          ${renderMedalBadge(c.medal, 'md')}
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
                                      <span class="badge badge-green">${svgIcon('award', 13)} ${escapeHtml(t('rank_unit_points', { count: c.total_points || 0 }))}</span>
                                      <span class="badge badge-orange">${svgIcon('bookOpen', 13)} ${escapeHtml(t('rank_unit_pages', { count: c.total_pages }))}</span>
                                      <span class="badge badge-neutral">${escapeHtml(t('rank_unit_books', { count: c.total_books_finished }))}</span>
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
                          `;

                      return `
                        <section style="display:grid;gap:16px;">
                          <div class="section-header" style="margin-bottom:2px;">
                            <div>
                              <h2 class="section-title section-heading-row">${svgIcon('trophy', 20)} <span>${escapeHtml(t('lib_tab_rankings'))}</span></h2>
                            </div>
                            ${renderPeriodFilterPills(rankPeriod, 'data-rank-period')}
                          </div>

                          ${renderRankAccordion({
                            id: 'sd',
                            icon: 'school',
                            title: t('rank_sd_title'),
                            subtitle: t('rank_sd_sub'),
                            countBadge: `${sdClasses.length}`,
                            bodyHtml: sdBodyHtml,
                          })}

                          ${renderRankAccordion({
                            id: 'inclass',
                            icon: 'graduation',
                            title: t('lib_inclass_title'),
                            subtitle: t('lib_inclass_sub'),
                            countBadge: `${classList.length}`,
                            bodyHtml: inClassBodyHtml,
                          })}

                          ${renderRankAccordion({
                            id: 'school',
                            icon: 'trophy',
                            title: t('rank_title_school'),
                            subtitle: t('rank_sub_school'),
                            countBadge: `${(rk.school_top_pages || []).length}`,
                            bodyHtml: schoolBodyHtml,
                          })}

                          ${renderRankAccordion({
                            id: 'solo',
                            icon: 'user',
                            title: t('lib_solo_sec_title'),
                            subtitle: t('lib_solo_sec_sub'),
                            countBadge: `${soloSecondary.length}`,
                            bodyHtml: soloBodyHtml,
                          })}

                          ${renderRankAccordion({
                            id: 'clans',
                            icon: 'shield',
                            title: t('lib_clan_mod_title', { count: clans.length }),
                            subtitle: t('lib_clan_mod_sub'),
                            countBadge: `${clans.length}`,
                            bodyHtml: clansBodyHtml,
                          })}

                          ${renderRankAccordion({
                            id: 'teachers',
                            icon: 'award',
                            title: t('rank_lib_teachers_title'),
                            subtitle: t('rank_lib_teachers_desc'),
                            countBadge: `${(rk.teacher_rankings || []).length}`,
                            bodyHtml: renderTeacherLeaderboardList({
                              teachers: rk.teacher_rankings || [],
                            }),
                          })}
                        </section>
                      `;
      };

      const renderSettingsSectionHtml = () => {
        const clubCardBody = `
          <form id="profile-name-form" class="form-grid" style="margin-bottom:16px;">
            <div class="field">
              <label for="my-full-name">${escapeHtml(t('lbl_display_name'))}</label>
              <input id="my-full-name" class="input" type="text" required maxlength="80" value="${escapeHtml(user.full_name)}" />
            </div>
            <div><button type="submit" class="btn btn-primary btn-sm">${escapeHtml(t('btn_save_name'))}</button></div>
          </form>
          <form id="club-settings-form" class="form-grid">
            <div class="field">
              <label for="set-school">${escapeHtml(t('lbl_school_name'))}</label>
              <input id="set-school" class="input" type="text" required value="${escapeHtml(settings.school_name)}" />
            </div>
            <div class="field">
              <label for="set-club">${escapeHtml(t('lbl_club_name'))}</label>
              <input id="set-club" class="input" type="text" required value="${escapeHtml(settings.club_name)}" />
            </div>
            <div><button type="submit" class="btn btn-primary btn-sm">${escapeHtml(t('btn_save_club_settings'))}</button></div>
          </form>
        `;

        const cp = settings.class_update_prompt || {};
        const secPromptCardBody = `
          <div style="margin-bottom:8px;">
            ${
              cp.enabled
                ? `<span class="badge badge-success">${escapeHtml(t('settings_sec_prompt_status_on', { confirmed: cp.confirmed_count || 0, total: cp.total_secondary_students || 0 }))}</span>`
                : `<span class="badge badge-neutral">${escapeHtml(t('settings_sec_prompt_status_off'))}</span>`
            }
          </div>
          <p style="font-size:0.86rem;color:var(--text-muted);margin-bottom:12px;">${escapeHtml(t('settings_sec_prompt_desc'))}</p>
          <div class="form-grid">
            <div class="field">
              <label for="cp-allowed-classes">${escapeHtml(t('settings_sec_prompt_classes_lbl'))}</label>
              <input id="cp-allowed-classes" class="input" type="text" placeholder="7A, 7B, 8A, 8B, 9A, 9B, 10 IPA 1, 11 IPA 1" value="${escapeHtml(cp.allowed_classes || '')}" />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${
                cp.enabled
                  ? `
                <button type="button" class="btn btn-primary btn-sm" id="btn-cp-save-list">${escapeHtml(t('settings_sec_prompt_save_list'))}</button>
                <button type="button" class="btn btn-accent btn-sm" id="btn-cp-reset">${escapeHtml(t('settings_sec_prompt_reset'))}</button>
                <button type="button" class="btn btn-ghost btn-sm" id="btn-cp-disable" style="color:var(--danger);">${escapeHtml(t('settings_sec_prompt_disable'))}</button>
              `
                  : `<button type="button" class="btn btn-accent btn-sm" id="btn-cp-enable">${escapeHtml(t('settings_sec_prompt_enable'))}</button>`
              }
            </div>
          </div>
        `;

        const excelPromoteBody = `
          <p style="font-size:0.86rem;color:var(--text-muted);margin-bottom:12px;">${escapeHtml(t('settings_excel_desc'))}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
            <select id="tpl-grade-filter" class="select" style="width:auto;min-width:190px;">
              <option value="new_sd">${escapeHtml(t('settings_excel_grade_new_sd'))}</option>
              <option value="sd">${escapeHtml(t('settings_excel_grade_sd'))}</option>
              ${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}">${escapeHtml(t('settings_excel_grade_n', { n }))}</option>`).join('')}
              <option value="all">${escapeHtml(t('settings_excel_grade_all'))}</option>
            </select>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-dl-class-template">
              ${svgIcon('download', 14)} <span>${escapeHtml(t('settings_excel_download'))}</span>
            </button>
            <label class="btn btn-primary btn-sm" style="cursor:pointer;">
              ${svgIcon('file', 14)} <span>${escapeHtml(t('settings_excel_upload'))}</span>
              <input type="file" id="inp-import-classes-xlsx" accept=".xlsx" hidden />
            </label>
          </div>
          <div id="import-classes-preview"></div>
        `;

        const teachersBody = `
          <div style="margin-bottom:14px;">
            <input id="lib-teacher-search" class="input" type="search" placeholder="${escapeHtml(t('settings_teacher_search_ph'))}" value="${escapeHtml(teacherSearchQuery)}" />
          </div>
          <div style="display:grid;gap:8px;margin-bottom:16px;">
            ${(() => {
              const allTeachers = settings.teachers || [];
              const qTc = teacherSearchQuery.trim().toLowerCase();
              if (!qTc) {
                return `<p style="font-size:0.86rem;color:var(--text-muted);">${escapeHtml(t('settings_teacher_search_hint', { total: allTeachers.length }))}</p>`;
              }
              const matched = allTeachers.filter(
                (tc) =>
                  String(tc.full_name || '').toLowerCase().includes(qTc) ||
                  String(tc.username || '').toLowerCase().includes(qTc) ||
                  String(tc.grade_class || '').toLowerCase().includes(qTc)
              );
              if (!matched.length) {
                return `<p style="font-size:0.86rem;color:var(--text-muted);">${escapeHtml(t('settings_teacher_no_match', { query: teacherSearchQuery }))}</p>`;
              }
              return matched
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
                .join('');
            })()}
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
            <div><button type="submit" class="btn btn-primary">${escapeHtml(t('btn_create_teacher'))}</button></div>
          </form>
        `;

        const cartsBody = `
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
              <div class="field"><input id="nc-name" class="input" type="text" required placeholder="${escapeHtml(t('t_ph_cart_name'))}" /></div>
              <div class="field"><input id="nc-cls" class="input" type="text" required placeholder="${escapeHtml(t('ph_assigned_class'))}" /></div>
            </div>
            <div><button type="submit" class="btn btn-secondary btn-sm">${escapeHtml(t('t_btn_new_cart'))}</button></div>
          </form>
        `;

        const libsBody = `
          <p style="font-size:0.86rem;color:var(--text-muted);margin-bottom:14px;">${escapeHtml(t('settings_lib_count_hint', { total: (settings.librarians || []).length }))}</p>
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
            <div><button type="submit" class="btn btn-secondary">${escapeHtml(t('btn_create_librarian'))}</button></div>
          </form>
        `;

        if (isMobile) {
          return `
            <div style="display:flex;flex-direction:column;gap:10px;">
              ${renderCollapseCard({
                id: 'm_lib_set_carts',
                icon: 'cart',
                title: t('settings_carts_title'),
                badge: (settings.carts || []).length,
                open: Boolean(collapseState.m_lib_set_carts),
                bodyHtml: cartsBody,
              })}
              ${renderCollapseCard({
                id: 'm_lib_set_promote',
                icon: 'graduation',
                title: t('settings_excel_title'),
                open: Boolean(collapseState.m_lib_set_promote),
                bodyHtml: excelPromoteBody,
              })}
              ${renderCollapseCard({
                id: 'm_lib_set_sec_prompt',
                icon: 'megaphone',
                title: t('settings_sec_prompt_title'),
                open: Boolean(collapseState.m_lib_set_sec_prompt),
                bodyHtml: secPromptCardBody,
              })}
              ${renderCollapseCard({
                id: 'm_lib_set_teachers',
                icon: 'users',
                title: t('settings_teachers_title'),
                badge: (settings.teachers || []).length,
                open: Boolean(collapseState.m_lib_set_teachers),
                bodyHtml: teachersBody,
              })}
              ${renderCollapseCard({
                id: 'm_lib_set_libs',
                icon: 'settings',
                title: t('settings_librarians_title'),
                badge: (settings.librarians || []).length,
                open: Boolean(collapseState.m_lib_set_libs),
                bodyHtml: libsBody,
              })}
              ${renderCollapseCard({
                id: 'm_lib_set_club',
                icon: 'school',
                title: t('settings_club_title'),
                open: Boolean(collapseState.m_lib_set_club),
                bodyHtml: clubCardBody,
              })}
              ${
                Number(user.is_demo) === 1
                  ? `
                <div class="card card-pad">
                  <h3 style="font-size:0.96rem;margin-bottom:6px;">${escapeHtml(t('settings_demo_title'))}</h3>
                  <p style="font-size:0.82rem;color:var(--text-muted);margin-bottom:10px;">${escapeHtml(t('settings_demo_desc'))}</p>
                  <button type="button" class="btn btn-accent btn-sm" id="btn-load-demo-nov">${escapeHtml(t('btn_load_demo'))}</button>
                </div>
              `
                  : ''
              }
            </div>
          `;
        }

        return `
          <div class="student-layout">
            <section style="display:grid;gap:20px;">
              <div class="card card-pad">
                <h2 class="section-title" style="margin-bottom:14px;">${escapeHtml(t('settings_profile_title'))} & ${escapeHtml(t('settings_club_title'))}</h2>
                ${clubCardBody}
              </div>
              ${
                Number(user.is_demo) === 1
                  ? `
                <div class="card card-pad">
                  <h2 class="section-title" style="margin-bottom:8px;">${escapeHtml(t('settings_demo_title'))}</h2>
                  <p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:14px;">${escapeHtml(t('settings_demo_desc'))}</p>
                  <button type="button" class="btn btn-accent" id="btn-load-demo-nov">${escapeHtml(t('btn_load_demo'))}</button>
                </div>
              `
                  : ''
              }
              <div class="card card-pad">
                <h2 class="section-title" style="margin-bottom:8px;">${escapeHtml(t('settings_sec_prompt_title'))}</h2>
                ${secPromptCardBody}
              </div>
              <div class="card card-pad">
                <h2 class="section-title" style="margin-bottom:8px;">${escapeHtml(t('settings_excel_title'))}</h2>
                ${excelPromoteBody}
              </div>
            </section>
            <section style="display:grid;gap:20px;">
              <div class="card card-pad">
                <h2 class="section-title" style="margin-bottom:14px;">${escapeHtml(t('settings_teachers_title'))}</h2>
                ${teachersBody}
              </div>
              <div class="card card-pad">
                <h2 class="section-title" style="margin-bottom:14px;">${escapeHtml(t('settings_carts_title'))}</h2>
                ${cartsBody}
              </div>
              <div class="card card-pad">
                <h2 class="section-title" style="margin-bottom:8px;">${escapeHtml(t('settings_librarians_title'))}</h2>
                ${libsBody}
              </div>
            </section>
          </div>
        `;
      };

      const desktopMainHtml = `
          <section class="hero-banner">
            ${renderHeroIllustration()}
            <div>
              <h1>${escapeHtml(t('lib_banner_title', { club: settings.club_name }))}</h1>
              <p>${escapeHtml(settings.school_name)} · ${escapeHtml(t('role_librarian'))}</p>
            </div>
            <div class="hero-cta">
              ${
                isRosterTab
                  ? `<button type="button" class="btn btn-accent" id="btn-hero-log-reading">${svgIcon('bookOpen', 16)} <span>${escapeHtml(t('lib_roster_log_clean_btn'))}</span></button>`
                  : `<button type="button" class="btn btn-accent" id="btn-hero-library-visit">${svgIcon('school', 16)} <span>${escapeHtml(t('lib_visit_btn'))}</span></button>`
              }
              <button type="button" class="btn btn-secondary" id="btn-open-export-xlsx">${svgIcon('download', 15)} <span>${escapeHtml(t('btn_export_excel'))}</span></button>
              <button type="button" class="btn btn-secondary" id="btn-open-export-csv">${svgIcon('file', 15)} <span>${escapeHtml(t('btn_export_csv'))}</span></button>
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

          ${
            activeTab === 'roster'
              ? renderRosterSectionHtml()
              : activeTab === 'classes'
                ? renderClassesSectionHtml()
                : activeTab === 'feed'
                  ? renderFeedSectionHtml()
                  : activeTab === 'rankings'
                    ? renderRankingsSectionHtml()
                    : renderSettingsSectionHtml()
          }
      `;

      const libMenuItems = [
        { id: 'roster', icon: 'users', label: t('m_menu_l_roster'), badge: overview.students.length || null },
        { id: 'classes', icon: 'school', label: t('m_menu_l_classes'), badge: classDirectory.length || null },
        { id: 'visit', icon: 'calendar', label: t('m_menu_l_visit') },
        { id: 'rankings', icon: 'trophy', label: t('m_menu_l_rankings') },
        { id: 'carts', icon: 'cart', label: t('m_menu_l_carts'), badge: (settings.carts || []).length || null },
        { id: 'promote', icon: 'graduation', label: t('m_menu_l_promote') },
        { id: 'export', icon: 'download', label: t('m_menu_l_export') },
        { id: 'settings', icon: 'settings', label: t('m_menu_l_settings') },
      ];

      const renderLibMobileMain = () => {
        if (mobileView === 'roster') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_l_roster'))}
              ${renderRosterSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'classes') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_l_classes'))}
              ${renderClassesSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'feed') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('nav_lib_feed_short'))}
              ${renderFeedSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'rankings') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_l_rankings'))}
              ${renderRankingsSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'settings') {
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_menu_l_settings'))}
              ${renderSettingsSectionHtml()}
            </div>
          `;
        }
        if (mobileView === 'm-settings') {
          const extraCardsHtml = `
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
              <button type="button" class="btn btn-primary btn-sm" id="m-lib-open-full-settings" style="flex:1;">${svgIcon('settings', 14)} <span>${escapeHtml(t('m_menu_l_settings'))}</span></button>
              <button type="button" class="btn btn-secondary btn-sm" id="m-lib-open-export" style="flex:1;">${svgIcon('download', 14)} <span>${escapeHtml(t('m_menu_l_export'))}</span></button>
            </div>
          `;
          return `
            <div class="mobile-screen-enter">
              ${renderMobileSubpageBar(t('m_nav_settings'))}
              ${renderMobileSettingsView(user, { roleLabel: `${t('role_librarian')} · ${settings.school_name}`, extraCardsHtml })}
            </div>
          `;
        }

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
            rightDot: unreviewedFeedCount > 0,
          })}
          <div class="mobile-swipe-surface">
            ${
              mobileSwitch === 'aktivitas'
                ? `<div class="${slideCls}">${renderFeedSectionHtml()}</div>`
                : `
                <div class="${slideCls}">
                  <section class="card mobile-hub-summary">
                    <div class="mobile-hub-top">
                      <div>
                        <div class="mobile-hub-title">${escapeHtml(settings.club_name)}</div>
                        <div class="mobile-hub-sub">${escapeHtml(settings.school_name)} · ${escapeHtml(t(Number(user.is_demo) === 1 ? 'lib_demo_mode_badge' : 'lib_real_mode_badge'))}</div>
                      </div>
                      <button type="button" class="btn btn-accent btn-sm" id="m-lib-quick-log">${svgIcon('bookOpen', 13)} <span>Catat</span></button>
                    </div>
                    <div class="mobile-hub-stats">
                      <button type="button" class="mobile-hub-stat" data-m-kpi="roster"><strong>${summary.total_students}</strong><span>${escapeHtml(t('kpi_club_members'))}</span></button>
                      <button type="button" class="mobile-hub-stat" data-m-kpi="classes"><strong>${summary.active_this_week}</strong><span>Aktif/Mgg</span></button>
                      <button type="button" class="mobile-hub-stat" data-m-kpi="rankings"><strong>${summary.pages_this_week}</strong><span>Hal/Mgg</span></button>
                    </div>
                  </section>
                  ${renderMobileMenuGrid({ title: t('m_menu_title'), items: libMenuItems })}
                  ${renderMobileQuoteCompact()}
                </div>
              `
            }
          </div>
        `;
      };

      const mainHtml = isMobile ? renderLibMobileMain() : desktopMainHtml;
      const mobileBottomItems = [
        { id: 'home', icon: 'home', label: t('m_nav_home'), active: mobileView === 'hub' && mobileSwitch === 'literasi' },
        { id: 'classes', icon: 'school', label: t('m_nav_classes'), active: mobileView === 'classes' || mobileView === 'roster' },
        { id: 'fab-lib', icon: 'plus', label: t('m_fab_library'), isFab: true },
        { id: 'aktivitas', icon: 'message', label: t('m_nav_activity'), active: (mobileView === 'hub' && mobileSwitch === 'aktivitas') || mobileView === 'feed' || mobileView === 'rankings' },
        { id: 'm-settings', icon: 'settings', label: t('m_nav_settings'), active: mobileView === 'm-settings' || mobileView === 'settings' },
      ];

      root.innerHTML = renderAppShell({
        user,
        clubInfo,
        greetingTitle: t('lib_banner_title', { club: settings.club_name }),
        greetingSub: `${settings.school_name} · ${t('role_librarian')} · ${t(Number(user.is_demo) === 1 ? 'lib_demo_mode_badge' : 'lib_real_mode_badge')}`,
        navItems,
        activeNav: activeTab,
        featureItems,
        mainHtml,
        rightRailHtml,
        mobileBottomItems,
      });

      const setLibMobileView = (view, sw = null) => {
        mobileView = view;
        sessionStorage.setItem('rabbit_lib_mview', mobileView);
        if (sw) {
          mobileSwitch = sw;
          sessionStorage.setItem('rabbit_lib_mswitch', mobileSwitch);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        draw();
      };

      bindAppShell(root, onLogout, user, {
        onNav: (tabId) => {
          activeTab = tabId;
          sessionStorage.setItem('rabbit_librarian_tab', activeTab);
          draw();
        },
        onAction: (actionId) => {
          if (actionId === 'log-library-reading') openLibraryReadingModal();
          if (actionId === 'class-library-visit') openClassLibraryVisitModal(selectedClassName || '');
          if (actionId === 'export-xlsx') openExportModal('xlsx');
          if (actionId === 'export-csv') openExportModal('csv');
        },
        onMobileHome: () => setLibMobileView('hub', 'literasi'),
        onMobileBottom: (id) => {
          if (id === 'home') return setLibMobileView('hub', 'literasi');
          if (id === 'classes') return setLibMobileView('classes');
          if (id === 'fab-lib') return openLibFabChooserModal();
          if (id === 'aktivitas') return setLibMobileView('hub', 'aktivitas');
          if (id === 'm-settings') return setLibMobileView('m-settings');
        },
        onNotifClick: async (notif) => {
          if (!notif) return;
          if (
            notif.event_type === 'clan_create' ||
            notif.event_type === 'clan_join' ||
            notif.event_type === 'clan_request'
          ) {
            openRankSections.clans = true;
            if (isMobile) {
              setLibMobileView('rankings');
            } else {
              activeTab = 'rankings';
              sessionStorage.setItem('rabbit_librarian_tab', activeTab);
              draw();
            }
          } else if (notif.event_type === 'selasa_literasi') {
            if (isMobile) {
              setLibMobileView('hub', 'aktivitas');
            } else {
              activeTab = 'feed';
              sessionStorage.setItem('rabbit_librarian_tab', activeTab);
              draw();
            }
            let sessObj = recent_logs.find(
              (l) =>
                l.feed_type === 'teacher_session' &&
                ((notif.target_id && Number(l.id) === Number(notif.target_id)) ||
                  (l.book_title === notif.target_title && l.student_class === notif.actor_class))
            );
            if (!sessObj && notif.target_id) {
              try {
                const res = await apiFetch(`/api/librarian/sessions/${notif.target_id}`);
                sessObj = res.session;
              } catch {
                // ignore
              }
            }
            if (sessObj) {
              openFeedbackModal(sessObj, load);
            }
          } else if (notif.event_type === 'teacher_checkin' && notif.target_id) {
            openStudentDetail(Number(notif.target_id));
          } else if (notif.actor_user_id && notif.actor_role === 'student') {
            openStudentDetail(Number(notif.actor_user_id));
          } else {
            feedRoleFilter = 'all';
            feedClassFilter = 'all';
            feedStatusFilter = 'all';
            feedSearchQuery = '';
            if (isMobile) {
              setLibMobileView('hub', 'aktivitas');
            } else {
              activeTab = 'feed';
              sessionStorage.setItem('rabbit_librarian_tab', activeTab);
              draw();
            }
            if (notif.target_id && (notif.event_type === 'book_review' || notif.event_type === 'reading_log')) {
              const logObj = recent_logs.find(
                (l) => l.feed_type !== 'teacher_session' && Number(l.id) === Number(notif.target_id)
              );
              if (logObj) openFeedbackModal(logObj, load);
            }
          }
        },
      });

      if (isMobile) {
        bindMobileSwitchAndSwipe(root, {
          getActive: () => mobileSwitch,
          onSwitch: (next) => {
            mobileSlideDir = next === 'aktivitas' ? 'right' : 'left';
            mobileSwitch = next;
            sessionStorage.setItem('rabbit_lib_mswitch', mobileSwitch);
            draw();
          },
        });
        bindCollapseCards(root, collapseState);
        root.querySelector('#m-btn-back-home')?.addEventListener('click', () => setLibMobileView('hub'));
        root.querySelector('#m-lib-quick-log')?.addEventListener('click', () => openLibraryReadingModal());
        root.querySelectorAll('[data-m-kpi]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const kpi = btn.dataset.mKpi;
            if (kpi === 'roster' || kpi === 'classes' || kpi === 'rankings') setLibMobileView(kpi);
          });
        });
        root.querySelectorAll('[data-m-tile]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tileId = btn.dataset.mTile;
            if (tileId === 'visit') return openClassLibraryVisitModal(selectedClassName || '');
            if (tileId === 'export') return openExportModal('xlsx');
            if (tileId === 'carts') {
              collapseState.m_lib_set_carts = true;
              return setLibMobileView('settings');
            }
            if (tileId === 'promote') {
              collapseState.m_lib_set_promote = true;
              return setLibMobileView('settings');
            }
            setLibMobileView(tileId);
          });
        });
        if (mobileView === 'm-settings') {
          bindMobileSettingsView(root, user, onLogout);
          root.querySelector('#m-lib-open-full-settings')?.addEventListener('click', () => setLibMobileView('settings'));
          root.querySelector('#m-lib-open-export')?.addEventListener('click', () => openExportModal('xlsx'));
        }
      }

      root
        .querySelector('#btn-hero-log-reading')
        ?.addEventListener('click', () => openLibraryReadingModal());
      root
        .querySelector('#btn-hero-library-visit')
        ?.addEventListener('click', () => openClassLibraryVisitModal(selectedClassName || ''));
      root.querySelector('#btn-open-export-xlsx')?.addEventListener('click', () => openExportModal('xlsx'));
      root.querySelector('#btn-open-export-csv')?.addEventListener('click', () => openExportModal('csv'));

      if ((!isMobile && activeTab === 'roster') || (isMobile && mobileView === 'roster')) {
        root.querySelectorAll('[data-roster-log-student]').forEach((btn) => {
          btn.addEventListener('click', () => openLibraryReadingModal(Number(btn.dataset.rosterLogStudent)));
        });
        const searchEl = root.querySelector('#roster-search');
        searchEl?.addEventListener('input', (e) => {
          searchQuery = e.target.value;
          const cursorPos = e.target.selectionStart;
          draw();
          const nextSearch = root.querySelector('#roster-search');
          nextSearch?.focus();
          nextSearch?.setSelectionRange(cursorPos, cursorPos);
        });

        root.querySelector('#roster-class')?.addEventListener('change', (e) => {
          classFilter = e.target.value;
          draw();
        });

        root.querySelector('#roster-activity')?.addEventListener('change', (e) => {
          activityFilter = e.target.value;
          draw();
        });

        root.querySelector('#roster-clan-status')?.addEventListener('change', (e) => {
          clanStatusFilter = e.target.value;
          draw();
        });

        root.querySelectorAll('[data-view-student]').forEach((btn) => {
          btn.addEventListener('click', () => openStudentDetail(Number(btn.dataset.viewStudent)));
        });
      }

      if ((!isMobile && activeTab === 'classes') || (isMobile && mobileView === 'classes')) {
        root.querySelector('#btn-class-back')?.addEventListener('click', () => {
          selectedClassName = '';
          selectedClassDetail = null;
          draw();
        });

        const clsSearch = root.querySelector('#lib-classes-search');
        clsSearch?.addEventListener('input', (e) => {
          classSearchQuery = e.target.value;
          const pos = e.target.selectionStart;
          draw();
          const nextEl = root.querySelector('#lib-classes-search');
          if (nextEl) {
            nextEl.focus();
            if (pos !== null) nextEl.setSelectionRange(pos, pos);
          }
        });

        root.querySelector('#lib-classes-level')?.addEventListener('change', (e) => {
          classLevelFilter = e.target.value;
          draw();
        });

        root.querySelectorAll('[data-quick-visit]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            openClassLibraryVisitModal(btn.dataset.quickVisit);
          });
        });

        root.querySelectorAll('[data-open-class]').forEach((btn) => {
          btn.addEventListener('click', () => openClassDetail(btn.dataset.openClass));
        });

        root.querySelector('#btn-class-library-visit')?.addEventListener('click', () => {
          if (selectedClassName) openClassLibraryVisitModal(selectedClassName);
        });

        root.querySelectorAll('[data-class-visit-edit]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const vId = Number(btn.dataset.classVisitEdit);
            const visit = (selectedClassDetail?.library_visits || []).find((v) => Number(v.id) === vId);
            if (visit) openClassLibraryVisitModal(visit.grade_class, visit);
          });
        });

        root.querySelectorAll('[data-class-visit-receipt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const vId = Number(btn.dataset.classVisitReceipt);
            const visit = (selectedClassDetail?.library_visits || []).find((v) => Number(v.id) === vId);
            if (visit && window.RabbitReceipts) {
              window.RabbitReceipts.openReceiptModal({
                type: 'library_visit',
                visit,
                user,
              });
            }
          });
        });

        root.querySelectorAll('[data-class-visit-del]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            if (!confirm(t('lib_visit_confirm_delete'))) return;
            try {
              await apiFetch(`/api/librarian/library-visits/${btn.dataset.classVisitDel}`, {
                method: 'DELETE',
              });
              showToast(t('lib_visit_toast_deleted'));
              selectedClassDetail = await apiFetch(
                `/api/librarian/classes/${encodeURIComponent(selectedClassName)}`
              );
              await load();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        root.querySelectorAll('[data-class-view-student]').forEach((btn) => {
          btn.addEventListener('click', () => openStudentDetail(Number(btn.dataset.classViewStudent)));
        });

        root.querySelectorAll('[data-class-session-fb]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const sId = Number(btn.dataset.classSessionFb);
            const sess = (selectedClassDetail?.sessions || []).find((s) => Number(s.id) === sId);
            if (sess) {
              openFeedbackModal(sess, load);
            }
          });
        });
      }

      if ((!isMobile && activeTab === 'feed') || (isMobile && (mobileView === 'feed' || (mobileView === 'hub' && mobileSwitch === 'aktivitas')))) {
        const feedSearchEl = root.querySelector('#lib-feed-search');
        feedSearchEl?.addEventListener('input', (e) => {
          feedSearchQuery = e.target.value;
          resetLazyCount('librarian_feed');
          const pos = e.target.selectionStart;
          draw();
          const nextEl = root.querySelector('#lib-feed-search');
          if (nextEl) {
            nextEl.focus();
            if (pos !== null) nextEl.setSelectionRange(pos, pos);
          }
        });
        root.querySelector('#lib-feed-role')?.addEventListener('change', (e) => {
          feedRoleFilter = e.target.value;
          resetLazyCount('librarian_feed');
          draw();
        });
        root.querySelector('#lib-feed-class')?.addEventListener('change', (e) => {
          feedClassFilter = e.target.value;
          resetLazyCount('librarian_feed');
          draw();
        });
        root.querySelector('#lib-feed-unreviewed-chip')?.addEventListener('click', () => {
          feedStatusFilter = 'unreviewed';
          resetLazyCount('librarian_feed');
          draw();
        });
        root.querySelector('#lib-feed-status')?.addEventListener('change', (e) => {
          feedStatusFilter = e.target.value;
          resetLazyCount('librarian_feed');
          draw();
        });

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

        bindActivitySocialEvents(root, {
          currentUser: user,
          posts: recent_logs,
          onRefresh: load,
        });

        initLazyReflections(root, {
          listSelector: '.journal-list',
          itemSelector: '.journal-card',
          stateKey: 'librarian_feed',
        });
      }

      if ((!isMobile && activeTab === 'rankings') || (isMobile && mobileView === 'rankings')) {
        const libSdMount = root.querySelector('#lib-sd-board-mount');
        const bindLibSdControls = () => {
          if (!libSdMount) return;
          libSdMount.querySelectorAll('[data-lib-sd-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
              sdBoardMode = btn.dataset.libSdMode === 'grade' ? 'grade' : 'all';
              rerenderLibSdMount();
            });
          });
          libSdMount.querySelectorAll('[data-lib-sd-grade]').forEach((btn) => {
            btn.addEventListener('click', () => {
              sdSelectedGrade = Number(btn.dataset.libSdGrade) || 1;
              rerenderLibSdMount();
            });
          });
        };
        const rerenderLibSdMount = () => {
          if (!libSdMount) return;
          const rk = overview.rankings || {};
          libSdMount.innerHTML = renderElementaryGradeBoard({
            classes: rk.elementary_classes || [],
            byGrade: rk.elementary_by_grade || [],
            mode: sdBoardMode,
            selectedGrade: sdSelectedGrade,
            modeAttr: 'data-lib-sd-mode',
            gradeAttr: 'data-lib-sd-grade',
          });
          bindLibSdControls();
        };
        bindLibSdControls();
        root.querySelectorAll('[data-rank-acc]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.rankAcc;
            const nextOpen = !openRankSections[id];
            openRankSections[id] = nextOpen;
            const wrap = root.querySelector(`[data-acc-wrap="${id}"]`);
            if (wrap) wrap.classList.toggle('is-open', nextOpen);
            btn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
            const stateEl = root.querySelector(`[data-acc-state="${id}"]`);
            if (stateEl) stateEl.textContent = nextOpen ? t('acc_close_hint') : t('acc_open_hint');
          });
        });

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

      if ((!isMobile && activeTab === 'settings') || (isMobile && mobileView === 'settings')) {
        root.querySelector('#profile-name-form')?.addEventListener('submit', async (e) => {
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

        const updateClassPromptFn = async (action) => {
          try {
            await apiFetch('/api/librarian/class-update-prompt', {
              method: 'POST',
              body: {
                action,
                allowed_classes: root.querySelector('#cp-allowed-classes')?.value || '',
              },
            });
            showToast(t('toast_club_saved'));
            await load();
          } catch (err) {
            showToast(err.message, true);
          }
        };
        root.querySelector('#btn-cp-enable')?.addEventListener('click', () => updateClassPromptFn('enable'));
        root.querySelector('#btn-cp-save-list')?.addEventListener('click', () => updateClassPromptFn('enable'));
        root.querySelector('#btn-cp-reset')?.addEventListener('click', () => updateClassPromptFn('reset'));
        root.querySelector('#btn-cp-disable')?.addEventListener('click', () => updateClassPromptFn('disable'));

        root.querySelector('#btn-dl-class-template')?.addEventListener('click', () => {
          const g = root.querySelector('#tpl-grade-filter')?.value || 'all';
          flashLoader(t('loader_exporting'), 1400);
          window.location.href = `/api/librarian/students/class-template.xlsx?grade=${encodeURIComponent(g)}`;
        });

        root.querySelector('#inp-import-classes-xlsx')?.addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          const previewBox = root.querySelector('#import-classes-preview');
          if (!file || !previewBox) return;
          const reader = new FileReader();
          reader.onload = async () => {
            try {
              const b64 = String(reader.result || '');
              const dry = await apiFetch('/api/librarian/students/import-classes', {
                method: 'POST',
                body: { file_base64: b64, dry_run: true },
              });
              const errRowsHtml = (dry.errors || []).length
                ? `<div style="color:var(--danger);font-size:0.82rem;margin-top:6px;">${dry.errors.slice(0, 5).map((er) => escapeHtml(`Baris ${er.row}: ${er.error}`)).join('<br/>')}</div>`
                : '';
              const sampleHtml = (dry.preview || []).length
                ? `<div style="margin-top:8px;max-height:150px;overflow-y:auto;font-size:0.82rem;border:1px solid var(--border);border-radius:8px;padding:8px;background:#fff;">${dry.preview
                    .slice(0, 14)
                    .map((p) =>
                      p.action === 'create'
                        ? `<div><span class="badge badge-success" style="font-size:0.7rem;">BARU</span> <strong>${escapeHtml(p.full_name)}</strong> → <span style="color:#15803d;font-weight:700;">${escapeHtml(p.to_class)}</span></div>`
                        : `<div><span class="badge badge-neutral" style="font-size:0.7rem;">PINDAH</span> <strong>${escapeHtml(p.full_name)}</strong>: ${escapeHtml(p.from_class)} → <span style="color:#15803d;font-weight:700;">${escapeHtml(p.to_class)}</span></div>`
                    )
                    .join('')}</div>`
                : '';
              previewBox.innerHTML = `
                <div style="padding:12px;border:1px solid #bbf7d0;background:#f0fdf4;border-radius:10px;">
                  <div style="font-weight:700;font-size:0.88rem;color:#14532d;">
                    ${escapeHtml(t('settings_excel_preview_summary', { creates: dry.creates_count || 0, moves: dry.moves_count || 0, unchanged: dry.unchanged || 0, blank: dry.skipped_blank || 0 }))}
                  </div>
                  ${sampleHtml}
                  ${errRowsHtml}
                  <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary btn-sm" id="btn-apply-import-classes" ${dry.changes_count > 0 ? '' : 'disabled'}>
                      ${escapeHtml(t('settings_excel_apply', { count: dry.changes_count || 0 }))}
                    </button>
                    <button type="button" class="btn btn-ghost btn-sm" id="btn-cancel-import-classes">Batal</button>
                  </div>
                </div>
              `;
              previewBox.querySelector('#btn-cancel-import-classes')?.addEventListener('click', () => {
                previewBox.innerHTML = '';
              });
              previewBox.querySelector('#btn-apply-import-classes')?.addEventListener('click', async () => {
                try {
                  const applied = await apiFetch('/api/librarian/students/import-classes', {
                    method: 'POST',
                    body: { file_base64: b64, dry_run: false },
                  });
                  showToast(t('settings_excel_done', { created: applied.created_count || 0, updated: applied.updated_count || 0 }));
                  previewBox.innerHTML = '';
                  await load();
                } catch (err) {
                  showToast(err.message, true);
                }
              });
            } catch (err) {
              previewBox.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
            }
          };
          reader.readAsDataURL(file);
        });

        root.querySelector('#btn-load-demo-nov')?.addEventListener('click', async () => {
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

        root.querySelector('#club-settings-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const updated = await apiFetch('/api/librarian/settings', {
              method: 'PUT',
              body: {
                school_name: root.querySelector('#set-school').value,
                club_name: root.querySelector('#set-club').value,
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

        const tcSearchInput = root.querySelector('#lib-teacher-search');
        tcSearchInput?.addEventListener('input', (e) => {
          teacherSearchQuery = e.target.value;
          const pos = e.target.selectionStart;
          draw();
          const nextTc = root.querySelector('#lib-teacher-search');
          if (nextTc) {
            nextTc.focus();
            if (pos !== null) nextTc.setSelectionRange(pos, pos);
          }
        });

        root.querySelector('#add-teacher-form')?.addEventListener('submit', async (e) => {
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

        root.querySelector('#add-cart-form')?.addEventListener('submit', async (e) => {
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

        root.querySelector('#add-librarian-form')?.addEventListener('submit', async (e) => {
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

(() => {
  const {
    apiFetch,
    escapeHtml,
    rabbitLogoImg,
    svgIcon,
    showToast,
    todayISO,
    renderPhotoCaptureMarkup,
    bindPhotoCaptureControls,
    DEFAULT_CHILD_REACTION,
    renderChildReactionPicker,
    bindChildReactionPicker,
  } = window.RabbitUI;

  function render(root, token, clubInfo = {}) {
    let payload = null;
    let studentSearch = '';
    let selectedStudentId = null;
    let submitting = false;
    let lastSubmitted = null;
    let photoCtrl = null;
    let reactionCtrl = null;
    let isFinished = false;
    let bookTitleVal = '';
    let bookAuthorVal = '';
    let pagesReadVal = '15';
    let reflectionVal = '';
    let parentNameVal = localStorage.getItem(`rabbit_parent_name_${token}`) || '';

    async function load() {
      root.innerHTML = `
        <div class="parent-portal-bg">
          <div class="card parent-portal-shell" style="padding:36px;text-align:center;">
            <div class="spinner" style="margin:0 auto 14px;"></div>
            <p style="color:var(--text-muted);font-weight:600;">Memuat formulir Lapor Baca Orang Tua...</p>
          </div>
        </div>
      `;
      try {
        payload = await apiFetch(`/api/public/parent-report/${encodeURIComponent(token)}`, { silent: true });
        if (payload.students && payload.students.length === 1) {
          selectedStudentId = payload.students[0].id;
        }
        draw();
      } catch (err) {
        root.innerHTML = `
          <div class="parent-portal-bg">
            <div class="card parent-portal-shell" style="padding:32px;text-align:center;">
              <div style="width:54px;height:54px;border-radius:16px;background:#fef2f2;color:#b91c1c;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;">
                ${svgIcon('bookOpen', 26)}
              </div>
              <h2 style="font-size:1.25rem;margin-bottom:8px;">QR Code Tidak Ditemukan</h2>
              <p style="color:var(--text-muted);font-size:0.92rem;margin-bottom:18px;">${escapeHtml(err.message || 'Tautan QR kelas tidak aktif atau sudah diperbarui.')}</p>
              <a href="/" class="btn btn-primary">Kembali ke Halaman Utama Rabbit</a>
            </div>
          </div>
        `;
      }
    }

    function draw() {
      if (!payload) return;
      const students = payload.students || [];
      const q = studentSearch.trim().toLowerCase();
      const filteredStudents = q
        ? students.filter((s) => String(s.full_name || '').toLowerCase().includes(q))
        : students;
      const selectedStudent = students.find((s) => Number(s.id) === Number(selectedStudentId)) || null;

      if (lastSubmitted) {
        const res = lastSubmitted;
        const pb = res.points_breakdown || { pages_pts: 0, finished_pts: 0, reflection_pts: 0, total_earned: 0 };
        root.innerHTML = `
          <div class="parent-portal-bg">
            <div class="card parent-portal-shell">
              <div class="parent-success-hero">
                <div class="parent-success-check">✓</div>
                <h2>Terima Kasih, ${escapeHtml(parentNameVal || 'Ayah/Bunda')}!</h2>
                <p>Laporan bacaan <strong>${escapeHtml(res.student?.full_name || '')}</strong> langsung tercatat resmi di Kelas <strong>${escapeHtml(payload.class_name)}</strong>.</p>
              </div>
              <div class="parent-portal-body">
                <div class="parent-pts-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <strong style="font-size:0.95rem;">Poin Membaca Bertambah!</strong>
                    <span class="badge badge-orange" style="font-size:0.92rem;padding:5px 12px;">+${pb.total_earned} Poin</span>
                  </div>
                  <div class="parent-pts-grid">
                    <div class="parent-pts-item"><strong>+${pb.pages_pts}</strong><span>Halaman</span></div>
                    <div class="parent-pts-item"><strong>+${pb.finished_pts}</strong><span>Buku Tamat</span></div>
                    <div class="parent-pts-item"><strong>+${pb.reflection_pts}</strong><span>Kesan Baca</span></div>
                  </div>
                </div>

                <div class="parent-mini-receipt">
                  <div style="font-size:1.1rem;font-weight:800;color:var(--ink);">Rabbit</div>
                  <div style="font-size:0.72rem;font-weight:700;color:var(--accent);letter-spacing:0.05em;">READING HABIT ACTIVITY · LAPORAN ORANG TUA</div>
                  <div style="border-top:1px dashed var(--border);margin:10px 0;"></div>
                  <div style="font-size:1rem;font-weight:800;color:var(--primary);">${escapeHtml(res.book?.title || bookTitleVal)}</div>
                  <div style="font-size:0.82rem;color:var(--text-muted);margin-top:4px;">
                    ${escapeHtml(res.student?.full_name || '')} (${escapeHtml(payload.class_name)}) · Total poin bulan ini: <strong>${res.stats?.points || 0}</strong>
                  </div>
                </div>

                <button type="button" class="btn btn-accent" id="pp-open-receipt" style="width:100%;justify-content:center;padding:12px;">
                  ${svgIcon('file', 16)} <span>Unduh Struk Buku / Stiker Strava (PNG)</span>
                </button>
                <button type="button" class="btn btn-secondary" id="pp-add-another" style="width:100%;justify-content:center;">
                  + Catat 1 Buku Lainnya
                </button>
                <p style="font-size:0.78rem;color:var(--text-muted);text-align:center;">
                  Data ini sudah langsung masuk ke menu Guru Kelas (${escapeHtml(payload.teacher_name || payload.class_name)}) &amp; Perpustakaan tanpa perlu konfirmasi tambahan.
                </p>
              </div>
            </div>
          </div>
        `;

        root.querySelector('#pp-open-receipt')?.addEventListener('click', () => {
          if (window.RabbitReceipts && res.book) {
            window.RabbitReceipts.openReceiptModal({
              type: 'book',
              user: res.student,
              book: res.book,
              books: res.books || [],
              logs: res.logs || [],
              stats: res.stats,
            });
          }
        });
        root.querySelector('#pp-add-another')?.addEventListener('click', () => {
          lastSubmitted = null;
          bookTitleVal = '';
          bookAuthorVal = '';
          pagesReadVal = '15';
          reflectionVal = '';
          isFinished = false;
          draw();
        });
        return;
      }

      const activeBooks = selectedStudent ? selectedStudent.active_books || [] : [];
      const cartBooks = payload.cart_books || [];

      root.innerHTML = `
        <div class="parent-portal-bg">
          <div class="card parent-portal-shell">
            <div class="parent-portal-head">
              <div style="display:flex;align-items:center;gap:12px;">
                <div class="parent-logo-box">${rabbitLogoImg('brand-logo-img')}</div>
                <div>
                  <h1 style="font-size:1.15rem;font-weight:800;margin:0;color:#fff;">Lapor Baca Orang Tua</h1>
                  <p style="font-size:0.78rem;color:#DDF2E6;margin:2px 0 0;">${escapeHtml(payload.school_name || clubInfo.school_name || 'Labschool Cibubur')} · Unit SD</p>
                </div>
              </div>
              <div class="parent-class-pill">
                <span>🏫 Kelas ${escapeHtml(payload.class_name)}</span>
                ${payload.teacher_name ? `<span style="opacity:0.9;font-weight:500;">${escapeHtml(payload.teacher_name)}</span>` : ''}
              </div>
            </div>

            <form id="parent-report-form" class="parent-portal-body">
              <div class="parent-open-badge">Tanpa Login &amp; Tanpa PIN — Catatan Langsung Masuk ke Kelas</div>
              <div id="pp-err" class="form-error" style="display:none;"></div>

              <div class="field">
                <label for="pp-stu-search">1. Pilih Nama Ananda (${students.length} siswa)</label>
                ${
                  students.length > 8
                    ? `<input id="pp-stu-search" class="input" type="search" value="${escapeHtml(studentSearch)}" placeholder="Ketik nama anak agar cepat ditemukan..." style="margin-bottom:8px;" />`
                    : ''
                }
                <select id="pp-student" class="select" required>
                  <option value="">-- Pilih nama Ananda di Kelas ${escapeHtml(payload.class_name)} --</option>
                  ${filteredStudents
                    .map(
                      (s) => `
                    <option value="${s.id}" ${Number(s.id) === Number(selectedStudentId) ? 'selected' : ''}>
                      ${escapeHtml(s.full_name)}
                    </option>
                  `
                    )
                    .join('')}
                </select>
              </div>

              <div class="field">
                <label for="pp-parent-name">2. Dilaporkan Oleh (Nama Ayah / Bunda / Wali)</label>
                <input id="pp-parent-name" class="input" type="text" required maxlength="60" value="${escapeHtml(parentNameVal)}" placeholder="mis. Bunda Arka / Ayah Bilqis" />
              </div>

              ${
                activeBooks.length > 0 || cartBooks.length > 0
                  ? `
                <div class="field">
                  <label>Pilih Cepat Buku (atau ketik judul baru di bawah)</label>
                  <div class="parent-quick-books">
                    ${activeBooks
                      .map(
                        (b) => `
                      <button type="button" class="parent-qbook-chip" data-pp-qtitle="${escapeHtml(b.title)}" data-pp-qauthor="${escapeHtml(b.author || '')}">
                        📖 ${escapeHtml(b.title)} (${b.current_page}/${b.total_pages} hlm)
                      </button>
                    `
                      )
                      .join('')}
                    ${cartBooks
                      .slice(0, 6)
                      .map(
                        (b) => `
                      <button type="button" class="parent-qbook-chip secondary" data-pp-qtitle="${escapeHtml(b.title)}" data-pp-qauthor="${escapeHtml(b.author || '')}">
                        ${escapeHtml(b.title)}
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
                  <label for="pp-book-title">3. Judul Buku yang Dibaca</label>
                  <input id="pp-book-title" class="input" type="text" required maxlength="140" value="${escapeHtml(bookTitleVal)}" placeholder="mis. Timun Mas / Kancil" />
                </div>
                <div class="field">
                  <label for="pp-book-author">Penulis (opsional)</label>
                  <input id="pp-book-author" class="input" type="text" maxlength="120" value="${escapeHtml(bookAuthorVal)}" placeholder="mis. Clara Ng" />
                </div>
              </div>

              <div class="field">
                <label for="pp-pages">4. Jumlah Halaman Dibaca Hari Ini</label>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                  <input id="pp-pages" class="input" type="number" min="1" max="2000" required value="${escapeHtml(pagesReadVal)}" style="width:105px;" />
                  <button type="button" class="btn btn-secondary btn-sm" data-pp-qpages="10">+10</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-pp-qpages="20">+20</button>
                  <button type="button" class="btn ${isFinished ? 'btn-primary' : 'btn-secondary'} btn-sm" id="pp-btn-finish">
                    ${isFinished ? '✓ Tamat / Buku Selesai (+20 Poin)' : 'Tandai Tamat / Selesai (+20 Poin)'}
                  </button>
                </div>
              </div>

              <div class="field">
                <label>5. Reaksi Anak &amp; Kesan Singkat</label>
                ${renderChildReactionPicker({ dataAttr: 'data-pp-mood', selected: DEFAULT_CHILD_REACTION })}
                <textarea id="pp-reflection" class="textarea" rows="2" maxlength="600" placeholder="Cerita singkat atau pesan yang disukai Ananda (opsional, +5 poin)..." style="margin-top:8px;">${escapeHtml(reflectionVal)}</textarea>
              </div>

              ${renderPhotoCaptureMarkup({
                prefix: 'pp-photo',
                label: '6. Foto Buku / Ananda Membaca (opsional)',
                initialImage: '',
                captureMode: 'environment',
              })}

              <button type="submit" class="btn btn-primary" id="pp-submit-btn" style="width:100%;justify-content:center;padding:13px;font-size:0.96rem;" ${submitting ? 'disabled' : ''}>
                ${submitting ? 'Menyimpan laporan...' : 'Kirim Laporan Bacaan →'}
              </button>
              <p style="font-size:0.75rem;color:var(--text-muted);text-align:center;">
                Otomatis masuk ke menu Guru Kelas ${escapeHtml(payload.class_name)} · Anti-kirim ganda aktif.
              </p>
            </form>
          </div>
        </div>
      `;

      const searchEl = root.querySelector('#pp-stu-search');
      searchEl?.addEventListener('input', (e) => {
        studentSearch = e.target.value;
        const pos = e.target.selectionStart;
        // Preserve in-progress form text before re-rendering filtered dropdown
        parentNameVal = root.querySelector('#pp-parent-name')?.value || parentNameVal;
        bookTitleVal = root.querySelector('#pp-book-title')?.value || bookTitleVal;
        bookAuthorVal = root.querySelector('#pp-book-author')?.value || bookAuthorVal;
        pagesReadVal = root.querySelector('#pp-pages')?.value || pagesReadVal;
        reflectionVal = root.querySelector('#pp-reflection')?.value || reflectionVal;
        draw();
        const nextSearch = root.querySelector('#pp-stu-search');
        if (nextSearch) {
          nextSearch.focus();
          if (pos !== null) nextSearch.setSelectionRange(pos, pos);
        }
      });

      root.querySelector('#pp-student')?.addEventListener('change', (e) => {
        selectedStudentId = Number(e.target.value) || null;
        parentNameVal = root.querySelector('#pp-parent-name')?.value || parentNameVal;
        bookTitleVal = root.querySelector('#pp-book-title')?.value || bookTitleVal;
        bookAuthorVal = root.querySelector('#pp-book-author')?.value || bookAuthorVal;
        pagesReadVal = root.querySelector('#pp-pages')?.value || pagesReadVal;
        reflectionVal = root.querySelector('#pp-reflection')?.value || reflectionVal;
        draw();
      });

      const titleEl = root.querySelector('#pp-book-title');
      const authorEl = root.querySelector('#pp-book-author');
      const pagesEl = root.querySelector('#pp-pages');
      const finishBtn = root.querySelector('#pp-btn-finish');

      root.querySelectorAll('[data-pp-qtitle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (titleEl) titleEl.value = btn.dataset.ppQtitle || '';
          if (authorEl) authorEl.value = btn.dataset.ppQauthor || '';
          bookTitleVal = titleEl?.value || '';
          bookAuthorVal = authorEl?.value || '';
        });
      });

      root.querySelectorAll('[data-pp-qpages]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (pagesEl) {
            pagesEl.value = btn.dataset.ppQpages;
            pagesReadVal = pagesEl.value;
          }
        });
      });

      finishBtn?.addEventListener('click', () => {
        isFinished = !isFinished;
        finishBtn.classList.toggle('btn-primary', isFinished);
        finishBtn.classList.toggle('btn-secondary', !isFinished);
        finishBtn.textContent = isFinished ? '✓ Tamat / Buku Selesai (+20 Poin)' : 'Tandai Tamat / Selesai (+20 Poin)';
      });

      reactionCtrl = bindChildReactionPicker(root, 'data-pp-mood', DEFAULT_CHILD_REACTION);
      photoCtrl = bindPhotoCaptureControls(root, {
        prefix: 'pp-photo',
        initialImage: '',
        facingMode: 'environment',
      });

      const form = root.querySelector('#parent-report-form');
      const errBox = root.querySelector('#pp-err');
      const submitBtn = root.querySelector('#pp-submit-btn');

      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (submitting) return;
        errBox.style.display = 'none';

        selectedStudentId = Number(root.querySelector('#pp-student')?.value) || null;
        parentNameVal = (root.querySelector('#pp-parent-name')?.value || '').trim();
        bookTitleVal = (titleEl?.value || '').trim();
        bookAuthorVal = (authorEl?.value || '').trim();
        pagesReadVal = String(pagesEl?.value || '1');
        reflectionVal = (root.querySelector('#pp-reflection')?.value || '').trim();

        submitting = true;
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Menyimpan laporan...';
        }

        try {
          const saved = await apiFetch(`/api/public/parent-report/${encodeURIComponent(token)}`, {
            method: 'POST',
            body: {
              student_id: selectedStudentId,
              parent_name: parentNameVal,
              book_title: bookTitleVal,
              book_author: bookAuthorVal,
              pages_read: Number.parseInt(pagesReadVal, 10) || 1,
              finished: isFinished,
              mood_reaction: reactionCtrl ? reactionCtrl.getMood() : DEFAULT_CHILD_REACTION,
              reflection: reflectionVal,
              cover_image: photoCtrl ? photoCtrl.getPhoto() : '',
              log_date: todayISO(),
            },
          });
          localStorage.setItem(`rabbit_parent_name_${token}`, parentNameVal);
          lastSubmitted = saved;
          submitting = false;
          showToast('Laporan bacaan berhasil disimpan!');
          draw();
        } catch (err) {
          submitting = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Kirim Laporan Bacaan →';
          }
          errBox.textContent = err.message || 'Gagal menyimpan laporan.';
          errBox.style.display = 'block';
        }
      });
    }

    load();
  }

  window.RabbitParentPortalView = { render };
})();

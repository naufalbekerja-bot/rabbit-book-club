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

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        return reject(new Error('Please choose an image file.'));
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          resolve(compressImageElement(img, img.naturalWidth, img.naturalHeight));
        };
        img.onerror = () => reject(new Error('Could not read the selected image.'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.readAsDataURL(file);
    });
  }

  function renderBookThumb(coverImage, title, small = false) {
    if (!coverImage) return '';
    return `<img src="${escapeHtml(coverImage)}" alt="${escapeHtml(title || 'Book cover')}" class="book-cover-thumb${small ? ' sm' : ''}" />`;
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

  function renderTopbar(user, clubInfo) {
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
            <div class="user-chip">
              <span class="avatar-dot" style="background:${escapeHtml(user.avatar_color || '#1F4D3A')}">
                ${escapeHtml(initials(user.full_name))}
              </span>
              <span>${escapeHtml(user.full_name)}</span>
              <span class="badge ${user.role === 'librarian' ? 'badge-green' : 'badge-orange'}">
                ${escapeHtml(roleLabel)}
              </span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-change-pw">${escapeHtml(t('btn_password'))}</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-logout">${escapeHtml(t('btn_sign_out'))}</button>
          </div>
        </div>
      </header>
    `;
  }

  function bindTopbarEvents(container, onLogout) {
    window.RabbitI18n.bindLangToggle(container);
    const pwBtn = container.querySelector('#btn-change-pw');
    const outBtn = container.querySelector('#btn-logout');
    if (pwBtn) pwBtn.addEventListener('click', openChangePasswordModal);
    if (outBtn) {
      outBtn.addEventListener('click', async () => {
        await apiFetch('/api/auth/logout', { method: 'POST' });
        onLogout();
      });
    }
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
    renderSourceBadge,
    renderPeerCommentBox,
    openPeerCommentModal,
    apiFetch,
    showToast,
    openModal,
    openChangePasswordModal,
    renderTopbar,
    bindTopbarEvents,
  };
})();

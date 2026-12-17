(() => {
  const { apiFetch, showToast } = window.RabbitUI;
  const { t } = window.RabbitI18n;
  const appRoot = document.getElementById('app');

  let currentUser = null;
  let clubInfo = {
    app_name: 'Rabbit',
    app_subtitle: 'Reading Habit Activity',
    school_name: 'Labschool Cibubur',
    club_name: 'Perpustakaan',
  };

  function renderForUser(user) {
    currentUser = user || null;
    if (!currentUser) {
      window.RabbitUI.stopLiveActivityMonitors?.();
      window.RabbitAuthView.render(appRoot, clubInfo, (loggedInUser) => {
        renderForUser(loggedInUser);
      });
      return;
    }

    if (currentUser.role === 'librarian') {
      window.RabbitLibrarianView.render(appRoot, currentUser, clubInfo, () => renderForUser(null));
    } else if (currentUser.role === 'teacher') {
      window.RabbitTeacherView.render(appRoot, currentUser, clubInfo, () => renderForUser(null));
    } else {
      window.RabbitStudentView.render(appRoot, currentUser, clubInfo, () => renderForUser(null));
    }
  }

  window.RabbitI18n.onChange(() => {
    renderForUser(currentUser);
  });

  window.addEventListener('rabbit-user-updated', (e) => {
    if (e.detail) {
      renderForUser(e.detail);
    }
  });

  function extractLaporToken() {
    try {
      const m = String(window.location.pathname || '').match(/^\/lapor\/([a-zA-Z0-9_-]{4,80})\/?$/);
      if (m) return m[1];
      const sp = new URLSearchParams(window.location.search || '');
      const q = String(sp.get('lapor') || '').trim();
      if (/^[a-zA-Z0-9_-]{4,80}$/.test(q)) return q;
    } catch {
      // ignore
    }
    return '';
  }

  async function boot() {
    try {
      const info = await apiFetch('/api/auth/club-info');
      clubInfo = info;
      const laporToken = extractLaporToken();
      if (laporToken && window.RabbitParentPortalView) {
        window.RabbitParentPortalView.render(appRoot, laporToken, clubInfo);
        return;
      }
      const me = await apiFetch('/api/auth/me');
      renderForUser(me.user);
    } catch (err) {
      showToast(err.message || t('toast_connect_err'), true);
      renderForUser(null);
    }
  }

  boot();
})();

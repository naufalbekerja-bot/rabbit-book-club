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

  async function boot() {
    try {
      const [info, me] = await Promise.all([
        apiFetch('/api/auth/club-info'),
        apiFetch('/api/auth/me'),
      ]);
      clubInfo = info;
      renderForUser(me.user);
    } catch (err) {
      showToast(err.message || t('toast_connect_err'), true);
      renderForUser(null);
    }
  }

  boot();
})();

window.RabbitAuthView = (() => {
  const { escapeHtml, rabbitLogoImg, apiFetch, showToast } = window.RabbitUI;
  const { t, renderLangToggle, bindLangToggle } = window.RabbitI18n;

  function render(root, clubInfo, onAuthSuccess) {
    let mode = 'login'; // 'login' | 'register'

    function draw() {
      root.innerHTML = `
        <div class="auth-page">
          <div style="width:100%;max-width:980px;">
            <div class="auth-top-bar">
              <div class="club-pill" style="margin-bottom:0;">
                <span>${escapeHtml(clubInfo.school_name)} · ${escapeHtml(clubInfo.club_name)}</span>
              </div>
              ${renderLangToggle()}
            </div>

            <div class="auth-shell">
              <section class="auth-hero">
                <div class="hero-logo-card">
                  ${rabbitLogoImg('hero-logo-img')}
                </div>
                <h1 style="white-space:pre-line;">${escapeHtml(t('auth_hero_title'))}</h1>
                <p class="lead">${escapeHtml(t('auth_hero_lead'))}</p>

                <div class="feature-list">
                  <div class="feature-item">
                    <div class="feature-icon">📖</div>
                    <div>
                      <strong>${escapeHtml(t('auth_feat1_title'))}</strong>
                      <span>${escapeHtml(t('auth_feat1_desc'))}</span>
                    </div>
                  </div>
                  <div class="feature-item">
                    <div class="feature-icon">✍️</div>
                    <div>
                      <strong>${escapeHtml(t('auth_feat2_title'))}</strong>
                      <span>${escapeHtml(t('auth_feat2_desc'))}</span>
                    </div>
                  </div>
                  <div class="feature-item">
                    <div class="feature-icon">🏫</div>
                    <div>
                      <strong>${escapeHtml(t('auth_feat3_title'))}</strong>
                      <span>${escapeHtml(t('auth_feat3_desc'))}</span>
                    </div>
                  </div>
                </div>
              </section>

              <section class="card auth-card">
                <div class="segmented" role="tablist">
                  <button type="button" class="${mode === 'login' ? 'active' : ''}" data-mode="login">
                    ${escapeHtml(t('tab_sign_in'))}
                  </button>
                  <button type="button" class="${mode === 'register' ? 'active' : ''}" data-mode="register">
                    ${escapeHtml(t('tab_student_signup'))}
                  </button>
                </div>

                <div id="auth-error" class="form-error" style="display:none;margin-bottom:14px;"></div>

                ${
                  mode === 'login'
                    ? `
                  <form id="login-form" class="form-grid">
                    <div class="field">
                      <label for="login-id">${escapeHtml(t('lbl_username_or_email'))}</label>
                      <input id="login-id" class="input" type="text" required autocomplete="username" placeholder="${escapeHtml(t('ph_username_or_email'))}" />
                    </div>
                    <div class="field">
                      <label for="login-pw">${escapeHtml(t('lbl_password'))}</label>
                      <input id="login-pw" class="input" type="password" required autocomplete="current-password" placeholder="${escapeHtml(t('ph_password'))}" />
                    </div>
                    <button type="submit" class="btn btn-primary" style="width:100%;margin-top:4px;">
                      ${escapeHtml(t('btn_sign_in'))}
                    </button>
                  </form>

                  <div class="demo-box">
                    <div class="demo-box-title">${escapeHtml(t('demo_title'))}</div>
                    <div class="demo-actions">
                      <button type="button" class="btn btn-secondary btn-sm" data-demo-user="nadia.putri" data-demo-pw="student123">
                        ${escapeHtml(t('demo_student'))}
                      </button>
                      <button type="button" class="btn btn-secondary btn-sm" data-demo-user="guru.1bintang" data-demo-pw="guru123">
                        ${escapeHtml(t('demo_teacher'))}
                      </button>
                      <button type="button" class="btn btn-secondary btn-sm" data-demo-user="librarian" data-demo-pw="rabbit-lib-2026">
                        ${escapeHtml(t('demo_librarian'))}
                      </button>
                    </div>
                  </div>
                `
                    : `
                  <form id="register-form" class="form-grid">
                    <div class="field">
                      <label for="reg-name">${escapeHtml(t('lbl_full_name'))}</label>
                      <input id="reg-name" class="input" type="text" required placeholder="${escapeHtml(t('ph_full_name'))}" />
                    </div>
                    <div class="form-row-2">
                      <div class="field">
                        <label for="reg-username">${escapeHtml(t('lbl_username'))}</label>
                        <input id="reg-username" class="input" type="text" required placeholder="${escapeHtml(t('ph_username'))}" />
                      </div>
                      <div class="field">
                        <label for="reg-class">${escapeHtml(t('lbl_grade_class'))}</label>
                        <input id="reg-class" class="input" type="text" required placeholder="${escapeHtml(t('ph_grade_class'))}" />
                      </div>
                    </div>
                    <div class="field">
                      <label for="reg-email">${escapeHtml(t('lbl_email_opt'))}</label>
                      <input id="reg-email" class="input" type="email" placeholder="${escapeHtml(t('ph_email_opt'))}" />
                    </div>
                    <div class="form-row-2">
                      <div class="field">
                        <label for="reg-pw">${escapeHtml(t('lbl_password'))}</label>
                        <input id="reg-pw" class="input" type="password" minlength="6" required placeholder="${escapeHtml(t('ph_min6'))}" />
                      </div>
                      <div class="field">
                        <label for="reg-code">${escapeHtml(t('lbl_club_code'))}</label>
                        <input id="reg-code" class="input" type="text" required placeholder="${escapeHtml(t('ph_club_code'))}" />
                      </div>
                    </div>
                    <span class="field-hint">${t('signup_code_hint')}</span>
                    <button type="submit" class="btn btn-accent" style="width:100%;margin-top:4px;">
                      ${escapeHtml(t('btn_create_student'))}
                    </button>
                  </form>
                `
                }
              </section>
            </div>
          </div>
        </div>
      `;

      bindLangToggle(root);

      root.querySelectorAll('[data-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          mode = btn.dataset.mode;
          draw();
        });
      });

      const errBox = root.querySelector('#auth-error');
      const showError = (msg) => {
        errBox.textContent = msg;
        errBox.style.display = 'block';
      };

      if (mode === 'login') {
        const form = root.querySelector('#login-form');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.style.display = 'none';
          try {
            const data = await apiFetch('/api/auth/login', {
              method: 'POST',
              body: {
                identifier: root.querySelector('#login-id').value,
                password: root.querySelector('#login-pw').value,
              },
            });
            showToast(t('toast_welcome_back', { name: data.user.full_name }));
            onAuthSuccess(data.user);
          } catch (err) {
            showError(err.message);
          }
        });

        root.querySelectorAll('[data-demo-user]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            errBox.style.display = 'none';
            try {
              const data = await apiFetch('/api/auth/login', {
                method: 'POST',
                body: {
                  identifier: btn.dataset.demoUser,
                  password: btn.dataset.demoPw,
                },
              });
              showToast(t('toast_signed_in_as', { name: data.user.full_name }));
              onAuthSuccess(data.user);
            } catch (err) {
              showError(err.message);
            }
          });
        });
      } else {
        const form = root.querySelector('#register-form');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.style.display = 'none';
          try {
            const data = await apiFetch('/api/auth/register', {
              method: 'POST',
              body: {
                full_name: root.querySelector('#reg-name').value,
                username: root.querySelector('#reg-username').value,
                grade_class: root.querySelector('#reg-class').value,
                email: root.querySelector('#reg-email').value,
                password: root.querySelector('#reg-pw').value,
                club_code: root.querySelector('#reg-code').value,
              },
            });
            showToast(t('toast_welcome_club'));
            onAuthSuccess(data.user);
          } catch (err) {
            showError(err.message);
          }
        });
      }
    }

    draw();
  }

  return { render };
})();

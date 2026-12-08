window.RabbitI18n = (() => {
  const STORAGE_KEY = 'rabbit_lang';
  let currentLang = localStorage.getItem(STORAGE_KEY) === 'id' ? 'id' : 'en';
  const listeners = new Set();

  const DICT = {
    en: {
      // Common & Topbar
      app_subtitle: 'Reading Habit Activity',
      role_librarian: 'Librarian',
      role_class_prefix: 'Class {cls}',
      btn_password: 'Password',
      btn_sign_out: 'Sign Out',
      btn_save_password: 'Save Password',
      modal_change_pw: 'Change Password',
      lbl_current_pw: 'Current Password',
      lbl_new_pw: 'New Password',
      ph_min6: 'At least 6 characters',
      toast_pw_updated: 'Password updated!',
      toast_connect_err: 'Could not connect to Rabbit server.',
      lang_label: 'Language',

      // Auth Page
      auth_hero_title: 'Rabbit\nReading Habit Activity',
      auth_hero_lead:
        'A shared reading journal for Friday Book Club members to track their pages, capture reflections, and grow reading habits together with Labschool Cibubur librarians.',
      auth_feat1_title: 'Track Books & Daily Pages',
      auth_feat1_desc:
        'Add books to your shelf and watch your reading progress bar fill up session by session.',
      auth_feat2_title: 'Save Friday Book Club Reflections',
      auth_feat2_desc:
        'Jot down favorite quotes, plot twists, and ideas you want to share every Friday.',
      auth_feat3_title: 'Connected with Your Librarian',
      auth_feat3_desc:
        'Librarians can follow club progress, leave encouraging notes, and celebrate milestones.',
      tab_sign_in: 'Sign In',
      tab_student_signup: 'Student Sign Up',
      lbl_username_or_email: 'Username or Email',
      ph_username_or_email: 'e.g. nadia.putri or librarian',
      lbl_password: 'Password',
      ph_password: 'Enter your password',
      btn_sign_in: 'Sign In to Rabbit',
      demo_title: 'Quick Demo Accounts (for testing)',
      demo_student: 'Try Student (Nadia)',
      demo_librarian: 'Try Librarian',
      lbl_full_name: 'Full Name',
      ph_full_name: 'e.g. Nadia Putri',
      lbl_username: 'Username',
      ph_username: 'e.g. nadia.putri',
      lbl_grade_class: 'Grade / Class',
      ph_grade_class: 'e.g. 8A or 10 IPA 1',
      lbl_email_opt: 'Email (optional)',
      ph_email_opt: 'Optional school or personal email',
      lbl_club_code: 'Club Join Code',
      ph_club_code: 'Ask your librarian',
      signup_code_hint:
        'Tip: Default demo club code is <strong>FRIDAYBOOK2026</strong> (librarians can change it anytime).',
      btn_create_student: 'Create My Student Account',
      toast_welcome_back: 'Welcome back, {name}!',
      toast_signed_in_as: 'Signed in as {name}',
      toast_welcome_club: 'Welcome to Friday Book Club!',

      // Student View
      student_greeting: 'Hi, {name}! Happy Reading',
      student_streak_active: '{days}-day reading streak! Keep hopping forward.',
      student_streak_start: 'Log a few pages today to start your Rabbit reading streak!',
      btn_log_reading: '+ Log Reading',
      btn_add_book: '+ Add Book',
      kpi_streak: 'Reading Streak',
      unit_day: 'day',
      unit_days: 'days',
      unit_log: 'log',
      unit_logs: 'logs',
      sub_logs_week: '{count} {unit} this week',
      kpi_pages_week: 'Pages This Week',
      sub_last_7_days: 'Last 7 days',
      kpi_books_finished: 'Books Finished',
      sub_currently_reading: '{count} currently reading',
      kpi_total_pages: 'Total Pages Logged',
      sub_journal_entries: '{count} journal entries',
      habit_title: '7-Day Reading Habit Activity',
      habit_sub: 'Every day you log reading lights up a carrot-orange marker.',
      shelf_title: 'My Bookshelf ({count})',
      filter_all: 'All',
      status_reading: 'Reading',
      status_currently_reading: 'Currently Reading',
      status_finished: 'Finished',
      status_want_to_read: 'Want to Read',
      empty_shelf_title: 'No books here yet',
      empty_shelf_desc:
        "Add the book you're reading for Friday Book Club to start tracking pages.",
      btn_empty_add_book: '+ Add Your First Book',
      page_of_total: 'Page {cur} of {total}',
      btn_log_card: 'Log Reading',
      btn_edit: 'Edit',
      btn_delete: 'Delete',
      journal_title: 'My Reading Journal ({count})',
      empty_journal_title: 'Your journal is ready',
      empty_journal_desc:
        'When you log pages and short reflections, they appear here for you and your librarian.',
      pages_jump: 'p. {from} → p. {to} (+{read} pages)',
      no_written_note: 'Logged pages without a written note.',
      librarian_note_label: 'Librarian Note',
      librarian_default_note: 'Keep up the great reading!',
      confirm_delete_book:
        'Remove "{title}" and its reading logs from your shelf?',
      confirm_delete_log: 'Delete this reading journal entry?',
      toast_book_added: 'Book added to your shelf!',
      toast_book_updated: 'Book updated!',
      toast_book_removed: 'Book removed.',
      toast_need_book_first: 'Add a book first before logging your reading!',
      toast_log_saved: 'Reading logged! Keep up the great habit.',
      toast_log_updated: 'Journal entry updated.',
      toast_log_deleted: 'Journal entry deleted.',

      // Student Modals
      modal_add_book: 'Add a Book to Your Shelf',
      modal_edit_book: 'Edit Book',
      lbl_book_title: 'Book Title',
      ph_book_title: 'e.g. Laskar Pelangi',
      lbl_author: 'Author',
      ph_author: 'e.g. Andrea Hirata',
      lbl_genre: 'Genre / Topic',
      ph_genre: 'e.g. Fantasy, Non-Fiction',
      lbl_total_pages: 'Total Pages',
      lbl_current_page: 'Current Page',
      lbl_reading_status: 'Reading Status',
      lbl_spine_color: 'Spine Accent Color',
      btn_save_changes: 'Save Changes',
      btn_add_book_submit: 'Add Book',
      modal_log_reading: 'Log Reading Progress & Reflection',
      lbl_book: 'Book',
      option_currently_page: '{title} (currently p. {cur}/{total})',
      lbl_page_reached: 'Page Reached',
      hint_prev_bookmark: 'Previous bookmark: p. {cur} of {total}',
      lbl_date: 'Date',
      lbl_entry_tag: 'Entry Tag',
      lbl_reflection_prompt: 'Short Reflection / Friday Book Club Note',
      ph_reflection:
        "What happened in today's chapters? Any favorite quote or question for Friday Book Club?",
      btn_save_entry: 'Save Journal Entry',
      modal_edit_log: 'Edit Reflection — {title}',
      lbl_reflection: 'Reflection',

      // Tags
      tag_Reflection: 'Reflection',
      'tag_Favorite Quote': 'Favorite Quote',
      'tag_Club Discussion Idea': 'Club Discussion Idea',
      'tag_Plot Twist': 'Plot Twist',
      'tag_New Vocabulary': 'New Vocabulary',
      'tag_Book Finished': 'Book Finished',

      // Cover Photo & Camera
      lbl_cover_photo: 'Book Cover Photo (optional)',
      btn_take_photo: '📷 Take Photo (Camera)',
      btn_upload_photo: '🖼️ Upload Photo',
      btn_live_camera: '🎥 Live Webcam',
      btn_snap_photo: 'Snap Cover Photo',
      btn_close_camera: 'Close Camera',
      btn_remove_photo: 'Remove Photo',
      hint_cover_photo: 'Snap a photo of your book cover so friends can recognize it in the Club Feed.',
      err_camera_unavailable: 'Camera could not be started on this device/browser. Try "Take Photo" or "Upload Photo" instead.',

      // Club Feed & Peer Comments
      student_tab_journal: 'My Reading Journal',
      student_tab_feed: 'Club Feed ({count})',
      feed_banner_title: 'Friday Book Club Feed',
      feed_banner_sub: 'Explore books your friends are reading and leave a supportive comment (1 comment per post).',
      ph_search_feed: 'Search book or student...',
      peer_comment_label: 'Peer Comment',
      btn_add_peer_comment: '+ Add Comment (1 max)',
      btn_edit_my_comment: 'Edit My Comment',
      btn_delete_comment: 'Remove',
      badge_comment_taken: '1/1 comment added',
      modal_peer_comment_title: 'Comment on {name}\'s Post',
      lbl_your_peer_comment: 'Your Comment (only 1 peer comment per post)',
      ph_peer_comment: 'e.g. This book looks great! Adding it to my reading list.',
      btn_post_comment: 'Post Comment',
      toast_comment_saved: 'Comment posted!',
      toast_comment_deleted: 'Comment removed.',
      confirm_delete_comment: 'Remove this comment from the post?',

      // ISBN Lookup & School Library Tag
      lbl_isbn_lookup: 'ISBN Barcode Lookup (optional)',
      ph_isbn: 'e.g. 9786022916628',
      btn_find_isbn: 'Find Book',
      btn_finding_isbn: 'Searching...',
      btn_scan_barcode: 'Scan Barcode',
      btn_stop_scan: 'Stop Scanner',
      hint_isbn: 'Enter or scan the 13-digit ISBN on the back of the book to auto-fill title, author, and pages.',
      toast_isbn_found: 'Book details filled from ISBN!',
      err_barcode_unsupported: 'Live barcode scanning is not available on this browser/connection. Enter the 13-digit ISBN number above and click "Find Book".',
      lbl_scan_pointing: 'Point your camera at the book ISBN barcode...',
      lbl_book_source: 'Where is this book from?',
      source_school_library: '🏫 Labschool Cibubur Library',
      source_personal: '🏠 Personal Book',
      badge_school_library: '🏫 School Library',
      filter_feed_all: 'All Books',
      filter_feed_library: '🏫 School Library Only',

      // Librarian View
      lib_banner_title: 'Librarian Dashboard · {club}',
      lib_join_code_label: 'Student Join Code:',
      btn_export_excel: '📊 Export Excel (.xlsx + Charts)',
      btn_export_csv: 'Export CSV',
      settings_profile_title: 'My Librarian Profile',
      lbl_display_name: 'Display Name',
      btn_save_name: 'Save Name',
      toast_name_saved: 'Your display name has been updated!',
      settings_demo_title: '1-Month Sample Data (November)',
      settings_demo_desc: 'Restore or add the 6 sample Friday Book Club students with November reading logs and camera book cover photos (safe: keeps your password, club settings, and real students).',
      btn_load_demo: 'Load / Restore November Sample Data',
      toast_demo_loaded: 'Sample November data loaded ({count} students added)!',
      kpi_club_members: 'Club Members',
      sub_active_week: '{count} active this week',
      sub_reading_logs: '{count} reading logs',
      sub_currently_in_progress: '{count} currently in progress',
      kpi_club_total_pages: 'Club Total Pages',
      sub_all_recorded: 'All recorded journal pages',
      tab_roster: 'Student Progress Roster ({count})',
      tab_feed: 'Club Reflections Feed ({count})',
      tab_settings: 'Club & Account Settings',
      ph_search_students: 'Search student name or class...',
      filter_all_classes: 'All Classes',
      filter_class_item: 'Class {cls}',
      filter_all_activity: 'All Activity',
      filter_active_week: 'Active This Week',
      filter_needs_checkin: 'No Log This Week',
      empty_roster_title: 'No matching students',
      empty_roster_desc: 'Try clearing your search or filters.',
      th_student: 'Student',
      th_current_book: 'Current Book',
      th_finished: 'Finished',
      th_pages: 'Pages (Wk / Total)',
      th_streak: 'Streak',
      th_last_log: 'Last Log',
      no_books_yet: 'No books yet',
      never: 'Never',
      btn_view_journal: 'View Journal',
      empty_feed_title: 'No reflections logged yet',
      empty_feed_desc: 'Once students record reading entries, they will appear here.',
      btn_edit_note: 'Edit Note',
      btn_add_note: '+ Add Note',
      btn_encourage: '+ Encourage',
      logged_no_note: '(Logged pages without a note)',
      settings_club_title: 'Friday Book Club Settings',
      lbl_school_name: 'School Name',
      lbl_club_name: 'Reading Club Name',
      lbl_student_join_code: 'Student Join Code',
      hint_join_code:
        'Students enter this code once when creating their own Rabbit account.',
      btn_save_club_settings: 'Save Club Settings',
      settings_librarians_title: 'Librarian Accounts',
      settings_add_lib_title: 'Add Another Librarian',
      ph_lib_name: 'e.g. Pak Budi',
      ph_lib_user: 'e.g. pak.budi',
      ph_min6_short: 'Min. 6 chars',
      btn_create_librarian: 'Create Librarian Account',
      toast_club_saved: 'Club settings updated!',
      toast_lib_created: 'Librarian account created!',

      // Librarian Modals
      modal_feedback_title: 'Librarian Feedback — {title}',
      lbl_student_reflection: 'Student reflection ({date}):',
      no_written_reflection: '(No written reflection)',
      lbl_reaction_badge: 'Reaction Badge',
      react_none: 'None',
      react_great: '👏 Great',
      react_highlight: '⭐ Highlight',
      react_insightful: '💡 Insightful',
      react_keep_reading: '📖 Keep Reading',
      react_milestone: '🎉 Milestone',
      lbl_encouragement: 'Encouragement or Discussion Note',
      ph_encouragement: "e.g. Great insight! Let's share this at Friday Book Club.",
      btn_save_feedback: 'Save Feedback',
      toast_feedback_saved: 'Feedback saved!',
      modal_student_detail: '{name} — Class {cls}',
      btn_reset_pw: 'Reset Password',
      btn_remove_student: 'Remove Student',
      kpi_streak_short: 'Streak',
      kpi_this_week_short: 'This Week',
      kpi_finished_short: 'Finished',
      kpi_total_pages_short: 'Total Pages',
      lbl_bookshelf_count: 'Bookshelf ({count})',
      lbl_entries_count: 'Reading Journal Entries ({count})',
      no_logs_recorded: 'No reading logs recorded yet.',
      pages_progress: '{cur} / {total} pages',
      modal_reset_pw: 'Reset Password — {name}',
      lbl_new_pw_for: 'New Password for @{username}',
      ph_temp_pw: 'e.g. labschool123',
      hint_temp_pw: 'Share this temporary password with the student so they can sign in.',
      btn_update_student_pw: 'Update Student Password',
      toast_student_pw_reset: 'Student password reset!',
      confirm_remove_student:
        'Remove student "{name}" and all their reading logs? This cannot be undone.',
      toast_student_removed: 'Student removed.',

      // Days
      day_Sun: 'Sun',
      day_Mon: 'Mon',
      day_Tue: 'Tue',
      day_Wed: 'Wed',
      day_Thu: 'Thu',
      day_Fri: 'Fri',
      day_Sat: 'Sat',
    },

    id: {
      // Common & Topbar
      app_subtitle: 'Aktivitas Kebiasaan Membaca',
      role_librarian: 'Pustakawan',
      role_class_prefix: 'Kelas {cls}',
      btn_password: 'Kata Sandi',
      btn_sign_out: 'Keluar',
      btn_save_password: 'Simpan Kata Sandi',
      modal_change_pw: 'Ubah Kata Sandi',
      lbl_current_pw: 'Kata Sandi Saat Ini',
      lbl_new_pw: 'Kata Sandi Baru',
      ph_min6: 'Minimal 6 karakter',
      toast_pw_updated: 'Kata sandi berhasil diperbarui!',
      toast_connect_err: 'Tidak dapat terhubung ke server Rabbit.',
      lang_label: 'Bahasa',

      // Auth Page
      auth_hero_title: 'Rabbit\nReading Habit Activity',
      auth_hero_lead:
        'Jurnal membaca bersama untuk anggota Friday Book Club dalam mencatat progres halaman, menulis refleksi, dan menumbuhkan kebiasaan membaca bersama pustakawan Labschool Cibubur.',
      auth_feat1_title: 'Catat Buku & Halaman Harian',
      auth_feat1_desc:
        'Tambahkan buku ke rakmu dan lihat progres membacamu bertambah di setiap sesi.',
      auth_feat2_title: 'Simpan Refleksi Friday Book Club',
      auth_feat2_desc:
        'Catat kutipan favorit, alur menarik, dan ide diskusi untuk dibagikan setiap hari Jumat.',
      auth_feat3_title: 'Terhubung dengan Pustakawan',
      auth_feat3_desc:
        'Pustakawan dapat memantau progres klub, memberi catatan penyemangat, dan merayakan pencapaian.',
      tab_sign_in: 'Masuk',
      tab_student_signup: 'Daftar Siswa',
      lbl_username_or_email: 'Nama Pengguna atau Email',
      ph_username_or_email: 'mis. nadia.putri atau librarian',
      lbl_password: 'Kata Sandi',
      ph_password: 'Masukkan kata sandi',
      btn_sign_in: 'Masuk ke Rabbit',
      demo_title: 'Akun Demo Cepat (untuk uji coba)',
      demo_student: 'Coba Siswa (Nadia)',
      demo_librarian: 'Coba Pustakawan',
      lbl_full_name: 'Nama Lengkap',
      ph_full_name: 'mis. Nadia Putri',
      lbl_username: 'Nama Pengguna',
      ph_username: 'mis. nadia.putri',
      lbl_grade_class: 'Kelas',
      ph_grade_class: 'mis. 8A atau 10 IPA 1',
      lbl_email_opt: 'Email (opsional)',
      ph_email_opt: 'Email sekolah atau pribadi (opsional)',
      lbl_club_code: 'Kode Gabung Klub',
      ph_club_code: 'Tanyakan ke pustakawan',
      signup_code_hint:
        'Info: Kode demo bawaan adalah <strong>FRIDAYBOOK2026</strong> (pustakawan dapat mengubahnya kapan saja).',
      btn_create_student: 'Buat Akun Siswa Saya',
      toast_welcome_back: 'Selamat datang kembali, {name}!',
      toast_signed_in_as: 'Masuk sebagai {name}',
      toast_welcome_club: 'Selamat bergabung di Friday Book Club!',

      // Student View
      student_greeting: 'Halo, {name}! Selamat Membaca',
      student_streak_active: 'Streak membaca {days} hari! Terus melaju.',
      student_streak_start: 'Catat beberapa halaman hari ini untuk memulai streak membacamu!',
      btn_log_reading: '+ Catat Bacaan',
      btn_add_book: '+ Tambah Buku',
      kpi_streak: 'Streak Membaca',
      unit_day: 'hari',
      unit_days: 'hari',
      unit_log: 'catatan',
      unit_logs: 'catatan',
      sub_logs_week: '{count} {unit} minggu ini',
      kpi_pages_week: 'Halaman Minggu Ini',
      sub_last_7_days: '7 hari terakhir',
      kpi_books_finished: 'Buku Selesai',
      sub_currently_reading: '{count} sedang dibaca',
      kpi_total_pages: 'Total Halaman Tercatat',
      sub_journal_entries: '{count} entri jurnal',
      habit_title: 'Aktivitas Kebiasaan Membaca 7 Hari',
      habit_sub: 'Setiap hari kamu mencatat bacaan, penanda oranye akan menyala.',
      shelf_title: 'Rak Buku Saya ({count})',
      filter_all: 'Semua',
      status_reading: 'Sedang Dibaca',
      status_currently_reading: 'Sedang Dibaca',
      status_finished: 'Selesai',
      status_want_to_read: 'Ingin Dibaca',
      empty_shelf_title: 'Belum ada buku di sini',
      empty_shelf_desc:
        'Tambahkan buku yang sedang kamu baca untuk Friday Book Club agar progresmu tercatat.',
      btn_empty_add_book: '+ Tambah Buku Pertamamu',
      page_of_total: 'Halaman {cur} dari {total}',
      btn_log_card: 'Catat Bacaan',
      btn_edit: 'Ubah',
      btn_delete: 'Hapus',
      journal_title: 'Jurnal Membaca Saya ({count})',
      empty_journal_title: 'Jurnalmu sudah siap',
      empty_journal_desc:
        'Catatan halaman dan refleksi singkatmu akan muncul di sini untukmu dan pustakawan.',
      pages_jump: 'hal. {from} → hal. {to} (+{read} halaman)',
      no_written_note: 'Mencatat halaman tanpa catatan tertulis.',
      librarian_note_label: 'Catatan Pustakawan',
      librarian_default_note: 'Terus pertahankan semangat membacamu!',
      confirm_delete_book:
        'Hapus "{title}" beserta seluruh catatan membacanya dari rakmu?',
      confirm_delete_log: 'Hapus entri jurnal membaca ini?',
      toast_book_added: 'Buku berhasil ditambahkan ke rakmu!',
      toast_book_updated: 'Data buku diperbarui!',
      toast_book_removed: 'Buku dihapus.',
      toast_need_book_first: 'Tambahkan buku terlebih dahulu sebelum mencatat bacaan!',
      toast_log_saved: 'Bacaan tercatat! Pertahankan kebiasaan baik ini.',
      toast_log_updated: 'Entri jurnal diperbarui.',
      toast_log_deleted: 'Entri jurnal dihapus.',

      // Student Modals
      modal_add_book: 'Tambah Buku ke Rak',
      modal_edit_book: 'Ubah Data Buku',
      lbl_book_title: 'Judul Buku',
      ph_book_title: 'mis. Laskar Pelangi',
      lbl_author: 'Penulis',
      ph_author: 'mis. Andrea Hirata',
      lbl_genre: 'Genre / Topik',
      ph_genre: 'mis. Fiksi, Non-Fiksi',
      lbl_total_pages: 'Jumlah Halaman',
      lbl_current_page: 'Halaman Saat Ini',
      lbl_reading_status: 'Status Membaca',
      lbl_spine_color: 'Warna Punggung Buku',
      btn_save_changes: 'Simpan Perubahan',
      btn_add_book_submit: 'Tambah Buku',
      modal_log_reading: 'Catat Progres Membaca & Refleksi',
      lbl_book: 'Buku',
      option_currently_page: '{title} (saat ini hal. {cur}/{total})',
      lbl_page_reached: 'Halaman yang Dicapai',
      hint_prev_bookmark: 'Penanda sebelumnya: hal. {cur} dari {total}',
      lbl_date: 'Tanggal',
      lbl_entry_tag: 'Kategori Catatan',
      lbl_reflection_prompt: 'Refleksi Singkat / Catatan Friday Book Club',
      ph_reflection:
        'Apa yang terjadi di bab hari ini? Ada kutipan favorit atau pertanyaan untuk Friday Book Club?',
      btn_save_entry: 'Simpan Entri Jurnal',
      modal_edit_log: 'Ubah Refleksi — {title}',
      lbl_reflection: 'Refleksi',

      // Tags
      tag_Reflection: 'Refleksi',
      'tag_Favorite Quote': 'Kutipan Favorit',
      'tag_Club Discussion Idea': 'Ide Diskusi Klub',
      'tag_Plot Twist': 'Kejutan Cerita',
      'tag_New Vocabulary': 'Kosakata Baru',
      'tag_Book Finished': 'Buku Selesai',

      // Cover Photo & Camera
      lbl_cover_photo: 'Foto Sampul Buku (opsional)',
      btn_take_photo: '📷 Ambil Foto (Kamera)',
      btn_upload_photo: '🖼️ Unggah Foto',
      btn_live_camera: '🎥 Kamera Langsung',
      btn_snap_photo: 'Jepret Sampul',
      btn_close_camera: 'Tutup Kamera',
      btn_remove_photo: 'Hapus Foto',
      hint_cover_photo: 'Foto sampul bukumu agar teman-teman di Umpan Klub bisa melihat dan terinspirasi.',
      err_camera_unavailable: 'Kamera tidak dapat dibuka di perangkat/browser ini. Coba tombol "Ambil Foto" atau "Unggah Foto".',

      // Club Feed & Peer Comments
      student_tab_journal: 'Jurnal Membaca Saya',
      student_tab_feed: 'Umpan Klub ({count})',
      feed_banner_title: 'Umpan Friday Book Club',
      feed_banner_sub: 'Lihat buku yang sedang dibaca temanmu dan tinggalkan komentar (maks. 1 komentar per postingan).',
      ph_search_feed: 'Cari buku atau nama siswa...',
      peer_comment_label: 'Komentar Teman',
      btn_add_peer_comment: '+ Beri Komentar (maks. 1)',
      btn_edit_my_comment: 'Ubah Komentar',
      btn_delete_comment: 'Hapus',
      badge_comment_taken: '1/1 komentar terisi',
      modal_peer_comment_title: 'Komentar untuk Postingan {name}',
      lbl_your_peer_comment: 'Komentarmu (hanya 1 komentar teman per postingan)',
      ph_peer_comment: 'mis. Bukunya kelihatan seru! Aku jadi ingin ikut membacanya.',
      btn_post_comment: 'Kirim Komentar',
      toast_comment_saved: 'Komentar berhasil dikirim!',
      toast_comment_deleted: 'Komentar dihapus.',
      confirm_delete_comment: 'Hapus komentar ini dari postingan?',

      // ISBN Lookup & School Library Tag
      lbl_isbn_lookup: 'Cari via ISBN / Barcode (opsional)',
      ph_isbn: 'mis. 9786022916628',
      btn_find_isbn: 'Cari Buku',
      btn_finding_isbn: 'Mencari...',
      btn_scan_barcode: 'Pindai Barcode',
      btn_stop_scan: 'Tutup Pemindai',
      hint_isbn: 'Ketik atau pindai ISBN 13 digit di sampul belakang buku untuk mengisi judul, penulis, dan jumlah halaman otomatis.',
      toast_isbn_found: 'Detail buku berhasil diisi dari ISBN!',
      err_barcode_unsupported: 'Pemindai barcode kamera belum tersedia di browser/koneksi ini. Ketik angka ISBN 13 digit di atas lalu klik "Cari Buku".',
      lbl_scan_pointing: 'Arahkan kamera ke barcode ISBN buku...',
      lbl_book_source: 'Asal Buku',
      source_school_library: '🏫 Perpustakaan Labschool Cibubur',
      source_personal: '🏠 Buku Pribadi',
      badge_school_library: '🏫 Perpustakaan Sekolah',
      filter_feed_all: 'Semua Buku',
      filter_feed_library: '🏫 Koleksi Perpustakaan',

      // Librarian View
      lib_banner_title: 'Dasbor Pustakawan · {club}',
      lib_join_code_label: 'Kode Gabung Siswa:',
      btn_export_excel: '📊 Ekspor Laporan Excel (.xlsx + Grafik)',
      btn_export_csv: 'Ekspor CSV',
      settings_profile_title: 'Profil Pustakawan Saya',
      lbl_display_name: 'Nama Tampilan',
      btn_save_name: 'Simpan Nama',
      toast_name_saved: 'Nama tampilan berhasil diperbarui!',
      settings_demo_title: 'Data Contoh 1 Bulan (November)',
      settings_demo_desc: 'Pulihkan atau tambahkan 6 siswa contoh Friday Book Club lengkap dengan catatan bulan November dan foto sampul buku kamera (aman: kata sandi, pengaturan klub, dan siswa asli tetap terjaga).',
      btn_load_demo: 'Muat / Pulihkan Data Contoh November',
      toast_demo_loaded: 'Data contoh November dimuat ({count} siswa ditambahkan)!',
      kpi_club_members: 'Anggota Klub',
      sub_active_week: '{count} aktif minggu ini',
      sub_reading_logs: '{count} catatan membaca',
      sub_currently_in_progress: '{count} sedang dibaca',
      kpi_club_total_pages: 'Total Halaman Klub',
      sub_all_recorded: 'Seluruh halaman jurnal tercatat',
      tab_roster: 'Daftar Progres Siswa ({count})',
      tab_feed: 'Umpan Refleksi Klub ({count})',
      tab_settings: 'Pengaturan Klub & Akun',
      ph_search_students: 'Cari nama siswa atau kelas...',
      filter_all_classes: 'Semua Kelas',
      filter_class_item: 'Kelas {cls}',
      filter_all_activity: 'Semua Aktivitas',
      filter_active_week: 'Aktif Minggu Ini',
      filter_needs_checkin: 'Belum Mencatat Minggu Ini',
      empty_roster_title: 'Tidak ada siswa yang cocok',
      empty_roster_desc: 'Coba hapus kata pencarian atau filter.',
      th_student: 'Siswa',
      th_current_book: 'Buku Saat Ini',
      th_finished: 'Selesai',
      th_pages: 'Halaman (Mgg / Total)',
      th_streak: 'Streak',
      th_last_log: 'Catatan Terakhir',
      no_books_yet: 'Belum ada buku',
      never: 'Belum pernah',
      btn_view_journal: 'Lihat Jurnal',
      empty_feed_title: 'Belum ada refleksi tercatat',
      empty_feed_desc: 'Setelah siswa mencatat bacaan, refleksi mereka akan tampil di sini.',
      btn_edit_note: 'Ubah Catatan',
      btn_add_note: '+ Tambah Catatan',
      btn_encourage: '+ Beri Semangat',
      logged_no_note: '(Mencatat halaman tanpa catatan)',
      settings_club_title: 'Pengaturan Friday Book Club',
      lbl_school_name: 'Nama Sekolah',
      lbl_club_name: 'Nama Klub Membaca',
      lbl_student_join_code: 'Kode Gabung Siswa',
      hint_join_code:
        'Siswa memasukkan kode ini sekali saat membuat akun Rabbit mereka sendiri.',
      btn_save_club_settings: 'Simpan Pengaturan Klub',
      settings_librarians_title: 'Akun Pustakawan',
      settings_add_lib_title: 'Tambah Pustakawan Lain',
      ph_lib_name: 'mis. Pak Budi',
      ph_lib_user: 'mis. pak.budi',
      ph_min6_short: 'Min. 6 karakter',
      btn_create_librarian: 'Buat Akun Pustakawan',
      toast_club_saved: 'Pengaturan klub diperbarui!',
      toast_lib_created: 'Akun pustakawan berhasil dibuat!',

      // Librarian Modals
      modal_feedback_title: 'Umpan Balik Pustakawan — {title}',
      lbl_student_reflection: 'Refleksi siswa ({date}):',
      no_written_reflection: '(Tidak ada refleksi tertulis)',
      lbl_reaction_badge: 'Lencana Reaksi',
      react_none: 'Tanpa Lencana',
      react_great: '👏 Hebat',
      react_highlight: '⭐ Pilihan',
      react_insightful: '💡 Penuh Makna',
      react_keep_reading: '📖 Lanjutkan',
      react_milestone: '🎉 Pencapaian',
      lbl_encouragement: 'Catatan Semangat atau Diskusi',
      ph_encouragement: 'mis. Pemikiran bagus! Mari kita bahas di Friday Book Club.',
      btn_save_feedback: 'Simpan Umpan Balik',
      toast_feedback_saved: 'Umpan balik tersimpan!',
      modal_student_detail: '{name} — Kelas {cls}',
      btn_reset_pw: 'Atur Ulang Sandi',
      btn_remove_student: 'Hapus Siswa',
      kpi_streak_short: 'Streak',
      kpi_this_week_short: 'Minggu Ini',
      kpi_finished_short: 'Selesai',
      kpi_total_pages_short: 'Total Halaman',
      lbl_bookshelf_count: 'Rak Buku ({count})',
      lbl_entries_count: 'Entri Jurnal Membaca ({count})',
      no_logs_recorded: 'Belum ada catatan membaca.',
      pages_progress: '{cur} / {total} halaman',
      modal_reset_pw: 'Atur Ulang Kata Sandi — {name}',
      lbl_new_pw_for: 'Kata Sandi Baru untuk @{username}',
      ph_temp_pw: 'mis. labschool123',
      hint_temp_pw: 'Bagikan kata sandi sementara ini kepada siswa agar dapat masuk.',
      btn_update_student_pw: 'Perbarui Kata Sandi Siswa',
      toast_student_pw_reset: 'Kata sandi siswa berhasil diatur ulang!',
      confirm_remove_student:
        'Hapus akun siswa "{name}" beserta seluruh catatan membacanya? Tindakan ini tidak dapat dibatalkan.',
      toast_student_removed: 'Akun siswa dihapus.',

      // Days
      day_Sun: 'Min',
      day_Mon: 'Sen',
      day_Tue: 'Sel',
      day_Wed: 'Rab',
      day_Thu: 'Kam',
      day_Fri: 'Jum',
      day_Sat: 'Sab',
    },
  };

  function getLang() {
    return currentLang;
  }

  function setLang(lang) {
    const next = lang === 'id' ? 'id' : 'en';
    if (next === currentLang) return;
    currentLang = next;
    localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
    for (const cb of listeners) {
      try {
        cb(next);
      } catch (e) {
        console.error(e);
      }
    }
  }

  function onChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }

  function t(key, vars = {}) {
    const table = DICT[currentLang] || DICT.en;
    let str = table[key] !== undefined ? table[key] : DICT.en[key] !== undefined ? DICT.en[key] : key;
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v ?? ''));
    }
    return str;
  }

  function translateTag(tag) {
    return t(`tag_${tag}`) === `tag_${tag}` ? tag : t(`tag_${tag}`);
  }

  function translateDay(dayLabel) {
    return t(`day_${dayLabel}`) === `day_${dayLabel}` ? dayLabel : t(`day_${dayLabel}`);
  }

  function renderLangToggle() {
    return `
      <div class="lang-switch" role="group" aria-label="${t('lang_label')}">
        <button type="button" class="lang-btn ${currentLang === 'en' ? 'active' : ''}" data-set-lang="en">EN</button>
        <button type="button" class="lang-btn ${currentLang === 'id' ? 'active' : ''}" data-set-lang="id">ID</button>
      </div>
    `;
  }

  function bindLangToggle(container) {
    container.querySelectorAll('[data-set-lang]').forEach((btn) => {
      btn.addEventListener('click', () => setLang(btn.dataset.setLang));
    });
  }

  document.documentElement.lang = currentLang;

  return {
    getLang,
    setLang,
    onChange,
    t,
    translateTag,
    translateDay,
    renderLangToggle,
    bindLangToggle,
  };
})();

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { lookupIsbn } = require('../src/isbnLookup');

function extractCookie(setCookieHeader) {
  if (!setCookieHeader) return '';
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return first.split(';')[0];
}

async function startTestServer() {
  const mockIsbnLookup = async (raw) => {
    if (raw === '9786022916628') {
      return {
        book: {
          isbn: '9786022916628',
          title: 'Laskar Pelangi',
          author: 'Andrea Hirata',
          total_pages: 529,
          genre: 'Indonesian Literature',
          cover_image: '',
        },
      };
    }
    return { error: 'Invalid ISBN. Please enter 10 or 13 digits.', status: 400 };
  };
  const { app, db } = await createApp({
    dbPath: ':memory:',
    seedDemo: true,
    sessionSecret: 'test-secret',
    isbnLookup: mockIsbnLookup,
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.cookie ? { Cookie: options.cookie } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON (e.g. CSV)
    }
    return { status: res.status, headers: res.headers, text, json };
  }

  return { server, db, baseUrl, request };
}

test('Rabbit end-to-end auth, student journal, and librarian dashboard flow', async (t) => {
  const { server, db, baseUrl, request } = await startTestServer();
  t.after(async () => {
    server.close();
    await db.close();
  });

  // 1. Public club info does not leak club_code
  const info = await request('/api/auth/club-info');
  assert.equal(info.status, 200);
  assert.equal(info.json.school_name, 'Labschool Cibubur');
  assert.equal(info.json.club_name, 'Perpustakaan');
  assert.equal(info.json.club_code, undefined);

  const appQr = await request('/api/auth/app-qr?url=https://rabbit-book-club.vercel.app');
  assert.equal(appQr.status, 200);
  assert.equal(appQr.json.url, 'https://rabbit-book-club.vercel.app');
  assert.ok(appQr.json.size >= 21 && Array.isArray(appQr.json.modules));

  // 2. Student registration works directly without a join code
  const goodReg = await request('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Dewi Lestari',
      username: 'dewi.lestari',
      grade_class: '7A',
      password: 'password123',
    },
  });
  assert.equal(goodReg.status, 201);
  assert.equal(goodReg.json.user.role, 'student');
  const studentCookie = extractCookie(goodReg.headers.get('set-cookie'));
  assert.ok(studentCookie.includes('rabbit_session='));

  // 4. Student cannot access librarian endpoints
  const forbidden = await request('/api/librarian/overview', { cookie: studentCookie });
  assert.equal(forbidden.status, 403);

  // 5. Student adds a book (with cover photo) and logs reading progress + reflection
  const tinyJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP///8A/wD/AP//2wBDAP///8A/wD/AP//wgARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdAB//2Q==';
  const badCover = await request('/api/student/books', {
    method: 'POST',
    cookie: studentCookie,
    body: {
      title: 'Bad Cover Book',
      total_pages: 100,
      cover_image: 'not-an-image',
    },
  });
  assert.equal(badCover.status, 400);

  const addBook = await request('/api/student/books', {
    method: 'POST',
    cookie: studentCookie,
    body: {
      title: 'Perahu Kertas',
      author: 'Dee Lestari',
      genre: 'Indonesian Literature',
      total_pages: 444,
      current_page: 20,
      status: 'reading',
      book_source: 'school_library',
      isbn: '9789791227780',
      cover_image: tinyJpeg,
    },
  });
  assert.equal(addBook.status, 201);
  assert.equal(addBook.json.book.cover_image, tinyJpeg);
  assert.equal(addBook.json.book.book_source, 'school_library');
  assert.equal(addBook.json.book.isbn, '9789791227780');
  const bookId = addBook.json.book.id;

  // 5b. ISBN lookup endpoint works for authenticated users
  const isbnOk = await request('/api/books/isbn/9786022916628', { cookie: studentCookie });
  assert.equal(isbnOk.status, 200);
  assert.equal(isbnOk.json.book.title, 'Laskar Pelangi');
  assert.equal(isbnOk.json.book.total_pages, 529);

  const logEntry = await request('/api/student/logs', {
    method: 'POST',
    cookie: studentCookie,
    body: {
      book_id: bookId,
      page_to: 65,
      tag: 'Club Discussion Idea',
      reflection: 'Kugy is such an imaginative character!',
    },
  });
  assert.equal(logEntry.status, 201);
  assert.equal(logEntry.json.log.pages_read, 45);
  assert.equal(logEntry.json.log.page_from, 20);
  assert.equal(logEntry.json.log.page_to, 65);
  const logId = logEntry.json.log.id;

  // Verify book bookmark updated (20 initial pages + 45 logged pages = 65 total)
  const dash = await request('/api/student/dashboard', { cookie: studentCookie });
  assert.equal(dash.status, 200);
  assert.equal(dash.json.books[0].current_page, 65);
  assert.equal(dash.json.stats.total_pages_logged, 65);
  assert.equal(dash.json.stats.streak_days, 1);

  // 6. Librarian logs in and reviews student progress
  const libLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'librarian', password: 'rabbit-lib-2026' },
  });
  assert.equal(libLogin.status, 200);
  assert.equal(libLogin.json.user.role, 'librarian');
  const libCookie = extractCookie(libLogin.headers.get('set-cookie'));

  const overview = await request('/api/librarian/overview', { cookie: libCookie });
  assert.equal(overview.status, 200);
  const dewi = overview.json.students.find((s) => s.username === 'dewi.lestari');
  assert.ok(dewi);
  assert.equal(dewi.stats.total_pages_logged, 65);
  assert.ok(Array.isArray(overview.json.rankings.class_rankings));
  const class1B = overview.json.rankings.class_rankings.find((c) => c.grade_class === '1 Bintang');
  assert.ok(class1B && Array.isArray(class1B.students) && class1B.students.length >= 15);
  assert.equal(class1B.students[0].rank, 1);

  // Librarian can update their display name
  const renameLib = await request('/api/auth/profile', {
    method: 'PATCH',
    cookie: libCookie,
    body: { full_name: 'Naufal (Librarian)' },
  });
  assert.equal(renameLib.status, 200);
  assert.equal(renameLib.json.user.full_name, 'Naufal (Librarian)');

  // 7. Librarian leaves encouragement on Siti's reading log
  const feedback = await request(`/api/librarian/logs/${logId}/feedback`, {
    method: 'POST',
    cookie: libCookie,
    body: {
      reaction: '⭐',
      note: 'Great observation, Siti! Share this on Friday.',
    },
  });
  assert.equal(feedback.status, 200);
  assert.equal(feedback.json.log.librarian_reaction, '⭐');

  // Student sees the librarian's note on their dashboard
  const dashAfter = await request('/api/student/dashboard', { cookie: studentCookie });
  assert.equal(dashAfter.json.logs[0].librarian_note, 'Great observation, Siti! Share this on Friday.');

  // 7b. Open SMP/SMA Feed (No Klans), SD Feed Isolation, Rankings (TOP READER & Own Class) & single peer comment rules
  const dewiFeedRes = await request('/api/club/feed', { cookie: studentCookie });
  assert.equal(dewiFeedRes.status, 200);
  assert.equal(dewiFeedRes.json.in_clan, false);
  const dewiPost = dewiFeedRes.json.posts.find((p) => p.id === logId);
  assert.ok(dewiPost);
  assert.equal(dewiPost.book_cover_image, tinyJpeg);
  assert.equal(dewiPost.book_source, 'school_library');

  // Author cannot comment on own post
  const selfComment = await request(`/api/club/posts/${logId}/comment`, {
    method: 'POST',
    cookie: studentCookie,
    body: { comment: 'Commenting on myself' },
  });
  assert.equal(selfComment.status, 403);

  // Clean slate for newly registered real students (is_demo = 0 sees 0 demo posts/events while demo/librarian keep demo pack)
  const cleanTicker = await request('/api/club/activity-stream', { cookie: studentCookie });
  assert.equal(cleanTicker.status, 200);
  assert.ok(!cleanTicker.json.events.some((ev) => ev.actor_name === 'Nadia Putri'));

  const cleanRank = await request('/api/club/rankings?period=month', { cookie: studentCookie });
  assert.equal(cleanRank.status, 200);
  assert.ok(!cleanRank.json.school_top_points.some((s) => s.username === 'kevin.8b' || s.username === 'nadia.putri' || s.username === 'rafa.9a'));
  assert.deepEqual(cleanRank.json.clan_rankings, []);
  assert.ok(cleanRank.json.my_class_rankings && cleanRank.json.my_class_rankings.grade_class === '7A');

  // Demo account Nadia Putri has NO clan (Klans removed), sees ALL demo SMP/SMA posts (e.g. alya.kurnia) in one open feed
  const nadiaLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'nadia.putri', password: 'student123' },
  });
  const nadiaCookie = extractCookie(nadiaLogin.headers.get('set-cookie'));
  const nadiaClansDir = await request('/api/club/clans', { cookie: nadiaCookie });
  assert.equal(nadiaClansDir.status, 200);
  assert.equal(nadiaClansDir.json.clans.length, 0);
  assert.equal(nadiaClansDir.json.my_clan, null);

  const nadiaFeed = await request('/api/club/feed', { cookie: nadiaCookie });
  assert.equal(nadiaFeed.status, 200);
  assert.equal(nadiaFeed.json.in_clan, false);
  // Open SMP/SMA feed includes students across classes (e.g. alya.kurnia alongside nadia.putri)
  assert.ok(nadiaFeed.json.posts.some((p) => p.student_username === 'alya.kurnia'));
  // Seeded demo showcase includes >= 7 comments for +5 pagination
  const paginatedPost = nadiaFeed.json.posts.find((p) => (p.comments || []).length >= 7);
  assert.ok(paginatedPost);

  const rafiLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'rafi.pratama', password: 'student123' },
  });
  const rafiCookie = extractCookie(rafiLogin.headers.get('set-cookie'));

  // Real SMP student Adi (class 8B) sees Dewi's (class 7A) post without joining any Klan, likes, and comments
  const adiReg = await request('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Adi Pratama',
      username: 'adi.real',
      grade_class: '8B',
      password: 'password123',
    },
  });
  assert.equal(adiReg.status, 201);
  assert.equal(adiReg.json.user.is_demo, 0);
  const adiCookie = extractCookie(adiReg.headers.get('set-cookie'));

  // SD real student (class 2 Matahari) remains isolated from SMP/SMA open feed
  const sdRealReg = await request('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Bima SD',
      username: 'bima.sd.real',
      grade_class: '2 Matahari',
      password: 'password123',
    },
  });
  assert.equal(sdRealReg.status, 201);
  const sdRealCookie = extractCookie(sdRealReg.headers.get('set-cookie'));
  const sdRealFeed = await request('/api/club/feed', { cookie: sdRealCookie });
  assert.equal(sdRealFeed.status, 200);
  assert.ok(!sdRealFeed.json.posts.some((p) => p.id === logId));
  const sdCrossLike = await request(`/api/club/activities/reading_log/${logId}/like`, {
    method: 'POST',
    cookie: sdRealCookie,
  });
  assert.equal(sdCrossLike.status, 403);
  const sdCrossComment = await request(`/api/club/posts/${logId}/comment`, {
    method: 'POST',
    cookie: sdRealCookie,
    body: { comment: 'SD should not comment on SMP feed' },
  });
  assert.equal(sdCrossComment.status, 403);

  const adiFeed = await request('/api/club/feed', { cookie: adiCookie });
  assert.equal(adiFeed.status, 200);
  assert.ok(adiFeed.json.posts.some((p) => p.id === logId));

  // Adi likes Dewi's reading log and toggles Unlike
  const like1 = await request(`/api/club/activities/reading_log/${logId}/like`, {
    method: 'POST',
    cookie: adiCookie,
  });
  assert.equal(like1.status, 200);
  assert.equal(like1.json.liked, true);
  assert.equal(like1.json.likes_count, 1);

  const unlike1 = await request(`/api/club/activities/reading_log/${logId}/like`, {
    method: 'POST',
    cookie: adiCookie,
  });
  assert.equal(unlike1.status, 200);
  assert.equal(unlike1.json.liked, false);
  assert.equal(unlike1.json.likes_count, 0);

  // Like again and leave 1 comment; second POST by same user updates instead of adding a 2nd comment
  await request(`/api/club/activities/reading_log/${logId}/like`, {
    method: 'POST',
    cookie: adiCookie,
  });
  const adiComment1 = await request(`/api/club/posts/${logId}/comment`, {
    method: 'POST',
    cookie: adiCookie,
    body: { comment: 'I loved Perahu Kertas too!' },
  });
  assert.equal(adiComment1.status, 200);
  assert.equal(adiComment1.json.comments_count, 1);

  const adiCommentEdit = await request(`/api/club/posts/${logId}/comment`, {
    method: 'POST',
    cookie: adiCookie,
    body: { comment: 'Edited: Very inspiring book!' },
  });
  assert.equal(adiCommentEdit.status, 200);
  assert.equal(adiCommentEdit.json.comments_count, 1);

  // Rankings endpoint checks (week / month / all) + my_class_rankings
  const rankMonth = await request('/api/club/rankings?period=month', { cookie: nadiaCookie });
  assert.equal(rankMonth.status, 200);
  assert.ok(Array.isArray(rankMonth.json.school_top_books));
  assert.ok(Array.isArray(rankMonth.json.school_top_pages));
  assert.deepEqual(rankMonth.json.clan_rankings, []);
  assert.ok(Array.isArray(rankMonth.json.elementary_classes));
  assert.ok(rankMonth.json.my_class_rankings && rankMonth.json.my_class_rankings.grade_class === '8A');
  assert.ok(rankMonth.json.my_class_rankings.students.some((s) => s.username === 'nadia.putri'));
  // SD 1 Bintang students should NOT appear in SMP/SMA school top 10
  assert.ok(!rankMonth.json.school_top_pages.some((s) => /^1\s/.test(s.grade_class)));

  // 8. Librarian exports CSV safely
  const csv = await request('/api/librarian/export.csv', { cookie: libCookie });
  assert.equal(csv.status, 200);
  assert.ok(csv.text.includes('Dewi Lestari'));
  assert.ok(csv.text.includes('Perahu Kertas'));

  // Librarian exports Excel (.xlsx) with 3 sheets and 2 native charts
  const xlsxRes = await fetch(`${baseUrl}/api/librarian/export.xlsx`, {
    headers: { Cookie: libCookie },
  });
  assert.equal(xlsxRes.status, 200);
  const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer());
  const JSZip = require('jszip');
  const ExcelJS = require('exceljs');
  const zip = await JSZip.loadAsync(xlsxBuf);
  assert.ok(zip.file('xl/charts/chart1.xml'), 'chart1.xml should exist');
  assert.ok(zip.file('xl/charts/chart2.xml'), 'chart2.xml should exist');
  assert.ok(zip.file('xl/drawings/drawing1.xml'), 'drawing1.xml should exist');
  const sheet1Xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
  assert.ok(sheet1Xml.includes('rIdRabbitDraw1'));

  const checkWb = new ExcelJS.Workbook();
  await checkWb.xlsx.load(xlsxBuf);
  assert.deepEqual(
    checkWb.worksheets.map((ws) => ws.name),
    [
      'Ringkasan & Grafik',
      'Progres Siswa',
      'Siswa SD',
      'Siswa SMP',
      'Siswa SMA',
      'Jurnal Bacaan Lengkap',
      'TOP READER Sekolah',
      'Performa Kelas SD',
      'Kunjungan & Peringkat Guru',
    ]
  );
  const sheet2Header = checkWb.getWorksheet('Progres Siswa').getRow(1).values;
  assert.ok(sheet2Header.includes('Unit'));
  assert.ok(sheet2Header.includes('Total Poin'));
  assert.ok(sheet2Header.includes('Kunjungan Perpus'));

  // Librarian can restore/load November demo dataset safely
  const loadDemo = await request('/api/librarian/load-demo-november', {
    method: 'POST',
    cookie: libCookie,
  });
  assert.equal(loadDemo.status, 200);
  assert.equal(loadDemo.json.ok, true);

  // 9. Deleting the log reverts bookmark cleanly
  const delLog = await request(`/api/student/logs/${logId}`, {
    method: 'DELETE',
    cookie: studentCookie,
  });
  assert.equal(delLog.status, 200);

  // 10. Librarian creates a Teacher account; Teacher runs Tuesday Literacy session & quick check-in
  const forbiddenTeacher = await request('/api/librarian/teachers', {
    method: 'POST',
    cookie: studentCookie,
    body: { full_name: 'Fake', username: 'fake.guru', grade_class: '2A', password: 'password123' },
  });
  assert.equal(forbiddenTeacher.status, 403);

  const createTeacher = await request('/api/librarian/teachers', {
    method: 'POST',
    cookie: libCookie,
    body: {
      full_name: 'Pak Dani (Guru 2A)',
      username: 'guru.2a',
      grade_class: '2A',
      password: 'password123',
    },
  });
  assert.equal(createTeacher.status, 201);
  assert.equal(createTeacher.json.teacher.grade_class, '2A');

  // Sign in as seeded Teacher (Ibu Rina, Class 1 Bintang)
  const teacherLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'guru.1bintang', password: 'guru123' },
  });
  assert.equal(teacherLogin.status, 200);
  assert.equal(teacherLogin.json.user.role, 'teacher');
  const teacherCookie = extractCookie(teacherLogin.headers.get('set-cookie'));

  const tDash = await request('/api/teacher/dashboard', { cookie: teacherCookie });
  assert.equal(tDash.status, 200);
  assert.equal(tDash.json.grade_class, '1 Bintang');
  assert.equal(tDash.json.students.length, 15);
  assert.ok(tDash.json.cart_books.length >= 6);

  // Teacher adds a new student without email/password
  const addClassStudent = await request('/api/teacher/students', {
    method: 'POST',
    cookie: teacherCookie,
    body: { full_name: 'Zaki Pratama' },
  });
  assert.equal(addClassStudent.status, 201);
  const zakiId = addClassStudent.json.student.id;

  // Teacher logs a 1-click Storytelling / Read Aloud session
  const storySession = await request('/api/teacher/sessions', {
    method: 'POST',
    cookie: teacherCookie,
    body: {
      activity_type: 'storytelling',
      book_title: 'Dongeng Kancil Cerdik',
      book_author: 'Kak Bimo',
      cover_image: tinyJpeg,
      activity_photo: tinyJpeg,
      notes: 'Semua anak tertawa saat Kancil menipu buaya.',
      student_ids: [zakiId],
    },
  });
  assert.equal(storySession.status, 201);
  assert.equal(storySession.json.logged_students, 1);
  assert.equal(storySession.json.session.activity_photo, tinyJpeg);
  const sessId = storySession.json.session.id;

  // Teacher's Read Aloud session appears in Librarian Reflections Feed & Club Feed, and Librarian can leave feedback
  const libFeedCheck = await request('/api/librarian/overview', { cookie: libCookie });
  const teacherPost = libFeedCheck.json.recent_logs.find(
    (item) => item.feed_type === 'teacher_session' && item.id === sessId
  );
  assert.ok(teacherPost);
  assert.equal(teacherPost.book_title, 'Dongeng Kancil Cerdik');

  const sessFb = await request(`/api/librarian/sessions/${sessId}/feedback`, {
    method: 'POST',
    cookie: libCookie,
    body: { reaction: '⭐', note: 'Sesi read aloud yang luar biasa!' },
  });
  assert.equal(sessFb.status, 200);
  assert.equal(sessFb.json.session.librarian_reaction, '⭐');

  // Librarian manages Book Cart contents (adds & removes a book)
  const libCarts = (await request('/api/librarian/settings', { cookie: libCookie })).json.carts;
  const libAddCartBook = await request(`/api/librarian/carts/${libCarts[0].id}/books`, {
    method: 'POST',
    cookie: libCookie,
    body: { title: 'Buku Baru Pustakawan', author: 'Pustaka', total_pages: 40 },
  });
  assert.equal(libAddCartBook.status, 201);

  // Teacher performs "Baca Buku Bersama" check-in for Zaki with 2 different books on the same day (camera photo + pages read + child reaction)
  const cartBookId = tDash.json.cart_books[0].id;
  const checkin1 = await request('/api/teacher/checkin', {
    method: 'POST',
    cookie: teacherCookie,
    body: {
      student_id: zakiId,
      cart_book_id: cartBookId,
      pages_read: 12,
      finished: false,
      mood_reaction: '🤩',
    },
  });
  assert.equal(checkin1.status, 201);
  assert.equal(checkin1.json.log.pages_read, 12);
  assert.ok(checkin1.json.book && checkin1.json.book.id, 'Teacher check-in must return updated book & stats for immediate receipt preview');
  assert.ok(checkin1.json.student && checkin1.json.stats && Array.isArray(checkin1.json.books));

  const checkin2 = await request('/api/teacher/checkin', {
    method: 'POST',
    cookie: teacherCookie,
    body: {
      student_id: zakiId,
      book_title: 'Buku Gambar Hewan',
      pages_read: 20,
      cover_image: tinyJpeg,
      finished: true,
      mood_reaction: '😊',
    },
  });
  assert.equal(checkin2.status, 201);
  assert.equal(checkin2.json.log.pages_read, 20);

  const tDashAfter = await request('/api/teacher/dashboard', { cookie: teacherCookie });
  const zakiRow = tDashAfter.json.students.find((s) => s.id === zakiId);
  assert.equal(zakiRow.today_count, 3); // 1 storytelling + 2 independent books read today

  // 11. Librarian records an in-library reading visit (even without borrowing!)
  const forbiddenLibVisit = await request('/api/librarian/library-reading', {
    method: 'POST',
    cookie: studentCookie,
    body: { student_id: zakiId, book_title: 'Test', pages_read: 5 },
  });
  assert.equal(forbiddenLibVisit.status, 403);

  const libVisit = await request('/api/librarian/library-reading', {
    method: 'POST',
    cookie: libCookie,
    body: {
      student_id: zakiId,
      book_title: 'Ensiklopedia Dinosaurus',
      book_author: 'Tim Perpus',
      pages_read: 18,
      mood_reaction: '🤩',
      note: 'Membaca antusias di meja baca perpustakaan saat jam istirahat.',
    },
  });
  assert.equal(libVisit.status, 201);
  assert.equal(libVisit.json.log.pages_read, 18);
  assert.equal(libVisit.json.log.activity_mode, 'library_visit');
  assert.equal(libVisit.json.log.mood_reaction, '🤩');

  // 12. Librarian notifications + unread red dot + Student/Teacher live activity stream
  const notifsRes = await request('/api/librarian/notifications', { cookie: libCookie });
  assert.equal(notifsRes.status, 200);
  assert.ok(notifsRes.json.notifications.length >= 3);
  assert.ok(notifsRes.json.unread_count >= 3);

  const readNotifs = await request('/api/librarian/notifications/read', {
    method: 'POST',
    cookie: libCookie,
    body: { last_id: notifsRes.json.latest_id },
  });
  assert.equal(readNotifs.status, 200);
  assert.equal(readNotifs.json.unread_count, 0);

  const afterReadNotifs = await request('/api/librarian/notifications', { cookie: libCookie });
  assert.equal(afterReadNotifs.json.unread_count, 0);

  const streamBefore = await request('/api/club/activity-stream?limit=5', { cookie: studentCookie });
  assert.equal(streamBefore.status, 200);
  assert.ok(streamBefore.json.events.length >= 1);
  const prevLatestId = streamBefore.json.latest_id;

  // Trigger another teacher activity -> both stream (sinceId) and librarian unread count increment
  const checkin3 = await request('/api/teacher/checkin', {
    method: 'POST',
    cookie: teacherCookie,
    body: {
      student_id: zakiId,
      book_title: 'Cerita Nusantara',
      pages_read: 12,
      mood_reaction: '😍 5★',
    },
  });
  assert.equal(checkin3.status, 201);

  const streamAfter = await request(`/api/club/activity-stream?sinceId=${prevLatestId}`, {
    cookie: teacherCookie,
  });
  assert.equal(streamAfter.status, 200);
  assert.equal(streamAfter.json.events.length, 1);
  assert.equal(streamAfter.json.events[0].event_type, 'teacher_checkin');

  const notifsAfterNewAct = await request('/api/librarian/notifications', { cookie: libCookie });
  assert.equal(notifsAfterNewAct.json.unread_count, 1);
  assert.ok(Object.prototype.hasOwnProperty.call(notifsAfterNewAct.json.notifications[0], 'target_id'));

  // 12. Monthly reading goal, badges, SMP/SMA-only digital QR card, & filtered export checks
  const smpGoal = await request('/api/student/goal', {
    method: 'PATCH',
    cookie: studentCookie,
    body: { monthly_goal_pages: 350 },
  });
  assert.equal(smpGoal.status, 200);
  assert.equal(smpGoal.json.monthly_goal_pages, 350);

  const smpDash = await request('/api/student/dashboard', { cookie: studentCookie });
  assert.equal(smpDash.status, 200);
  assert.equal(smpDash.json.user.monthly_goal_pages, 350);
  assert.equal(smpDash.json.user.is_elementary, false);
  assert.ok(Array.isArray(smpDash.json.stats.badges) && smpDash.json.stats.badges.length >= 5);

  const smpCard = await request('/api/student/member-card', { cookie: studentCookie });
  assert.equal(smpCard.status, 200);
  assert.match(smpCard.json.card.code, /^RABBIT:STUDENT:\d+$/);
  assert.ok(smpCard.json.card.qr_svg.includes('<svg'));

  const sdReg = await request('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Sari SD',
      username: 'sari.sd3a',
      grade_class: '3A',
      password: 'password123',
    },
  });
  assert.equal(sdReg.status, 201);
  const sdCookie = extractCookie(sdReg.headers.get('set-cookie'));
  const sdCardBlocked = await request('/api/student/member-card', { cookie: sdCookie });
  assert.equal(sdCardBlocked.status, 403);

  const filteredCsv = await request('/api/librarian/export.csv?period=month', { cookie: libCookie });
  assert.equal(filteredCsv.status, 200);
  assert.ok(filteredCsv.text.includes('Pages in Selected Period'));

  const filteredXlsx = await fetch(`${baseUrl}/api/librarian/export.xlsx?period=month`, {
    headers: { Cookie: libCookie },
  });
  assert.equal(filteredXlsx.status, 200);

  // 13. Librarian Class Directory, SD detail (Selter + wali kelas), SMP/SMA detail (Klans), & session fetch for teacher notifications
  const classesDir = await request('/api/librarian/classes', { cookie: libCookie });
  assert.equal(classesDir.status, 200);
  const class1Bintang = classesDir.json.classes.find((c) => c.grade_class === '1 Bintang');
  assert.ok(class1Bintang);
  assert.equal(class1Bintang.is_elementary, true);
  assert.ok(class1Bintang.teachers.length >= 1);

  const sdClassDetail = await request(`/api/librarian/classes/${encodeURIComponent('1 Bintang')}`, {
    cookie: libCookie,
  });
  assert.equal(sdClassDetail.status, 200);
  assert.equal(sdClassDetail.json.is_elementary, true);
  assert.ok(sdClassDetail.json.sessions.length >= 1);
  assert.ok(sdClassDetail.json.students.length >= 1);

  const smpClassDetail = await request('/api/librarian/classes/7A', { cookie: libCookie });
  assert.equal(smpClassDetail.status, 200);
  assert.equal(smpClassDetail.json.is_elementary, false);
  assert.ok(smpClassDetail.json.students.some((s) => s.full_name === 'Dewi Lestari'));

  const fetchedSess = await request(`/api/librarian/sessions/${sessId}`, { cookie: libCookie });
  assert.equal(fetchedSess.status, 200);
  assert.equal(fetchedSess.json.session.book_title, 'Dongeng Kancil Cerdik');

  // 14. Teacher personal reading tracking, 6-badge Bronze/Silver/Gold tiers, Clan badges/medals, & Teacher-to-Teacher comments
  const tAddBook = await request('/api/teacher/personal/books', {
    method: 'POST',
    cookie: teacherCookie,
    body: {
      title: 'Pendidikan Karakter Modern',
      author: 'Prof. Suyanto',
      total_pages: 180,
      status: 'reading',
      book_source: 'personal',
      rating: 4,
    },
  });
  assert.equal(tAddBook.status, 201);
  assert.equal(tAddBook.json.book.rating, 4);
  const tBookId = tAddBook.json.book.id;

  const tAddLog = await request('/api/teacher/personal/logs', {
    method: 'POST',
    cookie: teacherCookie,
    body: {
      book_id: tBookId,
      page_to: 45,
      reflection: 'Inspirasi metode literasi kelas pagi.',
      tag: 'Reflection',
      rating: 5,
    },
  });
  assert.equal(tAddLog.status, 201);

  const tGoalRes = await request('/api/teacher/personal/goal', {
    method: 'PATCH',
    cookie: teacherCookie,
    body: { monthly_goal_pages: 300 },
  });
  assert.equal(tGoalRes.status, 200);
  assert.equal(tGoalRes.json.monthly_goal_pages, 300);

  const tDash2 = await request('/api/teacher/dashboard', { cookie: teacherCookie });
  assert.equal(tDash2.status, 200);
  const updatedTBook = tDash2.json.my_books.find((b) => b.id === tBookId);
  assert.equal(updatedTBook.rating, 5);
  assert.ok(updatedTBook.first_log_date);
  assert.equal(tDash2.json.teacher.monthly_goal_pages, 300);
  assert.equal(tDash2.json.my_stats.badges.length, 6);
  assert.ok(!tDash2.json.my_stats.badges.some((b) => b.id === 'active_reviewer'));
  assert.ok(tDash2.json.my_stats.medal === 'bronze' || tDash2.json.my_stats.medal_summary.earned_medals.bronze);
  assert.ok(Array.isArray(tDash2.json.teacher_feed) && tDash2.json.teacher_feed.length >= 2);

  // Pak Budi's personal reading reflection can be commented on ONCE by Ibu Rina
  const pakBudiPost = tDash2.json.teacher_feed.find((p) => p.student_username === 'pak.budi');
  assert.ok(pakBudiPost);
  const tPeerComment = await request(`/api/club/posts/${pakBudiPost.id}/comment`, {
    method: 'POST',
    cookie: teacherCookie,
    body: { comment: 'Sangat inspiratif Pak Budi! Terima kasih rekomendasinya.' },
  });
  assert.equal(tPeerComment.status, 200);

  // Another teacher (pak.budi) CANNOT add a second comment when peer_comment already belongs to someone else (409)
  const pakBudiLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'pak.budi', password: 'guru123' },
  });
  assert.equal(pakBudiLogin.status, 200);
  const pakBudiCookie = extractCookie(pakBudiLogin.headers.get('set-cookie'));

  const guru1Post = tDash2.json.teacher_feed.find(
    (p) => p.student_username === 'guru.1bintang' && !p.peer_comment
  );
  if (guru1Post) {
    const t2Comment = await request(`/api/club/posts/${guru1Post.id}/comment`, {
      method: 'POST',
      cookie: pakBudiCookie,
      body: { comment: 'Keren Ibu Rina!' },
    });
    assert.equal(t2Comment.status, 200);
  }

  // Verify Gold Student (rafa.9a) retains 6 tiered badges & Gold medal while Klans are removed
  const rafaLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'rafa.9a', password: 'student123' },
  });
  assert.equal(rafaLogin.status, 200);
  const rafaCookie = extractCookie(rafaLogin.headers.get('set-cookie'));
  const rafaDash = await request('/api/student/dashboard', { cookie: rafaCookie });
  assert.equal(rafaDash.status, 200);
  assert.equal(rafaDash.json.stats.badges.length, 6);
  assert.equal(rafaDash.json.stats.medal, 'gold');

  const rafaClans = await request('/api/club/clans', { cookie: rafaCookie });
  assert.equal(rafaClans.status, 200);
  assert.equal(rafaClans.json.my_clan, null);
  assert.equal(rafaClans.json.clans.length, 0);

  // Verify UX flow fixes: teacher personal log edit, filtered student activity-stream, and teacher log in librarian feed
  const tEditLogRes = await request(`/api/teacher/personal/logs/${tAddLog.json.log.id}`, {
    method: 'PATCH',
    cookie: teacherCookie,
    body: {
      reflection: 'Refleksi yang diperbarui: sangat menginspirasi untuk pembelajaran kelas.',
      tag: 'Favorite Quote',
    },
  });
  assert.equal(tEditLogRes.status, 200);
  assert.equal(tEditLogRes.json.log.tag, 'Favorite Quote');

  const stuStream = await request('/api/club/activity-stream?limit=30', { cookie: rafaCookie });
  assert.equal(stuStream.status, 200);
  assert.ok(
    !stuStream.json.events.some(
      (ev) => ev.actor_role === 'teacher' && ['add_book', 'reading_log', 'book_review'].includes(ev.event_type)
    )
  );

  const libOverviewAfterTeacher = await request('/api/librarian/overview', { cookie: libCookie });
  assert.equal(libOverviewAfterTeacher.status, 200);
  const teacherLogInFeed = libOverviewAfterTeacher.json.recent_logs.find(
    (l) => l.feed_type !== 'teacher_session' && l.id === tAddLog.json.log.id
  );
  assert.ok(teacherLogInFeed);
  assert.equal(teacherLogInFeed.student_role, 'teacher');

  const libFeedbackOnTeacher = await request(`/api/librarian/logs/${tAddLog.json.log.id}/feedback`, {
    method: 'POST',
    cookie: libCookie,
    body: { reaction: '⭐', note: 'Teladan literasi yang luar biasa, Bu Rina!' },
  });
  assert.equal(libFeedbackOnTeacher.status, 200);
  assert.equal(libFeedbackOnTeacher.json.log.librarian_reaction, '⭐');

  // Verify Teacher sees Librarian feedback in personal logs + teacher_rankings leaderboard
  const teacherDashAfterFb = await request('/api/teacher/dashboard?period=all', { cookie: teacherCookie });
  assert.equal(teacherDashAfterFb.status, 200);
  const myFeedbackLog = teacherDashAfterFb.json.my_logs.find((l) => l.id === tAddLog.json.log.id);
  assert.ok(myFeedbackLog);
  assert.equal(myFeedbackLog.librarian_reaction, '⭐');
  assert.equal(myFeedbackLog.librarian_note, 'Teladan literasi yang luar biasa, Bu Rina!');
  assert.ok(teacherDashAfterFb.json.teacher_rankings && Array.isArray(teacherDashAfterFb.json.teacher_rankings.teachers));

  // Teacher creates, updates (adding cover + activity photo + editing attending student list), and deletes a Selasa Literasi session
  const allClassStuIds = teacherDashAfterFb.json.students.map((s) => s.id);
  assert.ok(allClassStuIds.length >= 2);
  const removedStuId = allClassStuIds[0];
  const preSessionRemovedStu = await request(`/api/teacher/students/${removedStuId}`, { cookie: teacherCookie });
  const ptsBeforeSession = Number(preSessionRemovedStu.json.stats.points) || 0;

  const tempSession = await request('/api/teacher/sessions', {
    method: 'POST',
    cookie: teacherCookie,
    body: {
      book_title: 'Cerita Kelinci Pagi',
      book_author: 'Bu Rina',
      session_date: '2026-11-18',
      activity_type: 'storytelling',
      notes: 'Awal sesi belum sempat foto',
      student_ids: allClassStuIds,
    },
  });
  assert.equal(tempSession.status, 201);
  assert.deepEqual(tempSession.json.session.attendee_ids, allClassStuIds);

  const midStuDetail = await request(`/api/teacher/students/${removedStuId}`, { cookie: teacherCookie });
  assert.ok(midStuDetail.json.stats.points > ptsBeforeSession, 'Student included in Read Aloud earns points');

  // Edit session: uncheck first student -> attendee_ids & present_count update and removed student's points revert
  const trimmedIds = allClassStuIds.slice(1);
  const editSession = await request(`/api/teacher/sessions/${tempSession.json.session.id}`, {
    method: 'PATCH',
    cookie: teacherCookie,
    body: {
      book_title: 'Cerita Kelinci Pagi (Edisi Revisi)',
      cover_image: tinyJpeg,
      activity_photo: tinyJpeg,
      notes: 'Foto menyusul sesudah kegiatan selesai',
      student_ids: trimmedIds,
    },
  });
  assert.equal(editSession.status, 200);
  assert.equal(editSession.json.session.book_title, 'Cerita Kelinci Pagi (Edisi Revisi)');
  assert.equal(editSession.json.session.cover_image, tinyJpeg);
  assert.equal(editSession.json.session.activity_photo, tinyJpeg);
  assert.equal(editSession.json.session.present_count, trimmedIds.length);
  assert.deepEqual(editSession.json.session.attendee_ids, trimmedIds);

  const postEditRemovedStu = await request(`/api/teacher/students/${removedStuId}`, { cookie: teacherCookie });
  assert.equal(
    Number(postEditRemovedStu.json.stats.points) || 0,
    ptsBeforeSession,
    'Unchecking a student in Edit Session must revert points awarded by that session'
  );

  const delSession = await request(`/api/teacher/sessions/${tempSession.json.session.id}`, {
    method: 'DELETE',
    cookie: teacherCookie,
  });
  assert.equal(delSession.status, 200);

  // Check teacher & 1 Bintang student points before Class Library Visit
  const preVisitDash = await request('/api/teacher/dashboard?period=all', { cookie: teacherCookie });
  const preTeacherPts = Number(preVisitDash.json.my_stats.points) || 0;
  const preVisitsCount = Number(preVisitDash.json.my_stats.class_visits_count) || 0;

  // Librarian records "Berkunjung ke Perpustakaan" for Class 1 Bintang (+15 pts for all students + homeroom teacher)
  const libVisitCreate = await request('/api/librarian/classes/1%20Bintang/library-visit', {
    method: 'POST',
    cookie: libCookie,
    body: {
      visit_date: '2026-11-20',
      visit_time: '09:45',
      notes: 'Membaca bersama di sudut baca perpus',
      activity_photo: tinyJpeg,
    },
  });
  assert.equal(libVisitCreate.status, 201);
  assert.ok(libVisitCreate.json.visit && libVisitCreate.json.visit.id);
  assert.equal(libVisitCreate.json.visit.visit_time, '09:45');
  assert.ok(libVisitCreate.json.attendees_recorded >= 2);

  const postVisitDash = await request('/api/teacher/dashboard?period=all', { cookie: teacherCookie });
  assert.equal(Number(postVisitDash.json.my_stats.class_visits_count), preVisitsCount + 1);
  assert.equal(Number(postVisitDash.json.my_stats.points), preTeacherPts + 15);

  // Class detail and directory reflect library visit
  const classDetailVisit = await request('/api/librarian/classes/1%20Bintang', { cookie: libCookie });
  assert.equal(classDetailVisit.status, 200);
  assert.ok(classDetailVisit.json.library_visits.some((v) => v.id === libVisitCreate.json.visit.id));
  const classDirCheck = await request('/api/librarian/classes', { cookie: libCookie });
  assert.equal(classDirCheck.status, 200);
  const b1Row = classDirCheck.json.classes.find((c) => c.grade_class === '1 Bintang');
  assert.ok(b1Row && b1Row.visits_total >= 1);

  // Point-based School Rankings & Teacher Leaderboard checks
  const ptRankRes = await request('/api/club/rankings?period=all', { cookie: rafaCookie });
  assert.equal(ptRankRes.status, 200);
  assert.ok(Array.isArray(ptRankRes.json.school_top_points) && ptRankRes.json.school_top_points.length > 0);
  for (let i = 1; i < ptRankRes.json.school_top_points.length; i += 1) {
    assert.ok(ptRankRes.json.school_top_points[i - 1].points >= ptRankRes.json.school_top_points[i].points);
  }
  const libOvPoints = await request('/api/librarian/overview?period=all', { cookie: libCookie });
  assert.ok(Array.isArray(libOvPoints.json.rankings.teacher_rankings) && libOvPoints.json.rankings.teacher_rankings.length >= 1);

  // Verify Teacher dashboard sees class library_visits + Librarian can PATCH visit
  assert.ok(
    Array.isArray(postVisitDash.json.library_visits) &&
      postVisitDash.json.library_visits.some((v) => v.id === libVisitCreate.json.visit.id)
  );
  const editVisitRes = await request(`/api/librarian/library-visits/${libVisitCreate.json.visit.id}`, {
    method: 'PATCH',
    cookie: libCookie,
    body: {
      visit_time: '10:30',
      notes: 'Catatan kunjungan diperbarui',
      activity_photo: tinyJpeg,
    },
  });
  assert.equal(editVisitRes.status, 200);
  assert.equal(editVisitRes.json.visit.visit_time, '10:30');
  assert.equal(editVisitRes.json.visit.notes, 'Catatan kunjungan diperbarui');

  // Librarian edits student name/class and bulk promotes a class (then restores)
  const sampleStuId = teacherDashAfterFb.json.students[0].id;
  const origStuName = teacherDashAfterFb.json.students[0].full_name;
  const origStuCls = teacherDashAfterFb.json.students[0].grade_class;
  const editStuRes = await request(`/api/librarian/students/${sampleStuId}`, {
    method: 'PATCH',
    cookie: libCookie,
    body: { full_name: `${origStuName} Uji`, grade_class: '99 Test' },
  });
  assert.equal(editStuRes.status, 200);
  assert.equal(editStuRes.json.student.grade_class, '99 Test');

  const promoRes = await request('/api/librarian/classes/promote', {
    method: 'POST',
    cookie: libCookie,
    body: { from_class: '99 Test', to_class: origStuCls, update_teachers: false },
  });
  assert.equal(promoRes.status, 200);
  assert.equal(promoRes.json.moved_students, 1);

  await request(`/api/librarian/students/${sampleStuId}`, {
    method: 'PATCH',
    cookie: libCookie,
    body: { full_name: origStuName, grade_class: origStuCls },
  });

  // Clean up test visit
  const delVisit = await request(`/api/librarian/library-visits/${libVisitCreate.json.visit.id}`, {
    method: 'DELETE',
    cookie: libCookie,
  });
  assert.equal(delVisit.status, 200);

  // Shuffled Promotion Opsi 1: Download Grade 1 Excel template -> fill Kelas Baru -> dry_run + apply -> restore
  const tplRes = await fetch(`${baseUrl}/api/librarian/students/class-template.xlsx?grade=1`, {
    headers: { Cookie: libCookie },
  });
  assert.equal(tplRes.status, 200);
  const tplBuf = Buffer.from(await tplRes.arrayBuffer());
  const tplWb = new ExcelJS.Workbook();
  await tplWb.xlsx.load(tplBuf);
  const tplWs = tplWb.getWorksheet('Pembagian Kelas Baru');
  assert.ok(tplWs);
  assert.deepEqual(tplWs.getRow(1).values.slice(1, 6), [
    'ID',
    'Username',
    'Nama Lengkap',
    'Kelas Sekarang',
    'Kelas Baru',
  ]);
  const row2OrigClass = String(tplWs.getRow(2).getCell(4).value || '');
  const row3OrigClass = String(tplWs.getRow(3).getCell(4).value || '');
  assert.ok(row2OrigClass.startsWith('1'));
  tplWs.getRow(2).getCell(5).value = '2 Singa';
  tplWs.getRow(3).getCell(5).value = '2 Elang';
  const filledB64 = Buffer.from(await tplWb.xlsx.writeBuffer()).toString('base64');

  const importDry = await request('/api/librarian/students/import-classes', {
    method: 'POST',
    cookie: libCookie,
    body: { file_base64: filledB64, dry_run: true },
  });
  assert.equal(importDry.status, 200);
  assert.equal(importDry.json.changes_count, 2);

  const importApply = await request('/api/librarian/students/import-classes', {
    method: 'POST',
    cookie: libCookie,
    body: { file_base64: filledB64, dry_run: false },
  });
  assert.equal(importApply.status, 200);
  assert.equal(importApply.json.updated_count, 2);

  // Also test blank SD New Student Excel template (`grade=new_sd`) -> create new SD students cleanly!
  const newSdTplRes = await fetch(`${baseUrl}/api/librarian/students/class-template.xlsx?grade=new_sd`, {
    headers: { Cookie: libCookie },
  });
  assert.equal(newSdTplRes.status, 200);
  const newSdWb = new ExcelJS.Workbook();
  await newSdWb.xlsx.load(Buffer.from(await newSdTplRes.arrayBuffer()));
  const newSdWs = newSdWb.getWorksheet('Pembagian Kelas Baru');
  assert.ok(newSdWs);
  newSdWs.getRow(3).values = ['', '', 'Zara Alifia Uji', '1 Teratai'];
  newSdWs.getRow(4).values = ['', '', 'Kiano Pratama Uji', '1 Teratai'];
  const newSdB64 = Buffer.from(await newSdWb.xlsx.writeBuffer()).toString('base64');

  const newSdDry = await request('/api/librarian/students/import-classes', {
    method: 'POST',
    cookie: libCookie,
    body: { file_base64: newSdB64, dry_run: true },
  });
  assert.equal(newSdDry.status, 200);
  assert.equal(newSdDry.json.creates_count, 2);

  const newSdApply = await request('/api/librarian/students/import-classes', {
    method: 'POST',
    cookie: libCookie,
    body: { file_base64: newSdB64, dry_run: false },
  });
  assert.equal(newSdApply.status, 200);
  assert.equal(newSdApply.json.created_count, 2);

  // Clean up test-created SD students
  const ovAfterNewSd = await request('/api/librarian/overview', { cookie: libCookie });
  for (const s of ovAfterNewSd.json.students.filter((st) => st.grade_class === '1 Teratai')) {
    await request(`/api/librarian/students/${s.id}`, { method: 'DELETE', cookie: libCookie });
  }

  // Shuffled Promotion Opsi 2: Batch restore via batch-classes API
  const row2Id = Number(tplWs.getRow(2).getCell(1).value);
  const row3Id = Number(tplWs.getRow(3).getCell(1).value);
  const batchRestore = await request('/api/librarian/students/batch-classes', {
    method: 'POST',
    cookie: libCookie,
    body: {
      updates: [
        { id: row2Id, grade_class: row2OrigClass },
        { id: row3Id, grade_class: row3OrigClass },
      ],
    },
  });
  assert.equal(batchRestore.status, 200);
  assert.equal(batchRestore.json.updated_count, 2);

  // SMP & SMA Mandatory Class Update Notification Popup flow
  const promptEnable = await request('/api/librarian/class-update-prompt', {
    method: 'POST',
    cookie: libCookie,
    body: { action: 'enable', allowed_classes: '7A, 8A, 8B, 9A' },
  });
  assert.equal(promptEnable.status, 200);
  assert.equal(promptEnable.json.enabled, true);

  // SMP student (`rafaCookie`) MUST see class_update_prompt.required === true
  const smpDashPrompt = await request('/api/student/dashboard', { cookie: rafaCookie });
  assert.equal(smpDashPrompt.status, 200);
  assert.equal(smpDashPrompt.json.class_update_prompt.required, true);
  const rafaOrigClass = smpDashPrompt.json.class_update_prompt.current_class;

  // Submitting same class should be rejected (400) so popup persists until changed
  const sameClassAttempt = await request('/api/student/confirm-class', {
    method: 'POST',
    cookie: rafaCookie,
    body: { grade_class: rafaOrigClass },
  });
  assert.equal(sameClassAttempt.status, 400);

  // Changing class (`8B`) succeeds and clears prompt requirement
  const nextSecClass = rafaOrigClass === '8B' ? '9B' : '8B';
  const confirmClassRes = await request('/api/student/confirm-class', {
    method: 'POST',
    cookie: rafaCookie,
    body: { grade_class: nextSecClass },
  });
  assert.equal(confirmClassRes.status, 200);
  assert.equal(confirmClassRes.json.grade_class, nextSecClass);

  const smpDashAfter = await request('/api/student/dashboard', { cookie: rafaCookie });
  assert.equal(smpDashAfter.json.class_update_prompt.required, false);
  assert.equal(smpDashAfter.json.user.grade_class, nextSecClass);

  // Restore student's class & disable prompt cleanly
  await request(`/api/librarian/students/${smpDashAfter.json.user.id}`, {
    method: 'PATCH',
    cookie: libCookie,
    body: { grade_class: rafaOrigClass },
  });
  // SD grade-level leaderboard + 1..25 school ranking check
  const libRankOv = await request('/api/librarian/overview?period=month', { cookie: libCookie });
  assert.equal(libRankOv.status, 200);
  assert.ok(Array.isArray(libRankOv.json.rankings.elementary_by_grade));
  assert.ok(libRankOv.json.rankings.elementary_by_grade.some((g) => g.grade === 1));

  // Verify Librarian session feedback and Teacher SD student receipt dates
  const teacherStudents = await request('/api/teacher/dashboard', { cookie: teacherCookie });
  assert.equal(teacherStudents.status, 200);
  assert.ok(Array.isArray(teacherStudents.json.elementary_rankings.by_grade));
  const c1Student = teacherStudents.json.students.find((s) => s.stats.books_finished > 0);
  if (c1Student) {
    const stuDetail = await request(`/api/teacher/students/${c1Student.id}`, { cookie: teacherCookie });
    assert.equal(stuDetail.status, 200);
    const finBook = stuDetail.json.books.find((b) => b.status === 'finished');
    assert.ok(finBook && finBook.first_log_date);
  }

  const promptDisable = await request('/api/librarian/class-update-prompt', {
    method: 'POST',
    cookie: libCookie,
    body: { action: 'disable' },
  });
  assert.equal(promptDisable.status, 200);
  assert.equal(promptDisable.json.enabled, false);

  // Student & Teacher personal notification endpoints + mark read
  const tNotif = await request('/api/club/notifications', { cookie: teacherCookie });
  assert.equal(tNotif.status, 200);
  assert.ok(Array.isArray(tNotif.json.notifications));
  assert.equal(typeof tNotif.json.unread_count, 'number');
  const tRead = await request('/api/club/notifications/read', { method: 'POST', cookie: teacherCookie, body: {} });
  assert.equal(tRead.status, 200);
  const tNotifAfter = await request('/api/club/notifications', { cookie: teacherCookie });
  assert.equal(tNotifAfter.json.unread_count, 0);

  const sNotif = await request('/api/club/notifications', { cookie: rafaCookie });
  assert.equal(sNotif.status, 200);
  assert.ok(Array.isArray(sNotif.json.notifications));
  const sRead = await request('/api/club/notifications/read', { method: 'POST', cookie: rafaCookie, body: {} });
  assert.equal(sRead.status, 200);
  const sNotifAfter = await request('/api/club/notifications', { cookie: rafaCookie });
  assert.equal(sNotifAfter.json.unread_count, 0);
});

test('lookupIsbn merges Open Library and Google Books safely', async () => {
  const mockFetch = async (url) => {
    if (url.includes('openlibrary.org')) {
      return {
        ok: true,
        json: async () => ({
          'ISBN:9780547928227': {
            title: 'The Hobbit',
            authors: [{ name: 'J.R.R. Tolkien' }],
            number_of_pages: 310,
          },
        }),
      };
    }
    if (url.includes('googleapis.com')) {
      return {
        ok: true,
        json: async () => ({
          items: [{ volumeInfo: { categories: ['Fantasy'] } }],
        }),
      };
    }
    return { ok: false };
  };

  const res = await lookupIsbn('978-0-547-92822-7', mockFetch);
  assert.equal(res.book.isbn, '9780547928227');
  assert.equal(res.book.title, 'The Hobbit');
  assert.equal(res.book.author, 'J.R.R. Tolkien');
  assert.equal(res.book.total_pages, 310);
  assert.equal(res.book.genre, 'Fantasy');

  const invalid = await lookupIsbn('12345', mockFetch);
  assert.equal(invalid.status, 400);
});

test('Vercel handlers (api/index.js and server.js) serve /api/health', async () => {
  const prevDbPath = process.env.RABBIT_DB_PATH;
  process.env.RABBIT_DB_PATH = ':memory:';
  try {
    const http = require('node:http');
    for (const modPath of ['../api/index', '../server']) {
      const handler = require(modPath);
      const server = http.createServer((req, res) => handler(req, res));
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      const json = await res.json();
      assert.equal(res.status, 200);
      assert.equal(json.ok, true);
      assert.equal(json.db, 'sqlite');
      server.close();
    }
  } finally {
    if (prevDbPath === undefined) delete process.env.RABBIT_DB_PATH;
    else process.env.RABBIT_DB_PATH = prevDbPath;
  }
});

test('Onboarding completion, Naufal demo vs Indira real-data split, Solo SMP/SMA visibility, and Excel SD/SMP/SMA sheets', async () => {
  const ExcelJS = require('exceljs');
  const { server, baseUrl, request } = await startTestServer();
  try {
    // 1. Register real SMP and SMA students -> onboarding_seen starts at 0, completes to 1
    const regSmp = await request('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Raka Real SMP',
        username: 'raka.real.smp',
        grade_class: '8B',
        password: 'password123',
      },
    });
    assert.equal(regSmp.status, 201);
    assert.equal(regSmp.json.user.onboarding_seen, 0);
    assert.equal(regSmp.json.user.is_demo, 0);
    const smpCookie = extractCookie(regSmp.headers.get('set-cookie'));

    // Adding a new book with current_page > 0 & optional review automatically creates today's reading log + streak + feed entry
    const addInitialBook = await request('/api/student/books', {
      method: 'POST',
      cookie: smpCookie,
      body: {
        title: 'Aksi Massa',
        author: 'Tan Malaka',
        total_pages: 148,
        current_page: 105,
        status: 'reading',
        reflection: 'Buku sejarah yang menggugah kesadaran membaca.',
      },
    });
    assert.equal(addInitialBook.status, 201);
    assert.ok(addInitialBook.json.initial_log && addInitialBook.json.initial_log.pages_read === 105);
    assert.equal(addInitialBook.json.initial_log.activity_mode, 'new_book');

    const rakaDash = await request('/api/student/dashboard', { cookie: smpCookie });
    assert.equal(rakaDash.status, 200);
    assert.equal(rakaDash.json.stats.streak_days, 1);
    assert.equal(rakaDash.json.stats.total_pages_logged, 105);
    assert.equal(rakaDash.json.stats.pages_this_week, 105);
    assert.equal(rakaDash.json.stats.points, 110, '105 pages + 5 review bonus points');

    // Advancing page via Edit Book (PATCH /books/:id) also creates a delta reading log
    const patchBook = await request(`/api/student/books/${addInitialBook.json.book.id}`, {
      method: 'PATCH',
      cookie: smpCookie,
      body: { current_page: 125 },
    });
    assert.equal(patchBook.status, 200);
    const rakaDashAfterEdit = await request('/api/student/dashboard', { cookie: smpCookie });
    assert.equal(rakaDashAfterEdit.json.stats.total_pages_logged, 125);

    const doneTour = await request('/api/auth/onboarding-complete', {
      method: 'POST',
      cookie: smpCookie,
    });
    assert.equal(doneTour.status, 200);
    assert.equal(doneTour.json.onboarding_seen, 1);
    const meAfterTour = await request('/api/auth/me', { cookie: smpCookie });
    assert.equal(meAfterTour.json.user.onboarding_seen, 1);

    const regSma = await request('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Nadia Real SMA',
        username: 'nadia.real.sma',
        grade_class: '11 IPA',
        password: 'password123',
      },
    });
    assert.equal(regSma.status, 201);
    assert.equal(regSma.json.user.onboarding_seen, 0);

    // 2. Naufal (default 'librarian') logs in -> is_demo === 1 & sees demo showcase students + Excel unit sheets
    const naufalLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'librarian', password: 'rabbit-lib-2026' },
    });
    assert.equal(naufalLogin.status, 200);
    assert.equal(naufalLogin.json.user.is_demo, 1);
    const naufalCookie = extractCookie(naufalLogin.headers.get('set-cookie'));

    const naufalOverview = await request('/api/librarian/overview', { cookie: naufalCookie });
    assert.equal(naufalOverview.status, 200);
    assert.ok(naufalOverview.json.students.length >= 40, 'Naufal should see demo students plus real students');
    assert.ok(Array.isArray(naufalOverview.json.solo_secondary_students));
    assert.ok(
      naufalOverview.json.rankings.elementary_classes.some((c) => c.grade_class === '3 Nusantara') &&
      naufalOverview.json.rankings.elementary_classes.some((c) => c.grade_class === '6 Angkasa'),
      'Demo librarian showcase must include SD classes across Grades 1-6'
    );

    // Create Indira librarian account via Naufal -> should default to is_demo = 0
    const createIndira = await request('/api/librarian/librarians', {
      method: 'POST',
      cookie: naufalCookie,
      body: {
        full_name: 'Indira Pustakawan',
        username: 'indira',
        password: 'password123',
      },
    });
    assert.equal(createIndira.status, 201);
    assert.equal(createIndira.json.librarian.is_demo, 0);

    // Create "Pak Naufal" with username 'labbi' -> MUST also be is_demo = 0 (real-data monitor)
    const createLabbi = await request('/api/librarian/librarians', {
      method: 'POST',
      cookie: naufalCookie,
      body: {
        full_name: 'Pak Naufal',
        username: 'labbi',
        password: 'password123',
      },
    });
    assert.equal(createLabbi.status, 201);
    assert.equal(createLabbi.json.librarian.is_demo, 0);

    const labbiLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'labbi', password: 'password123' },
    });
    assert.equal(labbiLogin.status, 200);
    assert.equal(labbiLogin.json.user.is_demo, 0);
    const labbiCookie = extractCookie(labbiLogin.headers.get('set-cookie'));
    const labbiOverview = await request('/api/librarian/overview', { cookie: labbiCookie });
    assert.equal(labbiOverview.status, 200);
    assert.equal(labbiOverview.json.students.length, 2, 'Pak Naufal (labbi) must see ONLY real students');
    const [labbiClasses, labbiSettings] = await Promise.all([
      request('/api/librarian/classes', { cookie: labbiCookie }),
      request('/api/librarian/settings', { cookie: labbiCookie }),
    ]);
    assert.equal(labbiClasses.json.classes.some((c) => c.grade_class === '1 Bintang' || c.grade_class === '3 Nusantara'), false, 'Pak Naufal (labbi) must not see any demo SD classes');
    assert.equal(labbiSettings.json.carts.length, 0, 'Pak Naufal (labbi) must not see any demo Gerobak carts');

    // 3. Indira logs in -> is_demo === 0, onboarding_seen === 0 initially, sees ONLY real students
    const indiraLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'indira', password: 'password123' },
    });
    assert.equal(indiraLogin.status, 200);
    assert.equal(indiraLogin.json.user.is_demo, 0);
    assert.equal(indiraLogin.json.user.onboarding_seen, 0);
    const indiraCookie = extractCookie(indiraLogin.headers.get('set-cookie'));

    const indiraOverview = await request('/api/librarian/overview', { cookie: indiraCookie });
    assert.equal(indiraOverview.status, 200);
    const usernames = indiraOverview.json.students.map((s) => s.username);
    assert.ok(usernames.includes('raka.real.smp'));
    assert.ok(usernames.includes('nadia.real.sma'));
    assert.equal(indiraOverview.json.students.length, 2, 'Indira must not see any demo students');
    assert.equal(indiraOverview.json.solo_secondary_students.length, 2, 'Both Solo SMP and SMA real students must appear');
    const indiraSettings = await request('/api/librarian/settings', { cookie: indiraCookie });
    assert.equal(indiraSettings.json.carts.length, 0, 'Indira must not see any demo Gerobak carts');
    assert.ok(indiraOverview.json.summary.pages_this_week >= 125, 'Real student book initial pages + edit delta must appear in weekly summary');
    assert.ok(indiraOverview.json.summary.total_pages_logged >= 125);
    assert.ok(
      indiraOverview.json.recent_logs.some(
        (l) => l.student_username === 'raka.real.smp' && l.book_title === 'Aksi Massa' && l.pages_read === 105
      ),
      'Initial pages entered during Add Book must appear in Umpan Progres'
    );

    // Self-action notification rule: when Indira likes Raka's log, ONLY Raka gets notified (not Indira herself)
    const rakaLogForLike = indiraOverview.json.recent_logs.find(
      (l) => l.student_username === 'raka.real.smp' && l.feed_type === 'student_log'
    );
    assert.ok(rakaLogForLike);
    const indiraLike = await request(`/api/club/activities/reading_log/${rakaLogForLike.id}/like`, {
      method: 'POST',
      cookie: indiraCookie,
    });
    assert.equal(indiraLike.status, 200);
    assert.equal(indiraLike.json.liked, true);

    const indiraNotifs = await request('/api/librarian/notifications', { cookie: indiraCookie });
    assert.equal(indiraNotifs.status, 200);
    assert.ok(
      !indiraNotifs.json.notifications.some(
        (n) => n.event_type === 'activity_like' && Number(n.actor_user_id) === Number(indiraLogin.json.user.id)
      ),
      'Actor (Indira) must NOT receive her own like notification'
    );

    const rakaNotifs = await request('/api/club/notifications', { cookie: smpCookie });
    assert.equal(rakaNotifs.status, 200);
    assert.ok(
      rakaNotifs.json.notifications.some((n) => n.event_type === 'activity_like'),
      'Target post owner (Raka) MUST receive the like notification'
    );

    // 4. Indira Excel export splits students cleanly into Siswa SD / Siswa SMP / Siswa SMA sheets
    const xlsxRes = await fetch(`${baseUrl}/api/librarian/export.xlsx`, {
      headers: { Cookie: indiraCookie },
    });
    assert.equal(xlsxRes.status, 200);
    const buf = Buffer.from(await xlsxRes.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const sheetNames = wb.worksheets.map((ws) => ws.name);
    assert.ok(sheetNames.includes('Ringkasan & Grafik'));
    assert.ok(sheetNames.includes('Progres Siswa'));
    assert.ok(sheetNames.includes('Siswa SD'));
    assert.ok(sheetNames.includes('Siswa SMP'));
    assert.ok(sheetNames.includes('Siswa SMA'));

    const smpSheet = wb.getWorksheet('Siswa SMP');
    const smaSheet = wb.getWorksheet('Siswa SMA');
    const sdSheet = wb.getWorksheet('Siswa SD');
    assert.equal(smpSheet.getRow(5).getCell(2).value, 'Raka Real SMP');
    assert.equal(smaSheet.getRow(5).getCell(2).value, 'Nadia Real SMA');
    assert.equal(sdSheet.getRow(5).getCell(2).value, 'Belum ada siswa terdaftar pada unit SD');
  } finally {
    server.close();
  }
});

test('Double-click idempotency guard and dedup_book_progress_logs_v1 cleanup remove double counts cleanly', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { initDatabase } = require('../src/db');

  // 1. Rapid duplicate POST /api/student/books & concurrent POST /api/student/logs guard
  const { server, db, request } = await startTestServer();
  try {
    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Yaquuta Real',
        username: 'yaquuta.real',
        grade_class: '7A',
        password: 'password123',
      },
    });
    assert.equal(reg.status, 201);
    const cookie = extractCookie(reg.headers.get('set-cookie'));

    const firstBook = await request('/api/student/books', {
      method: 'POST',
      cookie,
      body: { title: 'Bumi Manusia', total_pages: 535, current_page: 372, status: 'reading' },
    });
    assert.equal(firstBook.status, 201);

    // Rapid second identical POST /books within 15s returns deduplicated existing book
    const dupBook = await request('/api/student/books', {
      method: 'POST',
      cookie,
      body: { title: 'Bumi Manusia', total_pages: 535, current_page: 372, status: 'reading' },
    });
    assert.equal(dupBook.status, 201);
    assert.equal(dupBook.json.deduplicated, true);
    assert.equal(dupBook.json.book.id, firstBook.json.book.id);

    const dash = await request('/api/student/dashboard', { cookie });
    assert.equal(dash.json.books.length, 1);
    assert.equal(dash.json.logs.length, 1);
    assert.equal(dash.json.stats.total_pages_logged, 372);
  } finally {
    server.close();
  }

  // 2. Startup dedup migration removes duplicate reading_logs and same-minute duplicate books
  const tmpDbPath = path.join(os.tmpdir(), `rabbit-dedup-${Date.now()}.sqlite`);
  try {
    const db1 = await initDatabase({ dbPath: tmpDbPath, seedDemo: false });
    const stuRes = await db1.run(
      `INSERT INTO users (username, full_name, password_hash, role, grade_class, is_demo)
       VALUES ('afiqa.dup', 'Afiqa Dup', 'hash', 'student', '7B', 0)`
    );
    const uid = stuRes.lastInsertRowid;
    const b1 = await db1.run(
      `INSERT INTO books (user_id, title, total_pages, current_page, status, started_at)
       VALUES (?, 'Aksi Massa', 148, 105, 'reading', '2026-12-11')`,
      uid
    );
    // Simulate concurrent backfill inserting 2 identical logs for the same book
    await db1.run(
      `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, activity_mode)
       VALUES (?, ?, '2026-12-11', 0, 105, 105, '', 'Reflection', 'new_book')`,
      uid,
      b1.lastInsertRowid
    );
    await db1.run(
      `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, activity_mode)
       VALUES (?, ?, '2026-12-11', 0, 105, 105, '', 'Reflection', 'new_book')`,
      uid,
      b1.lastInsertRowid
    );
    // Also simulate accidental duplicate review-only (0 page) entries
    await db1.run(
      `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, activity_mode)
       VALUES (?, ?, '2026-12-11', 105, 105, 0, 'Buku ini sangat bagus untuk dibaca.', 'Reflection', 'self')`,
      uid,
      b1.lastInsertRowid
    );
    await db1.run(
      `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, activity_mode)
       VALUES (?, ?, '2026-12-11', 105, 105, 0, 'Buku ini sangat bagus untuk dibaca.', 'Reflection', 'self')`,
      uid,
      b1.lastInsertRowid
    );
    // Reset dedup flags so next initDatabase executes dedup_book_progress_logs_v1 and v2 on existing duplicate rows
    await db1.run("DELETE FROM settings WHERE key IN ('dedup_book_progress_logs_v1', 'dedup_book_progress_logs_v2')");
    await db1.close();

    const db2 = await initDatabase({ dbPath: tmpDbPath, seedDemo: false });
    const logsAfter = await db2.all('SELECT * FROM reading_logs WHERE user_id = ? ORDER BY id ASC', uid);
    assert.equal(logsAfter.length, 2, 'Duplicate page log and duplicate review-only log must both be deduplicated cleanly');
    assert.equal(logsAfter[0].pages_read, 105);
    assert.equal(logsAfter[1].pages_read, 0);
    const { computeStudentStats } = require('../src/stats');
    const stAfter = await computeStudentStats(db2, uid);
    assert.equal(stAfter.points, 110, 'Points must equal 105 pages + 5 single review bonus');
    await db2.close();
  } finally {
    try {
      for (const suffix of ['', '-wal', '-shm']) {
        if (fs.existsSync(`${tmpDbPath}${suffix}`)) fs.rmSync(`${tmpDbPath}${suffix}`, { force: true });
      }
    } catch {
      // Windows WAL file handle may release shortly after process exit
    }
  }
});

test('Personal reading targets (daily/weekly pages, monthly/yearly books) for Students & Teachers plus Class Targets', async () => {
  const { server, request, db } = await startTestServer();
  try {
    // Register a real SMP student and verify stats & all 4 personal targets
    const sReg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Rani Target',
        username: 'rani.target',
        grade_class: '7A',
        password: 'password123',
      },
    });
    assert.equal(sReg.status, 201);
    const sCookie = extractCookie(sReg.headers.get('set-cookie'));

    const sGoal = await request('/api/student/goal', {
      method: 'PATCH',
      cookie: sCookie,
      body: {
        daily_goal_pages: 25,
        weekly_goal_pages: 150,
        monthly_goal_books: 3,
        yearly_goal_books: 36,
      },
    });
    assert.equal(sGoal.status, 200);
    assert.equal(sGoal.json.daily_goal_pages, 25);
    assert.equal(sGoal.json.weekly_goal_pages, 150);
    assert.equal(sGoal.json.monthly_goal_books, 3);
    assert.equal(sGoal.json.yearly_goal_books, 36);

    const sBook = await request('/api/student/books', {
      method: 'POST',
      cookie: sCookie,
      body: { title: 'Cerpen Pilihan', total_pages: 90, current_page: 90, status: 'finished' },
    });
    assert.equal(sBook.status, 201);

    const sDash = await request('/api/student/dashboard', { cookie: sCookie });
    assert.equal(sDash.status, 200);
    assert.equal(sDash.json.personal_targets.daily_goal_pages, 25);
    assert.equal(sDash.json.personal_targets.weekly_goal_pages, 150);
    assert.equal(sDash.json.personal_targets.monthly_goal_books, 3);
    assert.equal(sDash.json.personal_targets.yearly_goal_books, 36);
    assert.equal(sDash.json.stats.pages_today, 90);
    assert.equal(sDash.json.stats.books_finished_this_month, 1);
    assert.equal(sDash.json.stats.books_finished_this_year, 1);

    // Teacher sets personal 4 targets + class reading targets for 1 Bintang
    const tLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'guru.1bintang', password: 'guru123' },
    });
    assert.equal(tLogin.status, 200);
    const tCookie = extractCookie(tLogin.headers.get('set-cookie'));

    const tGoal = await request('/api/teacher/personal/goal', {
      method: 'PATCH',
      cookie: tCookie,
      body: {
        daily_goal_pages: 30,
        weekly_goal_pages: 180,
        monthly_goal_books: 4,
        yearly_goal_books: 40,
      },
    });
    assert.equal(tGoal.status, 200);
    assert.equal(tGoal.json.daily_goal_pages, 30);
    assert.equal(tGoal.json.yearly_goal_books, 40);

    const tClassGoal = await request('/api/teacher/class-target', {
      method: 'PATCH',
      cookie: tCookie,
      body: {
        daily_goal_pages: 12,
        weekly_goal_pages: 75,
        monthly_goal_books: 2,
        yearly_goal_books: 22,
      },
    });
    assert.equal(tClassGoal.status, 200);
    assert.equal(tClassGoal.json.class_target.grade_class, '1 Bintang');
    assert.equal(tClassGoal.json.class_target.daily_goal_pages, 12);

    const tDash = await request('/api/teacher/dashboard', { cookie: tCookie });
    assert.equal(tDash.status, 200);
    assert.equal(tDash.json.personal_targets.yearly_goal_books, 40);
    assert.equal(tDash.json.class_target.is_configured, true);
    assert.equal(tDash.json.class_target.weekly_goal_pages, 75);
    assert.ok(tDash.json.class_target_summary && tDash.json.class_target_summary.total_students >= 1);
    assert.ok(tDash.json.students.length >= 1 && typeof tDash.json.students[0].stats.points === 'number');
    assert.ok(tDash.json.appreciation.top_readers.length >= 1 && typeof tDash.json.appreciation.top_readers[0].points === 'number');

    // Student registered in 1 Bintang sees teacher's class_target on dashboard
    const sdStu = await request('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Kiki 1B',
        username: 'kiki.1b.target',
        grade_class: '1 Bintang',
        password: 'password123',
      },
    });
    assert.equal(sdStu.status, 201);
    const sdCookie = extractCookie(sdStu.headers.get('set-cookie'));
    const sdDash = await request('/api/student/dashboard', { cookie: sdCookie });
    assert.equal(sdDash.status, 200);
    assert.ok(sdDash.json.class_target);
    assert.equal(sdDash.json.class_target.daily_goal_pages, 12);
    assert.equal(sdDash.json.class_target.weekly_goal_pages, 75);
    assert.equal(sdDash.json.class_target.monthly_goal_books, 2);
    assert.equal(sdDash.json.class_target.yearly_goal_books, 22);
    assert.ok(sdDash.json.class_target.updated_by_name);

    await db.close();
  } finally {
    server.close();
  }
});

test('Web Push VAPID provisioning, subscription validation, targeted dispatch, and expired endpoint cleanup', async () => {
  const { setCustomPushTransport } = require('../src/pushService');
  const { server, request, db } = await startTestServer();
  const dispatched = [];
  let failGoneEndpoint = '';
  try {
    setCustomPushTransport(async (subscription, payload) => {
      if (failGoneEndpoint && subscription.endpoint === failGoneEndpoint) {
        const err = new Error('Gone');
        err.statusCode = 410;
        throw err;
      }
      dispatched.push({ endpoint: subscription.endpoint, payload: JSON.parse(payload) });
    });

    const s1 = await request('/api/auth/register', {
      method: 'POST',
      body: { full_name: 'Push Student 1', username: 'push.stu1', grade_class: '8A', password: 'password123' },
    });
    const s2 = await request('/api/auth/register', {
      method: 'POST',
      body: { full_name: 'Push Student 2', username: 'push.stu2', grade_class: '8B', password: 'password123' },
    });
    const lib = await request('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'librarian', password: 'rabbit-lib-2026' },
    });
    const s1Cookie = extractCookie(s1.headers.get('set-cookie'));
    const s2Cookie = extractCookie(s2.headers.get('set-cookie'));
    const libCookie = extractCookie(lib.headers.get('set-cookie'));

    const keyRes = await request('/api/push/public-key', { cookie: s1Cookie });
    assert.equal(keyRes.status, 200);
    assert.ok(keyRes.json.publicKey && keyRes.json.publicKey.length > 20);

    // Invalid http endpoint rejected
    const badSub = await request('/api/push/subscribe', {
      method: 'POST',
      cookie: s1Cookie,
      body: { endpoint: 'http://evil.example.com/push', keys: { p256dh: 'abc', auth: 'def' } },
    });
    assert.equal(badSub.status, 400);

    // Valid HTTPS subscriptions for s1, s2, and real librarian
    const realLib = await db.run(
      `INSERT INTO users (username, full_name, password_hash, role, is_demo) VALUES ('lib.push', 'Bu Pustakawan', 'h', 'librarian', 0)`
    );
    const s1Sub = await request('/api/push/subscribe', {
      method: 'POST',
      cookie: s1Cookie,
      body: { endpoint: 'https://push.example.com/stu1', keys: { p256dh: 'k1', auth: 'a1' } },
    });
    assert.equal(s1Sub.status, 200);

    const s2Sub = await request('/api/push/subscribe', {
      method: 'POST',
      cookie: s2Cookie,
      body: { endpoint: 'https://push.example.com/stu2', keys: { p256dh: 'k2', auth: 'a2' } },
    });
    assert.equal(s2Sub.status, 200);

    await db.run(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (?, 'https://push.example.com/libreal', 'klib', 'alib')`,
      realLib.lastInsertRowid
    );

    // s1 adds a book with progress -> real librarian gets push, s1 & s2 do not
    dispatched.length = 0;
    const bookRes = await request('/api/student/books', {
      method: 'POST',
      cookie: s1Cookie,
      body: { title: 'Laut Bercerita', total_pages: 379, current_page: 25, status: 'reading' },
    });
    assert.equal(bookRes.status, 201);
    const s1Dash = await request('/api/student/dashboard', { cookie: s1Cookie });
    const logId = s1Dash.json.logs[0].id;
    assert.ok(dispatched.some((d) => d.endpoint === 'https://push.example.com/libreal'));
    assert.ok(!dispatched.some((d) => d.endpoint === 'https://push.example.com/stu1'));

    // s2 likes s1's log -> s1 + real librarian receive push, s2 (actor) does NOT
    dispatched.length = 0;
    const likeRes = await request(`/api/club/activities/reading_log/${logId}/like`, {
      method: 'POST',
      cookie: s2Cookie,
    });
    assert.equal(likeRes.status, 200);
    assert.ok(dispatched.some((d) => d.endpoint === 'https://push.example.com/stu1' && d.payload.title.includes('Suka')));
    assert.ok(!dispatched.some((d) => d.endpoint === 'https://push.example.com/stu2'));

    // Librarian gives feedback on s1's log -> s1 receives appreciation push
    dispatched.length = 0;
    const fbRes = await request(`/api/librarian/logs/${logId}/feedback`, {
      method: 'POST',
      cookie: libCookie,
      body: { reaction: '⭐', note: 'Bagus sekali!' },
    });
    assert.equal(fbRes.status, 200);
    assert.ok(dispatched.some((d) => d.endpoint === 'https://push.example.com/stu1' && d.payload.body.includes('Laut Bercerita')));

    // Expired 410 subscription gets pruned automatically on push
    failGoneEndpoint = 'https://push.example.com/stu1';
    await request('/api/push/test', { method: 'POST', cookie: s1Cookie });
    const remaining = await db.get("SELECT id FROM push_subscriptions WHERE endpoint = 'https://push.example.com/stu1'");
    assert.equal(remaining, null);

    // Unsubscribe endpoint
    const delSub = await request('/api/push/subscribe', {
      method: 'DELETE',
      cookie: s2Cookie,
      body: { endpoint: 'https://push.example.com/stu2' },
    });
    assert.equal(delSub.status, 200);
    assert.equal(delSub.json.deleted, 1);

    // Verify reading_logs.duration_seconds saves & aggregates into stats.duration_seconds_this_month
    const focusBook = await request('/api/student/books', {
      method: 'POST',
      cookie: s1Cookie,
      body: { title: 'Bumi Fokus', total_pages: 300, current_page: 20, status: 'reading', duration_seconds: 1850 },
    });
    assert.equal(focusBook.status, 201);
    assert.equal(focusBook.json.initial_log.duration_seconds, 1850);

    const focusCont = await request('/api/student/logs', {
      method: 'POST',
      cookie: s1Cookie,
      body: { book_id: focusBook.json.book.id, page_to: 55, reflection: 'Fokus tanpa gangguan', duration_seconds: 900 },
    });
    assert.equal(focusCont.status, 201);
    assert.equal(focusCont.json.log.duration_seconds, 900);

    const s1FocusDash = await request('/api/student/dashboard', { cookie: s1Cookie });
    assert.equal(s1FocusDash.json.stats.duration_seconds_this_month, 2750);

    await db.close();
  } finally {
    setCustomPushTransport(null);
    server.close();
  }
});

test('Class-unique Parent QR tokens, no-PIN public submission, teacher menu edit/delete/reset, and Excel export source column', async () => {
  const { server, request, db, baseUrl } = await startTestServer();
  try {
    const libLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'librarian', password: 'rabbit-lib-2026' },
    });
    const libCookie = extractCookie(libLogin.headers.get('set-cookie'));

    // Create two distinct real teachers for 1 Alpha and 1 Beta + real students in each class
    const t1Res = await request('/api/librarian/teachers', {
      method: 'POST',
      cookie: libCookie,
      body: { full_name: 'Ibu Alpha', username: 'guru.1alpha', grade_class: '1 Alpha', password: 'password123' },
    });
    assert.equal(t1Res.status, 201);
    const t2Res = await request('/api/librarian/teachers', {
      method: 'POST',
      cookie: libCookie,
      body: { full_name: 'Pak Beta', username: 'guru.1beta', grade_class: '1 Beta', password: 'password123' },
    });
    assert.equal(t2Res.status, 201);

    const t1Login = await request('/api/auth/login', { method: 'POST', body: { identifier: 'guru.1alpha', password: 'password123' } });
    const t2Login = await request('/api/auth/login', { method: 'POST', body: { identifier: 'guru.1beta', password: 'password123' } });
    const t1Cookie = extractCookie(t1Login.headers.get('set-cookie'));
    const t2Cookie = extractCookie(t2Login.headers.get('set-cookie'));

    const sAlphaRes = await request('/api/teacher/students', {
      method: 'POST',
      cookie: t1Cookie,
      body: { full_name: 'Nadia Alpha' },
    });
    const sBetaRes = await request('/api/teacher/students', {
      method: 'POST',
      cookie: t2Cookie,
      body: { full_name: 'Reno Beta' },
    });
    const alphaStuId = sAlphaRes.json.student.id;
    const betaStuId = sBetaRes.json.student.id;

    // Also create a real personal librarian account so we verify Excel exports parent reports cleanly
    const realLib = await request('/api/librarian/librarians', {
      method: 'POST',
      cookie: libCookie,
      body: { full_name: 'Indira Monitor', username: 'indira.qr', password: 'password123' },
    });
    assert.equal(realLib.status, 201);
    const indiraLogin = await request('/api/auth/login', { method: 'POST', body: { identifier: 'indira.qr', password: 'password123' } });
    const indiraCookie = extractCookie(indiraLogin.headers.get('set-cookie'));

    const [t1Dash, t2Dash, libClassAlpha] = await Promise.all([
      request('/api/teacher/dashboard', { cookie: t1Cookie }),
      request('/api/teacher/dashboard', { cookie: t2Cookie }),
      request('/api/librarian/classes/1%20Alpha', { cookie: indiraCookie }),
    ]);

    const tokAlpha = t1Dash.json.parent_link && t1Dash.json.parent_link.token;
    const tokBeta = t2Dash.json.parent_link && t2Dash.json.parent_link.token;
    assert.ok(tokAlpha && tokAlpha.length >= 6);
    assert.ok(tokBeta && tokBeta.length >= 6);
    assert.notEqual(tokAlpha, tokBeta, 'Every class MUST have a strictly distinct QR token');
    assert.equal(libClassAlpha.json.parent_link.token, tokAlpha, 'Librarian sees exact same class QR token');

    // Public QR page HTML route works directly (SPA fallback) and app-qr returns valid matrix
    const pageHtml = await fetch(`${baseUrl}/lapor/${encodeURIComponent(tokAlpha)}`);
    assert.equal(pageHtml.status, 200);
    const qrMatrixRes = await request(`/api/auth/app-qr?url=${encodeURIComponent(`${baseUrl}/lapor/${tokAlpha}`)}`);
    assert.equal(qrMatrixRes.status, 200);
    assert.ok(qrMatrixRes.json.size > 0 && Array.isArray(qrMatrixRes.json.modules));

    // Public parent portal GET loads ONLY class roster for tokAlpha (no Nadia/Reno cross-leakage)
    const pubAlpha = await request(`/api/public/parent-report/${encodeURIComponent(tokAlpha)}`);
    assert.equal(pubAlpha.status, 200);
    assert.equal(pubAlpha.json.class_name, '1 Alpha');
    assert.equal(pubAlpha.json.students.length, 1);
    assert.equal(pubAlpha.json.students[0].full_name, 'Nadia Alpha');

    // Submitting 1 Beta student against 1 Alpha token must fail cleanly (404)
    const crossClassTry = await request(`/api/public/parent-report/${encodeURIComponent(tokAlpha)}`, {
      method: 'POST',
      body: { student_id: betaStuId, parent_name: 'Mama Reno', book_title: 'Test Cross', pages_read: 10 },
    });
    assert.equal(crossClassTry.status, 404);

    // Valid public parent submission (no auth, no PIN) auto-records points & appears in Teacher + Librarian + Excel
    const submitRes = await request(`/api/public/parent-report/${encodeURIComponent(tokAlpha)}`, {
      method: 'POST',
      body: {
        student_id: alphaStuId,
        parent_name: 'Bunda Nadia',
        book_title: 'Kelinci Pemberani',
        book_author: 'Clara Ng',
        pages_read: 24,
        finished: true,
        mood_reaction: '🤩',
        reflection: 'Membaca lancar sebelum tidur!',
      },
    });
    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.json.points_breakdown.total_earned, 49);
    assert.equal(submitRes.json.stats.points, 49);

    // Double-tap within 15s deduplicates safely
    const dupRes = await request(`/api/public/parent-report/${encodeURIComponent(tokAlpha)}`, {
      method: 'POST',
      body: {
        student_id: alphaStuId,
        parent_name: 'Bunda Nadia',
        book_title: 'Kelinci Pemberani',
        pages_read: 24,
        finished: true,
      },
    });
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.json.deduplicated, true);

    // Teacher sees report inside dedicated parent_reports array & Librarian sees it in overview & Excel
    const [t1DashAfter, libOvAfter] = await Promise.all([
      request('/api/teacher/dashboard', { cookie: t1Cookie }),
      request('/api/librarian/overview', { cookie: indiraCookie }),
    ]);
    assert.equal(t1DashAfter.json.parent_reports.length, 1);
    assert.equal(t1DashAfter.json.parent_reports[0].logged_by_parent, 'Bunda Nadia');
    assert.ok(
      libOvAfter.json.recent_logs.some(
        (l) => l.activity_mode === 'parent_report' && l.logged_by_parent === 'Bunda Nadia'
      )
    );

    const xlsxRes = await fetch(`${baseUrl}/api/librarian/export.xlsx`, {
      headers: { Cookie: indiraCookie },
    });
    assert.equal(xlsxRes.status, 200);
    const ExcelJS = require('exceljs');
    const wbCheck = new ExcelJS.Workbook();
    await wbCheck.xlsx.load(Buffer.from(await xlsxRes.arrayBuffer()));
    const logSheet = wbCheck.getWorksheet('Jurnal Bacaan Lengkap');
    assert.equal(logSheet.getRow(2).getCell(8).value, 'Laporan Orang Tua (Bunda Nadia)');

    // Teacher can edit and delete a parent report cleanly (reverting points on delete)
    const prId = t1DashAfter.json.parent_reports[0].id;
    const editPr = await request(`/api/teacher/parent-reports/${prId}`, {
      method: 'PATCH',
      cookie: t1Cookie,
      body: { pages_read: 18, finished: false },
    });
    assert.equal(editPr.status, 200);
    assert.equal(editPr.json.report.pages_read, 18);

    const delPr = await request(`/api/teacher/parent-reports/${prId}`, {
      method: 'DELETE',
      cookie: t1Cookie,
    });
    assert.equal(delPr.status, 200);
    const stuAfterDel = await request(`/api/teacher/students/${alphaStuId}`, { cookie: t1Cookie });
    assert.equal(stuAfterDel.json.stats.points, 0);

    // Teacher resetting QR issues new token & invalidates old token immediately
    const resetRes = await request('/api/teacher/parent-link/reset', { method: 'POST', cookie: t1Cookie });
    assert.equal(resetRes.status, 200);
    const nextTok = resetRes.json.parent_link.token;
    assert.notEqual(nextTok, tokAlpha);
    const oldTokGet = await request(`/api/public/parent-report/${encodeURIComponent(tokAlpha)}`);
    assert.equal(oldTokGet.status, 404);
    const newTokGet = await request(`/api/public/parent-report/${encodeURIComponent(nextTok)}`);
    assert.equal(newTokGet.status, 200);

    await db.close();
  } finally {
    server.close();
  }
});

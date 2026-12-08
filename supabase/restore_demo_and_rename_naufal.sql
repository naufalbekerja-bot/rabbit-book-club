-- Run this once in Supabase -> SQL Editor to:
-- 1) Rename the librarian account to "Naufal (Librarian)" without changing your password
-- 2) Restore the 4 sample Friday Book Club students, their books, and reading logs if missing

UPDATE users
SET full_name = 'Naufal (Librarian)'
WHERE username = 'librarian';

DO $$
DECLARE
  v_lib_id INTEGER;
  v_student_id INTEGER;
  v_book_id INTEGER;
  v_pass TEXT := 'dbda12c28ff3a47894d36448369cfba2:1d372d8682b108a6b6500fa94cc2f800c5289efc7054662527360c35c989868db4a76ce9dd7349c1a438f6e875743708ab1914c7c53a9f89c7a35c748c506b2b';
BEGIN
  SELECT id INTO v_lib_id FROM users WHERE username = 'librarian' LIMIT 1;

  -- 1. Nadia Putri (8A)
  SELECT id INTO v_student_id FROM users WHERE username = 'nadia.putri' LIMIT 1;
  IF v_student_id IS NULL THEN
    INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
    VALUES ('nadia.putri', 'nadia.putri@student.labschool.id', 'Nadia Putri', v_pass, 'student', '8A', '#D96B27')
    RETURNING id INTO v_student_id;

    INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, started_at)
    VALUES (v_student_id, 'Laskar Pelangi', 'Andrea Hirata', 'Indonesian Literature', 529, 312, 'reading', '#1F4D3A', 'school_library', to_char(CURRENT_DATE - 12, 'YYYY-MM-DD'))
    RETURNING id INTO v_book_id;

    INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, librarian_note, librarian_reaction, reviewed_by, reviewed_at)
    VALUES (
      v_student_id, v_book_id, to_char(CURRENT_DATE - 6, 'YYYY-MM-DD'), 180, 235, 55,
      'Bu Muslimah refusing to close the school even with only ten students really moved me. I want to bring this chapter up on Friday!',
      'Club Discussion Idea',
      'Wonderful connection, Nadia! Looking forward to hearing your thoughts at Friday Book Club.',
      '⭐', v_lib_id, CURRENT_TIMESTAMP::text
    );

    INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag)
    VALUES (
      v_student_id, v_book_id, to_char(CURRENT_DATE - 1, 'YYYY-MM-DD'), 235, 312, 77,
      'Lintang cycling 80 km round trip just to learn shows how deeply he values education.',
      'Favorite Quote'
    );

    INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, started_at, finished_at)
    VALUES (v_student_id, 'Bumi', 'Tere Liye', 'Fantasy', 440, 440, 'finished', '#2E6F95', 'personal', to_char(CURRENT_DATE - 40, 'YYYY-MM-DD'), to_char(CURRENT_DATE - 15, 'YYYY-MM-DD'))
    RETURNING id INTO v_book_id;

    INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, librarian_note, librarian_reaction, reviewed_by, reviewed_at)
    VALUES (
      v_student_id, v_book_id, to_char(CURRENT_DATE - 15, 'YYYY-MM-DD'), 390, 440, 50,
      'Finished Bumi! The world-building of the Moon Clan surprised me—starting the next book soon.',
      'Book Finished',
      'Congrats on finishing Bumi! Your summary last Friday inspired two friends to borrow it.',
      '👏', v_lib_id, CURRENT_TIMESTAMP::text
    );
  END IF;

  -- 2. Rafi Pratama (7B)
  SELECT id INTO v_student_id FROM users WHERE username = 'rafi.pratama' LIMIT 1;
  IF v_student_id IS NULL THEN
    INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
    VALUES ('rafi.pratama', 'rafi.pratama@student.labschool.id', 'Rafi Pratama', v_pass, 'student', '7B', '#2E6F95')
    RETURNING id INTO v_student_id;

    INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, started_at)
    VALUES (v_student_id, 'The Hobbit', 'J.R.R. Tolkien', 'Fantasy', 310, 145, 'reading', '#8C5E3C', 'school_library', to_char(CURRENT_DATE - 9, 'YYYY-MM-DD'))
    RETURNING id INTO v_book_id;

    INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, librarian_note, librarian_reaction, reviewed_by, reviewed_at)
    VALUES (
      v_student_id, v_book_id, to_char(CURRENT_DATE - 3, 'YYYY-MM-DD'), 88, 120, 32,
      'The riddle game with Gollum in the dark caves was so tense! Bilbo is getting braver.',
      'Plot Twist',
      'That riddle chapter is a classic! Keep going, Rafi.',
      '💡', v_lib_id, CURRENT_TIMESTAMP::text
    );

    INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag)
    VALUES (
      v_student_id, v_book_id, to_char(CURRENT_DATE, 'YYYY-MM-DD'), 120, 145, 25,
      'Read two chapters before homeroom. Excited to see what happens in Mirkwood forest.',
      'Reflection'
    );
  END IF;

  -- 3. Alya Kurnia (9C)
  SELECT id INTO v_student_id FROM users WHERE username = 'alya.kurnia' LIMIT 1;
  IF v_student_id IS NULL THEN
    INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
    VALUES ('alya.kurnia', 'alya.kurnia@student.labschool.id', 'Alya Kurnia', v_pass, 'student', '9C', '#7B4B94')
    RETURNING id INTO v_student_id;

    INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, started_at)
    VALUES (v_student_id, 'Atomic Habits', 'James Clear', 'Non-Fiction', 320, 210, 'reading', '#D96B27', 'personal', to_char(CURRENT_DATE - 20, 'YYYY-MM-DD'))
    RETURNING id INTO v_book_id;

    INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag)
    VALUES (
      v_student_id, v_book_id, to_char(CURRENT_DATE - 10, 'YYYY-MM-DD'), 165, 210, 45,
      'The 2-minute rule actually helped me start reading every night before bed instead of scrolling.',
      'Club Discussion Idea'
    );

    INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, started_at, finished_at)
    VALUES (v_student_id, 'Negeri 5 Menara', 'Ahmad Fuadi', 'Indonesian Literature', 423, 423, 'finished', '#3A7D44', 'school_library', to_char(CURRENT_DATE - 60, 'YYYY-MM-DD'), to_char(CURRENT_DATE - 25, 'YYYY-MM-DD'));
  END IF;

  -- 4. Bima Santoso (8A)
  SELECT id INTO v_student_id FROM users WHERE username = 'bima.santoso' LIMIT 1;
  IF v_student_id IS NULL THEN
    INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
    VALUES ('bima.santoso', 'bima.santoso@student.labschool.id', 'Bima Santoso', v_pass, 'student', '8A', '#B84A39')
    RETURNING id INTO v_student_id;

    INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, started_at)
    VALUES (v_student_id, 'Percy Jackson: The Lightning Thief', 'Rick Riordan', 'Mythology & Adventure', 377, 295, 'reading', '#2E6F95', 'personal', to_char(CURRENT_DATE - 14, 'YYYY-MM-DD'))
    RETURNING id INTO v_book_id;

    INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, librarian_note, librarian_reaction, reviewed_by, reviewed_at)
    VALUES (
      v_student_id, v_book_id, to_char(CURRENT_DATE - 2, 'YYYY-MM-DD'), 240, 295, 55,
      'I like how Rick Riordan blends Greek myths into modern places. Camp Half-Blood sounds awesome.',
      'Favorite Quote',
      'Great pace this week, Bima!',
      '📖', v_lib_id, CURRENT_TIMESTAMP::text
    );
  END IF;
END $$;

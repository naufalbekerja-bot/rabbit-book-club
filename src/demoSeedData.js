const covers = require('./sampleCovers');

function buildDemoStudents() {
  return [
    {
      username: 'nadia.putri',
      email: 'nadia.putri@student.labschool.id',
      full_name: 'Nadia Putri',
      grade_class: '8A',
      color: '#D96B27',
      books: [
        {
          title: 'Bumi',
          author: 'Tere Liye',
          genre: 'Fantasy',
          total_pages: 440,
          current_page: 440,
          status: 'finished',
          cover_color: '#2E6F95',
          cover_image: covers.bumi,
          book_source: 'personal',
          started_at: '2026-11-02',
          finished_at: '2026-11-18',
          logs: [
            {
              date: '2026-11-03',
              from: 0,
              to: 95,
              tag: 'Reflection',
              reflection:
                'Bab awal langsung seru! Raib ternyata bisa menghilang sejak kecil.',
              note: 'Awal yang sangat bagus, Nadia!',
              reaction: '📖',
            },
            {
              date: '2026-11-08',
              from: 95,
              to: 210,
              tag: 'Plot Twist',
              reflection:
                'Klan Bulan dan kekuatan Ali membuat ceritanya makin menegangkan.',
              note: '',
              reaction: '',
            },
            {
              date: '2026-11-13',
              from: 210,
              to: 340,
              tag: 'Favorite Quote',
              reflection:
                'Persahabatan Raib, Seli, dan Ali sangat kompak menghadapi bahaya.',
              note: '',
              reaction: '',
            },
            {
              date: '2026-11-18',
              from: 340,
              to: 440,
              tag: 'Book Finished',
              reflection:
                'Selesai baca Bumi! World-building Klan Bulan luar biasa, siap lanjut ke buku Bulan.',
              note: 'Selamat menamatkan Bumi! Ringkasanmu membuat teman lain di perpustakaan ingin meminjamnya.',
              reaction: '👏',
              peerBy: 'rafi.pratama',
              peerComment: 'Keren banget udah tamat! Jadi pengen baca seri Bumi juga nih.',
            },
          ],
        },
        {
          title: 'Laskar Pelangi',
          author: 'Andrea Hirata',
          genre: 'Indonesian Literature',
          total_pages: 529,
          current_page: 312,
          status: 'reading',
          cover_color: '#1F4D3A',
          cover_image: covers.laskar_pelangi,
          book_source: 'school_library',
          started_at: '2026-11-21',
          logs: [
            {
              date: '2026-11-23',
              from: 0,
              to: 98,
              tag: 'Reflection',
              reflection:
                'Foto sampul bukunya baru kuambil pakai kamera! Hari pertama masuk SD Muhammadiyah penuh harapan.',
              note: '',
              reaction: '',
            },
            {
              date: '2026-11-28',
              from: 98,
              to: 210,
              tag: 'Club Discussion Idea',
              reflection:
                'Bu Muslimah menolak menutup sekolah meski muridnya hanya sepuluh orang. Cocok banget dibahas hari Jumat!',
              note: 'Ide diskusi yang bagus sekali, Nadia! Bagikan ceritamu di sesi membaca berikutnya ya.',
              reaction: '⭐',
              peerBy: 'alya.kurnia',
              peerComment: 'Bagian Bu Muslimah memang bikin terharu banget!',
            },
            {
              date: '2026-12-04',
              from: 210,
              to: 312,
              tag: 'Favorite Quote',
              reflection:
                'Lintang bersepeda 80 km pulang pergi hanya demi belajar menunjukkan betapa berharganya pendidikan.',
              note: '',
              reaction: '',
            },
          ],
        },
      ],
    },
    {
      username: 'rafi.pratama',
      email: 'rafi.pratama@student.labschool.id',
      full_name: 'Rafi Pratama',
      grade_class: '7B',
      color: '#2E6F95',
      books: [
        {
          title: 'The Hobbit',
          author: 'J.R.R. Tolkien',
          genre: 'Fantasy',
          total_pages: 310,
          current_page: 215,
          status: 'reading',
          cover_color: '#8C5E3C',
          cover_image: covers.the_hobbit,
          book_source: 'school_library',
          started_at: '2026-11-05',
          logs: [
            {
              date: '2026-11-06',
              from: 0,
              to: 52,
              tag: 'Reflection',
              reflection:
                'Pinjam dari Perpustakaan Labschool Cibubur dan foto sampulnya. Bilbo awalnya ragu ikut berpetualang!',
              note: '',
              reaction: '',
            },
            {
              date: '2026-11-14',
              from: 52,
              to: 118,
              tag: 'Plot Twist',
              reflection:
                'Permainan teka-teki melawan Gollum di gua gelap sangat menegangkan!',
              note: 'Bab teka-teki itu memang klasik dan seru! Lanjutkan, Rafi.',
              reaction: '💡',
            },
            {
              date: '2026-11-24',
              from: 118,
              to: 168,
              tag: 'New Vocabulary',
              reflection:
                'Banyak kosakata bahasa Inggris baru tentang hutan dan pegunungan di bab Mirkwood.',
              note: '',
              reaction: '',
            },
            {
              date: '2026-12-06',
              from: 168,
              to: 215,
              tag: 'Reflection',
              reflection:
                'Bilbo makin berani menyelamatkan para kurcaci dari laba-laba raksasa.',
              note: '',
              reaction: '',
              peerBy: 'bima.santoso',
              peerComment: 'Wah keren! Aku juga suka cerita petualangan seperti ini.',
            },
          ],
        },
      ],
    },
    {
      username: 'alya.kurnia',
      email: 'alya.kurnia@student.labschool.id',
      full_name: 'Alya Kurnia',
      grade_class: '9C',
      color: '#7B4B94',
      books: [
        {
          title: 'Negeri 5 Menara',
          author: 'Ahmad Fuadi',
          genre: 'Indonesian Literature',
          total_pages: 423,
          current_page: 423,
          status: 'finished',
          cover_color: '#3A7D44',
          cover_image: covers.negeri_5_menara,
          book_source: 'school_library',
          started_at: '2026-11-01',
          finished_at: '2026-11-19',
          logs: [
            {
              date: '2026-11-04',
              from: 0,
              to: 130,
              tag: 'Favorite Quote',
              reflection:
                'Man Jadda Wajada — siapa yang bersungguh-sungguh pasti berhasil!',
              note: 'Kutipan favorit sepanjang masa di Perpustakaan Labschool Cibubur!',
              reaction: '⭐',
            },
            {
              date: '2026-11-12',
              from: 130,
              to: 295,
              tag: 'Reflection',
              reflection:
                'Kehidupan di pondok bersama Sahibul Menara penuh cerita persahabatan dan kerja keras.',
              note: '',
              reaction: '',
            },
            {
              date: '2026-11-19',
              from: 295,
              to: 423,
              tag: 'Book Finished',
              reflection:
                'Tamat! Sangat menginspirasi untuk berani bermimpi setinggi langit.',
              note: 'Hebat, Alya! Buku ini sudah selesai tepat sebelum pertemuan Jumat.',
              reaction: '🎉',
            },
          ],
        },
        {
          title: 'Atomic Habits',
          author: 'James Clear',
          genre: 'Non-Fiction',
          total_pages: 320,
          current_page: 210,
          status: 'reading',
          cover_color: '#D96B27',
          cover_image: covers.atomic_habits,
          book_source: 'personal',
          started_at: '2026-11-22',
          logs: [
            {
              date: '2026-11-26',
              from: 0,
              to: 115,
              tag: 'Club Discussion Idea',
              reflection:
                'Perbaikan 1% setiap hari ternyata memberi dampak besar dalam sebulan.',
              note: '',
              reaction: '',
            },
            {
              date: '2026-12-03',
              from: 115,
              to: 210,
              tag: 'Club Discussion Idea',
              reflection:
                'Aturan 2 menit membantuku mulai membaca 15 menit setiap malam sebelum tidur.',
              note: 'Cocok sekali diterapkan untuk kebiasaan membaca Rabbit kita!',
              reaction: '👏',
              peerBy: 'nadia.putri',
              peerComment: 'Tips aturan 2 menitnya mau kucoba juga biar streak-ku panjang!',
            },
          ],
        },
      ],
    },
    {
      username: 'bima.santoso',
      email: 'bima.santoso@student.labschool.id',
      full_name: 'Bima Santoso',
      grade_class: '8A',
      color: '#B84A39',
      books: [
        {
          title: 'Percy Jackson: The Lightning Thief',
          author: 'Rick Riordan',
          genre: 'Mythology & Adventure',
          total_pages: 377,
          current_page: 295,
          status: 'reading',
          cover_color: '#2E6F95',
          cover_image: covers.percy_jackson,
          book_source: 'personal',
          started_at: '2026-11-09',
          logs: [
            {
              date: '2026-11-11',
              from: 0,
              to: 90,
              tag: 'Reflection',
              reflection:
                'Lucu dan seru bagaimana mitologi Yunani dicampur dengan kehidupan sekolah modern.',
              note: '',
              reaction: '',
            },
            {
              date: '2026-11-20',
              from: 90,
              to: 195,
              tag: 'Plot Twist',
              reflection:
                'Camp Half-Blood ternyata penuh anak-anak para dewa Yunani!',
              note: '',
              reaction: '',
            },
            {
              date: '2026-11-30',
              from: 195,
              to: 295,
              tag: 'Favorite Quote',
              reflection:
                'Misi mencari petir Zeus makin dekat ke dunia bawah tanah.',
              note: 'Progres sangat konsisten sepanjang November, Bima!',
              reaction: '📖',
            },
          ],
        },
      ],
    },
    {
      username: 'siti.rahma',
      email: 'siti.rahma@student.labschool.id',
      full_name: 'Siti Rahma',
      grade_class: '7A',
      color: '#3A7D44',
      books: [
        {
          title: 'Perahu Kertas',
          author: 'Dee Lestari',
          genre: 'Indonesian Literature',
          total_pages: 444,
          current_page: 360,
          status: 'reading',
          cover_color: '#1F4D3A',
          cover_image: covers.perahu_kertas,
          book_source: 'school_library',
          started_at: '2026-11-07',
          logs: [
            {
              date: '2026-11-09',
              from: 0,
              to: 110,
              tag: 'Reflection',
              reflection:
                'Kugy sangat unik dan imajinatif dengan kebiasaan menulis dongeng.',
              note: '',
              reaction: '',
            },
            {
              date: '2026-11-17',
              from: 110,
              to: 230,
              tag: 'Favorite Quote',
              reflection:
                'Keenan dan Kugy sama-sama mengejar passion mereka di bidang seni dan menulis.',
              note: 'Buku yang bagus untuk melatih kreativitas menulis, Siti.',
              reaction: '⭐',
            },
            {
              date: '2026-12-02',
              from: 230,
              to: 360,
              tag: 'Reflection',
              reflection:
                'Hampir tamat! Tidak sabar melihat akhir perjalanan Kugy dan Keenan.',
              note: '',
              reaction: '',
            },
          ],
        },
      ],
    },
    {
      username: 'bagas.wijaya',
      email: 'bagas.wijaya@student.labschool.id',
      full_name: 'Bagas Wijaya',
      grade_class: '9A',
      color: '#8C5E3C',
      books: [
        {
          title: 'Bumi',
          author: 'Tere Liye',
          genre: 'Fantasy',
          total_pages: 440,
          current_page: 185,
          status: 'reading',
          cover_color: '#2E6F95',
          cover_image: covers.bumi,
          book_source: 'school_library',
          started_at: '2026-11-15',
          logs: [
            {
              date: '2026-11-16',
              from: 0,
              to: 75,
              tag: 'Reflection',
              reflection:
                'Terinspirasi dari review Nadia di Club Feed! Langsung pinjam di perpustakaan sekolah.',
              note: 'Senang melihat kalian saling terinspirasi membaca!',
              reaction: '🎉',
            },
            {
              date: '2026-11-27',
              from: 75,
              to: 185,
              tag: 'Plot Twist',
              reflection:
                'Ternyata dunia paralel punya teknologi yang jauh lebih maju.',
              note: '',
              reaction: '',
            },
          ],
        },
      ],
    },
  ];
}

module.exports = { buildDemoStudents, buildClass1BintangDemo };

function buildClass1BintangDemo() {
  const cartBooks = [
    {
      title: 'Si Kancil & Buaya',
      author: 'Dongeng Nusantara',
      genre: 'Fabel',
      total_pages: 32,
      cover_color: '#2D6A4F',
      cover_image: covers.kancil_buaya,
    },
    {
      title: 'Kelinci & Kura-Kura',
      author: 'Fabel Dunia',
      genre: 'Fabel',
      total_pages: 28,
      cover_color: '#D96B27',
      cover_image: covers.kelinci_kura,
    },
    {
      title: 'Aku Anak Pemberani',
      author: 'Clara Ng',
      genre: 'Cerita Karakter',
      total_pages: 36,
      cover_color: '#1D63A8',
      cover_image: covers.rara_pemberani,
    },
    {
      title: 'Ensiklopedia Sains Anak',
      author: 'Tim Sains SD',
      genre: 'Sains Anak',
      total_pages: 48,
      cover_color: '#3F37C9',
      cover_image: covers.sains_mini,
    },
    {
      title: 'Jaga Bumi Yuk!',
      author: 'Pustaka Hijau',
      genre: 'Lingkungan',
      total_pages: 30,
      cover_color: '#386641',
      cover_image: covers.sahabat_alam,
    },
    {
      title: 'Rahasia Bintang Malam',
      author: 'Kak Dira',
      genre: 'Cerita Bergambar',
      total_pages: 34,
      cover_color: '#2B2D42',
      cover_image: covers.bintang_kecil,
    },
  ];

  const students = [
    { username: '1bintang.arka', full_name: 'Arka Pratama', color: '#1F4D3A', favIdx: 0, mood: '🤩' },
    { username: '1bintang.bilqis', full_name: 'Bilqis Azzahra', color: '#D96B27', favIdx: 2, mood: '😊' },
    { username: '1bintang.candra', full_name: 'Candra Wijaya', color: '#2E6F95', favIdx: 3, mood: '🤩' },
    { username: '1bintang.dafa', full_name: 'Dafa Ramadhan', color: '#7B4B94', favIdx: 1, mood: '👍' },
    { username: '1bintang.elsa', full_name: 'Elsa Maharani', color: '#B84A39', favIdx: 5, mood: '🤩' },
    { username: '1bintang.fathan', full_name: 'Fathan Alfarizi', color: '#3A7D44', favIdx: 0, mood: '😊' },
    { username: '1bintang.gisel', full_name: 'Gisel Putri', color: '#8C5E3C', favIdx: 4, mood: '🤩' },
    { username: '1bintang.haidar', full_name: 'Haidar Hakim', color: '#1F4D3A', favIdx: 3, mood: '👍' },
    { username: '1bintang.intan', full_name: 'Intan Permata', color: '#D96B27', favIdx: 2, mood: '😊' },
    { username: '1bintang.jihan', full_name: 'Jihan Nabila', color: '#2E6F95', favIdx: 5, mood: '🤩' },
    { username: '1bintang.kenzo', full_name: 'Kenzo Mahendra', color: '#7B4B94', favIdx: 1, mood: '😊' },
    { username: '1bintang.laila', full_name: 'Laila Kusuma', color: '#B84A39', favIdx: 4, mood: '👍' },
    { username: '1bintang.mikail', full_name: 'Mikail Putra', color: '#3A7D44', favIdx: 0, mood: '🤩' },
    { username: '1bintang.nayla', full_name: 'Nayla Salsabila', color: '#8C5E3C', favIdx: 2, mood: '😊' },
    { username: '1bintang.ozil', full_name: 'Ozil Gunawan', color: '#1F4D3A', favIdx: 3, mood: '🤩' },
  ];

  const sessions = [
    {
      session_date: '2026-11-10',
      activity_type: 'storytelling',
      book_title: 'Si Kancil & Buaya',
      book_author: 'Dongeng Nusantara',
      notes: 'Selasa Literasi minggu ke-2: Ibu Rina membacakan dongeng Kancil & Buaya; anak-anak menebak cara Kancil menyeberangi sungai!',
      cover_image: covers.kancil_buaya,
      cover_color: '#2D6A4F',
      total_pages: 32,
    },
    {
      session_date: '2026-11-24',
      activity_type: 'storytelling',
      book_title: 'Aku Anak Pemberani',
      book_author: 'Clara Ng',
      notes: 'Selasa Literasi minggu ke-4: Diskusi bersama tentang keberanian menyapa teman baru di kelas 1 Bintang.',
      cover_image: covers.rara_pemberani,
      cover_color: '#1D63A8',
      total_pages: 36,
    },
  ];

  return {
    teacher: {
      username: 'guru.1bintang',
      email: 'rina.1bintang@labschoolcibubur.sch.id',
      full_name: 'Ibu Rina (Guru 1 Bintang)',
      grade_class: '1 Bintang',
      color: '#1F4D3A',
    },
    cartName: 'Gerobak Kelas 1 Bintang',
    cartBooks,
    students,
    sessions,
  };
}

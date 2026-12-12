const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const { computeStudentStats, computeStatsForUsers, shiftDateISO } = require('./stats');
const { todayISO, canSeeDemoData } = require('./db');
const {
  getClanLeaderboards,
  getSchoolLeaderboards,
  getElementaryClassLeaderboard,
  getTeacherLeaderboards,
  getTeacherClassSet,
  classifySchoolUnit,
} = require('./gamification');

function xmlEsc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildColumnChartXml({ title, seriesName, catFormula, valFormula, fillHex }) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:date1904 val="0"/>
  <c:lang val="en-US"/>
  <c:roundedCorners val="1"/>
  <c:chart>
    <c:title>
      <c:tx>
        <c:rich>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            <a:pPr><a:defRPr sz="1300" b="1"><a:solidFill><a:srgbClr val="1F2924"/></a:solidFill></a:defRPr></a:pPr>
            <a:r><a:rPr lang="en-US" sz="1300" b="1"/><a:t>${xmlEsc(title)}</a:t></a:r>
          </a:p>
        </c:rich>
      </c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="col"/>
        <c:grouping val="clustered"/>
        <c:varyColors val="0"/>
        <c:ser>
          <c:idx val="0"/>
          <c:order val="0"/>
          <c:tx>
            <c:v>${xmlEsc(seriesName)}</c:v>
          </c:tx>
          <c:spPr>
            <a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>
            <a:ln><a:noFill/></a:ln>
          </c:spPr>
          <c:dLbls>
            <c:showLegendKey val="0"/>
            <c:showVal val="1"/>
            <c:showCatName val="0"/>
            <c:showSerName val="0"/>
            <c:showPercent val="0"/>
            <c:showBubbleSize val="0"/>
          </c:dLbls>
          <c:cat>
            <c:strRef>
              <c:f>${xmlEsc(catFormula)}</c:f>
            </c:strRef>
          </c:cat>
          <c:val>
            <c:numRef>
              <c:f>${xmlEsc(valFormula)}</c:f>
            </c:numRef>
          </c:val>
        </c:ser>
        <c:gapWidth val="85"/>
        <c:axId val="11111111"/>
        <c:axId val="22222222"/>
      </c:barChart>
      <c:catAx>
        <c:axId val="11111111"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="b"/>
        <c:majorTickMark val="out"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="22222222"/>
        <c:crosses val="autoZero"/>
        <c:auto val="1"/>
        <c:lblAlgn val="ctr"/>
        <c:lblOffset val="100"/>
      </c:catAx>
      <c:valAx>
        <c:axId val="22222222"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="l"/>
        <c:majorGridlines>
          <c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E6DFD3"/></a:solidFill></a:ln></c:spPr>
        </c:majorGridlines>
        <c:majorTickMark val="none"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="11111111"/>
        <c:crosses val="autoZero"/>
        <c:crossBetween val="between"/>
      </c:valAx>
    </c:plotArea>
    <c:legend>
      <c:legendPos val="b"/>
      <c:overlay val="0"/>
    </c:legend>
    <c:plotVisOnly val="1"/>
  </c:chart>
</c:chartSpace>`;
}

function buildDrawingXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <xdr:twoCellAnchor>
    <xdr:from><xdr:col>5</xdr:col><xdr:colOff>152400</xdr:colOff><xdr:row>3</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>13</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>19</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="2" name="Chart 1"/>
        <xdr:cNvGraphicFramePr/>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId1"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>
  <xdr:twoCellAnchor>
    <xdr:from><xdr:col>5</xdr:col><xdr:colOff>152400</xdr:colOff><xdr:row>20</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>13</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>36</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="3" name="Chart 2"/>
        <xdr:cNvGraphicFramePr/>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId2"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>
</xdr:wsDr>`;
}

function buildDrawingRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart2.xml"/>
</Relationships>`;
}

function mondayOfWeekISO(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMon);
  return dt.toISOString().slice(0, 10);
}

function formatWeekRangeLabel(mondayIso) {
  const sundayIso = shiftDateISO(mondayIso, 6);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const [, m1, d1] = mondayIso.split('-').map(Number);
  const [, m2, d2] = sundayIso.split('-').map(Number);
  if (m1 === m2) return `${d1}-${d2} ${months[m1 - 1]}`;
  return `${d1} ${months[m1 - 1]}-${d2} ${months[m2 - 1]}`;
}

function styleHeaderRow(row, fillHex = '1F4D3A') {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${fillHex}` } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD3C9B8' } },
      bottom: { style: 'thin', color: { argb: 'FFD3C9B8' } },
      left: { style: 'thin', color: { argb: 'FFD3C9B8' } },
      right: { style: 'thin', color: { argb: 'FFD3C9B8' } },
    };
  });
}

function styleDataRow(row, zebra = false) {
  row.eachCell((cell) => {
    cell.font = { size: 10.5, color: { argb: 'FF1F2924' } };
    if (zebra) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF7F2' } };
    }
    cell.alignment = { vertical: 'top', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE6DFD3' } },
      bottom: { style: 'thin', color: { argb: 'FFE6DFD3' } },
      left: { style: 'thin', color: { argb: 'FFE6DFD3' } },
      right: { style: 'thin', color: { argb: 'FFE6DFD3' } },
    };
  });
}

function resolveExportRange(clubMeta = {}, today = todayISO()) {
  const period = String(clubMeta.period || 'all').toLowerCase();
  const rawFrom = /^\d{4}-\d{2}-\d{2}$/.test(String(clubMeta.from || '')) ? String(clubMeta.from) : '';
  const rawTo = /^\d{4}-\d{2}-\d{2}$/.test(String(clubMeta.to || '')) ? String(clubMeta.to) : '';

  if (rawFrom || rawTo) {
    const fromDate = rawFrom || '2000-01-01';
    const toDate = rawTo || today;
    return {
      fromDate,
      toDate,
      label: `${rawFrom || '...'} s.d. ${rawTo || today}`,
    };
  }
  if (period === 'month') {
    const fromDate = `${today.slice(0, 7)}-01`;
    return { fromDate, toDate: today, label: `Bulan Ini (${fromDate} s.d. ${today})` };
  }
  if (period === 'semester') {
    const monthNum = Number.parseInt(today.slice(5, 7), 10);
    const yr = today.slice(0, 4);
    const fromDate = monthNum <= 6 ? `${yr}-01-01` : `${yr}-07-01`;
    return { fromDate, toDate: today, label: `Semester (${fromDate} s.d. ${today})` };
  }
  return { fromDate: '', toDate: '', label: 'Semua Periode' };
}

async function generateClubExcelBuffer(db, clubMeta = {}) {
  const today = todayISO();
  const thirtyDaysAgo = shiftDateISO(today, -29);
  const schoolName = clubMeta.school_name || 'Labschool Cibubur';
  const clubName = clubMeta.club_name || 'Perpustakaan';
  const viewerUser = clubMeta.viewerUser || null;
  const showDemo = viewerUser ? canSeeDemoData(viewerUser) : true;
  const range = resolveExportRange(clubMeta, today);
  const teacherClassSet = await getTeacherClassSet(db, viewerUser);

  const students = await db.all(
    `SELECT id, username, full_name, grade_class, created_at
     FROM users
     WHERE role = 'student' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
     ORDER BY grade_class ASC, LOWER(full_name) ASC`
  );

  const exportStatsMap = await computeStatsForUsers(db, students.map((s) => s.id));
  const studentRows = await Promise.all(
    students.map(async (s) => {
      const [stats, currentBook, recent30] = await Promise.all([
        Promise.resolve(exportStatsMap.get(Number(s.id))),
        db.get(
          `SELECT title, author, current_page, total_pages, status, book_source
           FROM books
           WHERE user_id = ?
           ORDER BY CASE status WHEN 'reading' THEN 0 WHEN 'finished' THEN 1 ELSE 2 END, updated_at DESC, id DESC
           LIMIT 1`,
          s.id
        ),
        db.get(
          `SELECT COALESCE(SUM(pages_read), 0) AS pages_30d
           FROM reading_logs
           WHERE user_id = ? AND log_date >= ?`,
          s.id,
          thirtyDaysAgo
        ),
      ]);
      return {
        ...s,
        unit: classifySchoolUnit(s.grade_class, teacherClassSet),
        stats,
        currentBook: currentBook || null,
        pages30d: Number(recent30?.pages_30d) || 0,
      };
    })
  );

  const whereConditions = [`u.role = 'student'`];
  if (!showDemo) {
    whereConditions.push('COALESCE(u.is_demo, 0) = 0');
  }
  const whereParams = [];
  if (range.fromDate) {
    whereConditions.push('l.log_date >= ?');
    whereParams.push(range.fromDate);
  }
  if (range.toDate) {
    whereConditions.push('l.log_date <= ?');
    whereParams.push(range.toDate);
  }

  const allLogs = await db.all(
    `SELECT l.*,
            u.full_name AS student_name,
            u.grade_class AS student_class,
            b.title AS book_title,
            b.author AS book_author,
            b.book_source AS book_source,
            p.full_name AS peer_comment_author
     FROM reading_logs l
     JOIN users u ON u.id = l.user_id
     JOIN books b ON b.id = l.book_id
     LEFT JOIN users p ON p.id = l.peer_comment_by
     WHERE ${whereConditions.join(' AND ')}
     ORDER BY l.log_date DESC, l.id DESC`,
    ...whereParams
  );

  const periodPagesByStudent = new Map();
  for (const log of allLogs) {
    const uid = Number(log.user_id);
    periodPagesByStudent.set(uid, (periodPagesByStudent.get(uid) || 0) + (Number(log.pages_read) || 0));
  }
  const hasDateFilter = Boolean(range.fromDate || range.toDate);

  // Aggregate weekly trend
  const weekMap = new Map();
  for (const log of allLogs) {
    if (!log.log_date) continue;
    const mon = mondayOfWeekISO(log.log_date);
    const cur = weekMap.get(mon) || { monday: mon, pages: 0, logs: 0 };
    cur.pages += Number(log.pages_read) || 0;
    cur.logs += 1;
    weekMap.set(mon, cur);
  }
  const weeklyRows = Array.from(weekMap.values()).sort((a, b) => a.monday.localeCompare(b.monday));

  const totalPagesAll = hasDateFilter
    ? allLogs.reduce((acc, l) => acc + (Number(l.pages_read) || 0), 0)
    : studentRows.reduce((acc, r) => acc + r.stats.total_pages_logged, 0);
  const totalFinishedAll = studentRows.reduce((acc, r) => acc + r.stats.books_finished, 0);
  const totalLogsAll = allLogs.length;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Rabbit - Reading Habit Activity';
  workbook.created = new Date();

  // ================= SHEET 1: Ringkasan & Grafik =================
  const s1 = workbook.addWorksheet('Ringkasan & Grafik');
  s1.views = [{ showGridLines: true }];

  s1.mergeCells('A1:E1');
  s1.getCell('A1').value = `Rabbit — Laporan Aktivitas Membaca (${clubName})`;
  s1.getCell('A1').font = { bold: true, size: 15, color: { argb: 'FF1F4D3A' } };
  s1.getRow(1).height = 28;

  s1.mergeCells('A2:E2');
  s1.getCell('A2').value = `${schoolName} · Tanggal Ekspor: ${today} · Filter: ${range.label}`;
  s1.getCell('A2').font = { size: 10.5, color: { argb: 'FF5E6A63' } };

  // KPI summary block
  const kpiHead = s1.getRow(4);
  kpiHead.values = ['Total Siswa', 'Total Halaman Dibaca', 'Buku Selesai', 'Total Catatan Jurnal', 'Periode Laporan'];
  styleHeaderRow(kpiHead, '2E6F95');

  const kpiVal = s1.getRow(5);
  kpiVal.values = [studentRows.length, totalPagesAll, totalFinishedAll, totalLogsAll, range.label];
  kpiVal.height = 24;
  kpiVal.eachCell((cell) => {
    cell.font = { bold: true, size: 12, color: { argb: 'FF1F2924' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4EFE6' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  // Table 1: Student Ranking for Chart 1
  s1.getCell('A7').value = 'Progres Halaman per Siswa';
  s1.getCell('A7').font = { bold: true, size: 12, color: { argb: 'FF1F4D3A' } };

  const t1Head = s1.getRow(8);
  t1Head.values = ['Nama Siswa', 'Kelas', 'Total Halaman', 'Buku Selesai', 'Jumlah Catatan', 'Total Poin', 'Kunjungan Perpus'];
  styleHeaderRow(t1Head, '1F4D3A');

  const rankedStudents = [...studentRows]
    .map((st) => ({
      ...st,
      filtered_pages: hasDateFilter ? (periodPagesByStudent.get(Number(st.id)) || 0) : st.stats.total_pages_logged,
    }))
    .sort((a, b) => (b.stats.points || 0) - (a.stats.points || 0) || b.filtered_pages - a.filtered_pages);

  const studentChartStartRow = 9;
  if (rankedStudents.length === 0) {
    const r = s1.getRow(studentChartStartRow);
    r.values = ['Belum ada siswa', '-', 0, 0, 0, 0, 0];
    styleDataRow(r, false);
  } else {
    rankedStudents.forEach((st, idx) => {
      const r = s1.getRow(studentChartStartRow + idx);
      r.values = [
        st.full_name,
        st.grade_class,
        st.filtered_pages,
        st.stats.books_finished,
        st.stats.total_logs,
        st.stats.points || 0,
        st.stats.class_visits_count || 0,
      ];
      styleDataRow(r, idx % 2 === 1);
    });
  }
  const studentChartEndRow = studentChartStartRow + Math.max(1, rankedStudents.length) - 1;

  // Table 2: Weekly Trend for Chart 2
  const t2TitleRow = studentChartEndRow + 2;
  s1.getCell(`A${t2TitleRow}`).value = 'Tren Membaca per Minggu';
  s1.getCell(`A${t2TitleRow}`).font = { bold: true, size: 12, color: { argb: 'FFD96B27' } };

  const t2HeadRow = t2TitleRow + 1;
  const t2Head = s1.getRow(t2HeadRow);
  t2Head.values = ['Minggu', 'Halaman Dibaca', 'Jumlah Catatan'];
  styleHeaderRow(t2Head, 'D96B27');

  const weekChartStartRow = t2HeadRow + 1;
  if (weeklyRows.length === 0) {
    const r = s1.getRow(weekChartStartRow);
    r.values = ['Belum ada catatan', 0, 0];
    styleDataRow(r, false);
  } else {
    weeklyRows.forEach((wk, idx) => {
      const r = s1.getRow(weekChartStartRow + idx);
      r.values = [formatWeekRangeLabel(wk.monday), wk.pages, wk.logs];
      styleDataRow(r, idx % 2 === 1);
    });
  }
  const weekChartEndRow = weekChartStartRow + Math.max(1, weeklyRows.length) - 1;

  // Table 3: Per-Unit Summary (SD, SMP, SMA)
  const UNIT_ORDER = ['SD', 'SMP', 'SMA'];
  const unitBuckets = new Map(
    UNIT_ORDER.map((u) => [
      u,
      { unit: u, totalStudents: 0, activeStudents: 0, totalPages: 0, finishedBooks: 0, totalLogs: 0, visitsCount: 0, totalPoints: 0 },
    ])
  );
  for (const st of rankedStudents) {
    const uKey = unitBuckets.has(st.unit) ? st.unit : 'SMA';
    const b = unitBuckets.get(uKey);
    b.totalStudents += 1;
    if ((st.stats.total_logs || 0) > 0 || st.filtered_pages > 0) b.activeStudents += 1;
    b.totalPages += st.filtered_pages || 0;
    b.finishedBooks += st.stats.books_finished || 0;
    b.totalLogs += st.stats.total_logs || 0;
    b.visitsCount += st.stats.class_visits_count || 0;
    b.totalPoints += st.stats.points || 0;
  }

  const t3TitleRow = weekChartEndRow + 2;
  s1.getCell(`A${t3TitleRow}`).value = 'Rekap Performa per Unit Sekolah (SD / SMP / SMA)';
  s1.getCell(`A${t3TitleRow}`).font = { bold: true, size: 12, color: { argb: 'FF1F4D3A' } };

  const t3HeadRow = t3TitleRow + 1;
  const t3Head = s1.getRow(t3HeadRow);
  t3Head.values = [
    'Unit Sekolah',
    'Jumlah Siswa',
    'Siswa Aktif',
    'Keaktifan (%)',
    'Total Halaman',
    'Rata-rata Hal/Siswa',
    'Buku Selesai',
    'Total Poin',
  ];
  styleHeaderRow(t3Head, '147A55');

  UNIT_ORDER.forEach((uKey, idx) => {
    const b = unitBuckets.get(uKey);
    const activePct = b.totalStudents > 0 ? Math.round((b.activeStudents / b.totalStudents) * 100) : 0;
    const avgPages = b.totalStudents > 0 ? Math.round(b.totalPages / b.totalStudents) : 0;
    const r = s1.getRow(t3HeadRow + 1 + idx);
    r.values = [
      `Unit ${uKey}`,
      b.totalStudents,
      b.activeStudents,
      `${activePct}%`,
      b.totalPages,
      avgPages,
      b.finishedBooks,
      b.totalPoints,
    ];
    styleDataRow(r, idx % 2 === 1);
  });

  s1.columns = [
    { width: 24 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 20 },
    { width: 18 },
    { width: 18 },
    { width: 15 },
  ];

  // ================= SHEET 2: Progres Siswa =================
  const s2 = workbook.addWorksheet('Progres Siswa');
  const s2Head = s2.getRow(1);
  s2Head.values = [
    'No',
    'Nama Siswa',
    'Username',
    'Unit',
    'Kelas',
    'Buku Saat Ini / Terbaru',
    'Asal Buku',
    'Progres Buku (%)',
    'Halaman Buku',
    'Buku Selesai',
    'Sedang Dibaca',
    'Halaman 30 Hari Terakhir',
    'Total Halaman Tercatat',
    'Kunjungan Perpus',
    'Total Poin',
    'Streak (Hari)',
    'Catatan Terakhir',
  ];
  styleHeaderRow(s2Head, '1F4D3A');

  studentRows.forEach((st, idx) => {
    const b = st.currentBook;
    const pct = b ? Math.min(100, Math.round((b.current_page / b.total_pages) * 100)) : 0;
    const sourceText = b
      ? b.book_source === 'school_library'
        ? 'Perpustakaan Sekolah'
        : 'Buku Pribadi'
      : '-';
    const row = s2.getRow(idx + 2);
    row.values = [
      idx + 1,
      st.full_name,
      st.username,
      st.unit || 'Lainnya',
      st.grade_class,
      b ? b.title : '-',
      sourceText,
      b ? pct : 0,
      b ? `${b.current_page}/${b.total_pages}` : '-',
      st.stats.books_finished,
      st.stats.books_reading,
      st.pages30d,
      st.stats.total_pages_logged,
      st.stats.class_visits_count || 0,
      st.stats.points || 0,
      st.stats.streak_days,
      st.stats.last_log_date || '-',
    ];
    styleDataRow(row, idx % 2 === 1);
  });

  s2.columns = [
    { width: 6 },
    { width: 22 },
    { width: 18 },
    { width: 10 },
    { width: 12 },
    { width: 28 },
    { width: 21 },
    { width: 15 },
    { width: 14 },
    { width: 12 },
    { width: 14 },
    { width: 22 },
    { width: 20 },
    { width: 17 },
    { width: 13 },
    { width: 13 },
    { width: 16 },
  ];

  // Dedicated Worksheets per School Unit (SD, SMP, SMA)
  UNIT_ORDER.forEach((uKey) => {
    const unitStudents = rankedStudents.filter((st) => st.unit === uKey);
    const uStats = unitBuckets.get(uKey);
    const us = workbook.addWorksheet(`Siswa ${uKey}`, {
      views: [{ state: 'frozen', ySplit: 4 }],
    });
    us.mergeCells('A1:H1');
    us.getCell('A1').value = `${schoolName} · Laporan Performa Membaca Unit ${uKey}`;
    us.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF147A55' } };
    us.getRow(1).height = 24;

    us.getRow(2).values = [
      `Siswa: ${uStats.totalStudents}`,
      `Aktif: ${uStats.activeStudents}`,
      `Total Hal: ${uStats.totalPages}`,
      `Buku Selesai: ${uStats.finishedBooks}`,
      `Total Poin: ${uStats.totalPoints}`,
      `Periode: ${range.label}`,
    ];
    us.getRow(2).eachCell((c) => {
      c.font = { bold: true, size: 10.5, color: { argb: 'FF1F2924' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF5F0' } };
    });

    const uHead = us.getRow(4);
    uHead.values = [
      'Peringkat',
      'Nama Siswa',
      'Kelas',
      'Buku Saat Ini / Terbaru',
      'Total Halaman',
      'Buku Selesai',
      'Total Poin',
      'Streak (Hari)',
      'Catatan Terakhir',
    ];
    styleHeaderRow(uHead, '147A55');

    if (unitStudents.length === 0) {
      const emptyR = us.getRow(5);
      emptyR.values = ['-', `Belum ada siswa terdaftar pada unit ${uKey}`, '-', '-', 0, 0, 0, 0, '-'];
      styleDataRow(emptyR, false);
    } else {
      unitStudents.forEach((st, idx) => {
        const b = st.currentBook;
        const r = us.getRow(5 + idx);
        r.values = [
          idx + 1,
          st.full_name,
          st.grade_class,
          b ? b.title : '-',
          st.filtered_pages || 0,
          st.stats.books_finished || 0,
          st.stats.points || 0,
          st.stats.streak_days || 0,
          st.stats.last_log_date || '-',
        ];
        styleDataRow(r, idx % 2 === 1);
      });
    }
    us.columns = [
      { width: 11 },
      { width: 24 },
      { width: 14 },
      { width: 28 },
      { width: 15 },
      { width: 13 },
      { width: 13 },
      { width: 14 },
      { width: 16 },
    ];
  });

  // ================= SHEET 3: Jurnal Bacaan Lengkap =================
  const s3 = workbook.addWorksheet('Jurnal Bacaan Lengkap');
  const s3Head = s3.getRow(1);
  s3Head.values = [
    'No',
    'Tanggal',
    'Nama Siswa',
    'Kelas',
    'Judul Buku',
    'Penulis',
    'Asal Buku',
    'Dari Hal.',
    'Sampai Hal.',
    'Halaman Dibaca',
    'Kategori',
    'Refleksi Siswa',
    'Catatan Pustakawan',
    'Reaksi',
    'Komentar Teman',
    'Oleh Teman',
  ];
  styleHeaderRow(s3Head, '1F4D3A');

  allLogs.forEach((l, idx) => {
    const row = s3.getRow(idx + 2);
    row.values = [
      idx + 1,
      l.log_date,
      l.student_name,
      l.student_class,
      l.book_title,
      l.book_author || '-',
      l.book_source === 'school_library' ? 'Perpustakaan Sekolah' : 'Buku Pribadi',
      l.page_from,
      l.page_to,
      l.pages_read,
      l.tag,
      l.reflection || '-',
      l.librarian_note || '-',
      l.librarian_reaction || '-',
      l.peer_comment || '-',
      l.peer_comment_author || '-',
    ];
    styleDataRow(row, idx % 2 === 1);
  });

  s3.columns = [
    { width: 6 },
    { width: 13 },
    { width: 20 },
    { width: 10 },
    { width: 26 },
    { width: 18 },
    { width: 20 },
    { width: 11 },
    { width: 12 },
    { width: 15 },
    { width: 18 },
    { width: 42 },
    { width: 34 },
    { width: 9 },
    { width: 32 },
    { width: 18 },
  ];

  // =========================================================================
  // SHEET 4: Peringkat & Klan
  // =========================================================================
  const [clanAll, schoolAll, sdAll, teacherAll] = await Promise.all([
    getClanLeaderboards(db, 'all', viewerUser),
    getSchoolLeaderboards(db, { period: 'all', limit: 20, viewerUser }),
    getElementaryClassLeaderboard(db, 'all', viewerUser),
    getTeacherLeaderboards(db, 'all', viewerUser),
  ]);

  const s4 = workbook.addWorksheet('Peringkat & Klan', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  s4.getRow(1).values = [
    'Peringkat Klan',
    'Nama Klan',
    'Ketua',
    'Jumlah Anggota',
    'Anggota Aktif',
    'Total Poin',
    'Total Halaman',
    'Rata-rata Hal/Anggota',
    'Buku Selesai',
  ];
  styleHeaderRow(s4.getRow(1), '1F4D3A');

  clanAll.clans.forEach((c, idx) => {
    const r = s4.getRow(idx + 2);
    r.values = [
      c.rank,
      c.name,
      c.leader_name,
      c.member_count,
      c.active_members,
      c.total_points || 0,
      c.total_pages,
      c.avg_pages_per_member,
      c.total_books_finished,
    ];
    styleDataRow(r, idx % 2 === 1);
  });

  const topStart = Math.max(4, clanAll.clans.length + 4);
  s4.getRow(topStart).values = [
    'Peringkat Siswa (SMP/SMA)',
    'Nama Siswa',
    'Kelas',
    'Klan',
    'Total Poin',
    'Total Halaman',
    'Buku Selesai',
    'Kunjungan Perpus',
  ];
  styleHeaderRow(s4.getRow(topStart), 'D96B27');
  (schoolAll.top_by_points || schoolAll.top_by_pages).forEach((st, idx) => {
    const r = s4.getRow(topStart + 1 + idx);
    r.values = [
      st.rank,
      st.full_name,
      st.grade_class,
      st.clan_name || 'Mandiri',
      st.points || 0,
      st.pages_read,
      st.books_finished,
      st.library_visits_count || 0,
    ];
    styleDataRow(r, idx % 2 === 1);
  });
  s4.columns = [
    { width: 20 },
    { width: 24 },
    { width: 20 },
    { width: 20 },
    { width: 15 },
    { width: 15 },
    { width: 16 },
    { width: 22 },
    { width: 14 },
  ];

  // =========================================================================
  // SHEET 5: Performa Kelas SD
  // =========================================================================
  const s5 = workbook.addWorksheet('Performa Kelas SD', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  s5.getRow(1).values = [
    'Peringkat',
    'Kelas SD',
    'Guru Kelas',
    'Jumlah Siswa',
    'Siswa Aktif',
    'Total Poin',
    'Total Halaman',
    'Rata-rata Hal/Siswa',
    'Buku Selesai',
    'Sesi Read Aloud',
  ];
  styleHeaderRow(s5.getRow(1), '1F4D3A');
  sdAll.classes.forEach((c, idx) => {
    const r = s5.getRow(idx + 2);
    r.values = [
      c.rank,
      c.grade_class,
      c.teacher_names,
      c.total_students,
      c.active_students,
      c.total_points || 0,
      c.total_pages,
      c.avg_pages_per_student,
      c.books_finished,
      c.storytelling_sessions,
    ];
    styleDataRow(r, idx % 2 === 1);
  });
  s5.columns = [
    { width: 12 },
    { width: 16 },
    { width: 24 },
    { width: 14 },
    { width: 13 },
    { width: 14 },
    { width: 15 },
    { width: 20 },
    { width: 14 },
    { width: 16 },
  ];

  // =========================================================================
  // SHEET 6: Kunjungan & Peringkat Guru
  // =========================================================================
  const visitWhere = showDemo ? [] : ['COALESCE(v.is_demo, 0) = 0'];
  const visitParams = [];
  if (range.fromDate) {
    visitWhere.push('v.visit_date >= ?');
    visitParams.push(range.fromDate);
  }
  if (range.toDate) {
    visitWhere.push('v.visit_date <= ?');
    visitParams.push(range.toDate);
  }
  const visitSql = `SELECT v.*, t.full_name AS teacher_name, u.full_name AS recorded_by_name
     FROM class_library_visits v
     LEFT JOIN users t ON t.id = v.teacher_id
     LEFT JOIN users u ON u.id = v.recorded_by
     ${visitWhere.length ? `WHERE ${visitWhere.join(' AND ')}` : ''}
     ORDER BY v.visit_date DESC, v.id DESC`;
  const classVisits = visitParams.length ? await db.all(visitSql, ...visitParams) : await db.all(visitSql);

  const s6 = workbook.addWorksheet('Kunjungan & Peringkat Guru', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  s6.getRow(1).values = [
    'Peringkat Guru',
    'Nama Guru',
    'Kelas',
    'Total Poin',
    'Halaman Dibaca',
    'Buku Selesai',
    'Refleksi',
    'Kunjungan Kelas',
  ];
  styleHeaderRow(s6.getRow(1), '1F4D3A');
  (teacherAll.teachers || []).forEach((tc, idx) => {
    const r = s6.getRow(idx + 2);
    r.values = [
      tc.rank,
      tc.full_name,
      tc.grade_class || '-',
      tc.points || 0,
      tc.pages_read || 0,
      tc.books_finished || 0,
      tc.reflections_count || 0,
      tc.library_visits_count || 0,
    ];
    styleDataRow(r, idx % 2 === 1);
  });

  const visitStartRow = Math.max(4, (teacherAll.teachers || []).length + 4);
  s6.getRow(visitStartRow).values = [
    'No',
    'Tanggal Kunjungan',
    'Jam',
    'Kelas',
    'Guru Pendamping',
    'Jumlah Siswa',
    'Poin/Peserta',
    'Catatan Kunjungan',
    'Dicatat Oleh',
  ];
  styleHeaderRow(s6.getRow(visitStartRow), 'D96B27');
  classVisits.forEach((v, idx) => {
    const r = s6.getRow(visitStartRow + 1 + idx);
    r.values = [
      idx + 1,
      v.visit_date,
      v.visit_time ? `${v.visit_time} WIB` : '-',
      v.grade_class,
      v.teacher_name || 'Pustakawan',
      v.student_count || 0,
      v.points_per_participant || 15,
      v.notes || '-',
      v.recorded_by_name || 'Pustakawan',
    ];
    styleDataRow(r, idx % 2 === 1);
  });
  s6.columns = [
    { width: 16 },
    { width: 22 },
    { width: 14 },
    { width: 14 },
    { width: 24 },
    { width: 14 },
    { width: 14 },
    { width: 36 },
    { width: 20 },
  ];

  const baseBuffer = await workbook.xlsx.writeBuffer();
  const zip = await JSZip.loadAsync(baseBuffer);

  // Inject Native OpenXML Charts into Sheet 1 ("Ringkasan & Grafik")
  const sheetNameQuoted = `'Ringkasan & Grafik'`;
  const chart1Xml = buildColumnChartXml({
    title: 'Total Halaman Dibaca per Siswa',
    seriesName: 'Total Halaman',
    catFormula: `${sheetNameQuoted}!$A$${studentChartStartRow}:$A$${studentChartEndRow}`,
    valFormula: `${sheetNameQuoted}!$C$${studentChartStartRow}:$C$${studentChartEndRow}`,
    fillHex: '1F4D3A',
  });
  const chart2Xml = buildColumnChartXml({
    title: 'Tren Halaman Dibaca per Minggu',
    seriesName: 'Halaman Dibaca',
    catFormula: `${sheetNameQuoted}!$A$${weekChartStartRow}:$A$${weekChartEndRow}`,
    valFormula: `${sheetNameQuoted}!$B$${weekChartStartRow}:$B$${weekChartEndRow}`,
    fillHex: 'D96B27',
  });

  zip.file('xl/charts/chart1.xml', chart1Xml);
  zip.file('xl/charts/chart2.xml', chart2Xml);
  zip.file('xl/drawings/drawing1.xml', buildDrawingXml());
  zip.file('xl/drawings/_rels/drawing1.xml.rels', buildDrawingRelsXml());

  // Link drawing1.xml to sheet1.xml.rels
  const relsPath = 'xl/worksheets/_rels/sheet1.xml.rels';
  let relsXml = zip.file(relsPath) ? await zip.file(relsPath).async('string') : '';
  const drawRelTag =
    '<Relationship Id="rIdRabbitDraw1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>';
  if (!relsXml) {
    relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${drawRelTag}
</Relationships>`;
  } else if (!relsXml.includes('rIdRabbitDraw1')) {
    relsXml = relsXml.replace('</Relationships>', `  ${drawRelTag}\n</Relationships>`);
  }
  zip.file(relsPath, relsXml);

  // Add <drawing r:id="rIdRabbitDraw1"/> into xl/worksheets/sheet1.xml
  let sheet1Xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
  if (!sheet1Xml.includes('xmlns:r=')) {
    sheet1Xml = sheet1Xml.replace(
      '<worksheet ',
      '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
    );
  }
  if (!sheet1Xml.includes('rIdRabbitDraw1')) {
    if (sheet1Xml.includes('<extLst>')) {
      sheet1Xml = sheet1Xml.replace('<extLst>', '<drawing r:id="rIdRabbitDraw1"/><extLst>');
    } else {
      sheet1Xml = sheet1Xml.replace('</worksheet>', '<drawing r:id="rIdRabbitDraw1"/></worksheet>');
    }
  }
  zip.file('xl/worksheets/sheet1.xml', sheet1Xml);

  // Register Content Types
  let contentTypes = await zip.file('[Content_Types].xml').async('string');
  const overrides = [
    '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>',
    '<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.chart+xml"/>',
    '<Override PartName="/xl/charts/chart2.xml" ContentType="application/vnd.openxmlformats-officedocument.chart+xml"/>',
  ];
  for (const ov of overrides) {
    const partMatch = ov.match(/PartName="([^"]+)"/);
    if (partMatch && !contentTypes.includes(partMatch[1])) {
      contentTypes = contentTypes.replace('</Types>', `  ${ov}\n</Types>`);
    }
  }
  zip.file('[Content_Types].xml', contentTypes);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = {
  generateClubExcelBuffer,
};

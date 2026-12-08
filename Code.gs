/**
 * SARAS - Sistem Aplikasi Rapor Sekolah
 * Google Apps Script Backend & Spreadsheet Database Generator (Code.gs)
 *
 * Cara Penggunaan:
 * 1. Buka Google Sheets baru -> Extensions -> Apps Script.
 * 2. Tempelkan seluruh kode ini ke Code.gs dan buat file HTML bernama "Index" (Index.html).
 * 3. Jalankan fungsi setupDatabase() satu kali untuk membuat seluruh sheet database otomatis.
 * 4. Klik Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone.
 * 5. Salin URL Web App ke menu Admin -> Setting Profil di aplikasi SARAS.
 */

var SHEET_NAMES = {
  USERS: 'Users',
  SETTINGS: 'SettingProfil',
  STUDENTS: 'Siswa',
  TEACHERS: 'Guru',
  SUBJECTS: 'MataPelajaran',
  TEACHER_SUBJECTS: 'GuruMataPelajaran',
  HOMEROOM: 'WaliKelas',
  JOURNALS: 'JurnalPembelajaran',
  KKTP: 'SettingKKTP',
  GRADES: 'NilaiRapor',
  ATTENDANCE: 'AbsensiSiswa'
};

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (e) {}
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  var created = SpreadsheetApp.create('Database_SARAS_Rapor_Sekolah');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

/**
 * Jalankan fungsi ini untuk membuat seluruh struktur tabel database Spreadsheet secara otomatis.
 */
function setupDatabase() {
  var ss = getSpreadsheet_();
  var schema = [
    { name: SHEET_NAMES.USERS, headers: ['ID', 'Username', 'PasswordHash', 'Role', 'NamaLengkap', 'CreatedAt'] },
    { name: SHEET_NAMES.SETTINGS, headers: ['ID', 'NamaSekolah', 'NamaKepalaSekolah', 'NUPTK', 'NPSN', 'Akreditasi', 'Kurikulum', 'KodePos', 'AlamatSekolah', 'Telp', 'LogoBase64', 'AppsScriptURL', 'SpreadsheetURL', 'VercelURL', 'UpdatedAt'] },
    { name: SHEET_NAMES.STUDENTS, headers: ['ID', 'NamaSiswa', 'JenisKelamin', 'Tingkat', 'Rombel', 'Kelas', 'CreatedAt'] },
    { name: SHEET_NAMES.TEACHERS, headers: ['ID', 'NamaGuru', 'JenisKelamin', 'GuruMapel', 'CreatedAt'] },
    { name: SHEET_NAMES.SUBJECTS, headers: ['ID', 'KodeMapel', 'Pelajaran', 'CreatedAt'] },
    { name: SHEET_NAMES.TEACHER_SUBJECTS, headers: ['ID', 'TeacherID', 'NamaGuru', 'JenisKelamin', 'SubjectID', 'KodeMapel', 'Pelajaran', 'Kelas', 'Rombel', 'KelasLengkap', 'TugasTambahan'] },
    { name: SHEET_NAMES.HOMEROOM, headers: ['ID', 'TeacherID', 'NamaGuru', 'JenisKelamin', 'GuruMapel', 'KodeKelas', 'Rombel', 'KelasLengkap', 'TugasTambahan'] },
    { name: SHEET_NAMES.JOURNALS, headers: ['ID', 'TeacherID', 'NamaGuru', 'Tanggal', 'Kelas', 'MataPelajaran', 'JamKe', 'CapaianPembelajaran', 'TujuanPembelajaran', 'KBM', 'RefleksiAsesmen', 'SiswaTidakHadir', 'CreatedAt'] },
    { name: SHEET_NAMES.KKTP, headers: ['Key', 'TeacherID', 'MataPelajaran', 'Kelas', 'TahunPelajaran', 'Semester', 'IntervalKKTP', 'DaftarTPJSON', 'UpdatedAt'] },
    { name: SHEET_NAMES.GRADES, headers: ['Key', 'StudentID', 'NamaSiswa', 'TeacherID', 'MataPelajaran', 'Kelas', 'TahunPelajaran', 'Semester', 'SumatifJSON', 'STS', 'SAS', 'NilaiSisipan', 'CapaianSisipan', 'NilaiAkhir', 'CapaianAkhir', 'UpdatedAt'] },
    { name: SHEET_NAMES.ATTENDANCE, headers: ['Key', 'StudentID', 'NamaSiswa', 'Kelas', 'Tanggal', 'Status', 'DicatatOleh', 'UpdatedAt'] }
  ];

  schema.forEach(function (def) {
    var sheet = ss.getSheetByName(def.name);
    if (!sheet) {
      sheet = ss.insertSheet(def.name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(def.headers);
      var headerRange = sheet.getRange(1, 1, 1, def.headers.length);
      headerRange.setFontWeight('bold');
      headerRange.setBackground('#E2E8F0');
      headerRange.setFontColor('#0F172A');
      sheet.setFrozenRows(1);
    }
  });

  // Inisialisasi baris profil sekolah default jika masih kosong
  var settingSheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  if (settingSheet.getLastRow() < 2) {
    settingSheet.appendRow([
      1, 'SMP Negeri Harapan Bangsa', '', '', '', 'A', 'Kurikulum Merdeka',
      '', '', '', '', '', ss.getUrl(), '', new Date().toISOString()
    ]);
  }

  return {
    success: true,
    spreadsheetUrl: ss.getUrl(),
    spreadsheetId: ss.getId()
  };
}

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'getAll') {
    return ContentService
      .createTextOutput(JSON.stringify(getAllDatabaseSnapshot_()))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var template = HtmlService.createTemplateFromFile('Index');
  return template.evaluate()
    .setTitle('SARAS - Sistem Aplikasi Rapor Sekolah')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Endpoint REST API untuk sinkronisasi otomatis dari aplikasi web (Vercel / AI Studio)
 */
function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = body.action || '';
    var props = PropertiesService.getScriptProperties();
    var expectedSyncKey = String(props.getProperty('SYNC_KEY') || '').trim();
    var providedSyncKey = String(body.syncKey || '').trim();
    var syncAuthorized = Boolean(expectedSyncKey && providedSyncKey && expectedSyncKey === providedSyncKey);

    if (action === 'ping') {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true, spreadsheetUrl: getSpreadsheet_().getUrl(), time: new Date().toISOString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (action === 'hasAdmin') {
      setupDatabase();
      var allUsers = sheetToObjects_(SHEET_NAMES.USERS);
      var hasAdminUser = allUsers.some(function (u) {
        return String(u.Role || '') === 'Admin';
      });
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true, hasUsers: allUsers.length > 0, adminClaimed: hasAdminUser }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (action === 'findUser') {
      setupDatabase();
      var targetUsername = String(body.username || '').trim().toLowerCase();
      var usersList = sheetToObjects_(SHEET_NAMES.USERS);
      var matched = null;
      for (var i = 0; i < usersList.length; i++) {
        if (String(usersList[i].Username || '').trim().toLowerCase() === targetUsername) {
          matched = usersList[i];
          break;
        }
      }
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true, found: Boolean(matched), user: matched }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (action === 'upsertUser' && body.user) {
      setupDatabase();
      var uObj = body.user;
      var uname = String(uObj.username || '').trim();
      if (!uname || !uObj.password_hash) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'Data user tidak lengkap' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var userSheet = getSpreadsheet_().getSheetByName(SHEET_NAMES.USERS);
      var existingUsers = sheetToObjects_(SHEET_NAMES.USERS);
      var foundIdx = -1;
      for (var k = 0; k < existingUsers.length; k++) {
        if (String(existingUsers[k].Username || '').trim().toLowerCase() === uname.toLowerCase()) {
          foundIdx = k + 2;
          break;
        }
      }
      if (foundIdx > 1) {
        userSheet.getRange(foundIdx, 3, 1, 3).setValues([[
          String(uObj.password_hash || ''),
          String(uObj.role || 'Guru'),
          String(uObj.full_name || uname)
        ]]);
      } else {
        userSheet.appendRow([
          uObj.id || new Date().getTime(),
          uname,
          String(uObj.password_hash || ''),
          String(uObj.role || 'Guru'),
          String(uObj.full_name || uname),
          String(uObj.created_at || new Date().toISOString())
        ]);
      }
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (action === 'getAll') {
      return ContentService
        .createTextOutput(JSON.stringify(getAllDatabaseSnapshot_()))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (action === 'getAllWithUsers') {
      var snap = getAllDatabaseSnapshot_();
      if (syncAuthorized) {
        snap.users = sheetToObjects_(SHEET_NAMES.USERS);
      }
      return ContentService
        .createTextOutput(JSON.stringify(snap))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (action === 'syncAll' && body.data) {
      var allowEmpty = Array.isArray(body.allowEmptyTables) ? body.allowEmptyTables : [];
      var result = syncAllFromExternal_(body.data, syncAuthorized, allowEmpty);
      return ContentService
        .createTextOutput(JSON.stringify(result))
        .setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: 'Action tidak dikenali' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function hashSecret_(plain) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, plain);
  return bytes.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function sheetToObjects_(sheetName) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = values[i][j];
    }
    rows.push(obj);
  }
  return rows;
}

function overwriteSheetRows_(sheetName, headers, rowArrays) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(sheetName);
  }
  sheet.clearContents();
  var allRows = [headers].concat(rowArrays);
  if (allRows.length > 0) {
    sheet.getRange(1, 1, allRows.length, headers.length).setValues(allRows);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#E2E8F0');
    sheet.setFrozenRows(1);
  }
}

function shouldWriteSheetRows_(sheetName, incomingArray, allowEmptyTables) {
  if (!Array.isArray(incomingArray)) return false;
  if (incomingArray.length > 0) return true;
  if (Array.isArray(allowEmptyTables) && allowEmptyTables.indexOf(sheetName) !== -1) {
    return true;
  }
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  // Protect non-empty Spreadsheet data from being accidentally wiped by an empty container
  if (sheet && sheet.getLastRow() > 1) {
    return false;
  }
  return true;
}

function syncAllFromExternal_(data, syncUsersAllowed, allowEmptyTables) {
  setupDatabase();

  var studentNameMap = {};
  if (Array.isArray(data.students)) {
    data.students.forEach(function (st) {
      studentNameMap[String(st.id)] = st.name || '';
    });
  }

  if (syncUsersAllowed && Array.isArray(data.users) && shouldWriteSheetRows_(SHEET_NAMES.USERS, data.users, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.USERS,
      ['ID', 'Username', 'PasswordHash', 'Role', 'NamaLengkap', 'CreatedAt'],
      data.users.map(function (u) {
        return [u.id, u.username, u.password_hash || '', u.role, u.full_name || '', u.created_at || ''];
      })
    );
  }

  if (data.settings) {
    var s = data.settings;
    var existingSettings = sheetToObjects_(SHEET_NAMES.SETTINGS)[0] || {};
    var incomingName = String(s.school_name || '').trim();
    var existingName = String(existingSettings.NamaSekolah || '').trim();
    var mergedSchoolName =
      incomingName && (incomingName !== 'SMP Negeri Harapan Bangsa' || !existingName)
        ? incomingName
        : (existingName || 'SMP Negeri Harapan Bangsa');
    overwriteSheetRows_(
      SHEET_NAMES.SETTINGS,
      ['ID', 'NamaSekolah', 'NamaKepalaSekolah', 'NUPTK', 'NPSN', 'Akreditasi', 'Kurikulum', 'KodePos', 'AlamatSekolah', 'Telp', 'LogoBase64', 'AppsScriptURL', 'SpreadsheetURL', 'VercelURL', 'UpdatedAt'],
      [[
        1,
        mergedSchoolName,
        s.principal_name || existingSettings.NamaKepalaSekolah || '',
        s.nuptk || existingSettings.NUPTK || '',
        s.npsn || existingSettings.NPSN || '',
        s.accreditation || existingSettings.Akreditasi || 'A',
        s.curriculum || existingSettings.Kurikulum || 'Kurikulum Merdeka',
        s.postal_code || existingSettings.KodePos || '',
        s.address || existingSettings.AlamatSekolah || '',
        s.phone || existingSettings.Telp || '',
        s.logo_data || existingSettings.LogoBase64 || '',
        s.apps_script_url || existingSettings.AppsScriptURL || '',
        s.spreadsheet_url || existingSettings.SpreadsheetURL || getSpreadsheet_().getUrl(),
        s.vercel_url || existingSettings.VercelURL || '',
        new Date().toISOString()
      ]]
    );
  }

  if (shouldWriteSheetRows_(SHEET_NAMES.STUDENTS, data.students, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.STUDENTS,
      ['ID', 'NamaSiswa', 'JenisKelamin', 'Tingkat', 'Rombel', 'Kelas', 'CreatedAt'],
      data.students.map(function (st) {
        return [st.id, st.name, st.gender, st.grade, st.rombel, st.class_name, st.created_at || ''];
      })
    );
  }

  if (shouldWriteSheetRows_(SHEET_NAMES.TEACHERS, data.teachers, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.TEACHERS,
      ['ID', 'NamaGuru', 'JenisKelamin', 'GuruMapel', 'CreatedAt'],
      data.teachers.map(function (t) {
        return [t.id, t.name, t.gender, t.subject, t.created_at || ''];
      })
    );
  }

  if (shouldWriteSheetRows_(SHEET_NAMES.SUBJECTS, data.subjects, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.SUBJECTS,
      ['ID', 'KodeMapel', 'Pelajaran', 'CreatedAt'],
      data.subjects.map(function (m) {
        return [m.id, m.code, m.name, m.created_at || ''];
      })
    );
  }

  if (shouldWriteSheetRows_(SHEET_NAMES.TEACHER_SUBJECTS, data.teacherSubjects, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.TEACHER_SUBJECTS,
      ['ID', 'TeacherID', 'NamaGuru', 'JenisKelamin', 'SubjectID', 'KodeMapel', 'Pelajaran', 'Kelas', 'Rombel', 'KelasLengkap', 'TugasTambahan'],
      data.teacherSubjects.map(function (ts) {
        return [
          ts.id, ts.teacher_id, ts.teacher_name, ts.teacher_gender, ts.subject_id,
          ts.subject_code, ts.subject_name, ts.grade, ts.rombel, ts.class_name,
          'Guru Mapel ' + ts.subject_name + ' Kelas ' + ts.class_name
        ];
      })
    );
  }

  if (shouldWriteSheetRows_(SHEET_NAMES.HOMEROOM, data.homeroomTeachers, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.HOMEROOM,
      ['ID', 'TeacherID', 'NamaGuru', 'JenisKelamin', 'GuruMapel', 'KodeKelas', 'Rombel', 'KelasLengkap', 'TugasTambahan'],
      data.homeroomTeachers.map(function (h) {
        return [
          h.id, h.teacher_id, h.teacher_name, h.teacher_gender, h.teacher_subject,
          h.grade, h.rombel, h.class_name, 'Wali Kelas ' + h.class_name
        ];
      })
    );
  }

  if (shouldWriteSheetRows_(SHEET_NAMES.JOURNALS, data.journals, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.JOURNALS,
      ['ID', 'TeacherID', 'NamaGuru', 'Tanggal', 'Kelas', 'MataPelajaran', 'JamKe', 'CapaianPembelajaran', 'TujuanPembelajaran', 'KBM', 'RefleksiAsesmen', 'SiswaTidakHadir', 'CreatedAt'],
      data.journals.map(function (j) {
        return [
          j.id, j.teacher_id || '', j.teacher_name, j.date, j.class_name, j.subject_name,
          j.lesson_hour, j.learning_outcome, j.learning_objective, j.kbm,
          j.reflection_assessment, j.absent_students, j.created_at || ''
        ];
      })
    );
  }

  if (shouldWriteSheetRows_(SHEET_NAMES.KKTP, data.kktp, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.KKTP,
      ['Key', 'TeacherID', 'MataPelajaran', 'Kelas', 'TahunPelajaran', 'Semester', 'IntervalKKTP', 'DaftarTPJSON', 'UpdatedAt'],
      data.kktp.map(function (k) {
        return [
          k.teacher_id + '|' + k.subject_name + '|' + k.class_name + '|' + k.academic_year + '|' + k.semester,
          k.teacher_id, k.subject_name, k.class_name, k.academic_year, k.semester,
          k.interval_value, k.tp_list, k.updated_at || ''
        ];
      })
    );
  }

  if (shouldWriteSheetRows_(SHEET_NAMES.GRADES, data.grades, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.GRADES,
      ['Key', 'StudentID', 'NamaSiswa', 'TeacherID', 'MataPelajaran', 'Kelas', 'TahunPelajaran', 'Semester', 'SumatifJSON', 'STS', 'SAS', 'NilaiSisipan', 'CapaianSisipan', 'NilaiAkhir', 'CapaianAkhir', 'UpdatedAt'],
      data.grades.map(function (g) {
        var sName = g.student_name || studentNameMap[String(g.student_id)] || '';
        return [
          g.student_id + '|' + g.teacher_id + '|' + g.subject_name + '|' + g.class_name + '|' + g.academic_year + '|' + g.semester,
          g.student_id, sName, g.teacher_id, g.subject_name, g.class_name, g.academic_year, g.semester,
          g.sumatif_scores || '[]',
          g.sts === null || g.sts === undefined ? '' : g.sts,
          g.sas === null || g.sas === undefined ? '' : g.sas,
          g.sisipan_score === null || g.sisipan_score === undefined ? '' : g.sisipan_score,
          g.sisipan_competency || '',
          g.final_score === null || g.final_score === undefined ? '' : g.final_score,
          g.final_competency || '',
          g.updated_at || ''
        ];
      })
    );
  }

  if (shouldWriteSheetRows_(SHEET_NAMES.ATTENDANCE, data.attendance, allowEmptyTables)) {
    overwriteSheetRows_(
      SHEET_NAMES.ATTENDANCE,
      ['Key', 'StudentID', 'NamaSiswa', 'Kelas', 'Tanggal', 'Status', 'DicatatOleh', 'UpdatedAt'],
      data.attendance.map(function (a) {
        var sName = a.student_name || studentNameMap[String(a.student_id)] || '';
        return [a.student_id + '|' + a.date, a.student_id, sName, a.class_name, a.date, a.status, a.recorded_by, a.updated_at || ''];
      })
    );
  }

  return { ok: true, syncedAt: new Date().toISOString(), spreadsheetUrl: getSpreadsheet_().getUrl() };
}

function getAllDatabaseSnapshot_() {
  setupDatabase();
  return {
    ok: true,
    spreadsheetUrl: getSpreadsheet_().getUrl(),
    settings: sheetToObjects_(SHEET_NAMES.SETTINGS)[0] || {},
    students: sheetToObjects_(SHEET_NAMES.STUDENTS),
    teachers: sheetToObjects_(SHEET_NAMES.TEACHERS),
    subjects: sheetToObjects_(SHEET_NAMES.SUBJECTS),
    teacherSubjects: sheetToObjects_(SHEET_NAMES.TEACHER_SUBJECTS),
    homeroomTeachers: sheetToObjects_(SHEET_NAMES.HOMEROOM),
    journals: sheetToObjects_(SHEET_NAMES.JOURNALS),
    kktp: sheetToObjects_(SHEET_NAMES.KKTP),
    grades: sheetToObjects_(SHEET_NAMES.GRADES),
    attendance: sheetToObjects_(SHEET_NAMES.ATTENDANCE)
  };
}

// =======================================================
// FUNGSI GOOGLE.SCRIPT.RUN UNTUK INDEX.HTML APPS SCRIPT
// =======================================================

function apiGetPublicProfile() {
  setupDatabase();
  var rows = sheetToObjects_(SHEET_NAMES.SETTINGS);
  return rows[0] || { NamaSekolah: 'SMP Negeri Harapan Bangsa', LogoBase64: '' };
}

function apiRegisterUser(payload) {
  setupDatabase();
  var users = sheetToObjects_(SHEET_NAMES.USERS);
  var uname = String(payload.username || '').trim();
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].Username).toLowerCase() === uname.toLowerCase()) {
      throw new Error('Username sudah terdaftar.');
    }
  }
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  var id = new Date().getTime();
  var allowedRole = payload.role === 'Admin' ? 'Admin' : (payload.role === 'Wali Kelas' ? 'Wali Kelas' : 'Guru');
  sheet.appendRow([
    id,
    uname,
    hashSecret_(String(payload.password || '')),
    allowedRole,
    String(payload.fullName || '').trim(),
    new Date().toISOString()
  ]);
  return { ok: true };
}

function apiClaimAdmin(payload) {
  setupDatabase();
  var users = sheetToObjects_(SHEET_NAMES.USERS);
  for (var i = 0; i < users.length; i++) {
    if (users[i].Role === 'Admin') {
      throw new Error('Akun Admin sudah terdaftar.');
    }
  }
  var uname = String((payload && payload.username) || 'admin').trim();
  var pass = String((payload && payload.password) || '');
  if (pass.length < 3) {
    throw new Error('Password minimal 3 karakter.');
  }
  var sheet = getSpreadsheet_().getSheetByName(SHEET_NAMES.USERS);
  var id = new Date().getTime();
  sheet.appendRow([id, uname, hashSecret_(pass), 'Admin', 'Administrator', new Date().toISOString()]);
  return { ok: true, username: uname };
}

function apiLoginUser(payload) {
  setupDatabase();
  var uname = String(payload.username || '').trim().toLowerCase();
  var rawPass = String(payload.password || '');
  var role = payload.role;
  var props = PropertiesService.getScriptProperties();
  var envPass = props.getProperty('ADMIN_PASSWORD');
  var envUser = String(props.getProperty('ADMIN_USERNAME') || 'admin').trim().toLowerCase();
  if (envPass && uname === envUser && rawPass === envPass) {
    if (role && role !== 'Admin') {
      throw new Error('Role tidak sesuai. Akun terdaftar sebagai Admin');
    }
    return {
      id: 1,
      username: envUser,
      role: 'Admin',
      fullName: 'Administrator',
      loginAt: new Date().toISOString()
    };
  }
  var users = sheetToObjects_(SHEET_NAMES.USERS);
  var passHash = hashSecret_(rawPass);
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].Username).toLowerCase() === uname && users[i].PasswordHash === passHash) {
      var storedRole = String(users[i].Role);
      var roleAllowed = !role || storedRole === role || (storedRole === 'Wali Kelas' && role === 'Guru') || (storedRole === 'Guru' && role === 'Wali Kelas');
      if (!roleAllowed) {
        throw new Error('Role tidak sesuai. Akun terdaftar sebagai ' + storedRole);
      }
      return {
        id: users[i].ID,
        username: users[i].Username,
        role: role || storedRole,
        fullName: users[i].NamaLengkap,
        loginAt: new Date().toISOString()
      };
    }
  }
  throw new Error('Username atau password salah.');
}

function apiGetAllData() {
  return getAllDatabaseSnapshot_();
}

function apiAddStudent(st) {
  setupDatabase();
  var sheet = getSpreadsheet_().getSheetByName(SHEET_NAMES.STUDENTS);
  var id = new Date().getTime();
  var kelas = String(st.grade) + String(st.rombel).toUpperCase();
  sheet.appendRow([id, st.name, st.gender, st.grade, st.rombel, kelas, new Date().toISOString()]);
  return getAllDatabaseSnapshot_();
}

function apiDeleteStudent(id) {
  var sheet = getSpreadsheet_().getSheetByName(SHEET_NAMES.STUDENTS);
  var data = sheet.getDataRange().getValues();
  for (var i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]) === String(id)) {
      sheet.deleteRow(i + 1);
    }
  }
  return getAllDatabaseSnapshot_();
}

function apiAddTeacher(t) {
  setupDatabase();
  var sheet = getSpreadsheet_().getSheetByName(SHEET_NAMES.TEACHERS);
  var id = new Date().getTime();
  sheet.appendRow([id, t.name, t.gender, t.subject, new Date().toISOString()]);
  return getAllDatabaseSnapshot_();
}

function apiSaveSettings(s) {
  setupDatabase();
  overwriteSheetRows_(
    SHEET_NAMES.SETTINGS,
    ['ID', 'NamaSekolah', 'NamaKepalaSekolah', 'NUPTK', 'NPSN', 'Akreditasi', 'Kurikulum', 'KodePos', 'AlamatSekolah', 'Telp', 'LogoBase64', 'AppsScriptURL', 'SpreadsheetURL', 'VercelURL', 'UpdatedAt'],
    [[
      1, s.NamaSekolah || '', s.NamaKepalaSekolah || '', s.NUPTK || '', s.NPSN || '',
      s.Akreditasi || 'A', s.Kurikulum || 'Kurikulum Merdeka', s.KodePos || '',
      s.AlamatSekolah || '', s.Telp || '', s.LogoBase64 || '', s.AppsScriptURL || '',
      s.SpreadsheetURL || getSpreadsheet_().getUrl(), s.VercelURL || '', new Date().toISOString()
    ]]
  );
  return getAllDatabaseSnapshot_();
}

function apiAddJournal(j) {
  setupDatabase();
  var sheet = getSpreadsheet_().getSheetByName(SHEET_NAMES.JOURNALS);
  var id = new Date().getTime();
  sheet.appendRow([
    id, j.teacherId || '', j.teacherName, j.date, j.className, j.subjectName,
    j.lessonHour, j.learningOutcome, j.learningObjective, j.kbm,
    j.reflectionAssessment, j.absentStudents || '-', new Date().toISOString()
  ]);
  return getAllDatabaseSnapshot_();
}

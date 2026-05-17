function initializeDatabase() {
  Object.keys(SHEET_HEADERS).forEach(function(sheetName) {
    const sheet = getSheet_(sheetName);
    const headers = SHEET_HEADERS[sheetName];
    const current = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length)).getValues()[0].filter(String);
    if (current.join('|') !== headers.join('|')) {
      sheet.clear();
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    }
  });
  seedDefaultSettings_();
  return { success: true, message: 'initialized', sheets: Object.keys(SHEET_HEADERS) };
}

function seedDefaultSettings_() {
  const defaults = [
    ['currentFiscalYear', '2569', 'ปีงบประมาณปัจจุบัน'],
    ['currentAcademicYear', '2569', 'ปีการศึกษาปัจจุบัน'],
    ['schoolName', CONFIG.SCHOOL_NAME, 'ชื่อสถานศึกษา'],
    ['systemName', CONFIG.SYSTEM_NAME, 'ชื่อระบบ']
  ];
  defaults.forEach(function(row) {
    if (!getSetting_(row[0], '')) setSetting_(row[0], row[1], row[2]);
  });
}

function readSheet(sheetName) {
  const sheet = getSheet_(sheetName);
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1).filter(function(row) {
    return row.some(function(cell) { return cell !== ''; });
  }).map(function(row, index) {
    const item = { _rowNumber: index + 2 };
    headers.forEach(function(header, cellIndex) {
      item[header] = row[cellIndex];
    });
    return item;
  });
}

function appendRow(sheetName, data) {
  const sheet = getSheet_(sheetName);
  const headers = getHeaders_(sheet);
  const row = headers.map(function(header) {
    return data[header] !== undefined ? data[header] : '';
  });
  sheet.appendRow(row);
  return data;
}

function updateRowById(sheetName, idField, idValue, data) {
  const sheet = getSheet_(sheetName);
  const headers = getHeaders_(sheet);
  const idIndex = headers.indexOf(idField);
  if (idIndex < 0) throw new Error('ไม่พบคอลัมน์ ' + idField);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][idIndex]) === String(idValue)) {
      headers.forEach(function(header, colIndex) {
        if (data[header] !== undefined) sheet.getRange(i + 1, colIndex + 1).setValue(data[header]);
      });
      return Object.assign(rowToObject_(headers, values[i], i + 1), data);
    }
  }
  throw new Error('ไม่พบข้อมูลที่ต้องการแก้ไข');
}

function findById(sheetName, idField, idValue) {
  return findOne_(sheetName, function(item) {
    return String(item[idField]) === String(idValue);
  });
}

function queryRows(sheetName, filters) {
  filters = filters || {};
  return readSheet(sheetName).filter(function(item) {
    return Object.keys(filters).every(function(key) {
      if (filters[key] === undefined || filters[key] === null || filters[key] === '') return true;
      return String(item[key]) === String(filters[key]);
    });
  });
}

function generateId(prefix) {
  return prefix + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 18).toUpperCase();
}

function generateRunningNo(sheetName, prefix, fiscalYear, noField) {
  const year = fiscalYear || getSetting_('currentFiscalYear', '2569');
  const count = readSheet(sheetName).filter(function(item) {
    return String(item[noField || 'requestNo'] || '').indexOf(prefix + '-' + year) === 0;
  }).length + 1;
  return prefix + '-' + year + '-' + String(count).padStart(4, '0');
}

function writeAuditLog(userId, action, refType, refId, oldValue, newValue) {
  return appendRow('AuditLogs', {
    logId: generateId('LOG'),
    userId: userId || '',
    action: action,
    refType: refType || '',
    refId: refId || '',
    oldValue: oldValue ? JSON.stringify(oldValue) : '',
    newValue: newValue ? JSON.stringify(newValue) : '',
    createdAt: now_()
  });
}

function getHeaders_(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].filter(String);
}

function rowToObject_(headers, row, rowNumber) {
  const item = { _rowNumber: rowNumber };
  headers.forEach(function(header, index) {
    item[header] = row[index];
  });
  return item;
}

function findOne_(sheetName, predicate) {
  const rows = readSheet(sheetName);
  for (let i = 0; i < rows.length; i++) {
    if (predicate(rows[i])) return rows[i];
  }
  return null;
}

function assertUnlocked_(record, pdfField) {
  if (record.lockedAt || record[pdfField || 'pdfUrl']) {
    throw new Error('ข้อมูลถูกล็อกแล้ว ไม่สามารถแก้ไขได้');
  }
}


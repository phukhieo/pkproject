const FOLDER_NAMES = {
  PROJECT_WORD: '01_โครงการ_Word',
  PDF_ACTIVITY: '02_PDF_ขออนุมัติดำเนินโครงการ_นผภข03',
  PDF_TRAVEL: '03_PDF_ขอไปราชการ_นผภข06',
  PDF_REPORT: '04_PDF_รายงานผล_นผภข04',
  REQUEST_ATTACHMENTS: '05_ไฟล์แนบคำขอ',
  REPORT_PHOTOS: '06_ภาพกิจกรรมรายงานผล',
  SIGNED_SCAN: '07_ไฟล์สแกนฉบับลงนามแล้ว',
  REGULATIONS: '08_ระเบียบ_คู่มือ_แบบฟอร์ม',
  BACKUP_EXPORT: '09_Backup_Export'
};

const DEPARTMENT_CODES = [
  'ภข.นผ.01', 'ภข.นผ.02', 'ภข.นผ.03', 'ภข.นผ.04', 'ภข.นผ.05',
  'ภข.นผ.06', 'ภข.นผ.07', 'ภข.นผ.08', 'ภข.นผ.09', 'ภข.นผ.10',
  'ภข.นผ.11', 'ภข.นผ.12', 'ภข.นผ.13', 'ภข.นผ.14', 'ภข.นผ.15',
  'ภข.นผ.16', 'ภข.นผ.17', 'ภข.นผ.18', 'ภข.นผ.19'
];

function ensureRootFolders() {
  const root = getRootFolder_();
  Object.keys(FOLDER_NAMES).forEach(function(key) {
    getOrCreateFolder(root, FOLDER_NAMES[key]);
  });
  return { success: true, rootFolderId: root.getId() };
}

function getRootFolder_() {
  try {
    return DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID);
  } catch (err) {
    throw new Error('ไม่พบ Folder หลัก กรุณาตรวจสอบ DRIVE_FOLDER_ID');
  }
}

function getOrCreateFolder(parentFolder, folderName) {
  const folders = parentFolder.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return parentFolder.createFolder(folderName);
}

function getYearFolder(folderKey, fiscalYear) {
  const root = getRootFolder_();
  const typeFolder = getOrCreateFolder(root, FOLDER_NAMES[folderKey] || folderKey);
  return getOrCreateFolder(typeFolder, 'ปีงบประมาณ_' + (fiscalYear || getSetting_('currentFiscalYear', '2569')));
}

function getProjectFolder(folderKey, fiscalYear, departmentCode) {
  const yearFolder = getYearFolder(folderKey, fiscalYear);
  return getOrCreateFolder(yearFolder, departmentCode || 'ไม่ระบุกลุ่มงาน');
}

function savePdfToDrive(blob, fileName, folderKey, fiscalYear, departmentCode, refType, refId, userId) {
  const folder = getProjectFolder(folderKey, fiscalYear, departmentCode);
  const file = folder.createFile(blob).setName(fileName);
  setFileSharing(file);
  return recordFile(refType, refId, folderKey, file, folder.getId(), userId, 'PDF generated');
}

function uploadBase64FileToDrive(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const mimeType = data.mimeType || 'application/octet-stream';
  if (data.allowedMimeTypes && data.allowedMimeTypes.indexOf(mimeType) < 0) throw new Error('ชนิดไฟล์ไม่ถูกต้อง');
  const bytes = Utilities.base64Decode(String(data.base64 || '').replace(/^data:[^,]+,/, ''));
  const blob = Utilities.newBlob(bytes, mimeType, data.fileName || 'upload');
  const folder = getProjectFolder(data.folderKey || 'REQUEST_ATTACHMENTS', data.fiscalYear, data.departmentCode);
  const file = folder.createFile(blob);
  setFileSharing(file);
  return recordFile(data.refType, data.refId, data.fileCategory || data.folderKey, file, folder.getId(), user.userId, data.note || '');
}

function getFileDownloadUrl(fileId) {
  return 'https://drive.google.com/uc?export=download&id=' + fileId;
}

function setFileSharing(file) {
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file;
}

function recordFile(refType, refId, fileCategory, file, folderId, uploadedBy, note) {
  const data = {
    fileId: generateId('FILE'),
    refType: refType || '',
    refId: refId || '',
    fileCategory: fileCategory || '',
    fileName: file.getName(),
    mimeType: file.getMimeType(),
    fileUrl: file.getUrl(),
    downloadUrl: getFileDownloadUrl(file.getId()),
    folderId: folderId || '',
    uploadedBy: uploadedBy || '',
    uploadedAt: now_(),
    note: note || ''
  };
  appendRow('Files', data);
  return data;
}

function uploadSignedScan(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const normalized = normalizeRefType_(data.refType || payload.refType);
  if (!normalized.sheetName) throw new Error('ไม่พบประเภทเอกสาร');
  const idField = normalized.idField;
  const refId = data.refId || data[idField];
  const record = findById(normalized.sheetName, idField, refId);
  if (!record) throw new Error('ไม่พบเอกสาร');
  const project = findById('Projects', 'projectId', record.projectId);
  if (!canAccessSignedScan_(user, project, record)) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  const mimeType = data.mimeType || '';
  if (['application/pdf', 'image/jpeg', 'image/png'].indexOf(mimeType) < 0) throw new Error('รองรับเฉพาะ PDF, JPG, PNG');
  const file = uploadBase64FileToDrive(Object.assign({}, payload, {
    data: Object.assign({}, data, {
      folderKey: 'SIGNED_SCAN',
      fiscalYear: getSetting_('currentFiscalYear', '2569'),
      departmentCode: project.departmentCode,
      refType: normalized.sheetName,
      refId: refId,
      fileCategory: 'SIGNED_SCAN'
    })
  }));
  const updated = {
    signedScanUrl: file.fileUrl,
    signedScanUploadedAt: now_(),
    paperStatus: 'SIGNED_SCAN_UPLOADED',
    status: 'SIGNED_SCAN_UPLOADED',
    updatedAt: now_()
  };
  updateRowById(normalized.sheetName, idField, refId, updated);
  writeAuditLog(user.userId, 'UPLOAD_SIGNED_SCAN', normalized.sheetName, refId, record, updated);
  return { success: true, message: 'อัปโหลดไฟล์สแกนสำเร็จ', file: file };
}

function getPaperTrackingList(payload) {
  const user = requireAuth(payload);
  const projects = getVisibleProjects_(user);
  const projectIds = projects.map(function(project) { return project.projectId; });
  const activities = enrichRequests_(getVisibleRecordsByProject_(user, 'ActivityRequests', projectIds), 'Activity');
  const travels = enrichRequests_(getVisibleRecordsByProject_(user, 'TravelRequests', projectIds), 'Travel');
  const reports = enrichReports_(getVisibleRecordsByProject_(user, 'ProjectReports', projectIds));
  const users = readSheet('Users');
  const rows = activities.concat(travels, reports).filter(function(item) {
    return item.pdfUrl || item.paperStatus;
  }).map(function(item) {
    const ownerId = item.requesterUserId || item.reporterUserId;
    const owner = users.find(function(userRow) { return userRow.userId === ownerId; }) || {};
    return {
      refType: item.type,
      refId: item.requestId || item.travelId || item.reportId,
      type: item.type,
      title: item.activityName || item.subject || item.projectName,
      ownerName: owner.fullName || '',
      paperStatus: item.paperStatus || 'PRINTED',
      pdfUrl: item.pdfUrl,
      signedScanUrl: item.signedScanUrl
    };
  });
  return { success: true, rows: rows };
}

function updatePaperTracking(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const normalized = normalizeRefType_(data.refType);
  if (!normalized.sheetName) throw new Error('ไม่พบประเภทเอกสาร');
  const record = findById(normalized.sheetName, normalized.idField, data.refId);
  const project = findById('Projects', 'projectId', record.projectId);
  if (!canAccessSignedScan_(user, project, record)) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById(normalized.sheetName, normalized.idField, data.refId, { paperStatus: data.paperStatus, updatedAt: now_() });
  appendRow('PaperTracking', {
    paperTrackId: generateId('PAPER'),
    refType: normalized.sheetName,
    refId: data.refId,
    paperStep: data.paperStatus,
    sentTo: data.sentTo || '',
    sentAt: data.sentAt || now_(),
    receivedAt: data.receivedAt || '',
    note: data.note || '',
    updatedBy: user.userId,
    updatedAt: now_()
  });
  writeAuditLog(user.userId, 'UPDATE_PAPER_TRACKING', normalized.sheetName, data.refId, record, { paperStatus: data.paperStatus });
  return { success: true };
}

function normalizeRefType_(refType) {
  const key = String(refType || '');
  const map = {
    Activity: { sheetName: 'ActivityRequests', idField: 'requestId' },
    ActivityRequests: { sheetName: 'ActivityRequests', idField: 'requestId' },
    Travel: { sheetName: 'TravelRequests', idField: 'travelId' },
    TravelRequests: { sheetName: 'TravelRequests', idField: 'travelId' },
    Report: { sheetName: 'ProjectReports', idField: 'reportId' },
    ProjectReports: { sheetName: 'ProjectReports', idField: 'reportId' }
  };
  return map[key] || {};
}

function canAccessSignedScan_(user, project, record) {
  if ([ROLES.ADMIN, ROLES.PLAN].indexOf(user.role) >= 0) return true;
  if (user.role === ROLES.GROUP_HEAD && project && project.departmentId === user.departmentId) return true;
  if (user.role === ROLES.PROJECT_OWNER && project && canAccessProject_(user, project)) return true;
  return record.requesterUserId === user.userId || record.reporterUserId === user.userId;
}

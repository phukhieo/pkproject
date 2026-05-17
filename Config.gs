const CONFIG = {
  SPREADSHEET_ID: '1q4IwD99DbFLXpXWeOubTxbRYvWFwIslRiaSMqMajCi8',
  DRIVE_FOLDER_ID: '1UHqnHG1j4dGsISmxyqeAhLMk3ZqABvHn',
  SESSION_HOURS: 3,
  USER_SHEET_NAME: 'Users',
  SCHOOL_NAME: 'โรงเรียนภูเขียว',
  SYSTEM_NAME: 'ระบบบริหารโครงการตามแผนปฏิบัติการประจำปี โรงเรียนภูเขียว'
};

const THAI_TIMEZONE = 'Asia/Bangkok';

const SHEET_HEADERS = {
  Settings: ['settingKey', 'settingValue', 'description', 'updatedAt'],
  Users: ['userId', 'fullName', 'UserName', 'password', 'email', 'position', 'departmentId', 'departmentName', 'role', 'isActive', 'createdAt', 'updatedAt'],
  Departments: ['departmentId', 'departmentCode', 'departmentName', 'departmentType', 'headUserId', 'deputyDirectorName', 'isActive'],
  AnnualPlans: ['planId', 'fiscalYear', 'academicYear', 'schoolName', 'totalBudget', 'planFileUrl', 'status', 'createdAt', 'updatedAt'],
  Projects: ['projectId', 'planId', 'projectCode', 'projectName', 'departmentId', 'departmentCode', 'departmentName', 'strategyNo', 'obecPolicyNo', 'educationStandardNo', 'projectType', 'ownerUserId', 'coOwnerUserIds', 'approvedBudget', 'usedBudget', 'reservedBudget', 'remainingBudget', 'fundingSourceId', 'wordFileUrl', 'pdfFileUrl', 'status', 'createdAt', 'updatedAt'],
  ActivityRequests: ['requestId', 'requestNo', 'projectId', 'activityName', 'activityMonth', 'activityDate', 'requesterUserId', 'totalAmount', 'budgetBefore', 'usedBefore', 'remainingBefore', 'requestedAmount', 'remainingAfter', 'isProjectEnded', 'status', 'submittedAt', 'groupApprovedBy', 'groupApprovedAt', 'planCheckedBy', 'planCheckedAt', 'budgetDeductedBy', 'budgetDeductedAt', 'pdfUrl', 'lockedAt', 'paperStatus', 'signedScanUrl', 'signedScanUploadedAt', 'createdAt', 'updatedAt'],
  ActivityRequestItems: ['itemId', 'requestId', 'itemType', 'itemName', 'description', 'unitPrice', 'quantity', 'unitName', 'totalPrice', 'remark'],
  TravelRequests: ['travelId', 'travelNo', 'projectId', 'requesterUserId', 'subject', 'referenceDocumentType', 'referenceDocumentNo', 'referenceDocumentDate', 'agency', 'purpose', 'destination', 'district', 'province', 'dateStart', 'dateEnd', 'totalPeople', 'totalAmount', 'budgetBefore', 'usedBefore', 'remainingBefore', 'requestedAmount', 'remainingAfter', 'status', 'submittedAt', 'groupApprovedBy', 'groupApprovedAt', 'planCheckedBy', 'planCheckedAt', 'budgetDeductedBy', 'budgetDeductedAt', 'pdfUrl', 'lockedAt', 'paperStatus', 'signedScanUrl', 'signedScanUploadedAt', 'createdAt', 'updatedAt'],
  TravelParticipants: ['participantId', 'travelId', 'travelDate', 'fullName', 'position', 'travelDays', 'allowanceAmount', 'accommodationAmount', 'transportAmount', 'otherAmount', 'totalAmount', 'remark'],
  TravelTransportItems: ['transportId', 'travelId', 'vehicleType', 'vehiclePlate', 'goTrips', 'returnTrips', 'distanceKm', 'farePerTrip', 'amount', 'mapUrl', 'mapImageUrl'],
  ProjectReports: ['reportId', 'projectId', 'reportNo', 'reporterUserId', 'operationResult', 'approvedBudget', 'actualPaid', 'remainingBudget', 'evaluationTotal', 'evaluationAverage', 'evaluationLevel', 'nextYearSuggestion', 'status', 'submittedAt', 'budgetRecordedBy', 'budgetRecordedAt', 'groupAckBy', 'groupAckAt', 'planAckBy', 'planAckAt', 'pdfUrl', 'lockedAt', 'paperStatus', 'signedScanUrl', 'signedScanUploadedAt', 'createdAt', 'updatedAt'],
  ProjectReportEvaluations: ['evaluationId', 'reportId', 'itemNo', 'itemName', 'score'],
  ProjectReportProblems: ['problemId', 'reportId', 'problemType', 'problemDescription', 'solution'],
  ProjectReportPhotos: ['photoId', 'reportId', 'photoUrl', 'caption', 'uploadedAt'],
  BudgetTransactions: ['transactionId', 'refType', 'refId', 'projectId', 'transactionType', 'amount', 'beforeBudget', 'afterBudget', 'createdBy', 'createdAt', 'note'],
  PaperTracking: ['paperTrackId', 'refType', 'refId', 'paperStep', 'sentTo', 'sentAt', 'receivedAt', 'note', 'updatedBy', 'updatedAt'],
  RegulationFiles: ['fileId', 'title', 'category', 'fileUrl', 'downloadUrl', 'description', 'uploadedBy', 'uploadedAt', 'isActive'],
  Files: ['fileId', 'refType', 'refId', 'fileCategory', 'fileName', 'mimeType', 'fileUrl', 'downloadUrl', 'folderId', 'uploadedBy', 'uploadedAt', 'note'],
  AuditLogs: ['logId', 'userId', 'action', 'refType', 'refId', 'oldValue', 'newValue', 'createdAt']
};

const ROLES = {
  ADMIN: 'ADMIN',
  PLAN: 'PLAN',
  BUDGET: 'BUDGET',
  GROUP_HEAD: 'GROUP_HEAD',
  PROJECT_OWNER: 'PROJECT_OWNER',
  EXECUTIVE_VIEWER: 'EXECUTIVE_VIEWER'
};

function getSpreadsheet_() {
  const spreadsheetId = CONFIG.SPREADSHEET_ID || PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!spreadsheetId) throw new Error('error ไม่พบ Spreadsheet กรุณาตั้งค่า Script Property: SPREADSHEET_ID');
  try {
    return SpreadsheetApp.openById(spreadsheetId);
  } catch (err) {
    throw new Error('error ไม่พบ Spreadsheet กรุณาตั้งค่า Script Property: SPREADSHEET_ID');
  }
}

function getSheet_(sheetName) {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  const headers = SHEET_HEADERS[sheetName];
  if (headers && sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getSetting_(key, defaultValue) {
  const row = findOne_('Settings', function(item) {
    return item.settingKey === key;
  });
  return row ? row.settingValue : defaultValue;
}

function setSetting_(key, value, description) {
  const existing = findOne_('Settings', function(item) {
    return item.settingKey === key;
  });
  const data = {
    settingKey: key,
    settingValue: value,
    description: description || '',
    updatedAt: now_()
  };
  if (existing) {
    updateRowById('Settings', 'settingKey', key, data);
  } else {
    appendRow('Settings', data);
  }
  return data;
}

function now_() {
  return Utilities.formatDate(new Date(), THAI_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");
}

function toNumber_(value) {
  const numberValue = Number(value || 0);
  return isNaN(numberValue) ? 0 : numberValue;
}

function normalizeBoolean_(value) {
  return value === true || String(value).toUpperCase() === 'TRUE' || String(value) === '1';
}

function jsonClone_(value) {
  return JSON.parse(JSON.stringify(value || null));
}


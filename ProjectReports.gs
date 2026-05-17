function getProjectReports(payload) {
  const user = requireAuth(payload);
  const projects = getVisibleProjects_(user);
  return { success: true, reports: enrichReports_(getVisibleRecordsByProject_(user, 'ProjectReports', projects.map(function(p) { return p.projectId; }))) };
}

function createProjectReport(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN, ROLES.PROJECT_OWNER]);
  const data = payload.data || payload;
  const project = findById('Projects', 'projectId', data.projectId);
  if (!project || !canAccessProject_(user, project)) throw new Error('กรุณาเลือกโครงการ');
  const scores = data.scores || [];
  const total = scores.reduce(function(sum, score) { return sum + toNumber_(score); }, 0);
  const avg = scores.length ? total / scores.length : 0;
  const report = {
    reportId: generateId('RPT'),
    projectId: project.projectId,
    reportNo: generateRunningNo('ProjectReports', 'นผภข04', getSetting_('currentFiscalYear', '2569'), 'reportNo'),
    reporterUserId: user.userId,
    operationResult: data.operationResult || '',
    approvedBudget: toNumber_(project.approvedBudget),
    actualPaid: toNumber_(data.actualPaid),
    remainingBudget: toNumber_(project.approvedBudget) - toNumber_(data.actualPaid),
    evaluationTotal: total,
    evaluationAverage: avg,
    evaluationLevel: evaluationLevel_(avg),
    nextYearSuggestion: data.nextYearSuggestion || '',
    status: 'DRAFT',
    submittedAt: '',
    budgetRecordedBy: '',
    budgetRecordedAt: '',
    groupAckBy: '',
    groupAckAt: '',
    planAckBy: '',
    planAckAt: '',
    pdfUrl: '',
    lockedAt: '',
    paperStatus: '',
    signedScanUrl: '',
    signedScanUploadedAt: '',
    createdAt: now_(),
    updatedAt: now_()
  };
  appendRow('ProjectReports', report);
  const names = getEvaluationItemNames_();
  for (let i = 0; i < 8; i++) {
    appendRow('ProjectReportEvaluations', {
      evaluationId: generateId('EVA'),
      reportId: report.reportId,
      itemNo: i + 1,
      itemName: names[i],
      score: toNumber_(scores[i] || 0)
    });
  }
  writeAuditLog(user.userId, 'CREATE_PROJECT_REPORT', 'ProjectReports', report.reportId, null, report);
  return { success: true, report: report };
}

function updateProjectReport(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const report = findById('ProjectReports', 'reportId', data.reportId);
  if (!report) throw new Error('ไม่พบรายงานผล');
  assertUnlocked_(report);
  const project = findById('Projects', 'projectId', report.projectId);
  if (!canAccessProject_(user, project) && user.role !== ROLES.BUDGET) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById('ProjectReports', 'reportId', report.reportId, Object.assign({}, data, { updatedAt: now_() }));
  writeAuditLog(user.userId, 'UPDATE_PROJECT_REPORT', 'ProjectReports', report.reportId, report, data);
  return { success: true };
}

function submitProjectReport(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const report = findById('ProjectReports', 'reportId', data.reportId);
  const project = findById('Projects', 'projectId', report.projectId);
  if (!canAccessProject_(user, project)) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById('ProjectReports', 'reportId', report.reportId, { status: 'OWNER_SUBMITTED', submittedAt: now_(), updatedAt: now_() });
  writeAuditLog(user.userId, 'SUBMIT_PROJECT_REPORT', 'ProjectReports', report.reportId, report, { status: 'OWNER_SUBMITTED' });
  return { success: true };
}

function recordActualBudget(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.BUDGET]);
  const data = payload.data || payload;
  const report = findById('ProjectReports', 'reportId', data.reportId || data.id);
  const actualPaid = toNumber_(data.actualPaid);
  updateRowById('ProjectReports', 'reportId', report.reportId, {
    actualPaid: actualPaid,
    remainingBudget: toNumber_(report.approvedBudget) - actualPaid,
    status: 'BUDGET_ACTUAL_RECORDED',
    budgetRecordedBy: user.userId,
    budgetRecordedAt: now_(),
    updatedAt: now_()
  });
  writeAuditLog(user.userId, 'RECORD_ACTUAL_BUDGET', 'ProjectReports', report.reportId, report, { actualPaid: actualPaid });
  return { success: true };
}

function acknowledgeReportByGroupHead(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.GROUP_HEAD]);
  const data = payload.data || payload;
  const report = findById('ProjectReports', 'reportId', data.reportId || data.id);
  const project = findById('Projects', 'projectId', report.projectId);
  if (user.role === ROLES.GROUP_HEAD && project.departmentId !== user.departmentId) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById('ProjectReports', 'reportId', report.reportId, { status: 'GROUP_ACK', groupAckBy: user.userId, groupAckAt: now_(), updatedAt: now_() });
  writeAuditLog(user.userId, 'ACK_REPORT_GROUP', 'ProjectReports', report.reportId, report, { status: 'GROUP_ACK' });
  return { success: true };
}

function acknowledgeReportByPlan(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const report = findById('ProjectReports', 'reportId', data.reportId || data.id);
  updateRowById('ProjectReports', 'reportId', report.reportId, { status: 'PLAN_ACK', planAckBy: user.userId, planAckAt: now_(), updatedAt: now_() });
  const pdf = generateReportPdf({ auth: payload.auth, reportId: report.reportId });
  writeAuditLog(user.userId, 'ACK_REPORT_PLAN', 'ProjectReports', report.reportId, report, { status: 'PLAN_ACK', pdfUrl: pdf.pdfUrl });
  return { success: true, pdfUrl: pdf.pdfUrl };
}

function generateReportPdf(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const report = findById('ProjectReports', 'reportId', data.reportId);
  if (!report || report.status !== 'PLAN_ACK') throw new Error('ห้ามสร้าง PDF จากข้อมูลที่ยังไม่ผ่านงานนโยบายและแผน');
  const project = findById('Projects', 'projectId', report.projectId);
  const evaluations = queryRows('ProjectReportEvaluations', { reportId: report.reportId });
  const problems = queryRows('ProjectReportProblems', { reportId: report.reportId });
  const photos = queryRows('ProjectReportPhotos', { reportId: report.reportId });
  const blob = createReportPdf(report, project, evaluations, problems, photos);
  const file = savePdfToDrive(blob, report.reportNo + '_' + project.projectName + '.pdf', 'PDF_REPORT', getSetting_('currentFiscalYear', '2569'), project.departmentCode, 'ProjectReports', report.reportId, user.userId);
  updateRowById('ProjectReports', 'reportId', report.reportId, { status: 'REPORT_PDF_READY', pdfUrl: file.fileUrl, lockedAt: now_(), paperStatus: 'PRINTED', updatedAt: now_() });
  writeAuditLog(user.userId, 'GENERATE_REPORT_PDF', 'ProjectReports', report.reportId, null, file);
  return { success: true, message: 'สร้าง PDF สำเร็จ', pdfUrl: file.fileUrl };
}

function uploadSignedReportScan(payload) {
  return uploadSignedScan(Object.assign({}, payload, { refType: 'ProjectReports' }));
}

function enrichReports_(reports) {
  const projects = readSheet('Projects');
  const users = readSheet('Users');
  return reports.map(function(report) {
    const project = projects.find(function(p) { return p.projectId === report.projectId; }) || {};
    const reporter = users.find(function(u) { return u.userId === report.reporterUserId; }) || {};
    return Object.assign({}, report, {
      type: 'Report',
      id: report.reportId,
      projectName: project.projectName || '',
      projectCode: project.projectCode || '',
      departmentName: project.departmentName || '',
      departmentCode: project.departmentCode || '',
      reporterName: reporter.fullName || ''
    });
  });
}

function evaluationLevel_(avg) {
  if (avg >= 3.5) return 'ดีมาก';
  if (avg >= 2.5) return 'ดี';
  if (avg >= 1.5) return 'พอใช้';
  return 'ปรับปรุง';
}

function getEvaluationItemNames_() {
  return [
    'ผลการดำเนินงานบรรลุวัตถุประสงค์เพียงใด',
    'ผลสำเร็จบรรลุเป้าหมายเพียงใด',
    'งบประมาณหรือค่าใช้จ่ายที่ได้รับเหมาะสมเพียงใด',
    'วัสดุ/อุปกรณ์เหมาะสมหรือเพียงพอเพียงใด',
    'ความร่วมมือของผู้ร่วมงานมากน้อยเพียงใด',
    'โดยภาพรวมผลสัมฤทธิ์อยู่ในระดับใด',
    'ขั้นตอนการดำเนินงานเป็นไปตามกำหนดเวลาเพียงใด',
    'งาน/โครงการสนองมาตรฐานตามที่ระบุเพียงใด'
  ];
}


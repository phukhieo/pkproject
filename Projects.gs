function getProjects(payload) {
  const user = requireAuth(payload);
  return { success: true, projects: enrichProjects_(getVisibleProjects_(user)) };
}

function getMyProjects(payload) {
  const user = requireAuth(payload);
  return { success: true, projects: enrichProjects_(readSheet('Projects').filter(function(item) { return item.ownerUserId === user.userId; })) };
}

function getProjectsByDepartment(payload) {
  const user = requireAuth(payload);
  const departmentId = (payload.data || payload).departmentId || user.departmentId;
  if (![ROLES.ADMIN, ROLES.PLAN, ROLES.BUDGET, ROLES.EXECUTIVE_VIEWER].includes(user.role) && user.departmentId !== departmentId) {
    throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  }
  return { success: true, projects: enrichProjects_(queryRows('Projects', { departmentId: departmentId })) };
}

function createProject(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const department = findById('Departments', 'departmentId', data.departmentId) || {};
  const approvedBudget = toNumber_(data.approvedBudget);
  const project = {
    projectId: generateId('PROJ'),
    planId: data.planId || '',
    projectCode: data.projectCode,
    projectName: data.projectName,
    departmentId: data.departmentId,
    departmentCode: department.departmentCode || data.departmentCode || '',
    departmentName: department.departmentName || data.departmentName || '',
    strategyNo: data.strategyNo || '',
    obecPolicyNo: data.obecPolicyNo || '',
    educationStandardNo: data.educationStandardNo || '',
    projectType: data.projectType || 'โครงการใหม่',
    ownerUserId: data.ownerUserId,
    coOwnerUserIds: data.coOwnerUserIds || '',
    approvedBudget: approvedBudget,
    usedBudget: 0,
    reservedBudget: 0,
    remainingBudget: approvedBudget,
    fundingSourceId: data.fundingSourceId || '',
    wordFileUrl: data.wordFileUrl || '',
    pdfFileUrl: data.pdfFileUrl || '',
    status: data.status || 'ACTIVE',
    createdAt: now_(),
    updatedAt: now_()
  };
  appendRow('Projects', project);
  writeAuditLog(user.userId, 'CREATE_PROJECT', 'Projects', project.projectId, null, project);
  return { success: true, project: project };
}

function updateProject(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const existing = findById('Projects', 'projectId', data.projectId);
  if (!existing) throw new Error('ไม่พบโครงการ');
  const updated = Object.assign({}, data, { updatedAt: now_() });
  updateRowById('Projects', 'projectId', data.projectId, updated);
  writeAuditLog(user.userId, 'UPDATE_PROJECT', 'Projects', data.projectId, existing, updated);
  return { success: true };
}

function submitProject(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  updateRowById('Projects', 'projectId', data.projectId, { status: 'ACTIVE', updatedAt: now_() });
  writeAuditLog(user.userId, 'SUBMIT_PROJECT', 'Projects', data.projectId, null, { status: 'ACTIVE' });
  return { success: true };
}

function lockProject(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  updateRowById('Projects', 'projectId', data.projectId, { status: 'LOCKED', updatedAt: now_() });
  writeAuditLog(user.userId, 'LOCK_PROJECT', 'Projects', data.projectId, null, { status: 'LOCKED' });
  return { success: true };
}

function uploadProjectWordFile(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const project = findById('Projects', 'projectId', data.projectId);
  if (!project) throw new Error('ไม่พบโครงการ');
  const file = uploadBase64FileToDrive(Object.assign({}, payload, {
    data: Object.assign({}, data, {
      folderKey: 'PROJECT_WORD',
      fiscalYear: data.fiscalYear,
      departmentCode: project.departmentCode,
      refType: 'Projects',
      refId: project.projectId,
      fileCategory: 'PROJECT_WORD'
    })
  }));
  updateRowById('Projects', 'projectId', project.projectId, { wordFileUrl: file.fileUrl, updatedAt: now_() });
  writeAuditLog(user.userId, 'UPLOAD_PROJECT_WORD', 'Projects', project.projectId, null, file);
  return { success: true, file: file };
}

function getProjectBudgetSummary(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const project = findById('Projects', 'projectId', data.projectId);
  if (!project || !canAccessProject_(user, project)) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  return {
    success: true,
    approvedBudget: toNumber_(project.approvedBudget),
    usedBudget: toNumber_(project.usedBudget),
    reservedBudget: toNumber_(project.reservedBudget),
    remainingBudget: toNumber_(project.remainingBudget)
  };
}

function getVisibleProjects_(user) {
  const projects = readSheet('Projects');
  if ([ROLES.ADMIN, ROLES.PLAN, ROLES.BUDGET, ROLES.EXECUTIVE_VIEWER].indexOf(user.role) >= 0) return projects;
  if (user.role === ROLES.GROUP_HEAD) return projects.filter(function(item) { return item.departmentId === user.departmentId; });
  return projects.filter(function(item) {
    return item.ownerUserId === user.userId || String(item.coOwnerUserIds || '').split(',').indexOf(user.userId) >= 0;
  });
}

function canAccessProject_(user, project) {
  return [ROLES.ADMIN, ROLES.PLAN, ROLES.BUDGET, ROLES.EXECUTIVE_VIEWER].indexOf(user.role) >= 0
    || (user.role === ROLES.GROUP_HEAD && user.departmentId === project.departmentId)
    || (user.role === ROLES.PROJECT_OWNER && (project.ownerUserId === user.userId || String(project.coOwnerUserIds || '').split(',').indexOf(user.userId) >= 0));
}

function enrichProjects_(projects) {
  const users = readSheet('Users');
  return projects.map(function(project) {
    const owner = users.find(function(user) { return user.userId === project.ownerUserId; }) || {};
    return Object.assign({}, project, { ownerName: owner.fullName || project.ownerUserId });
  }).sort(function(a, b) {
    return String(a.projectCode || '').localeCompare(String(b.projectCode || ''), 'th');
  });
}

function getInformationRows(payload) {
  const user = requireAuth(payload);
  const projects = enrichProjects_(getVisibleProjects_(user));
  const activities = readSheet('ActivityRequests');
  const travels = readSheet('TravelRequests');
  const reports = readSheet('ProjectReports');
  const rows = projects.map(function(project) {
    const projectActivities = activities.filter(function(item) { return item.projectId === project.projectId; });
    const projectTravels = travels.filter(function(item) { return item.projectId === project.projectId; });
    const projectReports = reports.filter(function(item) { return item.projectId === project.projectId; });
    const lastActivity = projectActivities[projectActivities.length - 1] || {};
    const lastTravel = projectTravels[projectTravels.length - 1] || {};
    const lastReport = projectReports[projectReports.length - 1] || {};
    return Object.assign({}, project, {
      requestStatus: lastActivity.status || lastTravel.status || '',
      reportStatus: lastReport.status || '',
      activityPdfUrl: lastActivity.pdfUrl || '',
      travelPdfUrl: lastTravel.pdfUrl || '',
      reportPdfUrl: lastReport.pdfUrl || '',
      signedScanUrl: lastReport.signedScanUrl || lastActivity.signedScanUrl || lastTravel.signedScanUrl || ''
    });
  });
  return { success: true, rows: rows };
}

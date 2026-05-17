function getDashboardData(payload) {
  return getDashboardByRole(payload);
}

function getDashboardByRole(payload) {
  const user = requireAuth(payload);
  const projects = getVisibleProjects_(user);
  const projectIds = projects.map(function(item) { return item.projectId; });
  const activities = getVisibleRecordsByProject_(user, 'ActivityRequests', projectIds);
  const travels = getVisibleRecordsByProject_(user, 'TravelRequests', projectIds);
  const reports = getVisibleRecordsByProject_(user, 'ProjectReports', projectIds);

  const totalBudget = projects.reduce(function(sum, item) { return sum + toNumber_(item.approvedBudget); }, 0);
  const usedBudget = projects.reduce(function(sum, item) { return sum + toNumber_(item.usedBudget); }, 0);
  const remainingBudget = projects.reduce(function(sum, item) { return sum + toNumber_(item.remainingBudget); }, 0);
  const pdfReady = activities.concat(travels).filter(function(item) { return item.status === 'PDF_READY'; }).length
    + reports.filter(function(item) { return item.status === 'REPORT_PDF_READY'; }).length;

  return {
    totalProjects: projects.length,
    totalBudget: totalBudget,
    usedBudget: usedBudget,
    remainingBudget: remainingBudget,
    pendingGroup: activities.concat(travels).filter(function(item) { return item.status === 'GROUP_REVIEW'; }).length,
    pendingPlan: activities.concat(travels).filter(function(item) { return item.status === 'PLAN_REVIEW'; }).length,
    pendingDeduct: activities.concat(travels).filter(function(item) { return item.status === 'GROUP_APPROVED'; }).length,
    pendingReports: reports.filter(function(item) { return ['OWNER_SUBMITTED', 'BUDGET_ACTUAL_RECORDED', 'GROUP_ACK'].indexOf(item.status) >= 0; }).length,
    pendingSignedScan: activities.concat(travels, reports).filter(function(item) {
      return ['PDF_READY', 'REPORT_PDF_READY', 'PAPER_PROCESSING', 'PAPER_COMPLETED'].indexOf(item.status) >= 0 && !item.signedScanUrl;
    }).length,
    pendingTasks: buildPendingTasks_(activities, travels, reports),
    paperTasks: buildPaperTasks_(activities, travels, reports),
    budgetOverview: getBudgetOverview(payload)
  };
}

function getBudgetOverview(payload) {
  const user = requireAuth(payload);
  const projects = getVisibleProjects_(user);
  const grouped = {};
  projects.forEach(function(project) {
    const key = project.departmentName || 'ไม่ระบุกลุ่มงาน';
    if (!grouped[key]) grouped[key] = { departmentName: key, totalBudget: 0, usedBudget: 0, remainingBudget: 0 };
    grouped[key].totalBudget += toNumber_(project.approvedBudget);
    grouped[key].usedBudget += toNumber_(project.usedBudget);
    grouped[key].remainingBudget += toNumber_(project.remainingBudget);
  });
  return Object.keys(grouped).map(function(key) { return grouped[key]; });
}

function getPendingTasks(payload) {
  const user = requireAuth(payload);
  const projects = getVisibleProjects_(user);
  const projectIds = projects.map(function(item) { return item.projectId; });
  const activities = enrichRequests_(getVisibleRecordsByProject_(user, 'ActivityRequests', projectIds), 'Activity');
  const travels = enrichRequests_(getVisibleRecordsByProject_(user, 'TravelRequests', projectIds), 'Travel');
  const reports = enrichReports_(getVisibleRecordsByProject_(user, 'ProjectReports', projectIds));
  return { success: true, tasks: buildPendingTasks_(activities, travels, reports) };
}

function buildPendingTasks_(activities, travels, reports) {
  const statusSet = ['GROUP_REVIEW', 'PLAN_REVIEW', 'GROUP_APPROVED', 'OWNER_SUBMITTED', 'BUDGET_ACTUAL_RECORDED', 'GROUP_ACK'];
  return activities.concat(travels, reports).filter(function(item) {
    return statusSet.indexOf(item.status) >= 0;
  }).map(function(item) {
    return {
      id: item.requestId || item.travelId || item.reportId,
      type: item.type || (item.travelId ? 'Travel' : item.reportId ? 'Report' : 'Activity'),
      title: item.activityName || item.subject || item.projectName || item.reportNo,
      departmentName: item.departmentName || '',
      amount: item.requestedAmount || item.actualPaid || '',
      status: item.status
    };
  });
}

function buildPaperTasks_(activities, travels, reports) {
  return activities.concat(travels, reports).filter(function(item) {
    return item.pdfUrl || item.status === 'PDF_READY' || item.status === 'REPORT_PDF_READY' || item.paperStatus;
  }).map(function(item) {
    return {
      type: item.type || (item.travelId ? 'Travel' : item.reportId ? 'Report' : 'Activity'),
      title: item.activityName || item.subject || item.projectName || item.reportNo,
      paperStatus: item.paperStatus || 'PRINTED'
    };
  });
}

function getVisibleRecordsByProject_(user, sheetName, projectIds) {
  const rows = readSheet(sheetName);
  if ([ROLES.ADMIN, ROLES.PLAN, ROLES.BUDGET, ROLES.EXECUTIVE_VIEWER].indexOf(user.role) >= 0) return rows;
  if (user.role === ROLES.GROUP_HEAD) return rows.filter(function(item) { return projectIds.indexOf(item.projectId) >= 0; });
  return rows.filter(function(item) {
    return item.requesterUserId === user.userId || item.reporterUserId === user.userId || projectIds.indexOf(item.projectId) >= 0;
  });
}


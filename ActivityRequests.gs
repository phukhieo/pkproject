function getActivityRequests(payload) {
  const user = requireAuth(payload);
  const projects = getVisibleProjects_(user);
  return { success: true, requests: enrichRequests_(getVisibleRecordsByProject_(user, 'ActivityRequests', projects.map(function(p) { return p.projectId; })), 'Activity') };
}

function createActivityRequest(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN, ROLES.PROJECT_OWNER]);
  const data = payload.data || payload;
  const project = findById('Projects', 'projectId', data.projectId);
  if (!project || !canAccessProject_(user, project)) throw new Error('กรุณาเลือกโครงการ');
  const items = data.items || [];
  if (!items.length) throw new Error('กรุณาเพิ่มรายการค่าใช้จ่ายอย่างน้อย 1 รายการ');
  const requestedAmount = items.reduce(function(sum, item) {
    const unitPrice = toNumber_(item.unitPrice);
    const quantity = toNumber_(item.quantity);
    if (quantity <= 0) throw new Error('จำนวนต้องมากกว่า 0');
    if (unitPrice < 0) throw new Error('ราคา/หน่วยต้องไม่ติดลบ');
    return sum + unitPrice * quantity;
  }, 0) || toNumber_(data.requestedAmount);
  if (requestedAmount > toNumber_(project.remainingBudget)) throw new Error('ยอดขออนุมัติเกินงบประมาณคงเหลือ');
  const id = generateId('ACT');
  const request = {
    requestId: id,
    requestNo: generateRunningNo('ActivityRequests', 'นผภข03', getSetting_('currentFiscalYear', '2569'), 'requestNo'),
    projectId: project.projectId,
    activityName: data.activityName,
    activityMonth: data.activityMonth || '',
    activityDate: data.activityDate || '',
    requesterUserId: user.userId,
    totalAmount: requestedAmount,
    budgetBefore: toNumber_(project.approvedBudget),
    usedBefore: toNumber_(project.usedBudget),
    remainingBefore: toNumber_(project.remainingBudget),
    requestedAmount: requestedAmount,
    remainingAfter: toNumber_(project.remainingBudget) - requestedAmount,
    isProjectEnded: data.isProjectEnded || 'FALSE',
    status: 'DRAFT',
    submittedAt: '',
    groupApprovedBy: '',
    groupApprovedAt: '',
    planCheckedBy: '',
    planCheckedAt: '',
    budgetDeductedBy: '',
    budgetDeductedAt: '',
    pdfUrl: '',
    lockedAt: '',
    paperStatus: '',
    signedScanUrl: '',
    signedScanUploadedAt: '',
    createdAt: now_(),
    updatedAt: now_()
  };
  appendRow('ActivityRequests', request);
  items.forEach(function(item) {
    appendRow('ActivityRequestItems', {
      itemId: generateId('ITEM'),
      requestId: id,
      itemType: item.itemType || '',
      itemName: item.itemName || '',
      description: item.description || '',
      unitPrice: toNumber_(item.unitPrice),
      quantity: toNumber_(item.quantity),
      unitName: item.unitName || '',
      totalPrice: toNumber_(item.totalPrice) || toNumber_(item.unitPrice) * toNumber_(item.quantity),
      remark: item.remark || ''
    });
  });
  writeAuditLog(user.userId, 'CREATE_ACTIVITY_REQUEST', 'ActivityRequests', id, null, request);
  return { success: true, request: request };
}

function updateActivityRequest(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const existing = findById('ActivityRequests', 'requestId', data.requestId);
  if (!existing) throw new Error('ไม่พบคำขอ');
  assertUnlocked_(existing);
  const project = findById('Projects', 'projectId', existing.projectId);
  if (!canAccessProject_(user, project)) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById('ActivityRequests', 'requestId', data.requestId, Object.assign({}, data, { updatedAt: now_() }));
  writeAuditLog(user.userId, 'UPDATE_ACTIVITY_REQUEST', 'ActivityRequests', data.requestId, existing, data);
  return { success: true };
}

function submitActivityRequest(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const request = findById('ActivityRequests', 'requestId', data.requestId);
  const project = findById('Projects', 'projectId', request.projectId);
  if (!canAccessProject_(user, project)) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById('ActivityRequests', 'requestId', request.requestId, { status: 'GROUP_REVIEW', submittedAt: now_(), updatedAt: now_() });
  writeAuditLog(user.userId, 'SUBMIT_ACTIVITY_REQUEST', 'ActivityRequests', request.requestId, request, { status: 'GROUP_REVIEW' });
  return { success: true };
}

function approveActivityByGroupHead(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.GROUP_HEAD]);
  const data = payload.data || payload;
  const request = findById('ActivityRequests', 'requestId', data.requestId || data.id);
  const project = findById('Projects', 'projectId', request.projectId);
  if (user.role === ROLES.GROUP_HEAD && project.departmentId !== user.departmentId) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById('ActivityRequests', 'requestId', request.requestId, { status: 'GROUP_APPROVED', groupApprovedBy: user.userId, groupApprovedAt: now_(), updatedAt: now_() });
  writeAuditLog(user.userId, 'APPROVE_ACTIVITY_GROUP', 'ActivityRequests', request.requestId, request, { status: 'GROUP_APPROVED' });
  return { success: true };
}

function returnActivityRequest(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN, ROLES.GROUP_HEAD]);
  const data = payload.data || payload;
  const request = findById('ActivityRequests', 'requestId', data.requestId || data.id);
  const status = user.role === ROLES.PLAN ? 'PLAN_RETURNED' : 'DRAFT';
  updateRowById('ActivityRequests', 'requestId', request.requestId, { status: status, updatedAt: now_() });
  writeAuditLog(user.userId, 'RETURN_ACTIVITY_REQUEST', 'ActivityRequests', request.requestId, request, { status: status, reason: data.reason || '' });
  return { success: true };
}

function reviewActivityByPlan(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const request = findById('ActivityRequests', 'requestId', data.requestId || data.id);
  updateRowById('ActivityRequests', 'requestId', request.requestId, { status: 'PLAN_REVIEW', planCheckedBy: user.userId, planCheckedAt: now_(), updatedAt: now_() });
  writeAuditLog(user.userId, 'REVIEW_ACTIVITY_PLAN', 'ActivityRequests', request.requestId, request, { status: 'PLAN_REVIEW' });
  return { success: true };
}

function deductBudgetForActivity(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const request = findById('ActivityRequests', 'requestId', data.requestId || data.id);
    if (!request) throw new Error('ไม่พบคำขอ');
    if (request.lockedAt) throw new Error('ข้อมูลถูกล็อกแล้ว ไม่สามารถแก้ไขได้');
    const project = findById('Projects', 'projectId', request.projectId);
    const amount = toNumber_(request.requestedAmount);
    const before = toNumber_(project.remainingBudget);
    if (amount > before) throw new Error('ยอดขออนุมัติเกินงบประมาณคงเหลือ');
    updateRowById('Projects', 'projectId', project.projectId, {
      usedBudget: toNumber_(project.usedBudget) + amount,
      remainingBudget: before - amount,
      updatedAt: now_()
    });
    appendRow('BudgetTransactions', {
      transactionId: generateId('BTX'),
      refType: 'ActivityRequests',
      refId: request.requestId,
      projectId: project.projectId,
      transactionType: 'DEDUCT_ACTIVITY',
      amount: amount,
      beforeBudget: before,
      afterBudget: before - amount,
      createdBy: user.userId,
      createdAt: now_(),
      note: data.note || ''
    });
    updateRowById('ActivityRequests', 'requestId', request.requestId, {
      status: 'BUDGET_DEDUCTED',
      budgetDeductedBy: user.userId,
      budgetDeductedAt: now_(),
      updatedAt: now_()
    });
    const pdfResult = generateActivityPdf({ auth: payload.auth, requestId: request.requestId });
    writeAuditLog(user.userId, 'DEDUCT_ACTIVITY_BUDGET', 'ActivityRequests', request.requestId, request, { amount: amount, pdfUrl: pdfResult.pdfUrl });
    return { success: true, message: 'ตัดงบประมาณสำเร็จ', pdfUrl: pdfResult.pdfUrl };
  } finally {
    lock.releaseLock();
  }
}

function generateActivityPdf(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const request = findById('ActivityRequests', 'requestId', data.requestId);
  if (!request || request.status !== 'BUDGET_DEDUCTED') throw new Error('ห้ามสร้าง PDF จากข้อมูลที่ยังไม่ผ่านงานนโยบายและแผน');
  const project = findById('Projects', 'projectId', request.projectId);
  const items = queryRows('ActivityRequestItems', { requestId: request.requestId });
  const blob = createActivityPdf(request, project, items);
  const file = savePdfToDrive(blob, request.requestNo + '_' + request.activityName + '.pdf', 'PDF_ACTIVITY', getSetting_('currentFiscalYear', '2569'), project.departmentCode, 'ActivityRequests', request.requestId, user.userId);
  updateRowById('ActivityRequests', 'requestId', request.requestId, { status: 'PDF_READY', pdfUrl: file.fileUrl, lockedAt: now_(), paperStatus: 'PRINTED', updatedAt: now_() });
  writeAuditLog(user.userId, 'GENERATE_ACTIVITY_PDF', 'ActivityRequests', request.requestId, null, file);
  return { success: true, message: 'สร้าง PDF สำเร็จ', pdfUrl: file.fileUrl };
}

function uploadSignedActivityScan(payload) {
  return uploadSignedScan(Object.assign({}, payload, { refType: 'ActivityRequests' }));
}

function enrichRequests_(requests, type) {
  const projects = readSheet('Projects');
  const users = readSheet('Users');
  return requests.map(function(req) {
    const project = projects.find(function(p) { return p.projectId === req.projectId; }) || {};
    const requester = users.find(function(u) { return u.userId === req.requesterUserId; }) || {};
    return Object.assign({}, req, {
      type: type,
      id: req.requestId || req.travelId,
      projectName: project.projectName || '',
      projectCode: project.projectCode || '',
      departmentName: project.departmentName || '',
      departmentCode: project.departmentCode || '',
      requesterName: requester.fullName || ''
    });
  });
}


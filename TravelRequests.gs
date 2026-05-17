function getTravelRequests(payload) {
  const user = requireAuth(payload);
  const projects = getVisibleProjects_(user);
  return { success: true, requests: enrichRequests_(getVisibleRecordsByProject_(user, 'TravelRequests', projects.map(function(p) { return p.projectId; })), 'Travel') };
}

function createTravelRequest(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN, ROLES.PROJECT_OWNER]);
  const data = payload.data || payload;
  const project = findById('Projects', 'projectId', data.projectId);
  if (!project || !canAccessProject_(user, project)) throw new Error('กรุณาเลือกโครงการ');
  const amount = toNumber_(data.requestedAmount || data.totalAmount);
  if (amount > toNumber_(project.remainingBudget)) throw new Error('ยอดขออนุมัติเกินงบประมาณคงเหลือ');
  const travel = {
    travelId: generateId('TRV'),
    travelNo: generateRunningNo('TravelRequests', 'นผภข06', getSetting_('currentFiscalYear', '2569'), 'travelNo'),
    projectId: project.projectId,
    requesterUserId: user.userId,
    subject: data.subject || '',
    referenceDocumentType: data.referenceDocumentType || '',
    referenceDocumentNo: data.referenceDocumentNo || '',
    referenceDocumentDate: data.referenceDocumentDate || '',
    agency: data.agency || '',
    purpose: data.purpose || '',
    destination: data.destination || '',
    district: data.district || '',
    province: data.province || '',
    dateStart: data.dateStart || '',
    dateEnd: data.dateEnd || '',
    totalPeople: toNumber_(data.totalPeople) || 1,
    totalAmount: amount,
    budgetBefore: toNumber_(project.approvedBudget),
    usedBefore: toNumber_(project.usedBudget),
    remainingBefore: toNumber_(project.remainingBudget),
    requestedAmount: amount,
    remainingAfter: toNumber_(project.remainingBudget) - amount,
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
  appendRow('TravelRequests', travel);
  (data.participants || []).forEach(function(item) {
    appendRow('TravelParticipants', Object.assign({
      participantId: generateId('PAR'),
      travelId: travel.travelId
    }, item));
  });
  (data.transportItems || []).forEach(function(item) {
    appendRow('TravelTransportItems', Object.assign({
      transportId: generateId('CAR'),
      travelId: travel.travelId
    }, item));
  });
  writeAuditLog(user.userId, 'CREATE_TRAVEL_REQUEST', 'TravelRequests', travel.travelId, null, travel);
  return { success: true, request: travel };
}

function updateTravelRequest(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const existing = findById('TravelRequests', 'travelId', data.travelId);
  if (!existing) throw new Error('ไม่พบคำขอไปราชการ');
  assertUnlocked_(existing);
  const project = findById('Projects', 'projectId', existing.projectId);
  if (!canAccessProject_(user, project)) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById('TravelRequests', 'travelId', data.travelId, Object.assign({}, data, { updatedAt: now_() }));
  writeAuditLog(user.userId, 'UPDATE_TRAVEL_REQUEST', 'TravelRequests', data.travelId, existing, data);
  return { success: true };
}

function submitTravelRequest(payload) {
  const user = requireAuth(payload);
  const data = payload.data || payload;
  const travel = findById('TravelRequests', 'travelId', data.travelId);
  const project = findById('Projects', 'projectId', travel.projectId);
  if (!canAccessProject_(user, project)) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById('TravelRequests', 'travelId', travel.travelId, { status: 'GROUP_REVIEW', submittedAt: now_(), updatedAt: now_() });
  writeAuditLog(user.userId, 'SUBMIT_TRAVEL_REQUEST', 'TravelRequests', travel.travelId, travel, { status: 'GROUP_REVIEW' });
  return { success: true };
}

function approveTravelByGroupHead(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.GROUP_HEAD]);
  const data = payload.data || payload;
  const travel = findById('TravelRequests', 'travelId', data.travelId || data.id);
  const project = findById('Projects', 'projectId', travel.projectId);
  if (user.role === ROLES.GROUP_HEAD && project.departmentId !== user.departmentId) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  updateRowById('TravelRequests', 'travelId', travel.travelId, { status: 'GROUP_APPROVED', groupApprovedBy: user.userId, groupApprovedAt: now_(), updatedAt: now_() });
  writeAuditLog(user.userId, 'APPROVE_TRAVEL_GROUP', 'TravelRequests', travel.travelId, travel, { status: 'GROUP_APPROVED' });
  return { success: true };
}

function reviewTravelByPlan(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const travel = findById('TravelRequests', 'travelId', data.travelId || data.id);
  updateRowById('TravelRequests', 'travelId', travel.travelId, { status: 'PLAN_REVIEW', planCheckedBy: user.userId, planCheckedAt: now_(), updatedAt: now_() });
  writeAuditLog(user.userId, 'REVIEW_TRAVEL_PLAN', 'TravelRequests', travel.travelId, travel, { status: 'PLAN_REVIEW' });
  return { success: true };
}

function returnTravelRequest(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN, ROLES.GROUP_HEAD]);
  const data = payload.data || payload;
  const travel = findById('TravelRequests', 'travelId', data.travelId || data.id);
  updateRowById('TravelRequests', 'travelId', travel.travelId, { status: user.role === ROLES.PLAN ? 'PLAN_RETURNED' : 'DRAFT', updatedAt: now_() });
  writeAuditLog(user.userId, 'RETURN_TRAVEL_REQUEST', 'TravelRequests', travel.travelId, travel, { reason: data.reason || '' });
  return { success: true };
}

function deductBudgetForTravel(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const travel = findById('TravelRequests', 'travelId', data.travelId || data.id);
    if (!travel) throw new Error('ไม่พบคำขอไปราชการ');
    if (travel.lockedAt) throw new Error('ข้อมูลถูกล็อกแล้ว ไม่สามารถแก้ไขได้');
    const project = findById('Projects', 'projectId', travel.projectId);
    const amount = toNumber_(travel.requestedAmount);
    const before = toNumber_(project.remainingBudget);
    if (amount > before) throw new Error('ยอดขออนุมัติเกินงบประมาณคงเหลือ');
    updateRowById('Projects', 'projectId', project.projectId, {
      usedBudget: toNumber_(project.usedBudget) + amount,
      remainingBudget: before - amount,
      updatedAt: now_()
    });
    appendRow('BudgetTransactions', {
      transactionId: generateId('BTX'),
      refType: 'TravelRequests',
      refId: travel.travelId,
      projectId: project.projectId,
      transactionType: 'DEDUCT_TRAVEL',
      amount: amount,
      beforeBudget: before,
      afterBudget: before - amount,
      createdBy: user.userId,
      createdAt: now_(),
      note: data.note || ''
    });
    updateRowById('TravelRequests', 'travelId', travel.travelId, {
      status: 'BUDGET_DEDUCTED',
      budgetDeductedBy: user.userId,
      budgetDeductedAt: now_(),
      updatedAt: now_()
    });
    const pdfResult = generateTravelPdf({ auth: payload.auth, travelId: travel.travelId });
    writeAuditLog(user.userId, 'DEDUCT_TRAVEL_BUDGET', 'TravelRequests', travel.travelId, travel, { amount: amount, pdfUrl: pdfResult.pdfUrl });
    return { success: true, message: 'ตัดงบประมาณสำเร็จ', pdfUrl: pdfResult.pdfUrl };
  } finally {
    lock.releaseLock();
  }
}

function generateTravelPdf(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const travel = findById('TravelRequests', 'travelId', data.travelId);
  if (!travel || travel.status !== 'BUDGET_DEDUCTED') throw new Error('ห้ามสร้าง PDF จากข้อมูลที่ยังไม่ผ่านงานนโยบายและแผน');
  const project = findById('Projects', 'projectId', travel.projectId);
  const participants = queryRows('TravelParticipants', { travelId: travel.travelId });
  const transports = queryRows('TravelTransportItems', { travelId: travel.travelId });
  const blob = createTravelPdf(travel, project, participants, transports);
  const file = savePdfToDrive(blob, travel.travelNo + '_' + travel.subject + '.pdf', 'PDF_TRAVEL', getSetting_('currentFiscalYear', '2569'), project.departmentCode, 'TravelRequests', travel.travelId, user.userId);
  updateRowById('TravelRequests', 'travelId', travel.travelId, { status: 'PDF_READY', pdfUrl: file.fileUrl, lockedAt: now_(), paperStatus: 'PRINTED', updatedAt: now_() });
  writeAuditLog(user.userId, 'GENERATE_TRAVEL_PDF', 'TravelRequests', travel.travelId, null, file);
  return { success: true, message: 'สร้าง PDF สำเร็จ', pdfUrl: file.fileUrl };
}

function uploadSignedTravelScan(payload) {
  return uploadSignedScan(Object.assign({}, payload, { refType: 'TravelRequests' }));
}


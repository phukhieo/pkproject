function getUsers(payload) {
  requireRole(payload, [ROLES.ADMIN]);
  return { success: true, users: readSheet('Users').map(sanitizeUser_) };
}

function createUser(payload) {
  const actor = requireRole(payload, [ROLES.ADMIN]);
  const data = payload.data || payload;
  if (!/^\d{8}$/.test(String(data.password || ''))) throw new Error('Password เป็นรหัสผ่าน 8 หลัก');
  const exists = readSheet('Users').some(function(user) {
    return String(user.UserName).toLowerCase() === String(data.UserName).toLowerCase();
  });
  if (exists) throw new Error('UserName นี้มีอยู่แล้ว');
  const department = findById('Departments', 'departmentId', data.departmentId) || {};
  const user = {
    userId: generateId('USR'),
    fullName: data.fullName || '',
    UserName: data.UserName || '',
    password: data.password || '',
    email: data.email || data.UserName || '',
    position: data.position || '',
    departmentId: data.departmentId || '',
    departmentName: department.departmentName || data.departmentName || '',
    role: data.role || ROLES.PROJECT_OWNER,
    isActive: 'TRUE',
    createdAt: now_(),
    updatedAt: now_()
  };
  appendRow('Users', user);
  writeAuditLog(actor.userId, 'CREATE_USER', 'Users', user.userId, null, sanitizeUser_(user));
  return { success: true, user: sanitizeUser_(user) };
}

function updateUser(payload) {
  const actor = requireRole(payload, [ROLES.ADMIN]);
  const data = payload.data || payload;
  const existing = findById('Users', 'userId', data.userId);
  if (!existing) throw new Error('ไม่พบผู้ใช้');
  const updated = Object.assign({}, data, { updatedAt: now_() });
  if (data.departmentId) {
    const department = findById('Departments', 'departmentId', data.departmentId) || {};
    updated.departmentName = department.departmentName || updated.departmentName || '';
  }
  updateRowById('Users', 'userId', data.userId, updated);
  writeAuditLog(actor.userId, 'UPDATE_USER', 'Users', data.userId, sanitizeUser_(existing), sanitizeUser_(Object.assign({}, existing, updated)));
  return { success: true };
}

function disableUser(payload) {
  const actor = requireRole(payload, [ROLES.ADMIN]);
  const data = payload.data || payload;
  updateRowById('Users', 'userId', data.userId, { isActive: 'FALSE', updatedAt: now_() });
  writeAuditLog(actor.userId, 'DISABLE_USER', 'Users', data.userId, null, { isActive: 'FALSE' });
  return { success: true };
}

function resetPassword(payload) {
  const actor = requireRole(payload, [ROLES.ADMIN]);
  const data = payload.data || payload;
  if (!/^\d{8}$/.test(String(data.password || ''))) throw new Error('Password เป็นรหัสผ่าน 8 หลัก');
  updateRowById('Users', 'userId', data.userId, { password: data.password, updatedAt: now_() });
  writeAuditLog(actor.userId, 'RESET_PASSWORD', 'Users', data.userId, null, { reset: true });
  return { success: true };
}

function createInitialAdmin(fullName, userNameOrEmail, password) {
  initializeDatabase();
  seedDepartments_();
  if (!/^\d{8}$/.test(String(password || ''))) throw new Error('Password เป็นรหัสผ่าน 8 หลัก');
  const existingAdmin = readSheet('Users').some(function(user) { return user.role === ROLES.ADMIN && normalizeBoolean_(user.isActive); });
  if (existingAdmin) throw new Error('มีผู้ใช้ ADMIN แล้ว');
  const admin = {
    userId: generateId('USR'),
    fullName: fullName || 'ผู้ดูแลระบบ',
    UserName: userNameOrEmail,
    password: password,
    email: userNameOrEmail,
    position: 'ผู้ดูแลระบบ',
    departmentId: 'DEPT-01',
    departmentName: 'งานนโยบายและแผน',
    role: ROLES.ADMIN,
    isActive: 'TRUE',
    createdAt: now_(),
    updatedAt: now_()
  };
  appendRow('Users', admin);
  writeAuditLog(admin.userId, 'CREATE_INITIAL_ADMIN', 'Users', admin.userId, null, sanitizeUser_(admin));
  return sanitizeUser_(admin);
}

function seedDepartmentsAndMockData() {
  initializeDatabase();
  seedDepartments_();
  if (readSheet('Projects').length >= 3) return { success: true, message: 'mock data already exists' };
  const dept = readSheet('Departments')[0];
  const admin = readSheet('Users').find(function(user) { return user.role === ROLES.ADMIN; }) || { userId: 'ADMIN' };
  const rows = [
    ['ภข.นผ.01-001', 'พัฒนาระบบบริหารแผนปฏิบัติการประจำปี', 120000],
    ['ภข.นผ.02-001', 'ยกระดับผลสัมฤทธิ์ทางการเรียน', 85000],
    ['ภข.นผ.03-001', 'ส่งเสริมคุณธรรม จริยธรรม และวินัยนักเรียน', 64000]
  ];
  rows.forEach(function(row) {
    appendRow('Projects', {
      projectId: generateId('PROJ'),
      planId: '',
      projectCode: row[0],
      projectName: row[1],
      departmentId: dept.departmentId,
      departmentCode: dept.departmentCode,
      departmentName: dept.departmentName,
      strategyNo: 'ยุทธศาสตร์ที่ 1',
      obecPolicyNo: 'นโยบาย สพฐ. ที่ 1',
      educationStandardNo: 'มาตรฐานที่ 1',
      projectType: 'โครงการต่อเนื่อง',
      ownerUserId: admin.userId,
      coOwnerUserIds: '',
      approvedBudget: row[2],
      usedBudget: 0,
      reservedBudget: 0,
      remainingBudget: row[2],
      fundingSourceId: '',
      wordFileUrl: '',
      pdfFileUrl: '',
      status: 'ACTIVE',
      createdAt: now_(),
      updatedAt: now_()
    });
  });
  return { success: true, message: 'seeded' };
}

function seedDepartments_() {
  if (readSheet('Departments').length) return;
  DEPARTMENT_CODES.forEach(function(code, index) {
    appendRow('Departments', {
      departmentId: 'DEPT-' + String(index + 1).padStart(2, '0'),
      departmentCode: code,
      departmentName: index === 0 ? 'งานนโยบายและแผน' : 'กลุ่มงาน ' + code,
      departmentType: index === 0 ? 'PLAN' : 'DEPARTMENT',
      headUserId: '',
      deputyDirectorName: '',
      isActive: 'TRUE'
    });
  });
}

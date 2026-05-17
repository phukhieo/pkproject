function loginByEmail(email) {
  initializeDatabase();
  if (!email) return { success: false, message: 'ไม่พบผู้ใช้ในระบบ กรุณาเข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่าน' };
  const user = getUsers_().find(function(item) {
    return String(item.UserName).toLowerCase() === String(email).toLowerCase() && normalizeBoolean_(item.isActive);
  });
  if (!user) return { success: false, message: 'ไม่พบผู้ใช้ในระบบ กรุณาเข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่าน' };
  const sessionUser = createServerSession_(user);
  writeAuditLog(user.userId, 'LOGIN_BY_EMAIL', 'Users', user.userId, null, { email: email });
  return { success: true, message: 'เข้าสู่ระบบอัตโนมัติสำเร็จ', user: sessionUser };
}

function loginByUserNamePassword(username, password) {
  initializeDatabase();
  const cleanUsername = String(username || '').trim();
  const cleanPassword = String(password || '').trim();
  if (!/^\d{8}$/.test(cleanPassword)) {
    return { success: false, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
  }
  const user = getUsers_().find(function(item) {
    return String(item.UserName).toLowerCase() === cleanUsername.toLowerCase()
      && String(item.password) === cleanPassword
      && normalizeBoolean_(item.isActive);
  });
  if (!user) return { success: false, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
  const sessionUser = createServerSession_(user);
  writeAuditLog(user.userId, 'LOGIN_MANUAL', 'Users', user.userId, null, { UserName: cleanUsername });
  return { success: true, message: 'เข้าสู่ระบบสำเร็จ', user: sessionUser };
}

function sanitizeUser_(user) {
  if (!user) return null;
  return {
    userId: user.userId,
    fullName: user.fullName,
    UserName: user.UserName,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId,
    departmentName: user.departmentName,
    position: user.position
  };
}

function getUsers_() {
  return readSheet(CONFIG.USER_SHEET_NAME);
}

function createServerSession_(user) {
  const sanitized = sanitizeUser_(user);
  const expiresAt = Date.now() + CONFIG.SESSION_HOURS * 60 * 60 * 1000;
  const sessionToken = Utilities.getUuid();
  const payload = {
    userId: sanitized.userId,
    sessionToken: sessionToken,
    expiresAt: expiresAt
  };
  CacheService.getScriptCache().put('SESSION_' + sessionToken, JSON.stringify(payload), CONFIG.SESSION_HOURS * 60 * 60);
  return Object.assign({}, sanitized, { expiresAt: expiresAt, sessionToken: sessionToken });
}

function requireAuth(payload) {
  payload = payload || {};
  const auth = payload.auth || payload;
  const token = auth.sessionToken || '';
  const cached = token ? CacheService.getScriptCache().get('SESSION_' + token) : '';
  if (!cached) throw new Error('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');
  const session = JSON.parse(cached);
  if (Number(session.expiresAt) < Date.now()) throw new Error('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');
  const user = findById(CONFIG.USER_SHEET_NAME, 'userId', session.userId);
  if (!user || !normalizeBoolean_(user.isActive)) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  return user;
}

function requireRole(payload, allowedRoles) {
  const user = requireAuth(payload);
  allowedRoles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  if (allowedRoles.indexOf(user.role) < 0) throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนี้');
  return user;
}

function checkPermission(user, action, resource) {
  if (!user) return false;
  if (user.role === ROLES.ADMIN) return true;
  if (user.role === ROLES.PLAN) return ['readAll', 'review', 'deduct', 'pdf', 'upload', 'regulation'].indexOf(action) >= 0;
  if (user.role === ROLES.BUDGET) return ['readBudget', 'recordActual', 'readProject'].indexOf(action) >= 0;
  if (user.role === ROLES.EXECUTIVE_VIEWER) return ['readAll', 'download'].indexOf(action) >= 0;
  if (user.role === ROLES.GROUP_HEAD) return resource && resource.departmentId === user.departmentId;
  if (user.role === ROLES.PROJECT_OWNER) return resource && (resource.ownerUserId === user.userId || resource.requesterUserId === user.userId || resource.reporterUserId === user.userId);
  return false;
}

function getSessionBootstrap(payload) {
  const user = requireAuth(payload);
  return { success: true, user: sanitizeUser_(user), settings: getPublicSettings_() };
}

function getPublicSettings_() {
  return {
    schoolName: getSetting_('schoolName', CONFIG.SCHOOL_NAME),
    systemName: getSetting_('systemName', CONFIG.SYSTEM_NAME),
    currentFiscalYear: getSetting_('currentFiscalYear', '2569'),
    currentAcademicYear: getSetting_('currentAcademicYear', '2569')
  };
}


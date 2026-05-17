function doGet() {
  const template = HtmlService.createTemplateFromFile('Index');
  template.userEmail = Session.getActiveUser().getEmail() || '';
  return template.evaluate()
    .setTitle('ระบบบริหารโครงการตามแผนปฏิบัติการประจำปี โรงเรียนภูเขียว')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getInitialData(payload) {
  const user = requireAuth(payload);
  ensureRootFolders();
  return {
    success: true,
    user: sanitizeUser_(user),
    settings: getPublicSettings_(),
    dashboard: getDashboardByRole({ auth: payload.auth || payload }),
    menus: getMenusForRole_(user.role),
    departments: getDepartmentsForUser_(user)
  };
}

function getMenusForRole_(role) {
  const menus = [
    { key: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', roles: ['ADMIN', 'PLAN', 'BUDGET', 'GROUP_HEAD', 'PROJECT_OWNER', 'EXECUTIVE_VIEWER'] },
    { key: 'plans', label: 'แผนปฏิบัติการประจำปี', icon: 'book-open', roles: ['ADMIN', 'PLAN'] },
    { key: 'projects', label: 'โครงการ', icon: 'folder-kanban', roles: ['ADMIN', 'PLAN', 'BUDGET', 'GROUP_HEAD', 'PROJECT_OWNER'] },
    { key: 'activityRequests', label: 'ขออนุมัติดำเนินโครงการ นผ.ภข.03', icon: 'file-pen-line', roles: ['ADMIN', 'PLAN', 'GROUP_HEAD', 'PROJECT_OWNER'] },
    { key: 'travelRequests', label: 'ขออนุญาตไปราชการ นผ.ภข.06', icon: 'map', roles: ['ADMIN', 'PLAN', 'GROUP_HEAD', 'PROJECT_OWNER'] },
    { key: 'reports', label: 'รายงานผลการดำเนินโครงการ นผ.ภข.04', icon: 'clipboard-check', roles: ['ADMIN', 'PLAN', 'BUDGET', 'GROUP_HEAD', 'PROJECT_OWNER'] },
    { key: 'approvals', label: 'ส่วนอนุมัติในระบบ', icon: 'badge-check', roles: ['ADMIN', 'PLAN', 'GROUP_HEAD'] },
    { key: 'paperTracking', label: 'ติดตามเอกสารกระดาษ', icon: 'files', roles: ['ADMIN', 'PLAN', 'PROJECT_OWNER'] },
    { key: 'information', label: 'ข้อมูลสารสนเทศ', icon: 'bar-chart-3', roles: ['ADMIN', 'PLAN', 'BUDGET', 'EXECUTIVE_VIEWER'] },
    { key: 'regulations', label: 'ระเบียบ / คู่มือ / แบบฟอร์ม', icon: 'library', roles: ['ADMIN', 'PLAN'] },
    { key: 'users', label: 'จัดการผู้ใช้', icon: 'users', roles: ['ADMIN'] },
    { key: 'settings', label: 'ตั้งค่าระบบ', icon: 'settings', roles: ['ADMIN'] }
  ];
  return menus.filter(function(menu) {
    return menu.roles.indexOf(role) >= 0;
  });
}

function getDepartmentsForUser_(user) {
  const departments = readSheet('Departments').filter(function(item) {
    return normalizeBoolean_(item.isActive);
  });
  if ([ROLES.ADMIN, ROLES.PLAN, ROLES.BUDGET, ROLES.EXECUTIVE_VIEWER].indexOf(user.role) >= 0) return departments;
  return departments.filter(function(item) {
    return item.departmentId === user.departmentId;
  });
}


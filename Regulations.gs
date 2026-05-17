function getRegulationFiles(payload) {
  requireAuth(payload);
  return { success: true, files: readSheet('RegulationFiles').filter(function(item) { return normalizeBoolean_(item.isActive); }) };
}

function addRegulationFile(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  let fileUrl = data.fileUrl || '';
  let downloadUrl = data.downloadUrl || '';
  if (data.base64) {
    const file = uploadBase64FileToDrive(Object.assign({}, payload, {
      data: Object.assign({}, data, {
        folderKey: 'REGULATIONS',
        refType: 'RegulationFiles',
        refId: '',
        fileCategory: 'REGULATIONS'
      })
    }));
    fileUrl = file.fileUrl;
    downloadUrl = file.downloadUrl;
  }
  const record = {
    fileId: generateId('REG'),
    title: data.title || '',
    category: data.category || '',
    fileUrl: fileUrl,
    downloadUrl: downloadUrl,
    description: data.description || '',
    uploadedBy: user.userId,
    uploadedAt: now_(),
    isActive: 'TRUE'
  };
  appendRow('RegulationFiles', record);
  writeAuditLog(user.userId, 'ADD_REGULATION_FILE', 'RegulationFiles', record.fileId, null, record);
  return { success: true, file: record };
}

function updateRegulationFile(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  const existing = findById('RegulationFiles', 'fileId', data.fileId);
  if (!existing) throw new Error('ไม่พบไฟล์');
  updateRowById('RegulationFiles', 'fileId', data.fileId, Object.assign({}, data, { uploadedAt: existing.uploadedAt }));
  writeAuditLog(user.userId, 'UPDATE_REGULATION_FILE', 'RegulationFiles', data.fileId, existing, data);
  return { success: true };
}

function deleteRegulationFile(payload) {
  const user = requireRole(payload, [ROLES.ADMIN, ROLES.PLAN]);
  const data = payload.data || payload;
  updateRowById('RegulationFiles', 'fileId', data.fileId, { isActive: 'FALSE' });
  writeAuditLog(user.userId, 'DISABLE_REGULATION_FILE', 'RegulationFiles', data.fileId, null, { isActive: 'FALSE' });
  return { success: true };
}


function createPdfFromHtml(html, fileName) {
  const htmlName = String(fileName || 'document.pdf').replace(/\.pdf$/i, '.html');
  return Utilities.newBlob(html, 'text/html', htmlName).getAs(MimeType.PDF);
}

function createActivityPdf(request, project, items) {
  const rows = items.map(function(item, index) {
    return '<tr><td>' + (index + 1) + '</td><td>' + htmlEscape_(item.itemName) + '</td><td>' + htmlEscape_(item.description) + '</td><td class="num">' + money_(item.unitPrice) + '</td><td class="num">' + item.quantity + '</td><td>' + htmlEscape_(item.unitName) + '</td><td class="num">' + money_(item.totalPrice) + '</td></tr>';
  }).join('');
  const html = pdfLayout_('แบบ นผ.ภข.03 ขออนุมัติดำเนินโครงการ', `
    <h2>บันทึกข้อความ</h2>
    <p><b>ส่วนราชการ</b> ${CONFIG.SCHOOL_NAME}</p>
    <p><b>เรื่อง</b> ขออนุมัติดำเนินกิจกรรม ${htmlEscape_(request.activityName)}</p>
    <table>
      <tr><th>เลขที่คำขอ</th><td>${htmlEscape_(request.requestNo)}</td><th>โครงการ</th><td>${htmlEscape_(project.projectName)}</td></tr>
      <tr><th>รหัสโครงการ</th><td>${htmlEscape_(project.projectCode)}</td><th>กลุ่มงาน</th><td>${htmlEscape_(project.departmentName)}</td></tr>
      <tr><th>ช่วงเดือน</th><td>${htmlEscape_(request.activityMonth)}</td><th>วันที่ดำเนินการ</th><td>${htmlEscape_(request.activityDate)}</td></tr>
    </table>
    <h3>รายการค่าใช้จ่าย</h3>
    <table><thead><tr><th>#</th><th>รายการ</th><th>รายละเอียด</th><th>ราคา/หน่วย</th><th>จำนวน</th><th>หน่วย</th><th>รวม</th></tr></thead><tbody>${rows}</tbody></table>
    <h3>ส่วนงานนโยบายและแผน</h3>
    <table>
      <tr><th>เงินตามโครงการ</th><td class="num">${money_(request.budgetBefore)}</td><th>ใช้ไปแล้ว</th><td class="num">${money_(request.usedBefore)}</td></tr>
      <tr><th>คงเหลือก่อนขอ</th><td class="num">${money_(request.remainingBefore)}</td><th>ขออนุมัติครั้งนี้</th><td class="num">${money_(request.requestedAmount)}</td></tr>
      <tr><th>คงเหลือครั้งต่อไป</th><td class="num">${money_(request.remainingAfter)}</td><th>ตัดงบเมื่อ</th><td>${htmlEscape_(request.budgetDeductedAt)}</td></tr>
    </table>
    ${signatureBlock_()}
  `);
  return createPdfFromHtml(html, request.requestNo + '.pdf');
}

function createTravelPdf(travel, project, participants, transports) {
  const participantRows = (participants || []).map(function(item, index) {
    return '<tr><td>' + (index + 1) + '</td><td>' + htmlEscape_(item.travelDate) + '</td><td>' + htmlEscape_(item.fullName) + '</td><td>' + htmlEscape_(item.position) + '</td><td class="num">' + item.travelDays + '</td><td class="num">' + money_(item.totalAmount) + '</td><td>' + htmlEscape_(item.remark) + '</td></tr>';
  }).join('');
  const transportRows = (transports || []).map(function(item, index) {
    return '<tr><td>' + (index + 1) + '</td><td>' + htmlEscape_(item.vehicleType) + '</td><td>' + htmlEscape_(item.vehiclePlate) + '</td><td class="num">' + item.distanceKm + '</td><td class="num">' + money_(item.amount) + '</td><td>' + htmlEscape_(item.mapUrl) + '</td></tr>';
  }).join('');
  const html = pdfLayout_('แบบ นผ.ภข.06 ขออนุญาตไปราชการ', `
    <h2>บันทึกข้อความ</h2>
    <p><b>เรื่อง</b> ${htmlEscape_(travel.subject)}</p>
    <table>
      <tr><th>เลขที่คำขอ</th><td>${htmlEscape_(travel.travelNo)}</td><th>โครงการ</th><td>${htmlEscape_(project.projectName)}</td></tr>
      <tr><th>หน่วยงาน</th><td>${htmlEscape_(travel.agency)}</td><th>รวมผู้เดินทาง</th><td>${travel.totalPeople} คน</td></tr>
      <tr><th>สถานที่</th><td>${htmlEscape_(travel.destination)}</td><th>จังหวัด</th><td>${htmlEscape_(travel.province)}</td></tr>
      <tr><th>วันที่เริ่ม</th><td>${htmlEscape_(travel.dateStart)}</td><th>วันที่สิ้นสุด</th><td>${htmlEscape_(travel.dateEnd)}</td></tr>
      <tr><th>ยอดขอเบิก</th><td class="num">${money_(travel.requestedAmount)}</td><th>คงเหลือหลังขอ</th><td class="num">${money_(travel.remainingAfter)}</td></tr>
    </table>
    <h3>วัตถุประสงค์</h3><p>${htmlEscape_(travel.purpose)}</p>
    <h3>รายชื่อแนบท้าย</h3>
    <table><thead><tr><th>#</th><th>วันเดินทาง</th><th>ชื่อ-สกุล</th><th>ตำแหน่ง</th><th>วัน</th><th>รวม</th><th>หมายเหตุ</th></tr></thead><tbody>${participantRows || '<tr><td colspan="7">-</td></tr>'}</tbody></table>
    <h3>รายการพาหนะ</h3>
    <table><thead><tr><th>#</th><th>พาหนะ</th><th>ทะเบียน</th><th>กม.</th><th>จำนวนเงิน</th><th>Maps URL</th></tr></thead><tbody>${transportRows || '<tr><td colspan="6">-</td></tr>'}</tbody></table>
    ${signatureBlock_()}
  `);
  return createPdfFromHtml(html, travel.travelNo + '.pdf');
}

function createReportPdf(report, project, evaluations, problems, photos) {
  const evalRows = (evaluations || []).map(function(item) {
    return '<tr><td>' + item.itemNo + '</td><td>' + htmlEscape_(item.itemName) + '</td><td class="num">' + item.score + '</td></tr>';
  }).join('');
  const problemRows = (problems || []).map(function(item) {
    return '<tr><td>' + htmlEscape_(item.problemType) + '</td><td>' + htmlEscape_(item.problemDescription) + '</td><td>' + htmlEscape_(item.solution) + '</td></tr>';
  }).join('');
  const photoRows = (photos || []).map(function(item) {
    return '<p><b>' + htmlEscape_(item.caption) + '</b><br>' + htmlEscape_(item.photoUrl) + '</p>';
  }).join('');
  const html = pdfLayout_('แบบ นผ.ภข.04 รายงานผลการดำเนินโครงการ', `
    <h2>บันทึกข้อความส่งรายงานผล</h2>
    <table>
      <tr><th>เลขที่รายงาน</th><td>${htmlEscape_(report.reportNo)}</td><th>โครงการ</th><td>${htmlEscape_(project.projectName)}</td></tr>
      <tr><th>ยุทธศาสตร์</th><td>${htmlEscape_(project.strategyNo)}</td><th>ลักษณะ</th><td>${htmlEscape_(project.projectType)}</td></tr>
      <tr><th>งบอนุมัติ</th><td class="num">${money_(report.approvedBudget)}</td><th>จ่ายจริง</th><td class="num">${money_(report.actualPaid)}</td></tr>
      <tr><th>คงเหลือ</th><td class="num">${money_(report.remainingBudget)}</td><th>ระดับคุณภาพ</th><td>${htmlEscape_(report.evaluationLevel)}</td></tr>
    </table>
    <h3>ผลการดำเนินงาน</h3><p>${htmlEscape_(report.operationResult)}</p>
    <h3>แบบประเมิน 8 รายการ</h3>
    <table><thead><tr><th>#</th><th>รายการประเมิน</th><th>คะแนน</th></tr></thead><tbody>${evalRows}</tbody></table>
    <p><b>ผลรวม</b> ${report.evaluationTotal} <b>ค่าเฉลี่ย</b> ${Number(report.evaluationAverage || 0).toFixed(2)} <b>ระดับ</b> ${htmlEscape_(report.evaluationLevel)}</p>
    <h3>ปัญหา/อุปสรรคและแนวทางแก้ไข</h3>
    <table><thead><tr><th>ด้าน</th><th>ปัญหา</th><th>แนวทางแก้ไข</th></tr></thead><tbody>${problemRows || '<tr><td colspan="3">-</td></tr>'}</tbody></table>
    <h3>ภาพกิจกรรม</h3>${photoRows || '<p>-</p>'}
    ${signatureBlock_()}
  `);
  return createPdfFromHtml(html, report.reportNo + '.pdf');
}

function savePdfToDriveFromHtml(html, fileName, folderKey, fiscalYear, departmentCode, refType, refId, userId) {
  return savePdfToDrive(createPdfFromHtml(html, fileName), fileName, folderKey, fiscalYear, departmentCode, refType, refId, userId);
}

function pdfLayout_(title, body) {
  return `
    <!doctype html><html><head><meta charset="utf-8">
    <style>
      @page { size: A4; margin: 18mm 16mm; }
      body { font-family: "Sarabun", "TH Sarabun New", Arial, sans-serif; font-size: 15px; color: #111; }
      h1 { text-align: center; font-size: 22px; margin: 0 0 18px; }
      h2 { font-size: 20px; margin: 10px 0; }
      h3 { font-size: 17px; margin: 18px 0 8px; }
      table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; }
      th, td { border: 1px solid #444; padding: 6px 8px; vertical-align: top; }
      th { background: #f2f2f2; text-align: left; }
      .num { text-align: right; }
      .sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 28px; }
      .sign { min-height: 90px; text-align: center; padding-top: 38px; }
    </style></head><body><h1>${htmlEscape_(title)}</h1>${body}</body></html>
  `;
}

function signatureBlock_() {
  return `
    <h3>ช่องลงนามบนกระดาษ</h3>
    <div class="sign-grid">
      <div class="sign">ลงชื่อ........................................<br>เจ้าของโครงการ/ผู้ขอ</div>
      <div class="sign">ลงชื่อ........................................<br>หัวหน้ากลุ่มงาน</div>
      <div class="sign">ลงชื่อ........................................<br>งานนโยบายและแผน</div>
      <div class="sign">ลงชื่อ........................................<br>ผู้อำนวยการโรงเรียน</div>
    </div>
  `;
}

function htmlEscape_(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function money_(value) {
  return Number(value || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

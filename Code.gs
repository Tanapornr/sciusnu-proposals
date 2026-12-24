const SHEET_ID = '1ivUPdP_ktsbN5tIJenM7MQ5gWtWfSJW7GFzwUjMMMI8';
const OVERVIEW = 'ภาพรวมโครงการ';
const HEADERS = ['รหัส', 'วันที่ส่ง', 'ชื่อโครงการ', 'ประเภท', 'วัตถุประสงค์', 'กลุ่มเป้าหมาย', 'ระยะเวลาดำเนินงาน', 'ผู้เสนอโครงการ', 'การจัดโครงการ', 'งบประมาณรวม', 'รายละเอียดค่าใช้จ่าย JSON', 'หมายเหตุ', 'สถานะ', 'แท็บรายละเอียด'];

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const input = JSON.parse(e.postData.contents || '{}');
    const expected = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
    if (!expected || input.token !== expected) throw new Error('ไม่ได้รับอนุญาตให้เชื่อมต่อชีต');
    const book = SpreadsheetApp.openById(SHEET_ID);
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      let result;
      if (input.action === 'list') result = list_(book);
      else if (input.action === 'submit') result = submit_(book, input.proposal);
      else if (input.action === 'update') result = update_(book, input.id, input.itemIndex, input.amount);
      else throw new Error('คำสั่งไม่ถูกต้อง');
      return json_({ ok: true, ...result });
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    return json_({ ok: false, error: error.message });
  }
}

function overview_(book) {
  let sheet = book.getSheetByName(OVERVIEW);
  if (!sheet) sheet = book.insertSheet(OVERVIEW, 0);
  if (sheet.getRange(1, 1).getValue() !== HEADERS[0]) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function validAmount_(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1e12) throw new Error('จำนวนเงินไม่ถูกต้อง');
  return amount;
}

function rows_(sheet) {
  const last = sheet.getLastRow();
  return last < 2 ? [] : sheet.getRange(2, 1, last - 1, 14).getValues();
}

function list_(book) {
  const sheet = overview_(book);
  const rows = rows_(sheet);
  const projects = rows.filter(row => row[0]).map((row, index) => {
    const items = JSON.parse(row[10] || '[]');
    const detail = book.getSheetByName(row[13]);
    if (detail && items.length) {
      const amounts = detail.getRange(5, 4, items.length, 1).getValues();
      let changed = false;
      items.forEach((item, i) => {
        const amount = Number(amounts[i][0]);
        if (Number.isFinite(amount) && amount >= 0 && amount !== Number(item.total)) {
          item.total = amount;
          item.factors = [{ quantity: amount, unit: 'บาท (แก้ในชีต)' }];
          changed = true;
        }
      });
      if (changed) {
        row[9] = items.reduce((sum, item) => sum + Number(item.total), 0);
        sheet.getRange(index + 2, 10, 1, 2).setValues([[row[9], JSON.stringify(items)]]);
      }
    }
    return { id: row[0], submittedAt: row[1], name: row[2], type: row[3], objectives: row[4], target: row[5], period: row[6], proposer: row[7], department: row[8], total: Number(row[9] || 0), items, notes: row[11], status: row[12], tabName: row[13] };
  });
  return { rows: projects };
}

function submit_(book, proposal) {
  if (!proposal || !proposal.name || !Array.isArray(proposal.items) || !proposal.items.length) throw new Error('ข้อมูลโครงการไม่ครบ');
  const sheet = overview_(book);
  const id = Utilities.getUuid();
  const title = String(proposal.name).replace(/[\[\]:*?/\\]/g, ' ').slice(0, 65) + '-' + id.slice(0, 8);
  const detail = book.insertSheet(title);
  const items = proposal.items.map(item => ({ name: String(item.name), factors: item.factors, total: validAmount_(item.total) }));
  const total = items.reduce((sum, item) => sum + item.total, 0);
  const detailRows = [
    [proposal.name, '', '', ''], ['ผู้เสนอโครงการ', proposal.proposer, '', ''],
    ['รหัสโครงการ', id, '', ''], ['ลำดับ', 'รายการค่าใช้จ่าย', 'วิธีคำนวณ', 'จำนวนเงิน (บาท)'],
    ...items.map((item, i) => [i + 1, item.name, item.factors.map(f => f.quantity + ' ' + f.unit).join(' × '), item.total]),
    ['', 'รวมเป็นเงินทั้งสิ้น', '', '']
  ];
  detail.getRange(1, 1, detailRows.length, 4).setValues(detailRows);
  detail.getRange(detailRows.length, 4).setFormula('=SUM(D5:D' + (detailRows.length - 1) + ')');
  detail.setFrozenRows(4);
  detail.setColumnWidth(2, 330);
  detail.setColumnWidth(3, 320);
  detail.setColumnWidth(4, 160);
  detail.getRange(4, 1, 1, 4).setFontWeight('bold').setBackground('#e8edf4');
  detail.getRange(5, 4, items.length + 1, 1).setNumberFormat('#,##0.00');
  sheet.appendRow([id, new Date().toISOString(), proposal.name, proposal.type, proposal.objectives, proposal.target, proposal.period, proposal.proposer, proposal.department, total, JSON.stringify(items), proposal.notes || '', 'ส่งแล้ว', title]);
  return { id, total };
}

function update_(book, id, itemIndex, amountValue) {
  const amount = validAmount_(amountValue);
  const sheet = overview_(book);
  const rows = rows_(sheet);
  const rowIndex = rows.findIndex(row => row[0] === id);
  if (rowIndex < 0) throw new Error('ไม่พบโครงการ');
  const row = rows[rowIndex];
  const items = JSON.parse(row[10] || '[]');
  const index = Number(itemIndex);
  if (!Number.isInteger(index) || index < 0 || index >= items.length) throw new Error('ไม่พบรายการค่าใช้จ่าย');
  const detail = book.getSheetByName(row[13]);
  if (!detail) throw new Error('ไม่พบแท็บรายละเอียดโครงการ');
  detail.getRange(index + 5, 3, 1, 2).setValues([['ปรับยอดในเว็บ', amount]]);
  items[index].total = amount;
  items[index].factors = [{ quantity: amount, unit: 'บาท (ปรับยอดในเว็บ)' }];
  const total = items.reduce((sum, item) => sum + Number(item.total), 0);
  sheet.getRange(rowIndex + 2, 10, 1, 2).setValues([[total, JSON.stringify(items)]]);
  return { total };
}

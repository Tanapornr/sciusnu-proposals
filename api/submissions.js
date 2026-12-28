const crypto = require('node:crypto');
const proposers = require('../proposers.json');

const SHEET_ID = process.env.SHEET_ID;
const SUMMARY = 'ภาพรวมโครงการ';
const HEADERS = ['รหัสโครงการ', 'วันที่ส่ง', 'ชื่อโครงการ', 'ประเภท', 'วัตถุประสงค์', 'กลุ่มเป้าหมาย', 'ระยะเวลาดำเนินงาน', 'ผู้เสนอโครงการ', 'การจัดโครงการ', 'งบประมาณรวม', 'รายละเอียดค่าใช้จ่าย JSON', 'หมายเหตุ', 'สถานะ', 'แท็บรายละเอียด'];

function reply(res, status, data) { res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8').send(JSON.stringify(data)); }
function same(a, b) { const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? '')); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function cookie(req, key) { return (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(key + '='))?.slice(key.length + 1); }
function isAdmin(req) {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) return false;
  const raw = cookie(req, 'sciusnu_admin');
  if (!raw) return false;
  const [expiry, signature] = raw.split('.');
  if (!/^\d+$/.test(expiry) || Number(expiry) < Date.now() || Number(expiry) > Date.now() + 3 * 60 * 60 * 1000) return false;
  const expected = crypto.createHmac('sha256', secret).update(expiry).digest('hex');
  return same(signature, expected);
}
function text(value, max = 3000) { return String(value ?? '').trim().slice(0, max); }
function nonNegative(value) { const n = Number(value); return Number.isFinite(n) && n >= 0 ? n : NaN; }
const normalized = value => String(value || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('th-TH');
function validate(body) {
  const proposal = {
    name: text(body.name, 200), type: text(body.type, 20), objectives: text(body.objectives),
    target: text(body.target, 500), period: text(body.period, 300), proposer: text(body.proposer, 200),
    department: text(body.department, 200), notes: text(body.notes, 1000)
  };
  if (!proposal.name || !['ใหม่', 'เดิม'].includes(proposal.type) || !proposal.objectives || !proposal.target || !proposal.period || !proposal.proposer) throw Error('กรอกข้อมูลโครงการที่จำเป็นให้ครบ');
  if (!['โครงการจัดครั้งเดียว', 'โครงการจัดหลายกิจกรรม'].includes(proposal.department)) throw Error('กรุณาเลือกการจัดโครงการ');
  const person = proposers.find(row => normalized(row.name) === normalized(proposal.proposer));
  if (!person) throw Error('กรุณาเลือกผู้เสนอโครงการจากรายชื่อ');
  proposal.proposer = person.name;
  proposal.proposerEmail = person.email;
  proposal.items = validateItems(body.items, proposal.department === 'โครงการจัดหลายกิจกรรม');
  proposal.total = proposal.items.reduce((sum, item) => sum + item.total, 0);
  return proposal;
}
function validateItems(items, requireActivity) {
  if (!Array.isArray(items) || !items.length || items.length > 200) throw Error('เพิ่มรายการค่าใช้จ่ายอย่างน้อย 1 รายการ และไม่เกิน 200 รายการ');
  return items.map((raw, index) => {
    const name = text(raw?.name, 300), activityName = text(raw?.activityName, 150);
    const factors = Array.isArray(raw?.factors) ? raw.factors.map(f => ({
      quantity: f?.quantity === '' || f?.quantity == null ? NaN : nonNegative(f.quantity),
      unit: text(f?.unit, 40)
    })) : [];
    if (!name || (requireActivity && !activityName) || factors.length < 1 || factors.length > 4 || factors.some(f => !Number.isFinite(f.quantity))) {
      throw Error('ตรวจสอบรายการค่าใช้จ่ายที่ ' + (index + 1));
    }
    const total = factors.reduce((product, factor) => product * factor.quantity, 1);
    if (!Number.isFinite(total) || total > 1e12) throw Error('ยอดเงินรายการสูงเกินกำหนด');
    return { name, activityName, factors, total };
  });
}
function a1(sheet, range) { return "'" + sheet.replace(/'/g, "''") + "'!" + range; }
function tabName(name, id) { return name.replace(/[\[\]:*?/\\]/g, ' ').trim().slice(0, 65) + '-' + id.slice(0, 8); }

async function bridge(action, data = {}) {
  const url = process.env.APPS_SCRIPT_URL;
  const token = process.env.APPS_SCRIPT_TOKEN;
  if (!url || !token) throw Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Google Apps Script');
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token, action, ...data }) });
  const result = await response.json();
  if (!response.ok || !result.ok) throw Object.assign(Error(result.error || 'Google Apps Script error'), { status: result.status });
  return result;
}

async function googleToken() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!email || !key || !SHEET_ID) throw Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Google Sheets');
  const now = Math.floor(Date.now() / 1000), encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const unsigned = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({ iss: email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), key).toString('base64url');
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + signature }) });
  const data = await response.json();
  if (!response.ok) throw Error(data.error_description || 'Google authentication failed');
  return data.access_token;
}
async function sheets(path, method = 'GET', body) {
  const response = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(SHEET_ID) + path, {
    method, headers: { Authorization: 'Bearer ' + await googleToken(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error?.message || 'Google Sheets error');
  return data;
}
const values = (sheet, range) => sheets('/values/' + encodeURIComponent(a1(sheet, range)) + '?valueRenderOption=UNFORMATTED_VALUE');
const append = (sheet, range, rows) => sheets('/values/' + encodeURIComponent(a1(sheet, range)) + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', 'POST', { values: rows });
async function updateValues(data) { return sheets('/values:batchUpdate', 'POST', { valueInputOption: 'USER_ENTERED', data }); }

async function createProjectTab(title, proposal, id) {
  const rows = [
    [proposal.name], ['ผู้เสนอโครงการ', proposal.proposer], ['รหัสโครงการ', id],
    ['ลำดับ', 'รายการค่าใช้จ่าย', 'วิธีคำนวณ', 'จำนวนเงิน (บาท)'],
    ...proposal.items.map((item, index) => [index + 1, item.name, item.factors.map(f => `${f.quantity} ${f.unit}`).join(' × '), item.total]),
    ['', 'รวมเป็นเงินทั้งสิ้น', '', `=SUM(D5:D${proposal.items.length + 4})`]
  ];
  await sheets(':batchUpdate', 'POST', { requests: [
    { addSheet: { properties: { title, gridProperties: { rowCount: 1000, columnCount: 8, frozenRowCount: 4 } } } }
  ] });
  await updateValues([{ range: a1(title, `A1:D${rows.length}`), values: rows }]);
  const metadata = await sheets('?fields=sheets.properties(sheetId,title)');
  const sheetId = metadata.sheets.find(s => s.properties.title === title)?.properties.sheetId;
  if (sheetId !== undefined) await sheets(':batchUpdate', 'POST', { requests: [
    { repeatCell: { range: { sheetId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 0, endColumnIndex: 4 }, cell: { userEnteredFormat: { backgroundColor: { red: .91, green: .95, blue: .98 }, textFormat: { bold: true } } }, fields: 'userEnteredFormat' } },
    { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 1, endIndex: 3 }, properties: { pixelSize: 310 }, fields: 'pixelSize' } },
    { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 3, endIndex: 4 }, properties: { pixelSize: 160 }, fields: 'pixelSize' } },
    { repeatCell: { range: { sheetId, startRowIndex: 4, endRowIndex: 1000, startColumnIndex: 3, endColumnIndex: 4 }, cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern: '#,##0.00' } } }, fields: 'userEnteredFormat.numberFormat' } }
  ] });
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  try {
    if (req.method === 'POST' && req.query.action === 'login') {
      if (!process.env.ADMIN_PASSWORD) return reply(res, 503, { error: 'ยังไม่ได้ตั้งรหัสผู้ดูแล' });
      if (!same(req.body?.password, process.env.ADMIN_PASSWORD)) return reply(res, 401, { error: 'รหัสผ่านไม่ถูกต้อง' });
      const expiry = String(Date.now() + 3 * 60 * 60 * 1000);
      const signature = crypto.createHmac('sha256', process.env.ADMIN_PASSWORD).update(expiry).digest('hex');
      res.setHeader('Set-Cookie', `sciusnu_admin=${expiry}.${signature}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=10800`);
      return reply(res, 200, { ok: true });
    }
    if (req.method === 'POST' && req.query.action === 'logout') {
      res.setHeader('Set-Cookie', 'sciusnu_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');
      return reply(res, 200, { ok: true });
    }
    if (req.method === 'GET') {
      if (req.query.action === 'public') {
        if (!process.env.APPS_SCRIPT_URL) return reply(res, 503, { error: 'ยังไม่ได้ตั้งค่าการเชื่อมต่อข้อมูล' });
        return reply(res, 200, { rows: (await bridge('publicList')).rows });
      }
      if (!isAdmin(req)) return reply(res, 401, { error: 'กรุณาเข้าสู่ระบบผู้ดูแล' });
      if (process.env.APPS_SCRIPT_URL) {
        const data = await bridge('list');
        return reply(res, 200, { rows: data.rows, currentFiscalYear: data.currentFiscalYear });
      }
      const data = await values(SUMMARY, 'A:N');
      const rows = (data.values || []).slice(1).map(row => ({
        id: row[0], submittedAt: row[1], name: row[2], type: row[3], objectives: row[4], target: row[5], period: row[6], proposer: row[7], department: row[8], total: Number(row[9] || 0), items: JSON.parse(row[10] || '[]'), notes: row[11], status: row[12], tabName: row[13]
      }));
      return reply(res, 200, { rows, currentFiscalYear: 2570 });
    }
    if (req.method === 'PATCH') {
      if (!isAdmin(req)) return reply(res, 401, { error: 'กรุณาเข้าสู่ระบบผู้ดูแล' });
      const body = req.body || {};
      if (req.query.action === 'fiscalYear') {
        const year = Number(body.year);
        if (!Number.isInteger(year) || year < 2570 || year > 2600) return reply(res, 400, { error: 'ปีงบประมาณไม่ถูกต้อง' });
        return reply(res, 200, await bridge('fiscalYear', { year }));
      }
      if (req.query.action === 'progress') {
        const status = text(body.progressStatus, 80);
        if (!['ยังไม่ถึงระยะเวลาดำเนินการ','ขออนุมัติโครงการแล้ว','อยู่ในระหว่างดำเนินการ','สิ้นสุดโครงการแล้ว'].includes(status)) return reply(res, 400, { error: 'สถานะดำเนินงานไม่ถูกต้อง' });
        const amount = Number(body.disbursed);
        if (!Number.isFinite(amount) || amount < 0 || amount > 1e12 || !Number.isInteger(amount * 100)) return reply(res, 400, { error: 'ยอดเบิกจ่ายไม่ถูกต้อง' });
        return reply(res, 200, await bridge('progress', { id: text(body.id, 80), progressStatus: status, disbursed: amount, previousStatus: text(body.previousStatus, 80), previousDisbursed: Number(body.previousDisbursed), actor: text(process.env.ADMIN_DISPLAY_NAME, 100) || 'แอดมิน' }));
      }
      if(req.query.action==='responsibilities'){
        const assistants=Array.isArray(body.assistants)?body.assistants.map(name=>text(name,200)):[];
        if(assistants.length!==4||assistants.some(name=>name&&!proposers.some(person=>person.name===name)))return reply(res,400,{error:'กรุณาเลือกผู้ร่วมรับผิดชอบจากรายชื่อ'});
        return reply(res,200,await bridge('responsibilities',{id:text(body.id,80),assistants,previous:text(body.previous,2000)||'[]',actor:text(process.env.ADMIN_DISPLAY_NAME,100)||'แอดมิน',contacts:proposers.map(({name,email})=>({name,email}))}));
      }
      const id = text(body.id, 80), version = text(body.version, 100);
      if (!id || !version) return reply(res, 400, { error: 'กรุณาเปิดรายละเอียดโครงการล่าสุด' });
      const approve = body.approve === true;
      const items = body.items == null && approve ? null : validateItems(body.items, false);
      let projectChanges;
      if(body.projectChanges){
        projectChanges = {};
        for(const [key, limit] of Object.entries({name:200,objectives:3000,target:500,period:300,notes:1000})){
          projectChanges[key]=text(body.projectChanges[key],limit);
          if(key!=='notes'&&!projectChanges[key])return reply(res,400,{error:'กรอกข้อมูลโครงการให้ครบ'});
        }
      }
      const result = await bridge('review', {
        id, version, items, approve, projectChanges, actor: text(process.env.ADMIN_DISPLAY_NAME, 100) || 'แอดมิน',
        contacts: proposers.map(({ name, email }) => ({ name, email }))
      });
      return reply(res, 200, result);
    }
    if (req.method === 'POST') {
      if (req.body?.website) return reply(res, 200, { ok: true });
      if (process.env.APPS_SCRIPT_URL) {
        const proposal = validate(req.body || {});
        return reply(res, 201, await bridge('submit', { proposal }));
      }
      const proposal = validate(req.body || {}), id = crypto.randomUUID(), title = tabName(proposal.name, id);
      await createProjectTab(title, proposal, id);
      const existing = await values(SUMMARY, 'A1:N1');
      if (!existing.values?.length) await append(SUMMARY, 'A:N', [HEADERS]);
      await append(SUMMARY, 'A:N', [[id, new Date().toISOString(), proposal.name, proposal.type, proposal.objectives, proposal.target, proposal.period, proposal.proposer, proposal.department, proposal.total, JSON.stringify(proposal.items), proposal.notes, 'รออนุมัติ', title]]);
      return reply(res, 201, { ok: true, id, total: proposal.total });
    }
    return reply(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    console.error(error);
    const badInput = /^(กรอก|ตรวจสอบ|เพิ่ม|ยอดเงิน)/.test(error.message || '');
    return reply(res, error.status === 409 ? 409 : badInput ? 400 : 500, { error: error.message || 'เกิดข้อผิดพลาด' });
  }
};

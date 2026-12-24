const $ = (selector) => document.querySelector(selector);
const money = (n) => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0) + ' บาท';
const safe = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const categories = {
  speaker: { title: 'ค่าวิทยากร', quantity: 'จำนวนคน', time: 'จำนวนชั่วโมง', minutes: true, rate: 'อัตรา (บาท/คน/ชั่วโมง)', unit: 'คน', timeUnit: 'ชั่วโมง' },
  allowance: { title: 'ค่าเบี้ยเลี้ยง', quantity: 'จำนวนคน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คน/วัน)', unit: 'คน', timeUnit: 'วัน' },
  food: { title: 'ค่าอาหาร', quantity: 'จำนวนคน', time: 'จำนวนมื้อ/วัน', days: true, rate: 'อัตรา (บาท/คน/มื้อ)', unit: 'คน', timeUnit: 'มื้อ/วัน' },
  snack: { title: 'ค่าอาหารว่างและเครื่องดื่ม', quantity: 'จำนวนคน', time: 'จำนวนมื้อ/วัน', days: true, rate: 'อัตรา (บาท/คน/มื้อ)', unit: 'คน', timeUnit: 'มื้อ/วัน' },
  driver: { title: 'เงินสมทบพนักงาน', quantity: 'จำนวนคน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คน/วัน)', unit: 'คน', timeUnit: 'วัน' },
  lodging: { title: 'ค่าที่พัก', quantity: 'จำนวนคน', time: 'จำนวนคืน', rate: 'อัตรา (บาท/คน/คืน)', unit: 'คน', timeUnit: 'คืน' },
  fuel: { title: 'ค่าน้ำมันเชื้อเพลิง', quantity: 'จำนวนคัน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คัน/วัน)', unit: 'คัน', timeUnit: 'วัน' },
  van: { title: 'ค่าเช่าเหมารถตู้พร้อมน้ำมันเชื้อเพลิง', quantity: 'จำนวนคัน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คัน/วัน)', unit: 'คัน', timeUnit: 'วัน' },
  bus: { title: 'ค่าเช่าเหมารถบัสพร้อมน้ำมันเชื้อเพลิง', quantity: 'จำนวนคัน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คัน/วัน)', unit: 'คัน', timeUnit: 'วัน' },
  airfare: { title: 'ค่าบัตรโดยสารเครื่องบิน', rate: 'จำนวนเงิน (บาท)' },
  registration: { title: 'ค่าลงทะเบียน', quantity: 'จำนวนคน', rate: 'อัตรา (บาท/คน)', unit: 'คน' },
  overtime: { title: 'ค่าปฏิบัติงานนอกเวลาราชการ', quantity: 'จำนวนคน', time: 'จำนวนชั่วโมง', rate: 'อัตรา (บาท/คน/ชั่วโมง)', unit: 'คน', timeUnit: 'ชั่วโมง' },
  poster: { title: 'ค่าจ้างเหมาทำโปสเตอร์', rate: 'จำนวนเงิน (บาท)' },
  materials: { title: 'ค่าวัสดุ', rate: 'จำนวนเงิน (บาท)' },
  other: { title: 'ค่าอื่น ๆ', rate: 'จำนวนเงิน (บาท)' }
};
const newItem = () => ({ category: 'speaker', detail: 'ค่าวิทยากร', quantity: '', times: '', days: '', minutes: '', price: '' });
const newActivity = () => ({ name: '', items: [newItem()] });
let activities = [newActivity()];
const multi = () => $('#arrangement').value === 'หลายกิจกรรม';
let proposers = [];
const normalized = value => String(value || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('th-TH');
fetch('/proposers.json').then(r => r.json()).then(rows => { proposers = rows; }).catch(() => { $('#formStatus').textContent = 'โหลดรายชื่อผู้เสนอไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ'; });
const proposerInput = $('#proposer'), suggestions = $('#proposerSuggestions');
function showSuggestions() {
  const query = normalized(proposerInput.value);
  const found = query.length < 2 ? [] : proposers.filter(person => normalized(person.name).includes(query)).slice(0, 8);
  suggestions.replaceChildren();
  found.forEach(person => { const button = document.createElement('button'); button.type = 'button'; button.className = 'suggestion'; button.setAttribute('role', 'option'); button.textContent = person.name; button.onmousedown = event => event.preventDefault(); button.onclick = () => { proposerInput.value = person.name; suggestions.classList.add('hidden'); }; suggestions.append(button); });
  suggestions.classList.toggle('hidden', found.length === 0);
}
proposerInput.addEventListener('input', showSuggestions);
proposerInput.addEventListener('blur', () => setTimeout(() => suggestions.classList.add('hidden'), 120));
proposerInput.addEventListener('keydown', event => { if (event.key === 'Escape') suggestions.classList.add('hidden'); if (event.key === 'Enter' && !suggestions.classList.contains('hidden')) { event.preventDefault(); suggestions.querySelector('button')?.click(); } });

function amount(item) {
  const type = categories[item.category];
  const time = type.minutes ? (Number(item.times) || 0) + (Number(item.minutes) || 0) / 60 : Number(item.times) || 0;
  return (Number(item.price) || 0) * (type.quantity ? Number(item.quantity) || 0 : 1) * (type.time ? time : 1) * (type.days ? Number(item.days) || 0 : 1);
}
function factors(item) {
  const type = categories[item.category];
  const list = [];
  if (type.quantity) list.push({ quantity: Number(item.quantity), unit: type.unit });
  if (type.time) list.push({ quantity: type.minutes ? Number(item.times) + Number(item.minutes || 0) / 60 : Number(item.times), unit: type.timeUnit });
  if (type.days) list.push({ quantity: Number(item.days), unit: 'วัน' });
  list.push({ quantity: Number(item.price), unit: type.rate.replace('อัตรา (', '').replace(')', '').replace('จำนวนเงิน (', '').replace(')', '') });
  return list;
}
function factorText(item) {
  const type = categories[item.category];
  if (!type.quantity && !type.time) return 'จำนวนเงิน';
  const values = [];
  if (type.quantity) values.push(`${item.quantity || 0} ${type.unit}`);
  if (type.time) values.push(`${type.minutes ? (Number(item.times || 0) + Number(item.minutes || 0) / 60) : item.times || 0} ${type.timeUnit}`);
  if (type.days) values.push(`${item.days || 0} วัน`);
  values.push(`${item.price || 0} บาท`);
  return values.join(' × ');
}
function field(label, cls, value, step = 'any') { return `<label>${label}<input class="${cls}" type="number" min="0" step="${step}" value="${safe(value)}" placeholder="0"></label>`; }

function render() {
  $('#addActivity').classList.toggle('hidden', !multi());
  const host = $('#activities'); host.replaceChildren();
  activities.forEach((activity, ai) => {
    const box = document.createElement('section'); box.className = 'activity';
    box.innerHTML = `<div class="activity-head"><div><span class="activity-kicker">${multi() ? `กิจกรรมที่ ${ai + 1}` : 'รายการค่าใช้จ่าย'}</span>${multi() ? `<input class="activity-name" maxlength="150" placeholder="ชื่อกิจกรรม *" value="${safe(activity.name)}">` : ''}</div>${multi() && activities.length > 1 ? '<button type="button" class="danger remove-activity">ลบกิจกรรม</button>' : ''}</div><div class="item-list"></div><button type="button" class="secondary add-item">＋ เพิ่มค่าใช้จ่าย</button><div class="activity-total"><span>รวมกิจกรรมนี้</span><strong>0.00 บาท</strong></div>`;
    box.querySelector('.activity-name')?.addEventListener('input', e => { activity.name = e.target.value; });
    box.querySelector('.remove-activity')?.addEventListener('click', () => { activities.splice(ai, 1); render(); });
    box.querySelector('.add-item').onclick = () => { activity.items.push(newItem()); render(); };
    const list = box.querySelector('.item-list');
    activity.items.forEach((item, ii) => {
      const type = categories[item.category], row = document.createElement('div'); row.className = 'budget-row';
      const options = Object.entries(categories).map(([key, val]) => `<option value="${key}" ${key === item.category ? 'selected' : ''}>${safe(val.title)}</option>`).join('');
      row.innerHTML = `<div class="budget-row-top"><span class="row-num">${ii + 1}</span><select class="category" aria-label="ประเภทรายการ">${options}</select><input class="detail" aria-label="รายละเอียดเพิ่มเติม" value="${safe(item.detail)}" maxlength="300"><strong class="line-total">${money(amount(item))}</strong><button type="button" class="danger remove-item" aria-label="ลบรายการ">×</button></div><div class="calc-grid">${type.quantity ? field(type.quantity, 'quantity', item.quantity) : ''}${type.time ? field(type.time, 'times', item.times, type.minutes ? '1' : 'any') : ''}${type.minutes ? field('นาที (0–59)', 'minutes', item.minutes, '1') : ''}${type.days ? field('จำนวนวัน', 'days', item.days) : ''}${field(type.rate, 'price', item.price, '0.01')}</div><div class="formula">${safe(factorText(item))}</div>`;
      row.querySelector('.category').onchange = e => { item.category = e.target.value; item.detail = categories[item.category].title; item.quantity = item.times = item.days = item.minutes = item.price = ''; render(); };
      row.querySelector('.detail').oninput = e => { item.detail = e.target.value; };
      for (const key of ['quantity', 'times', 'days', 'minutes', 'price']) row.querySelector('.' + key)?.addEventListener('input', e => { item[key] = e.target.value; totals(); row.querySelector('.formula').textContent = factorText(item); });
      row.querySelector('.remove-item').onclick = () => { activity.items.splice(ii, 1); render(); };
      list.append(row);
    });
    host.append(box);
  });
  totals();
}
function totals() {
  let grand = 0;
  document.querySelectorAll('.activity').forEach((box, i) => {
    let subtotal = 0;
    box.querySelectorAll('.budget-row').forEach((row, j) => { const n = amount(activities[i].items[j]); row.querySelector('.line-total').textContent = money(n); subtotal += n; });
    box.querySelector('.activity-total strong').textContent = money(subtotal); grand += subtotal;
  });
  $('#grand').textContent = money(grand);
}
$('#arrangement').onchange = () => { if (!multi()) activities = [activities[0] || newActivity()]; render(); };
$('#addActivity').onclick = () => { activities.push(newActivity()); render(); };

function validateActivities() {
  if (![...document.querySelectorAll('.target-count')].some(input => Number(input.value) > 0)) return 'กรุณากรอกจำนวนกลุ่มเป้าหมายอย่างน้อยหนึ่งกลุ่ม';
  if (!proposers.some(person => normalized(person.name) === normalized(proposerInput.value))) return 'กรุณาเลือกชื่อผู้เสนอโครงการจากรายชื่อที่แสดง';
  if (!activities.length || activities.some(a => !a.items.length)) return 'กรุณาเพิ่มรายการค่าใช้จ่ายทุกกิจกรรม';
  if (multi() && activities.some(a => !a.name.trim())) return 'กรุณากรอกชื่อกิจกรรมให้ครบ';
  for (const activity of activities) for (const item of activity.items) {
    const t = categories[item.category];
    if (!item.detail.trim() || item.price === '' || (t.quantity && item.quantity === '') || (t.time && item.times === '') || (t.days && item.days === '') || (t.minutes && (!Number.isInteger(Number(item.minutes || 0)) || Number(item.minutes || 0) < 0 || Number(item.minutes || 0) > 59))) return 'กรุณากรอกรายละเอียด จำนวน และอัตราให้ครบ';
  }
  return '';
}
function payload() {
  const data = Object.fromEntries(new FormData($('#form')));
  data.department = multi() ? 'โครงการจัดหลายกิจกรรม' : 'โครงการจัดครั้งเดียว';
  const targets = [['นักเรียน', data.targetStudents], ['อาจารย์คณะ', data.targetFaculty], ['คุณครูโรงเรียน', data.targetTeachers], ['บุคลากรสายสนับสนุน', data.targetStaff], [data.targetOtherLabel?.trim() || 'อื่น ๆ', data.targetOtherCount]];
  data.target = targets.filter(([, count]) => Number(count) > 0).map(([name, count]) => `${name} ${Number(count)} คน`).join(', ');
  data.items = activities.flatMap(a => a.items.map(item => ({ name: item.detail.trim(), activityName: multi() ? a.name.trim() : '', factors: factors(item) })));
  return data;
}
function buildPrint() {
  const data = payload();
  const groups = activities.map((a, i) => `<section class="print-group"><h3>${multi() ? `${i + 1}. ${safe(a.name)}` : 'รายละเอียดค่าใช้จ่าย'}</h3><table><thead><tr><th>ลำดับ</th><th>รายการ</th><th>วิธีคำนวณ</th><th>จำนวนเงิน (บาท)</th></tr></thead><tbody>${a.items.map((it, j) => `<tr><td>${j + 1}</td><td>${safe(it.detail)}</td><td>${safe(factorText(it))}</td><td class="right">${money(amount(it))}</td></tr>`).join('')}<tr class="subtotal"><td colspan="3">รวม${multi() ? 'กิจกรรมนี้' : 'ค่าใช้จ่าย'}</td><td class="right">${money(a.items.reduce((s, it) => s + amount(it), 0))}</td></tr></tbody></table></section>`).join('');
  $('#printView').innerHTML = `<div class="print-heading"><div class="print-brand"><img src="/assets/logo-banner-scius.png" alt="โลโก้ วมว. ศูนย์มหาวิทยาลัยนเรศวร"></div><div><h1>แบบเสนอโครงการ วมว.</h1><p>SCIUS NU · ศูนย์มหาวิทยาลัยนเรศวร</p></div></div><div class="print-meta"><div><b>ชื่อโครงการ</b> ${safe(data.name)}</div><div><b>ประเภท</b> โครงการ${safe(data.type)}</div><div><b>การจัดโครงการ</b> ${safe(data.department)}</div><div><b>ผู้เสนอ</b> ${safe(data.proposer)}</div><div><b>ระยะเวลา</b> ${safe(data.period)}</div><div><b>กลุ่มเป้าหมาย</b> ${safe(data.target)}</div></div><p class="print-objective"><b>วัตถุประสงค์</b> ${safe(data.objectives)}</p>${groups}<div class="print-grand"><span>รวมเป็นเงินทั้งสิ้น</span><strong>${money(activities.flatMap(a => a.items).reduce((s, it) => s + amount(it), 0))}</strong></div><p class="print-notes">หมายเหตุ: ${safe(data.notes || '-')}</p>`;
}
$('#print').onclick = () => { const error = validateActivities(); if (error) return $('#formStatus').textContent = error; if (!$('#form').reportValidity()) return; buildPrint(); window.print(); };
$('#closeModal').onclick = () => $('#successModal').classList.add('hidden');
$('#form').onsubmit = async e => {
  e.preventDefault(); const error = validateActivities(); if (error) return $('#formStatus').textContent = error;
  $('#submit').disabled = true; $('#formStatus').textContent = 'กำลังส่งข้อมูล...';
  try {
    const response = await fetch('/api/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload()) });
    const result = await response.json(); if (!response.ok) throw Error(result.error || 'ส่งข้อมูลไม่สำเร็จ');
    $('#successMessage').textContent = `รหัสโครงการ ${result.id} · งบประมาณรวม ${money(result.total)}${result.emailSent ? ' · ส่ง PDF ไปยังอีเมลผู้เสนอแล้ว' : (result.emailWarning ? ' · อีเมลยังส่งไม่สำเร็จ: ' + result.emailWarning : '')}`;
    $('#successModal').classList.remove('hidden'); $('#formStatus').textContent = '';
    $('#form').reset(); activities = [newActivity()]; render();
  } catch (err) { $('#formStatus').textContent = 'ส่งไม่สำเร็จ: ' + err.message; }
  finally { $('#submit').disabled = false; }
};
render();

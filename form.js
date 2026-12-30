const $ = (selector) => document.querySelector(selector);
const money = (n) => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0) + ' บาท';
const quantityText = value => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 10 }).format(Number(value) || 0);
const safe = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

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
  const type = expenseType(item);
  const time = type.minutes ? (Number(item.times) || 0) + (Number(item.minutes) || 0) / 60 : Number(item.times) || 0;
  if (type.route) return [item, ...(item.returnTrip ? [item.returnTrip] : []), ...(item.extraTrips || [])].reduce((sum, leg) => sum + (Number(leg.quantity) || 0) * (Number(leg.price) || 0), 0);
  return (Number(item.price) || 0) * (type.quantity ? Number(item.quantity) || 0 : 1) * (type.time ? time : 1) * (type.days ? Number(item.days) || 0 : 1);
}
function factors(item) {
  const type = expenseType(item);
  if (type.route && (item.returnTrip || item.extraTrips?.length)) return [{ quantity: amount(item), unit: 'บาท (รวมทุกช่วงการเดินทาง)' }];
  const list = [];
  if (type.quantity) list.push({ quantity: Number(item.quantity), unit: type.unit });
  if (type.time) list.push({ quantity: type.minutes ? Number(item.times) + Number(item.minutes || 0) / 60 : Number(item.times), unit: type.timeUnit });
  if (type.days) list.push({ quantity: Number(item.days), unit: 'วัน' });
  list.push({ quantity: Number(item.price), unit: type.rate.replace('อัตรา (', '').replace(')', '').replace('จำนวนเงิน (', '').replace(')', '') });
  return list;
}
function factorText(item) {
  const type = expenseType(item);
  if (type.route) return [item, ...(item.returnTrip ? [item.returnTrip] : []), ...(item.extraTrips || [])].map((leg, index) => 'ช่วงที่ '+(index+1)+' '+quantityText(leg.quantity)+' คน × '+quantityText(leg.price)+' บาท').join(' + ');
  if (!type.quantity && !type.time) return 'จำนวนเงิน';
  const values = [];
  if (type.quantity) values.push(`${quantityText(item.quantity)} ${type.unit}`);
  if (type.time) values.push(`${type.minutes ? (Number(item.times || 0) + Number(item.minutes || 0) / 60) : item.times || 0} ${type.timeUnit}`);
  if (type.days) values.push(`${item.days || 0} วัน`);
  values.push(`${quantityText(item.price)} บาท`);
  return values.join(' × ');
}
function field(label, cls, value, step = 'any') { return `<label>${label}<input class="${cls}" type="number" min="0" step="${step}" value="${safe(value)}" placeholder="0"></label>`; }

function render() {
  $('#addActivity').classList.toggle('hidden', !multi());
  const host = $('#activities'); host.replaceChildren();
  activities.forEach((activity, ai) => {
    const box = document.createElement('section'); box.className = 'activity';
    box.innerHTML = `<div class="activity-head"><div><span class="activity-kicker">${multi() ? `กิจกรรมที่ ${ai + 1}` : 'รายการค่าใช้จ่าย'}</span>${multi() ? `<input class="activity-name" maxlength="150" placeholder="ชื่อกิจกรรม *" value="${safe(activity.name)}">` : ''}</div>${multi() && activities.length > 1 ? '<button type="button" class="danger remove-activity">ลบกิจกรรม</button>' : ''}</div><div class="item-list"></div><button type="button" class="secondary add-item">＋ เพิ่มค่าใช้จ่าย</button><div class="activity-total"><span>รวมกิจกรรมนี้<small class="allocation-note">ถัวเฉลี่ยทุกรายการ</small></span><strong>0.00 บาท</strong></div>`;
    box.querySelector('.activity-name')?.addEventListener('input', e => { activity.name = e.target.value; });
    box.querySelector('.remove-activity')?.addEventListener('click', () => { activities.splice(ai, 1); render(); });
    box.querySelector('.add-item').onclick = () => { activity.items.push(newItem()); render(); };
    const list = box.querySelector('.item-list');
    activity.items.forEach((item, ii) => {
      const type = expenseType(item), row = document.createElement('div'); row.className = 'budget-row';
      const options = Object.entries(categories).map(([key, val]) => `<option value="${key}" ${key === item.category ? 'selected' : ''}>${safe(val.title)}</option>`).join('');
      row.innerHTML = `<div class="budget-row-top"><span class="row-num">${ii + 1}</span><select class="category" aria-label="ประเภทรายการ">${options}</select><input class="detail" aria-label="รายละเอียดเพิ่มเติม" value="${safe(item.detail)}" maxlength="300"><strong class="line-total">${money(amount(item))}</strong><button type="button" class="danger remove-item" aria-label="ลบรายการ">×</button></div><div class="calc-grid">${item.category === 'overtime' ? `<label>ประเภทวัน<select class="day-type"><option value="weekday" ${item.dayType !== 'holiday' ? 'selected' : ''}>วันธรรมดา</option><option value="holiday" ${item.dayType === 'holiday' ? 'selected' : ''}>วันเสาร์–อาทิตย์/วันหยุดนักขัตฤกษ์</option></select></label>` : ''}${item.category === 'allowance' ? `<label>หน่วยคำนวณ<select class="billing-unit"><option value="day" ${item.billingUnit !== 'meal' ? 'selected' : ''}>วัน</option><option value="meal" ${item.billingUnit === 'meal' ? 'selected' : ''}>มื้อ</option></select></label>` : ''}${item.category === 'souvenir' ? `<label>คิดตาม<select class="souvenir-unit"><option value="person" ${item.souvenirUnit !== 'place' ? 'selected' : ''}>คน</option><option value="place" ${item.souvenirUnit === 'place' ? 'selected' : ''}>สถานที่</option></select></label>` : ''}${type.route ? `<label>ต้นทาง<input class="route-from" maxlength="100" value="${safe(item.origin || '')}" placeholder="เช่น พิษณุโลก"></label><label>ปลายทาง<input class="route-to" maxlength="100" value="${safe(item.destination || '')}" placeholder="เช่น ดอนเมือง"></label>` : ''}${type.quantity ? field(type.quantity, 'quantity', item.quantity) : ''}${type.time ? field(type.time, 'times', item.times, type.minutes ? '1' : 'any') : ''}${type.minutes ? `<label>นาที<select class="minutes"><option value="0" ${Number(item.minutes || 0) === 0 ? 'selected' : ''}>0 นาที</option><option value="30" ${Number(item.minutes) === 30 ? 'selected' : ''}>30 นาที</option></select></label>` : ''}${type.days ? field('จำนวนวัน', 'days', item.days) : ''}${field(type.rate, 'price', item.price, '0.01')}</div><div class="formula">${safe(factorText(item))}</div>${type.route ? '<button type="button" class="secondary add-return">＋ เพิ่มขากลับ</button>' : ''}`;
      row.querySelector('.category').onchange = e => { item.category = e.target.value; item.detail = categories[item.category].title; item.quantity = item.times = item.days = item.minutes = ''; item.price = categories[item.category].defaultRate ?? ''; item.billingUnit = 'day'; item.souvenirUnit = 'person'; item.dayType = 'weekday'; render(); };
      row.querySelector('.day-type')?.addEventListener('change', e => { item.dayType = e.target.value; item.price = expenseType(item).defaultRate; render(); });
      row.querySelector('.billing-unit')?.addEventListener('change', e => { item.billingUnit = e.target.value; item.price = expenseType(item).defaultRate; item.times = ''; item.days = ''; render(); });
      row.querySelector('.souvenir-unit')?.addEventListener('change', e => { item.souvenirUnit = e.target.value; render(); });
      row.querySelector('.detail').oninput = e => { item.detail = e.target.value; };
      for (const key of ['quantity', 'times', 'days', 'minutes', 'price']) row.querySelector('.' + key)?.addEventListener('input', e => { item[key] = e.target.value; totals(); row.querySelector('.formula').textContent = factorText(item); });
      const updateRoute = () => {
        item.detail = categories[item.category].title + (item.origin || item.destination ? ' ' + (item.origin || '') + ' → ' + (item.destination || '') : '');
        row.querySelector('.detail').value = item.detail;
      };
      row.querySelector('.route-from')?.addEventListener('input', event => { item.origin = event.target.value; updateRoute(); });
      row.querySelector('.route-to')?.addEventListener('input', event => { item.destination = event.target.value; updateRoute(); });
      if (type.route) {
        const addLeg = document.createElement('button');
        addLeg.type = 'button'; addLeg.className = 'secondary add-trip'; addLeg.textContent = '＋ เพิ่มช่วงการเดินทาง';
        addLeg.onclick = () => {
          const previous = item.extraTrips?.at(-1) || item.returnTrip || item;
          (item.extraTrips ||= []).push({ origin: previous.destination || '', destination: '', quantity: previous.quantity, price: '' });
          render();
        };
        row.append(addLeg);
      }
      [ ...(type.route && item.returnTrip ? [item.returnTrip] : []), ...(type.route ? item.extraTrips || [] : []) ].forEach((back, legIndex) => {
        row.querySelector('.add-return')?.remove();

        const section = document.createElement('div');
        section.className = 'return-trip';
        section.innerHTML = '<div class="return-trip-heading"><b>ช่วงการเดินทางที่ '+(legIndex+2)+'</b><button type="button" class="secondary remove-return">ลบช่วงนี้</button></div><div class="calc-grid"><label>ต้นทาง<input data-return="origin" maxlength="100" value="'+safe(back.origin)+'"></label><label>ปลายทาง<input data-return="destination" maxlength="100" value="'+safe(back.destination)+'"></label><label>จำนวนคน<input data-return="quantity" type="number" min="0" step="1" value="'+safe(back.quantity)+'"></label><label>ราคาต่อคน (บาท/คน)<input data-return="price" type="number" min="0" step="0.01" value="'+safe(back.price)+'"></label></div><div class="formula return-formula"></div>';
        section.querySelectorAll('[data-return]').forEach(input => input.oninput = event => {
          back[event.target.dataset.return] = event.target.value;
          totals();
          section.querySelector('.return-formula').textContent = (back.quantity || 0)+' คน × '+(back.price || 0)+' บาท';
          row.querySelector('.formula').textContent = factorText(item);
        });
        section.querySelector('.remove-return').onclick = () => { if (back === item.returnTrip) delete item.returnTrip; else item.extraTrips.splice(item.extraTrips.indexOf(back), 1); render(); };
        section.querySelector('.return-formula').textContent = (back.quantity || 0)+' คน × '+(back.price || 0)+' บาท';
        row.append(section);
      });
      row.querySelector('.add-return')?.addEventListener('click', () => {
        item.returnTrip = { origin: item.destination || '', destination: item.origin || '', quantity: item.quantity, price: '' };
        render();
      });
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
    const t = expenseType(item);
    if (t.route && (item.extraTrips || []).some(leg => !leg.origin.trim() || !leg.destination.trim() || leg.quantity === '' || leg.price === '' || !Number.isFinite(Number(leg.quantity)) || !Number.isFinite(Number(leg.price)) || Number(leg.quantity) < 0 || Number(leg.price) < 0)) return 'กรุณากรอกข้อมูลช่วงการเดินทางให้ครบ';
    if (t.route && item.returnTrip && (!item.returnTrip.origin.trim() || !item.returnTrip.destination.trim() || item.returnTrip.quantity === '' || item.returnTrip.price === '' || !Number.isFinite(Number(item.returnTrip.quantity)) || !Number.isFinite(Number(item.returnTrip.price)) || Number(item.returnTrip.quantity) < 0 || Number(item.returnTrip.price) < 0)) return 'กรุณากรอกข้อมูลขากลับให้ครบ';
    if (!item.detail.trim() || item.price === '' || (t.quantity && item.quantity === '') || (t.time && item.times === '') || (t.days && item.days === '') || (t.minutes && (!Number.isInteger(Number(item.times)) || ![0, 30].includes(Number(item.minutes || 0))))) return 'กรุณากรอกรายละเอียด จำนวน และอัตราให้ครบ';
  }
  return '';
}
function payload() {
  const data = Object.fromEntries(new FormData($('#form')));
  $('#form').querySelectorAll('input[name][data-numeric-value]').forEach(input => { data[input.name] = input.dataset.numericValue; });
  data.department = multi() ? 'โครงการจัดหลายกิจกรรม' : 'โครงการจัดครั้งเดียว';
  const targets = [['นักเรียน', data.targetStudents], ['อาจารย์คณะ', data.targetFaculty], ['คุณครูโรงเรียน', data.targetTeachers], ['บุคลากรสายสนับสนุน', data.targetStaff], [data.targetOtherLabel?.trim() || 'อื่น ๆ', data.targetOtherCount]];
  data.target = targets.filter(([, count]) => Number(count) > 0).map(([name, count]) => `${name} ${Number(count)} คน`).join(', ');
  data.notes = String(data.notes || '').trim();
  data.items = activities.flatMap(a => a.items.map(item => ({ name: item.detail.trim() + (item.extraTrips?.length ? '\n'+[item, ...(item.returnTrip ? [item.returnTrip] : []), ...item.extraTrips].map((leg,index)=>'ช่วงที่ '+(index+1)+' '+(leg.origin || '')+' → '+(leg.destination || '')+' · '+leg.quantity+' คน × '+leg.price+' บาท').join('\n') : '') + (!item.extraTrips?.length && item.returnTrip ? '\nขาไป '+(item.origin || '')+' → '+(item.destination || '')+' · '+item.quantity+' คน × '+item.price+' บาท\nขากลับ '+item.returnTrip.origin+' → '+item.returnTrip.destination+' · '+item.returnTrip.quantity+' คน × '+item.returnTrip.price+' บาท' : ''), activityName: multi() ? a.name.trim() : '', factors: factors(item) })));
  return data;
}
function buildPrint() {
  const data = payload();
  let printItemIndex = 0;
  const groups = activities.map((a, i) => `<section class="print-group"><h3>${multi() ? `${i + 1}. ${safe(a.name)}` : 'รายละเอียดค่าใช้จ่าย'}</h3><table><thead><tr><th>ลำดับ</th><th>รายการ</th><th>วิธีคำนวณ</th><th>จำนวนเงิน (บาท)</th></tr></thead><tbody>${a.items.map((it, j) => `<tr><td>${j + 1}</td><td>${safe(data.items[printItemIndex++].name).replace(/\n/g, '<br>')}</td><td>${safe(factorText(it))}</td><td class="right">${money(amount(it)).replace(' บาท', '')}</td></tr>`).join('')}<tr class="subtotal"><td colspan="3">รวม${multi() ? 'กิจกรรมนี้' : 'ค่าใช้จ่าย'}<br><small>ถัวเฉลี่ยทุกรายการ</small></td><td class="right">${money(a.items.reduce((s, it) => s + amount(it), 0)).replace(' บาท', '')}</td></tr></tbody></table></section>`).join('');
  $('#printView').innerHTML = `<div class="print-heading"><div class="print-brand"><img src="/assets/logo-banner-scius.png" alt="โลโก้ วมว. ศูนย์มหาวิทยาลัยนเรศวร"></div><div><h1>แบบเสนอโครงการ วมว.</h1><p>SCIUS NU · ศูนย์มหาวิทยาลัยนเรศวร</p></div></div><div class="print-meta"><div><b>ชื่อโครงการ</b> ${safe(data.name)}</div><div><b>ประเภท</b> โครงการ${safe(data.type)}</div><div><b>การจัดโครงการ</b> ${safe(data.department)}</div><div><b>ผู้เสนอ</b> ${safe(data.proposer)}</div><div><b>ระยะเวลา</b> ${safe(data.period)}</div><div><b>กลุ่มเป้าหมาย</b> ${safe(data.target)}</div></div><p class="print-objective"><b>วัตถุประสงค์</b> ${safe(data.objectives)}</p>${groups}<div class="print-grand"><span>รวมเป็นเงินทั้งสิ้น</span><strong>${money(activities.flatMap(a => a.items).reduce((s, it) => s + amount(it), 0))}</strong></div><p class="print-notes">หมายเหตุ: ${safe(data.notes || '-')}</p>`;
}
$('#print').onclick = () => { const error = validateActivities(); if (error) return $('#formStatus').textContent = error; if (!$('#form').reportValidity()) return; buildPrint(); window.print(); };
$('#closeModal').onclick = () => $('#successModal').classList.add('hidden');
$('#form').addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.matches('input, select')) event.preventDefault();
});
$('#form').onsubmit = async e => {
  e.preventDefault();
  if (e.submitter?.id !== 'submit') return;
  const error = validateActivities(); if (error) return $('#formStatus').textContent = error;
  $('#submit').disabled = true; $('#formStatus').textContent = 'กำลังส่งข้อมูล...';
  try {
    const response = await fetch('/api/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload()) });
    const result = await response.json(); if (!response.ok) throw Error(result.error || 'ส่งข้อมูลไม่สำเร็จ');
    $('#successMessage').innerHTML = '<span class="success-project">โครงการ ' + safe(result.id) + '</span>'
      + '<span class="success-budget">งบประมาณ <strong>' + safe(money(result.total)) + '</strong></span>'
      + (result.pdfSaved ? '<span class="success-email">บันทึก PDF หลักฐานใน Google Drive แล้ว</span>' : (result.pdfWarning ? '<span class="success-email success-warning">บันทึก PDF ใน Google Drive ไม่สำเร็จ<br>' + safe(result.pdfWarning) + '</span>' : ''))
      + (result.emailSent ? '<span class="success-email">ส่ง PDF ไปยังอีเมลผู้เสนอแล้ว</span>' : (result.emailWarning ? '<span class="success-email success-warning">อีเมลยังส่งไม่สำเร็จ<br>' + safe(result.emailWarning) + '</span>' : ''));
    $('#successModal').classList.remove('hidden'); $('#formStatus').textContent = '';
    $('#form').reset(); activities = [newActivity()]; render();
  } catch (err) { $('#formStatus').textContent = 'ส่งไม่สำเร็จ: ' + err.message; }
  finally { $('#submit').disabled = false; }
};
render();

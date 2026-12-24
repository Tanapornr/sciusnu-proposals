const $ = (selector) => document.querySelector(selector);
const money = (number) => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(number || 0) + ' บาท';
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

const categories = {
  speaker: { title: 'ค่าวิทยากร', quantity: 'จำนวนวิทยากร (คน)', time: 'จำนวนชั่วโมง', minutes: true, rate: 'อัตรา (บาท/คน/ชั่วโมง)', unit: 'คน', timeUnit: 'ชั่วโมง' },
  allowance: { title: 'ค่าเบี้ยเลี้ยง', quantity: 'จำนวนคน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คน/วัน)', unit: 'คน', timeUnit: 'วัน' },
  food: { title: 'ค่าอาหาร', quantity: 'จำนวนคน', time: 'จำนวนมื้อ', days: true, rate: 'อัตรา (บาท/คน/มื้อ)', unit: 'คน', timeUnit: 'มื้อ' },
  snack: { title: 'ค่าอาหารว่างและเครื่องดื่ม', quantity: 'จำนวนคน', time: 'จำนวนมื้อ', days: true, rate: 'อัตรา (บาท/คน/มื้อ)', unit: 'คน', timeUnit: 'มื้อ' },
  driver: { title: 'เงินสมทบพนักงาน', quantity: 'จำนวนคน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คน/วัน)', unit: 'คน', timeUnit: 'วัน' },
  lodging: { title: 'ค่าที่พัก', quantity: 'จำนวนคน', time: 'จำนวนคืน', rate: 'อัตรา (บาท/คน/คืน)', unit: 'คน', timeUnit: 'คืน' },
  fuel: { title: 'ค่าน้ำมันเชื้อเพลิง', quantity: 'จำนวนคัน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คัน/วัน)', unit: 'คัน', timeUnit: 'วัน' },
  van: { title: 'ค่าเช่าเหมารถตู้พร้อมน้ำมันเชื้อเพลิง', quantity: 'จำนวนคัน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คัน/วัน)', unit: 'คัน', timeUnit: 'วัน' },
  bus: { title: 'ค่าเช่าเหมารถบัสพร้อมน้ำมันเชื้อเพลิง', quantity: 'จำนวนคัน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คัน/วัน)', unit: 'คัน', timeUnit: 'วัน' },
  airfare: { title: 'ค่าบัตรโดยสารเครื่องบิน', rate: 'จำนวนเงิน (บาท)' },
  registration: { title: 'ค่าลงทะเบียน', quantity: 'จำนวนคน', rate: 'อัตรา (บาท/คน)', unit: 'คน' },
  materials: { title: 'ค่าวัสดุ', rate: 'จำนวนเงิน (บาท)' },
  other: { title: 'ค่าอื่น ๆ', rate: 'จำนวนเงิน (บาท)' }
};
const newItem = () => ({ category: 'speaker', detail: '', quantity: '', times: '', days: '', minutes: '', price: '' });
let items = [newItem()];
let demoMode = false;

function itemTotal(item) {
  const type = categories[item.category];
  const price = Number(item.price) || 0;
  const duration = type.minutes ? (Number(item.times) || 0) + (Number(item.minutes) || 0) / 60 : Number(item.times) || 0;
  return price * (type.quantity ? Number(item.quantity) || 0 : 1) * (type.time ? duration : 1) * (type.days ? Number(item.days) || 0 : 1);
}

function itemFactors(item) {
  const type = categories[item.category];
  const factors = [{ quantity: Number(item.price), unit: 'บาท' }];
  if (type.quantity) factors.push({ quantity: Number(item.quantity), unit: type.unit });
  if (type.time) factors.push({ quantity: type.minutes ? Number(item.times) + Number(item.minutes || 0) / 60 : Number(item.times), unit: type.timeUnit });
  if (type.days) factors.push({ quantity: Number(item.days), unit: 'วัน' });
  return factors;
}

function renderItems() {
  const host = $('#items');
  host.replaceChildren();
  items.forEach((item, index) => {
    const type = categories[item.category];
    const card = document.createElement('div');
    card.className = 'budget-row';
    const options = Object.entries(categories).map(([key, value]) => `<option value="${key}" ${key === item.category ? 'selected' : ''}>${escapeHtml(value.title)}</option>`).join('');
    card.innerHTML = `<div class="row-top"><div class="row-num">${index + 1}</div><div class="row-main">
      <div class="row-title"><label class="item-category">ประเภทรายการ<select class="category">${options}</select></label><button type="button" class="danger remove no-print">ลบรายการ</button></div>
      <label>รายละเอียดเพิ่มเติม<input class="detail" placeholder="เช่น สำหรับนักเรียน / วันธรรมดา / เส้นทางเดินทาง" value="${escapeHtml(item.detail)}"></label>
      <div class="calc-grid">
        ${type.quantity ? `<label>${type.quantity}<input class="quantity" type="number" min="0" step="any" placeholder="0" value="${escapeHtml(item.quantity)}"></label>` : ''}
        ${type.time ? `<label>${type.time}<input class="times" type="number" min="0" step="${type.minutes ? '1' : 'any'}" placeholder="0" value="${escapeHtml(item.times)}"></label>` : ''}
        ${type.minutes ? `<label>จำนวนนาที (0–59)<input class="minutes" type="number" min="0" max="59" step="1" placeholder="0" value="${escapeHtml(item.minutes)}"></label>` : ''}
        ${type.days ? `<label>จำนวนวัน<input class="days" type="number" min="0" step="any" placeholder="0" value="${escapeHtml(item.days)}"></label>` : ''}
        <label>${type.rate}<input class="price" type="number" min="0" step="0.01" placeholder="0.00" value="${escapeHtml(item.price)}"></label>
      </div><div class="total-line"><span>ยอดรายการนี้</span><strong class="item-total">${money(itemTotal(item))}</strong></div>
    </div></div>`;
    card.querySelector('.category').onchange = (event) => { item.category = event.target.value; item.quantity = ''; item.times = ''; item.days = ''; item.minutes = ''; item.price = ''; renderItems(); };
    card.querySelector('.detail').oninput = (event) => { item.detail = event.target.value; };
    for (const key of ['quantity', 'times', 'days', 'minutes', 'price']) {
      const input = card.querySelector('.' + key);
      if (input) input.oninput = (event) => { item[key] = event.target.value; updateTotals(); };
    }
    card.querySelector('.remove').onclick = () => { items.splice(index, 1); renderItems(); };
    host.append(card);
  });
  updateTotals();
}

function updateTotals() {
  let total = 0;
  document.querySelectorAll('.budget-row').forEach((card, index) => {
    const amount = itemTotal(items[index]);
    card.querySelector('.item-total').textContent = money(amount);
    total += amount;
  });
  $('#grand').textContent = money(total);
}

$('#addItem').onclick = () => { items.push(newItem()); renderItems(); };
async function api(url, method = 'GET', body) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'เกิดข้อผิดพลาด');
  return data;
}

$('#form').onsubmit = async (event) => {
  event.preventDefault();
  if (!items.length) return $('#formStatus').textContent = 'กรุณาเพิ่มรายการค่าใช้จ่าย';
  for (const item of items) {
    const type = categories[item.category];
    if (item.price === '' || (type.quantity && item.quantity === '') || (type.time && item.times === '') || (type.days && item.days === '') || (type.minutes && (Number(item.minutes || 0) < 0 || Number(item.minutes || 0) > 59 || !Number.isInteger(Number(item.minutes || 0))))) {
      $('#formStatus').textContent = 'กรุณากรอกจำนวนและอัตราให้ครบทุกรายการ';
      return;
    }
  }
  const data = Object.fromEntries(new FormData(event.target));
  data.items = items.map((item) => ({ name: categories[item.category].title + (item.detail.trim() ? ' — ' + item.detail.trim() : ''), factors: itemFactors(item) }));
  $('#submit').disabled = true;
  $('#formStatus').textContent = 'กำลังส่งข้อมูล...';
  try {
    const result = await api('/api/submissions', 'POST', data);
    $('#formStatus').textContent = 'ส่งโครงการสำเร็จ รหัส ' + result.id + ' รวม ' + money(result.total);
    event.target.reset();
    items = [newItem()];
    renderItems();
  } catch (error) {
    $('#formStatus').textContent = 'ส่งไม่สำเร็จ: ' + error.message;
  } finally {
    $('#submit').disabled = false;
  }
};


renderItems();

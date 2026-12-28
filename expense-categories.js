const categories = {
  speaker: { title: 'ค่าวิทยากร', quantity: 'จำนวนคน', time: 'จำนวนชั่วโมง', minutes: true, rate: 'อัตรา (บาท/คน/ชั่วโมง)', unit: 'คน', timeUnit: 'ชั่วโมง' },
  speakerMeal: { title: 'ค่าเลี้ยงรับรอง', quantity: 'จำนวนคน', rate: 'อัตรา (บาท/คน)', unit: 'คน', defaultRate: 300 },
  souvenir: { title: 'ค่าของที่ระลึก', quantity: 'จำนวนคน', rate: 'อัตรา (บาท/คน)', unit: 'คน', defaultRate: 2000 },
  speakerTravel: { title: 'ค่าเดินทางวิทยากร', quantity: 'ระยะทาง (กิโลเมตร)', rate: 'อัตรา (บาท/กิโลเมตร)', unit: 'กิโลเมตร' },
  meeting: { title: 'ค่าเบี้ยประชุม', quantity: 'จำนวนคน', time: 'จำนวนครั้ง', rate: 'อัตรา (บาท/คน/ครั้ง)', unit: 'คน', timeUnit: 'ครั้ง' },
  allowance: { title: 'ค่าเบี้ยเลี้ยง', quantity: 'จำนวนคน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คน/วัน)', unit: 'คน', timeUnit: 'วัน', defaultRate: 240 },
  food: { title: 'ค่าอาหาร', quantity: 'จำนวนคน', time: 'จำนวนมื้อ/วัน', days: true, rate: 'อัตรา (บาท/คน/มื้อ)', unit: 'คน', timeUnit: 'มื้อ/วัน' },
  snack: { title: 'ค่าอาหารว่างและเครื่องดื่ม', quantity: 'จำนวนคน', time: 'จำนวนมื้อ/วัน', days: true, rate: 'อัตรา (บาท/คน/มื้อ)', unit: 'คน', timeUnit: 'มื้อ/วัน' },
  driver: { title: 'เงินสมทบพนักงาน', quantity: 'จำนวนคน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คน/วัน)', unit: 'คน', timeUnit: 'วัน' },
  lodging: { title: 'ค่าที่พัก', quantity: 'จำนวนคน', time: 'จำนวนคืน', rate: 'อัตรา (บาท/คน/คืน)', unit: 'คน', timeUnit: 'คืน' },
  fuel: { title: 'ค่าน้ำมันเชื้อเพลิง', quantity: 'จำนวนคัน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คัน/วัน)', unit: 'คัน', timeUnit: 'วัน' },
  van: { title: 'ค่าเช่าเหมารถตู้พร้อมน้ำมันเชื้อเพลิง', quantity: 'จำนวนคัน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คัน/วัน)', unit: 'คัน', timeUnit: 'วัน' },
  bus: { title: 'ค่าเช่าเหมารถบัสพร้อมน้ำมันเชื้อเพลิง', quantity: 'จำนวนคัน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คัน/วัน)', unit: 'คัน', timeUnit: 'วัน' },
  airfare: { title: 'ค่าบัตรโดยสารเครื่องบิน', quantity: 'จำนวนคน', rate: 'ราคาต่อคน (บาท/คน)', unit: 'คน', route: true },
  registration: { title: 'ค่าลงทะเบียน', quantity: 'จำนวนคน', rate: 'อัตรา (บาท/คน)', unit: 'คน' },
  overtime: { title: 'ค่าปฏิบัติงานนอกเวลาราชการ', quantity: 'จำนวนคน', time: 'จำนวนวัน', rate: 'อัตรา (บาท/คน/วัน · วันธรรมดา)', unit: 'คน', timeUnit: 'วัน', defaultRate:200 },
  poster: { title: 'ค่าจ้างเหมาทำโปสเตอร์', rate: 'จำนวนเงิน (บาท)' },
  materials: { title: 'ค่าวัสดุ', rate: 'จำนวนเงิน (บาท)' },
  other: { title: 'ค่าอื่น ๆ', rate: 'จำนวนเงิน (บาท)' }
};

function expenseType(item) {
  if(item.category === 'souvenir' && item.souvenirUnit === 'place') return {...categories.souvenir,quantity:'จำนวนสถานที่',rate:'อัตรา (บาท/สถานที่)',unit:'สถานที่'};
  if(item.category === 'overtime' && item.dayType === 'holiday') return {...categories.overtime,rate:'อัตรา (บาท/คน/วัน · วันเสาร์–อาทิตย์/วันหยุดนักขัตฤกษ์)',defaultRate:420};
  if(item.category !== 'allowance' || item.billingUnit !== 'meal') return categories[item.category];
  return {...categories[item.category], time:'จำนวนมื้อ', timeUnit:'มื้อ', days:false, rate:'อัตรา (บาท/คน/มื้อ)', defaultRate:80};
}

document.addEventListener('focusout', event => {
  const input = event.target;
  if(input.tagName !== 'INPUT' || input.type !== 'number' || input.value === '' || !input.validity.valid) return;
  input.dataset.numericValue = input.value;
  input.type = 'text';
  input.value = new Intl.NumberFormat('th-TH', {maximumFractionDigits:10}).format(Number(input.dataset.numericValue));
});
document.addEventListener('focusin', event => {
  const input = event.target;
  if(input.dataset?.numericValue === undefined) return;
  input.value = input.dataset.numericValue;
  input.type = 'number';
  delete input.dataset.numericValue;
});
document.addEventListener('submit', event => {
  event.target.querySelectorAll('input[data-numeric-value]').forEach(input => {
    input.value = input.dataset.numericValue;
    input.type = 'number';
    delete input.dataset.numericValue;
  });
}, true);

const $ = (selector) => document.querySelector(selector);
const money = (number) => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(number || 0) + ' บาท';
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

const numberText = value => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 10 }).format(Number(value) || 0);
const amountText = value => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
const expenseName = value => escapeHtml(value).replace(/\r?\n/g, '<br>').replace(/([^>])\s+(ช่วงที่ \d+)/g, '$1<br>$2').replace(/\b\d{4,}(?:\.\d+)?\b/g, value => numberText(value));
async function api(url, method = 'GET', body) {
  const response = await fetch(url, { cache: 'no-store', method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'เกิดข้อผิดพลาด');
  return data;
}

let currentProjects = [];
let currentFiscalYear = 2570;
let activeManagementYear;
let compareYearA;
let compareYearB;
function showProjects(projects) {
  currentProjects = projects;
  $('#loginBox').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  refreshYearChoices(projects);
  const visible = projects.filter(project => Number(project.fiscalYear || 2570) === activeManagementYear);
  $('#metricCount').textContent = String(visible.length);
  const total = visible.reduce((sum, project) => sum + Number(project.total || 0), 0);
  $('#metricTotal').textContent = money(total);
  const remaining = 178 * 50000 - total;
  $('#metricRemaining').textContent = money(remaining);
  $('#metricRemaining').className = remaining < 0 ? 'budget-negative' : 'budget-positive';
  $('#balanceLabel').textContent = remaining < 0 ? 'เกินวงเงินงบประมาณ' : 'งบประมาณคงเหลือ';
  const host = $('#projectRows');
  host.replaceChildren();
  visible.slice().sort((a, b) => String(a.id).localeCompare(String(b.id), 'th', { numeric: true })).forEach((project) => {
    const row = document.createElement('tr');
    row.className = 'clickable';
    row.innerHTML = `<td><b>${escapeHtml(project.id)}</b></td><td>${escapeHtml(new Date(project.submittedAt).toLocaleDateString('th-TH'))}</td><td><b>${escapeHtml(project.name)}</b></td><td>${escapeHtml(project.type)}</td><td>${escapeHtml(project.proposer)}</td><td class="right"><b>${amountText(project.total)}</b></td><td><span class="pill ${project.status === 'อนุมัติแล้ว' ? 'approval-green' : 'approval-pending'}">${escapeHtml(project.status === 'อนุมัติแล้ว' ? project.status : 'รออนุมัติ')}</span>${project.status === 'อนุมัติแล้ว' && project.approvedAt ? '<small class="approval-date">อนุมัติเมื่อ ' + escapeHtml(dateTime(project.approvedAt)) + ' น.</small>' : ''}</td>`;
    row.tabIndex = 0;
    row.onclick = () => showDetail(project);
    row.onkeydown = event => { if (event.key === 'Enter') showDetail(project); };
    host.append(row);
  });
  $('#detail').classList.add('hidden');
  renderResponsibilities(visible);
  renderProgress(visible);
  renderComparison(projects);
}
async function loadProjects() {
  try { const data=await api('/api/submissions');currentFiscalYear=Number(data.currentFiscalYear)||2570;activeManagementYear??=currentFiscalYear;showProjects(data.rows); }
  catch (error) {
    $('#loginBox').classList.remove('hidden');
    $('#dashboard').classList.add('hidden');
    if (error.message !== 'กรุณาเข้าสู่ระบบผู้ดูแล') $('#loginStatus').textContent = error.message;
  }
}
function refreshYearChoices(projects){
  const years=[...new Set([2570,currentFiscalYear,currentFiscalYear+1,Math.max(2570,currentFiscalYear-1),...projects.map(project=>Number(project.fiscalYear)||2570)])].filter(year=>year<=2600).sort((a,b)=>a-b);
  activeManagementYear??=currentFiscalYear;
  compareYearA??=(currentFiscalYear===2570?2570:currentFiscalYear-1);
  compareYearB??=(currentFiscalYear===2570?2571:currentFiscalYear);
  for(const [id,selected] of [['managementYear',activeManagementYear],['compareYearA',compareYearA],['compareYearB',compareYearB]]){
    const select=$('#'+id);
    select.innerHTML=years.map(year=>'<option value="'+year+'">'+year+'</option>').join('');
    select.value=String(selected);
  }
  $('#currentFiscalYear').value=String(currentFiscalYear);
}
function renderComparison(projects){
  const a=Number($('#compareYearA').value),b=Number($('#compareYearB').value);
  compareYearA=a;compareYearB=b;
  const first=projects.filter(project=>Number(project.fiscalYear||2570)===a),second=projects.filter(project=>Number(project.fiscalYear||2570)===b);
  const sum=rows=>rows.reduce((total,project)=>total+Number(project.total||0),0);
  const totalA=sum(first),totalB=sum(second),hasBoth=first.length>0&&second.length>0&&a!==b;
  $('#compareLabelA').textContent='ปีงบประมาณ '+a;
  $('#compareLabelB').textContent='ปีงบประมาณ '+b;
  $('#compareTotalA').textContent=money(totalA);
  $('#compareTotalB').textContent=money(totalB);
  const difference=$('#compareDifference');
  difference.textContent=hasBoth?(totalB-totalA>0?'+':'')+money(totalB-totalA):'—';
  difference.className=hasBoth?(totalB-totalA<0?'compare-decrease':'compare-increase'):'';
  $('#compareStatus').textContent=a===b?'กรุณาเลือกคนละปีเพื่อเปรียบเทียบ':!hasBoth?'ยังไม่มีข้อมูลครบทั้งสองปี จึงยังไม่คำนวณผลต่าง':'';
  for(const [id,year] of [['compareHeadA',a],['compareHeadB',b],['compareProjectHeadA',a],['compareProjectHeadB',b]])$('#'+id).textContent='ปี '+year+' · จำนวน / งบประมาณ (บาท)';
  const types=[['ทั้งหมด',null],['โครงการเดิม','เดิม'],['โครงการใหม่','ใหม่']];
  $('#compareTypes').innerHTML=types.map(([label,type])=>{
    const left=type?first.filter(project=>project.type===type):first,right=type?second.filter(project=>project.type===type):second;
    const amountA=sum(left),amountB=sum(right),delta=amountB-amountA;
    return '<tr><th>'+label+'</th><td>'+left.length+' โครงการ · '+amountText(amountA)+'</td><td>'+right.length+' โครงการ · '+amountText(amountB)+'</td><td class="right '+(hasBoth?(delta<0?'compare-decrease':'compare-increase'):'')+'">'+(hasBoth?(delta>0?'+':'')+amountText(delta):'—')+'</td></tr>';
  }).join('');
  const grouped=rows=>{const map=new Map();rows.forEach(project=>{const key=String(project.name||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('th-TH');const previous=map.get(key)||{name:project.name,total:0,count:0};previous.total+=Number(project.total||0);previous.count++;map.set(key,previous)});return map};
  const oldProjects=grouped(first),newProjects=grouped(second),common=[...oldProjects.keys()].filter(key=>newProjects.has(key));
  $('#compareProjects').innerHTML=common.map(key=>{const old=oldProjects.get(key),latest=newProjects.get(key),delta=latest.total-old.total;return '<tr><td>'+escapeHtml(latest.name)+'</td><td>'+old.count+' โครงการ · '+amountText(old.total)+'</td><td>'+latest.count+' โครงการ · '+amountText(latest.total)+'</td><td class="right '+(delta<0?'compare-decrease':'compare-increase')+'">'+(delta>0?'+':'')+amountText(delta)+'</td></tr>'}).join('')||'<tr><td colspan="4" class="compare-empty">ยังไม่มีโครงการชื่อเดียวกันในสองปีที่เลือก</td></tr>';
}
function switchAdminView(comparison){
  $('#managementPanel').classList.toggle('hidden',comparison);
  $('#comparisonPanel').classList.toggle('hidden',!comparison);
  $('#manageTab').classList.toggle('active',!comparison);
  $('#compareTab').classList.toggle('active',comparison);
  $('#manageTab').classList.toggle('secondary',comparison);
  $('#compareTab').classList.toggle('secondary',!comparison);
  if(comparison)renderComparison(currentProjects);
}
$('#manageTab').onclick=()=>switchAdminView(false);
$('#compareTab').onclick=()=>switchAdminView(true);
$('#managementYear').onchange=event=>{activeManagementYear=Number(event.target.value);showProjects(currentProjects)};
$('#compareYearA').onchange=()=>renderComparison(currentProjects);
$('#compareYearB').onchange=()=>renderComparison(currentProjects);
$('#saveFiscalYear').onclick=async()=>{
  const year=Number($('#currentFiscalYear').value),status=$('#fiscalStatus');
  if(!Number.isInteger(year)||year<2570||year>2600){status.textContent='กรุณาระบุปีงบประมาณ 2570–2600';return}
  const button=$('#saveFiscalYear');button.disabled=true;status.textContent='กำลังบันทึกปีงบประมาณ…';
  try{const result=await api('/api/submissions?action=fiscalYear','PATCH',{year});currentFiscalYear=result.currentFiscalYear;activeManagementYear=currentFiscalYear;showProjects(currentProjects);status.textContent='เปิดรับโครงการปีงบประมาณ '+year+' เรียบร้อยแล้ว'}catch(error){status.textContent=error.message}finally{button.disabled=false}
};
const dateTime = value => new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok'
}).format(new Date(value));

function showDetail(project, editing = false) {
  const detail = $('#detail');
  const approved = project.status === 'อนุมัติแล้ว';
  const canEdit = !approved && Boolean(project.version);
  const editable = canEdit && editing;
  const multi = project.department === 'โครงการจัดหลายกิจกรรม' || project.items.some(item => item.activityName);
  const draft = structuredClone(project.items);
  let activityNumber = 0, previousActivity;
  draft.forEach(item => {
    if (multi) {
      if (item.activityName !== previousActivity) activityNumber++;
      item.activityKey = activityNumber;
      previousActivity = item.activityName;
    }
    item.category = Object.keys(categories).find(key => categories[key].title === item.name) || (String(item.name).startsWith(categories.souvenir.title) ? 'souvenir' : '');
    if(item.category === 'overtime') item.dayType = item.factors.some(f=>f.unit.includes('นักขัตฤกษ์')) ? 'holiday' : 'weekday';
    if(item.category === 'allowance') item.billingUnit = item.factors.some(f => f.unit === 'มื้อ' || f.unit === 'มื้อ/วัน' || f.unit === 'บาท/คน/มื้อ') ? 'meal' : 'day';
    if(item.category === 'souvenir') item.souvenirUnit = item.factors.some(f => f.unit === 'สถานที่') ? 'place' : 'person';
  });
  const categoryFactors = (key, billingUnit = 'day', dayType = 'weekday', souvenirUnit = 'person') => {
    const type = expenseType({category:key,billingUnit,dayType,souvenirUnit}), factors = [];
    if (type.quantity) factors.push({ quantity: '', unit: type.unit });
    if (type.time) factors.push({ quantity: '', unit: type.timeUnit });
    if (type.days) factors.push({ quantity: '', unit: 'วัน' });
    factors.push({ quantity: type.defaultRate ?? '', unit: type.rate.replace('อัตรา (', '').replace('จำนวนเงิน (', '').replace(')', '') });
    return factors;
  };
  let dirty = false;
  const history = (label, by, at) => at ? '<p>' + label + ' ' + escapeHtml(by) + ' · ' + escapeHtml(dateTime(at)) + ' น.</p>' : '';
  detail.classList.remove('hidden');
  detail.innerHTML = '<div class="project-detail-heading"><div><span class="project-detail-id">โครงการ ' + escapeHtml(project.id) + '</span><h2>' + escapeHtml(project.name) + '</h2></div><span class="project-status '+(approved?'is-approved':'is-pending')+'">' + (approved?'อนุมัติแล้ว':'รออนุมัติ') + '</span></div><p class="project-proposer">ผู้เสนอ ' + escapeHtml(project.proposer)
    + ' <span class="project-type">โครงการ' + escapeHtml(project.type) + '</span></p>'
    + history('แก้ไขล่าสุดโดย', project.editedBy, project.editedAt) + history('อนุมัติโดย', project.approvedBy, project.approvedAt)
    + '<div class="project-info-grid">' + [['วัตถุประสงค์', project.objectives], ['กลุ่มเป้าหมาย', project.target], ['ระยะเวลาดำเนินงาน', project.period], ['การจัดโครงการ', project.department]].map(([label,value]) =>
      '<div class="project-info-block"><span class="project-info-label">' + label + '</span><div class="detail-copy">' + escapeHtml(value) + '</div></div>').join('') + '</div>'
    + '<h2 class="expense-section-title">รายละเอียดค่าใช้จ่าย · รหัส ' + escapeHtml(project.id) + '</h2><form id="expenseForm" class="' + (editable ? 'admin-expense-form' : 'admin-expense-readonly') + '"><div class="admin-expense-heading"><table><thead><tr><th>ลำดับ</th>'
    + (multi ? '<th>กิจกรรม</th>' : '') + '<th>รายการ</th><th>วิธีคำนวณ</th><th class="right">จำนวนเงิน (บาท)</th>' + (editable ? '<th></th>' : '')
    + '</tr></thead><tbody id="expenses"></tbody></table></div><div id="expenseTotals"></div><p class="additional-project-notes">หมายเหตุเพิ่มเติม ' + escapeHtml(project.notes || '-')
    + '</p><div class="row-actions">'
    + (editable ? '<button type="button" class="secondary" id="addExpense">เพิ่มรายการ</button>' + (multi ? '<button type="button" class="secondary" id="addAdminActivity">เพิ่มกิจกรรม</button>' : '') + '<button type="submit" class="secondary" id="saveBudget">บันทึกงบ</button><button type="submit" id="approveBudget">บันทึกและอนุมัติ</button>' : '')
    + (approved && project.emailStatus && project.emailStatus !== 'ส่งแล้ว' ? '<button type="submit" id="retryNotice">ส่งอีเมลแจ้งผลอีกครั้ง</button>' : '')
    + '</div><p id="detailStatus" class="status" role="status"></p></form>';
  const form = $('#expenseForm');
  form.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.matches('input, select')) event.preventDefault();
  });
  if(editable){
    const nameInput=document.createElement('input');
    nameInput.id='editProjectName'; nameInput.value=project.name; nameInput.maxLength=200; nameInput.required=true; nameInput.setAttribute('aria-label','ชื่อโครงการ');
    detail.querySelector('.project-detail-heading h2').replaceChildren(nameInput);
    const fields=['objectives','target','period'];
    detail.querySelectorAll('.project-info-block').forEach((block,index)=>{
      if(index>2)return;
      const input=document.createElement(index===2?'input':'textarea');
      input.dataset.projectField=fields[index]; input.value=project[fields[index]]||''; input.required=true;
      input.maxLength=index===0?3000:index===1?500:300;
      input.setAttribute('aria-label',block.querySelector('.project-info-label').textContent);
      block.querySelector('.detail-copy').replaceChildren(input);
    });
    const notes=document.createElement('textarea');
    notes.id='editProjectNotes';notes.value=project.notes||'';notes.maxLength=1000;notes.setAttribute('aria-label','หมายเหตุเพิ่มเติม');
    form.querySelector('.additional-project-notes').append(notes);
  }
  if (canEdit && !editing) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = 'ปรับแก้ไข';
    button.onclick = () => showDetail(project, true);
    form.before(button);
  }
  if (editable) {
    const original = project.originalItems || project.items;
    const comparison = document.createElement('section');
    comparison.className = 'expense-original';
    comparison.innerHTML = '<h3>'+(project.originalItems?'รายการที่เสนอเดิม':'ข้อมูลก่อนเริ่มแก้ไข')+'</h3><div class="table-wrap"><table><thead><tr><th>รายการ</th><th>วิธีคำนวณ</th><th>จำนวนเงิน (บาท)</th></tr></thead><tbody>' + original.map(item => '<tr><td>'+expenseName(item.name)+'</td><td>'+item.factors.map(f=>escapeHtml(numberText(f.quantity)+' '+f.unit)).join(' × ')+'</td><td class="right">'+amountText(item.total)+'</td></tr>').join('')+'</tbody></table></div><p>รวม '+money(original.reduce((sum,item)=>sum+Number(item.total),0))+'</p>';
    const wrapper = document.createElement('div');
    wrapper.className = 'expense-comparison';
    form.before(wrapper);
    wrapper.append(comparison, form);
    const heading = document.createElement('h3');
    heading.textContent = 'รายการล่าสุด';
    form.prepend(heading);
  }
  const disabled = !canEdit && !approved;
  if (disabled) $('#detailStatus').textContent = 'ระบบอนุมัติยังเชื่อมต่อไม่ได้';

  const subtotal = item => item.factors.reduce((value, factor) => value * Number(factor.quantity), 1);
  const input = (label, field, value, extra = '') => '<input aria-label="' + label + '" data-field="' + field + '" value="' + escapeHtml(value) + '" ' + extra + '>';
  function renderTotals() {
    const groups = new Map();
    draft.forEach((item, index) => {
      const total = subtotal(item);
      form.querySelector('[data-total="' + index + '"]').textContent = amountText(total);
      if (multi) {
        const group = groups.get(item.activityKey) || { name: item.activityName, total: 0 };
        group.name = item.activityName;
        group.total += total;
        groups.set(item.activityKey, group);
      }
    });
    groups.forEach((group, key) => {
      const amount = form.querySelector('[data-activity-total="' + key + '"]');
      if (amount) amount.textContent = money(group.total);
    });
    $('#expenseTotals').innerHTML = '<div class="project-grand-total"><span>รวมทั้งโครงการ</span><strong>' + money(draft.reduce((sum, item) => sum + subtotal(item), 0)) + '</strong><small>ถัวเฉลี่ยทุกรายการ</small></div>';
  }
  function renderItems() {
    $('#expenses').innerHTML = draft.map((item, index) => {
      const activityOrder = multi ? [...new Set(draft.map(row => row.activityKey))].indexOf(item.activityKey) + 1 : 0;
      const itemOrder = multi ? draft.slice(0, index).filter(row => row.activityKey === item.activityKey).length + 1 : index + 1;
      const activityHeader = editable && multi && (index === 0 || item.activityKey !== draft[index - 1].activityKey)
        ? '<tr class="admin-activity-header"><td><label>กิจกรรมที่ ' + activityOrder + ' · ชื่อกิจกรรม<input data-activity-name="' + item.activityKey + '" value="' + escapeHtml(item.activityName) + '" required maxlength="150"></label><div><button type="button" class="secondary" data-action="addActivityItem" data-activity-key="' + item.activityKey + '">เพิ่มรายการในกิจกรรม</button><button type="button" class="danger" data-action="removeActivity" data-activity-key="' + item.activityKey + '">ลบกิจกรรม</button></div></td></tr>' : '';
      const activityFooter = multi && (index === draft.length - 1 || item.activityKey !== draft[index + 1].activityKey)
        ? editable
          ? '<tr class="admin-activity-subtotal"><td><span>รวมกิจกรรมที่ ' + activityOrder + '</span><strong data-activity-total="' + item.activityKey + '"></strong></td></tr>'
          : '<tr class="admin-readonly-subtotal"><td colspan="4">รวมกิจกรรมที่ ' + activityOrder + '</td><td class="right" data-activity-total="' + item.activityKey + '"></td></tr>'
        : '';
      const dayChoice = editable && item.category === 'overtime' ? '<label>ประเภทวัน<select data-day-type><option value="weekday" '+(item.dayType!=='holiday'?'selected':'')+'>วันธรรมดา</option><option value="holiday" '+(item.dayType==='holiday'?'selected':'')+'>วันเสาร์–อาทิตย์/วันหยุดนักขัตฤกษ์</option></select></label>' : '';
      const billing = editable && item.category === 'allowance' ? '<label>หน่วยคำนวณ<select data-billing><option value="day" '+(item.billingUnit!=='meal'?'selected':'')+'>วัน</option><option value="meal" '+(item.billingUnit==='meal'?'selected':'')+'>มื้อ</option></select></label>' : '';
      const souvenir = editable && item.category === 'souvenir' ? '<label>คิดตาม<select data-souvenir-unit><option value="person" '+(item.souvenirUnit!=='place'?'selected':'')+'>คน</option><option value="place" '+(item.souvenirUnit==='place'?'selected':'')+'>สถานที่</option></select></label>' : '';
      const names = !editable && multi ? [['activityName', 'ชื่อกิจกรรม', 150], ['name', 'ชื่อรายการค่าใช้จ่าย', 300]] : [['name', 'ชื่อรายการค่าใช้จ่าย', 300]];
      const nameCells = names.map(([field, label, max]) =>
        '<td>' + (editable ? (field === 'name' ? '<select aria-label="ประเภทรายการ" data-category><option value="">เลือกประเภทค่าใช้จ่าย</option>' + Object.entries(categories).map(([key,type]) => '<option value="'+key+'" '+(item.category===key?'selected':'')+'>'+escapeHtml(type.title)+'</option>').join('')+'</select>' : '') + input(label, field, item[field], 'required maxlength="' + max + '"') : (field === 'name' ? expenseName(item[field]) : escapeHtml(item[field]))) + '</td>').join('');
      const factors = editable ? item.factors.map((factor, position) =>
        factor.unit === 'ชั่วโมง' && categories[item.category]?.minutes ?
        '<div class="expense-factor" data-factor="'+position+'"><label>ชั่วโมง'+input('จำนวนชั่วโมง','wholeHours',Math.floor(Number(factor.quantity)||0),'type="number" required min="0" step="1"')+'</label><label>นาที<select data-field="halfMinutes" aria-label="นาที"><option value="0" '+(Number(factor.quantity)%1===0?'selected':'')+'>0 นาที</option><option value="30" '+(Number(factor.quantity)%1===0.5?'selected':'')+'>30 นาที</option></select></label></div>' :
        '<label class="expense-factor" data-factor="' + position + '"><span>' + escapeHtml(factor.unit) + '</span>' +
        input('จำนวน '+factor.unit, 'quantity', factor.quantity, 'type="number" required min="0" step="any"') + '</label>').join('')
        : item.factors.map(factor => escapeHtml(numberText(factor.quantity) + ' ' + factor.unit)).join(' × ');
      return activityHeader + '<tr class="admin-budget-row" data-row="' + index + '"><td class="admin-row-number">' + itemOrder + '</td>' + nameCells + '<td class="admin-calculation">' + dayChoice + billing + souvenir + factors
        + '</td><td class="right" data-total="' + index + '"></td>'
        + (editable ? '<td class="admin-remove"><button type="button" class="danger" data-action="removeItem" aria-label="ลบรายการ">×</button></td>' : '') + '</tr>' + activityFooter;
    }).join('');
    renderTotals();
  }
  form.onchange = event => {
    if(event.target.hasAttribute('data-day-type')) {
      const item = draft[Number(event.target.closest('[data-row]').dataset.row)];
      item.dayType = event.target.value;
      const people = item.factors[0].quantity;
      const days = item.factors.find(f=>f.unit==='วัน')?.quantity || '';
      item.factors = categoryFactors('overtime', 'day', item.dayType);
      item.factors[0].quantity = people; item.factors[1].quantity = days;
      dirty = true; renderItems(); return;
    }
    if(event.target.hasAttribute('data-billing')) {
      const item = draft[Number(event.target.closest('[data-row]').dataset.row)];
      item.billingUnit = event.target.value;
      const people = item.factors[0].quantity;
      item.factors = categoryFactors(item.category, item.billingUnit);
      item.factors[0].quantity = people;
      dirty = true; renderItems(); return;
    }
    if(event.target.hasAttribute('data-souvenir-unit')) {
      const item = draft[Number(event.target.closest('[data-row]').dataset.row)];
      const quantity = item.factors[0].quantity;
      const rate = item.factors.at(-1).quantity;
      item.souvenirUnit = event.target.value;
      item.factors = categoryFactors('souvenir', 'day', 'weekday', item.souvenirUnit);
      item.factors[0].quantity = quantity;
      item.factors[1].quantity = rate;
      dirty = true; renderItems(); return;
    }
    if (!event.target.hasAttribute('data-category') || !event.target.value) return;
    const item = draft[Number(event.target.closest('[data-row]').dataset.row)];
    item.category = event.target.value;
    item.name = categories[item.category].title;
    item.factors = categoryFactors(item.category);
    dirty = true;
    renderItems();
  };
  form.oninput = event => {
    if (event.target.hasAttribute('data-activity-name')) {
      const key = Number(event.target.dataset.activityName);
      draft.filter(item => item.activityKey === key).forEach(item => { item.activityName = event.target.value; });
      dirty = true;
      renderTotals();
      return;
    }
    const field = event.target.dataset.field;
    if (!field) return;
    const item = draft[Number(event.target.closest('[data-row]').dataset.row)];
    const factor = event.target.closest('[data-factor]');
    const target = factor ? item.factors[Number(factor.dataset.factor)] : item;
    if (field === 'wholeHours' || field === 'halfMinutes') {
      const box = event.target.closest('[data-factor]');
      target.quantity = Number(box.querySelector('[data-field="wholeHours"]').value) + Number(box.querySelector('[data-field="halfMinutes"]').value) / 60;
    } else target[field] = event.target.value;
    dirty = true;
    renderTotals();
  };
  form.onclick = event => {
    const button = event.target.closest('button');
    if (!editable || !button || button.type !== 'button') return;
    if (button.id === 'addExpense') {
      if (draft.length >= 200) return;
      const last = draft.at(-1);
      draft.push({ category: 'speaker', name: categories.speaker.title, activityName: multi ? last?.activityName || '' : '', activityKey: multi ? (last ? last.activityKey : ++activityNumber) : undefined, factors: categoryFactors('speaker') });
    } else if (button.id === 'addAdminActivity') {
      if (draft.length >= 200) return;
      draft.push({ category: 'speaker', name: categories.speaker.title, activityName: '', activityKey: ++activityNumber, factors: categoryFactors('speaker') });
    } else if (button.dataset.action === 'addActivityItem') {
      if (draft.length >= 200) return;
      const key = Number(button.dataset.activityKey), end = draft.findLastIndex(item => item.activityKey === key);
      draft.splice(end + 1, 0, { category: 'speaker', name: categories.speaker.title, activityName: draft[end].activityName, activityKey: key, factors: categoryFactors('speaker') });
    } else if (button.dataset.action === 'removeActivity') {
      const key = Number(button.dataset.activityKey);
      for (let i = draft.length - 1; i >= 0; i--) if (draft[i].activityKey === key) draft.splice(i, 1);
    } else {
      const index = Number(button.closest('[data-row]').dataset.row);
      if (button.dataset.action === 'removeItem') draft.splice(index, 1);
    }
    dirty = true;
    renderItems();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (!['saveBudget', 'approveBudget', 'retryNotice'].includes(event.submitter?.id)) return;
    if (disabled || (!editable && event.submitter?.id !== 'retryNotice')) return;
    const approve = event.submitter?.id === 'approveBudget' || approved;
    if (!draft.length && (!approve || dirty)) {
      $('#detailStatus').textContent = 'กรุณาเพิ่มรายการค่าใช้จ่ายอย่างน้อย 1 รายการ';
      return;
    }
    const controls = [...form.elements];
    controls.forEach(control => control.disabled = true);
    const status = form.querySelector('#detailStatus');
    status.textContent = approve ? 'กำลังดำเนินการอนุมัติและแจ้งผล…' : 'กำลังบันทึก…';
    try {
      const result = await api('/api/submissions', 'PATCH', {
        id: project.id, version: project.version, approve,
        projectChanges: editable ? {name:$('#editProjectName').value,objectives:detail.querySelector('[data-project-field="objectives"]').value,target:detail.querySelector('[data-project-field="target"]').value,period:detail.querySelector('[data-project-field="period"]').value,notes:$('#editProjectNotes').value} : undefined,
        items: !approved && (dirty || !approve) ? draft : null
      });
      const dialog = $('#reviewDialog');
      $('#reviewTitle').textContent = result.approved ? 'บันทึกและอนุมัติเรียบร้อยแล้ว' : 'บันทึกงบเรียบร้อยแล้ว';
      $('#reviewMessage').textContent = result.approved
        ? (result.emailSent ? 'ส่งอีเมลแจ้งผู้เสนอโครงการแล้ว' : 'ส่งอีเมลแจ้งผลไม่สำเร็จ · ' + result.emailWarning)
        : 'โครงการยังอยู่ในสถานะรออนุมัติ';
      dialog.showModal();
      try {
        const updated = result.project ? currentProjects.map(row => row.id === project.id ? result.project : row) : (await api('/api/submissions')).rows;
        showProjects(updated);
        const current = updated.find(row => row.id === project.id);
        if (current) showDetail(current);
      } catch (error) {
        status.textContent = 'โหลดข้อมูลล่าสุดไม่สำเร็จ กรุณารีเฟรชหน้า · ' + error.message;
      }
    } catch (error) {
      status.textContent = error.message;
      controls.forEach(control => control.disabled = false);
    }
  };
  renderItems();
  detail.scrollIntoView({ behavior: 'smooth' });
}
$('#login').onclick = async () => {
  try { await api('/api/submissions?action=login', 'POST', { password: $('#password').value }); $('#password').value = ''; $('#loginStatus').textContent = ''; await loadProjects(); }
  catch (error) { $('#loginStatus').textContent = error.message; }
};
$('#logout').onclick = async () => {
  try { await api('/api/submissions?action=logout', 'POST'); } catch {}
  $('#dashboard').classList.add('hidden');
  $('#loginBox').classList.remove('hidden');
};

loadProjects();

let responsibilityPeople;
function renderProgress(projects){
  const host=$('#progressRows');if(!host)return;
  host.replaceChildren();
  const statuses=['ยังไม่ถึงระยะเวลาดำเนินการ','ขออนุมัติโครงการแล้ว','อยู่ในระหว่างดำเนินการ','สิ้นสุดโครงการแล้ว'];
  projects.slice().sort((a,b)=>Number(a.id)-Number(b.id)).forEach(project=>{
    const row=document.createElement('tr'),balance=()=>Number(project.total||0)-Number(project.disbursed||0);
    row.innerHTML='<td><b>'+escapeHtml(project.id)+'</b></td><td>'+escapeHtml(project.name)+'</td><td><select aria-label="สถานะดำเนินงานโครงการ '+escapeHtml(project.id)+'">'+statuses.map(status=>'<option value="'+status+'" '+(status===(project.progressStatus||statuses[0])?'selected':'')+'>'+status+'</option>').join('')+'</select></td><td><input type="number" min="0" step="0.01" aria-label="ยอดเบิกจ่ายโครงการ '+escapeHtml(project.id)+'" value="'+Number(project.disbursed||0)+'"></td><td class="right" data-balance>'+amountText(balance())+'</td><td><button type="button">บันทึก</button></td>';
    const select=row.querySelector('select'),input=row.querySelector('input'),button=row.querySelector('button'),balanceCell=row.querySelector('[data-balance]');
    input.oninput=()=>{balanceCell.textContent=amountText(Number(project.total||0)-Number(input.value||0));balanceCell.classList.toggle('budget-negative',Number(input.value)>Number(project.total||0))};
    button.onclick=async()=>{
      button.disabled=true;$('#progressStatus').textContent='กำลังบันทึกโครงการ '+project.id+'…';
      try{
        const result=await api('/api/submissions?action=progress','PATCH',{id:project.id,progressStatus:select.value,disbursed:Number(input.value),previousStatus:project.progressStatus||statuses[0],previousDisbursed:Number(project.disbursed||0)});
        project.progressStatus=result.progressStatus;project.disbursed=result.disbursed;$('#progressStatus').textContent='บันทึกโครงการ '+project.id+' เรียบร้อยแล้ว';
      }catch(error){$('#progressStatus').textContent=error.message}finally{button.disabled=false}
    };
    host.append(row);
  });
}
async function renderResponsibilities(projects){
  const host=$('#responsibilityRows');
  host.replaceChildren();
  try{
    responsibilityPeople ||= await fetch('/proposers.json').then(response=>response.json());
    projects.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id),'th',{numeric:true})).forEach(project=>{
      const card=document.createElement('article');card.className='responsibility-project';
      card.innerHTML='<div class="responsibility-head"><span>โครงการ '+escapeHtml(project.id)+'</span><h3>'+escapeHtml(project.name)+'</h3></div><p class="responsibility-main"><span>ผู้รับผิดชอบหลัก</span><strong>'+escapeHtml(project.proposer)+'</strong></p><div class="responsibility-inputs"></div>';
      const fields=card.querySelector('.responsibility-inputs');
      const inputs=[];
      for(let index=0;index<4;index++){
        const label=document.createElement('label'),input=document.createElement('input'),list=document.createElement('datalist');
        label.textContent='ผู้ร่วมรับผิดชอบ '+(index+1);
        list.id='responsible-'+project.id+'-'+index;
        input.setAttribute('list',list.id);input.setAttribute('aria-label','ผู้ร่วมรับผิดชอบ '+(index+1));input.placeholder='พิมพ์ชื่ออย่างน้อย 3 ตัวอักษร';input.autocomplete='off';input.value=project.assistants?.[index]||'';
        input.oninput=()=>{
          const query=input.value.trim().toLocaleLowerCase('th-TH');list.replaceChildren();
          if(query.length<3)return;
          responsibilityPeople.filter(person=>person.name.toLocaleLowerCase('th-TH').includes(query)).slice(0,10).forEach(person=>{
            const option=document.createElement('option');option.value=person.name;list.append(option);
          });
        };
        inputs.push(input);label.append(input,list);fields.append(label);
      }
      const actions=document.createElement('div'),button=document.createElement('button');actions.className='responsibility-actions';
      button.textContent='บันทึก';button.type='button';
      button.onclick=async()=>{
        const assistants=inputs.map(input=>input.value.trim());
        if(assistants.some(name=>name&&!responsibilityPeople.some(person=>person.name===name))){$('#responsibilityStatus').textContent='กรุณาเลือกชื่อจากรายการค้นหา';return;}
        button.disabled=true;
        try{
          const result=await api('/api/submissions?action=responsibilities','PATCH',{id:project.id,assistants,previous:JSON.stringify(project.assistants||[])});
          project.assistants=assistants;
          $('#responsibilityStatus').textContent='บันทึกผู้ร่วมรับผิดชอบโครงการ '+project.id+' เรียบร้อยแล้ว · '+(result.collaborators?.status||'ยังไม่มีการแจ้งอีเมล')+(result.collaborators?.sent?' '+result.collaborators.sent+' คน':'')+(result.collaborators?.warning?' · '+result.collaborators.warning:'');
        }catch(error){$('#responsibilityStatus').textContent=error.message}
        finally{button.disabled=false}
      };
      actions.append(button);card.append(actions);host.append(card);
    });
  }catch(error){$('#responsibilityStatus').textContent='โหลดรายชื่อไม่สำเร็จ '+error.message}
}

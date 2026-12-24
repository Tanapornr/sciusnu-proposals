const $ = (selector) => document.querySelector(selector);
const money = (number) => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(number || 0) + ' บาท';
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);


let demoMode = false;
async function api(url, method = 'GET', body) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'เกิดข้อผิดพลาด');
  return data;
}

const demoProjects = [
  { id: 'ตัวอย่าง-1', submittedAt: '2026-12-24T00:00:00Z', name: 'โครงการทัศนศึกษา', type: 'เดิม', objectives: 'เปิดประสบการณ์การเรียนรู้นอกห้องเรียน', target: 'นักเรียน 60 คน', period: 'ตัวอย่าง', proposer: 'ข้อมูลตัวอย่าง', department: 'SCIUS NU', total: 32100, items: [{ name: 'ค่าเบี้ยเลี้ยงนักเรียน', factors: [{ quantity: 80, unit: 'บาท' }, { quantity: 60, unit: 'คน' }, { quantity: 6, unit: 'มื้อ' }], total: 28800 }, { name: 'ค่าวัสดุ อุปกรณ์การแสดง', factors: [{ quantity: 3300, unit: 'บาท' }], total: 3300 }], notes: 'ข้อมูลตัวอย่าง', status: 'ตัวอย่าง' },
  { id: 'ตัวอย่าง-2', submittedAt: '2026-12-24T00:00:00Z', name: 'โครงการค่ายวิทยาศาสตร์', type: 'ใหม่', objectives: 'พัฒนาทักษะวิทยาศาสตร์', target: 'นักเรียน', period: 'ตัวอย่าง', proposer: 'ข้อมูลตัวอย่าง', department: 'SCIUS NU', total: 50000, items: [{ name: 'ค่าใช้จ่ายกิจกรรม', factors: [{ quantity: 50000, unit: 'บาท' }], total: 50000 }], notes: '', status: 'ตัวอย่าง' }
];

function showProjects(projects, demo) {
  demoMode = demo;
  $('#loginBox').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  $('#metricCount').textContent = String(projects.length);
  const total = projects.reduce((sum, project) => sum + Number(project.total || 0), 0);
  $('#metricTotal').textContent = money(total);
  $('#metricAverage').textContent = money(projects.length ? total / projects.length : 0);
  const host = $('#projectRows');
  host.replaceChildren();
  projects.slice().reverse().forEach((project) => {
    const row = document.createElement('tr');
    row.className = 'clickable';
    row.innerHTML = `<td><b>${escapeHtml(project.id)}</b></td><td>${escapeHtml(new Date(project.submittedAt).toLocaleDateString('th-TH'))}</td><td><b>${escapeHtml(project.name)}</b></td><td>${escapeHtml(project.type)}</td><td>${escapeHtml(project.proposer)}</td><td class="right"><b>${money(project.total)}</b></td><td><span class="pill">${escapeHtml(project.status)}</span></td>`;
    row.onclick = () => showDetail(project);
    host.append(row);
  });
  $('#detail').classList.add('hidden');
}
async function loadProjects() {
  try { showProjects((await api('/api/submissions')).rows, false); }
  catch (error) {
    $('#loginBox').classList.remove('hidden');
    $('#dashboard').classList.add('hidden');
    if (error.message !== 'กรุณาเข้าสู่ระบบผู้ดูแล') $('#loginStatus').textContent = error.message;
  }
}
function showDetail(project) {
  const detail = $('#detail');
  detail.classList.remove('hidden');
  const groupNames = [...new Set(project.items.map(item => item.activityName || '').filter(Boolean))];
  const expenseRows = project.items.map((item, index) => {
    const first = item.activityName && project.items.findIndex(row => row.activityName === item.activityName) === index;
    const groupHeader = first ? `<tr class="group-row"><td colspan="${demoMode ? 4 : 5}">กิจกรรม: ${escapeHtml(item.activityName)}</td></tr>` : '';
    const last = item.activityName && project.items.findLastIndex(row => row.activityName === item.activityName) === index;
    const subtotal = last ? `<tr class="subtotal"><td colspan="3">รวมกิจกรรมนี้</td><td class="right">${money(project.items.filter(row => row.activityName === item.activityName).reduce((sum, row) => sum + Number(row.total), 0))}</td>${demoMode ? '' : '<td></td>'}</tr>` : '';
    return groupHeader + `<tr><td>${index + 1}</td><td>${escapeHtml(item.name)}</td><td>${item.factors.map(factor => escapeHtml(factor.quantity) + ' ' + escapeHtml(factor.unit)).join(' × ')}</td><td class="right">${money(item.total)}</td>${demoMode ? '' : `<td><div class="row-actions"><input class="edit-amount" data-index="${index}" type="number" min="0" step="0.01" value="${Number(item.total)}" style="width:130px;margin:0"><button class="save-amount" data-index="${index}" type="button">บันทึก</button></div></td>`}</tr>` + subtotal;
  }).join('');
  detail.innerHTML = `<div class="card-head"><div><h2>${escapeHtml(project.name)}</h2><p>${escapeHtml(project.type)} · ผู้เสนอ ${escapeHtml(project.proposer)} · ${escapeHtml(project.status)}</p></div></div>
    <div class="grid"><div><b>วัตถุประสงค์</b><div class="detail-copy">${escapeHtml(project.objectives)}</div></div><div><b>กลุ่มเป้าหมาย</b><div class="detail-copy">${escapeHtml(project.target)}</div></div><div><b>ระยะเวลาดำเนินงาน</b><div>${escapeHtml(project.period)}</div></div><div><b>การจัดโครงการ</b><div>${escapeHtml(project.department)}</div></div></div>
    <h2 style="margin-top:22px">รายละเอียดค่าใช้จ่าย · รหัส ${escapeHtml(project.id)}</h2><div class="table-wrap"><table><thead><tr><th>ลำดับ</th><th>รายการ</th><th>วิธีคำนวณ</th><th class="right">จำนวนเงิน</th>${demoMode ? '' : '<th>แก้ยอด (บาท)</th>'}</tr></thead><tbody>${expenseRows}</tbody><tfoot><tr><th colspan="3">รวมทั้งโครงการ</th><th class="right">${money(project.total)}</th>${demoMode ? '' : '<th></th>'}</tr></tfoot></table></div><p id="detailStatus" class="status" role="status"></p><p>หมายเหตุ: ${escapeHtml(project.notes || '-')}</p>`;
  detail.querySelectorAll('.save-amount').forEach(button => button.onclick = async () => {
    const index = Number(button.dataset.index);
    const amount = Number(detail.querySelector(`.edit-amount[data-index="${index}"]`).value);
    if (!Number.isFinite(amount) || amount < 0) return $('#detailStatus').textContent = 'กรุณากรอกยอดเงินที่ถูกต้อง';
    button.disabled = true;
    $('#detailStatus').textContent = 'กำลังบันทึก...';
    try {
      await api('/api/submissions', 'PATCH', { id: project.id, itemIndex: index, amount });
      const updated = (await api('/api/submissions')).rows;
      showProjects(updated, false);
      showDetail(updated.find(row => row.id === project.id));
      $('#detailStatus').textContent = 'บันทึกยอดบนเว็บและ Google Sheet แล้ว';
    } catch (error) {
      $('#detailStatus').textContent = 'บันทึกไม่สำเร็จ: ' + error.message;
      button.disabled = false;
    }
  });
  detail.scrollIntoView({ behavior: 'smooth' });
}
$('#login').onclick = async () => {
  try { await api('/api/submissions?action=login', 'POST', { password: $('#password').value }); $('#password').value = ''; $('#loginStatus').textContent = ''; await loadProjects(); }
  catch (error) { $('#loginStatus').textContent = error.message; }
};
$('#logout').onclick = async () => {
  if (!demoMode) try { await api('/api/submissions?action=logout', 'POST'); } catch {}
  $('#dashboard').classList.add('hidden');
  $('#loginBox').classList.remove('hidden');
};

loadProjects();

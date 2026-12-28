const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const amount = value => new Intl.NumberFormat('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value)||0);
async function loadSummary(){
  try{
    const response=await fetch('/api/submissions?action=public',{cache:'no-store'});
    const data=await response.json();if(!response.ok)throw Error(data.error||'โหลดข้อมูลไม่สำเร็จ');
    const rows=data.rows||[],totals=rows.reduce((s,p)=>({budget:s.budget+Number(p.budget||0),disbursed:s.disbursed+Number(p.disbursed||0)}),{budget:0,disbursed:0});
    $('#count').textContent=rows.length.toLocaleString('th-TH');
    $('#budget').textContent=amount(totals.budget)+' บาท';$('#disbursed').textContent=amount(totals.disbursed)+' บาท';
    $('#remaining').textContent=amount(totals.budget-totals.disbursed)+' บาท';
    $('#remaining').classList.toggle('budget-negative',totals.budget<totals.disbursed);
    $('#remaining').classList.toggle('budget-positive',totals.budget>=totals.disbursed);
    $('#summaryCards').innerHTML=rows.map(p=>{
      const balance=Number(p.budget||0)-Number(p.disbursed||0);
      const helpers=(p.assistants||[]).filter(Boolean);
      return '<article class="summary-project"><div class="summary-project-head"><div><span class="summary-id">โครงการ '+esc(p.id)+'</span><h3>'+esc(p.name)+'</h3></div><span class="progress-pill">'+esc(p.progressStatus)+'</span></div><div class="summary-project-info"><div><span>ผู้รับผิดชอบหลัก</span><strong>'+esc(p.proposer)+'</strong></div><div><span>ระยะเวลาดำเนินการ</span><strong>'+esc(p.period||'—')+'</strong></div><div class="summary-helpers"><span>ผู้ร่วมรับผิดชอบ</span>'+(helpers.length?'<ul>'+helpers.map(name=>'<li>'+esc(name)+'</li>').join('')+'</ul>':'<strong class="muted">ยังไม่ระบุ</strong>')+'</div></div><div class="summary-project-money"><div><span>งบประมาณ</span><strong>'+amount(p.budget)+'</strong></div><div><span>เบิกจ่าย</span><strong>'+amount(p.disbursed)+'</strong></div><div><span>คงเหลือ</span><strong class="'+(balance<0?'budget-negative':'budget-positive')+'">'+amount(balance)+'</strong></div></div></article>';
    }).join('') || '<div class="summary-empty">ยังไม่มีโครงการที่ได้รับอนุมัติ</div>';
    $('#summaryStatus').textContent='';
  }catch(error){$('#summaryStatus').textContent=error.message}
}
loadSummary();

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
    $('#totalBudget').textContent=amount(totals.budget);$('#totalDisbursed').textContent=amount(totals.disbursed);$('#totalRemaining').textContent=amount(totals.budget-totals.disbursed);
    $('#summaryRows').innerHTML=rows.map(p=>{
      const balance=Number(p.budget||0)-Number(p.disbursed||0);
      return '<tr><td class="summary-id">'+esc(p.id)+'</td><td class="summary-name">'+esc(p.name)+'</td><td class="right">'+amount(p.budget)+'</td><td>'+esc(p.proposer)+'</td><td>'+((p.assistants||[]).filter(Boolean).map(esc).join('<br>')||'<span class="muted">—</span>')+'</td><td>'+esc(p.period||'—')+'</td><td><span class="progress-pill">'+esc(p.progressStatus)+'</span></td><td class="right">'+amount(p.disbursed)+'</td><td class="right '+(balance<0?'budget-negative':'budget-positive')+'">'+amount(balance)+'</td></tr>';
    }).join('');
    $('#summaryStatus').textContent=rows.length?'':'ยังไม่มีโครงการ';
  }catch(error){$('#summaryStatus').textContent=error.message}
}
loadSummary();

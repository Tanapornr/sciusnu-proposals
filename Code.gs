const SHEET_ID='1ivUPdP_ktsbN5tIJenM7MQ5gWtWfSJW7GFzwUjMMMI8',OVERVIEW='ภาพรวมโครงการ',PROJECT_FOLDER_ID='1Uc_S7fny8HAGAXcYgdN8cncMLSQvVkaH';
const PENDING_PDF_FOLDER_ID='1uH78HHFnpSqj0END5OLYcCc3sN7O55-R',APPROVED_PDF_FOLDER_ID='1E161Hrp_d7lkpADDa9Q2Fn0kj-HvmY63';
const HEADERS=['รหัสโครงการ','วันที่ส่ง','ชื่อโครงการ','ประเภท','วัตถุประสงค์','กลุ่มเป้าหมาย','ระยะเวลาดำเนินงาน','ผู้เสนอโครงการ','การจัดโครงการ','งบประมาณรวม','รายละเอียดค่าใช้จ่าย JSON','หมายเหตุ','สถานะ','แท็บรายละเอียด','แก้ไขโดย','แก้ไขเมื่อ','อนุมัติโดย','อนุมัติเมื่อ','อีเมลแจ้งผล','ลายนิ้วมืองบตั้งต้น','อีเมลผู้เสนอ','รายการที่เสนอเดิม JSON','ผู้ร่วมรับผิดชอบ JSON','สถานะดำเนินงาน','ยอดเบิกจ่าย','ผู้ร่วมที่แจ้งแล้ว JSON','ปีงบประมาณ'];
const PROGRESS_STATUSES=['ยังไม่ถึงระยะเวลาดำเนินการ','ขออนุมัติโครงการแล้ว','อยู่ในระหว่างดำเนินการ','สิ้นสุดโครงการแล้ว'];
const COLLABORATOR_EMAILS_ENABLED=false;
function json_(x){return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON)}
function doPost(e){
  try{
    const q=JSON.parse(e.postData.contents||'{}'),key=PropertiesService.getScriptProperties().getProperty('API_TOKEN');
    if(!key||q.token!==key)throw Error('ไม่ได้รับอนุญาตให้เชื่อมต่อชีต');
    const book=SpreadsheetApp.openById(SHEET_ID),lock=LockService.getScriptLock();lock.waitLock(30000);
    try{
      const result=q.action==='list'?list_(book):q.action==='publicList'?publicList_(book):q.action==='submit'?submit_(book,q.proposal):q.action==='review'?review_(book,q):q.action==='responsibilities'?responsibilities_(book,q):q.action==='progress'?progress_(book,q):q.action==='fiscalYear'?setFiscalYear_(q.year):null;
      if(!result)throw Error('คำสั่งไม่ถูกต้อง');
      return json_({ok:true,...result});
    }finally{try{SpreadsheetApp.flush()}finally{lock.releaseLock()}}
  }catch(error){return json_({ok:false,error:error.message,status:error.status})}
}
function overview_(book){
  let s=book.getSheetByName(OVERVIEW);if(!s)s=book.insertSheet(OVERVIEW,0);
  if(s.getMaxColumns()<HEADERS.length)s.insertColumnsAfter(s.getMaxColumns(),HEADERS.length-s.getMaxColumns());
  if(s.getRange(1,HEADERS.length).getValue()!==HEADERS[HEADERS.length-1]){s.getRange(1,1,1,HEADERS.length).setValues([HEADERS]);s.setFrozenRows(1)}return s;
}
function rows_(s){return s.getLastRow()<2?[]:s.getRange(2,1,s.getLastRow()-1,HEADERS.length).getValues()}
function fiscalYear_(){const year=Number(PropertiesService.getScriptProperties().getProperty('CURRENT_FISCAL_YEAR'));return Number.isInteger(year)&&year>=2570&&year<=2600?year:2570}
function setFiscalYear_(year){const n=Number(year);if(!Number.isInteger(n)||n<2570||n>2600)throw Error('ปีงบประมาณไม่ถูกต้อง');PropertiesService.getScriptProperties().setProperty('CURRENT_FISCAL_YEAR',String(n));return {currentFiscalYear:n}}
function amount_(v){const n=Number(v);if(!Number.isFinite(n)||n<0||n>1e12)throw Error('จำนวนเงินไม่ถูกต้อง');return n}
function nextId_(s){const n=rows_(s).reduce((m,r)=>/^\d+$/.test(String(r[0]))?Math.max(m,Number(r[0])):m,0);return String(n+1).padStart(2,'0')}
function title_(book,name,id){return 'โครงการ '+String(id).padStart(2,'0')}
function calc_(item){return(item.factors||[]).map(f=>Number(f.quantity).toLocaleString('th-TH',{maximumFractionDigits:10})+' '+f.unit).join(' × ')}
function budgetKey_(items){
  const data=items.map(it=>[it.name,it.activityName||'',it.factors.map(f=>[Number(f.quantity),f.unit]),Number(it.total)]);
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(data)));
}
function originalBudgetKey_(row){
  if(row[19])return row[19];
  const items=JSON.parse(row[10]||'[]');
  const legacyEdited=items.some(it=>it.factors.some(f=>f.unit==='บาท (ปรับยอดในเว็บ)'||f.unit==='บาท (แก้ในชีต)'));
  return legacyEdited?'legacy-edit':budgetKey_(items);
}
function readProject_(book,r){
  const items=JSON.parse(r[10]||'[]'), approved=r[12]==='อนุมัติแล้ว';
  const tab=approved?null:book.getSheetByName(r[13]);
  if(tab&&items.length){
    const last=Math.max(...items.map((it,j)=>it.sheetRow||j+5));
    const amounts=tab.getRange(1,4,last,1).getValues();
    items.forEach((it,j)=>{
      const value=amounts[(it.sheetRow||j+5)-1][0];
      if(typeof value==='number'&&value>=0&&value!==Number(it.total)){
        it.total=value;
        it.factors=[{quantity:value,unit:'บาท (แก้ในชีต)'}];
      }
    });
  }
  const total=items.reduce((sum,it)=>sum+Number(it.total),0);
  const status=approved?'อนุมัติแล้ว':'รออนุมัติ';
  const version=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify([budgetKey_(items),status,r[2],r[4],r[5],r[6],r[11]])));
  return {id:String(r[0]).padStart(2,'0'),submittedAt:r[1],name:r[2],type:r[3],objectives:r[4],target:r[5],period:r[6],proposer:r[7],department:r[8],total,items,notes:r[11],status,tabName:r[13],editedBy:r[14],editedAt:r[15],approvedBy:r[16],approvedAt:r[17],emailStatus:r[18],originalItems:r[21]?JSON.parse(r[21]):null,assistants:r[22]?JSON.parse(r[22]):[],progressStatus:PROGRESS_STATUSES.includes(r[23])?r[23]:PROGRESS_STATUSES[0],disbursed:Number(r[24])||0,fiscalYear:Number(r[26])||2570,version};
}
function publicList_(book){return {rows:rows_(overview_(book)).filter(r=>r[0]!==''&&r[12]==='อนุมัติแล้ว').map(r=>({id:String(r[0]).padStart(2,'0'),name:r[2],budget:Number(r[9])||0,proposer:r[7],assistants:r[22]?JSON.parse(r[22]):[],period:r[6],progressStatus:PROGRESS_STATUSES.includes(r[23])?r[23]:PROGRESS_STATUSES[0],disbursed:Number(r[24])||0})).sort((a,b)=>Number(a.id)-Number(b.id))}}
function progress_(book,q){
  const s=overview_(book),records=rows_(s),index=records.findIndex(r=>String(r[0]).padStart(2,'0')===q.id);
  if(index<0)throw Error('ไม่พบโครงการ');
  if(!PROGRESS_STATUSES.includes(q.progressStatus))throw Error('สถานะดำเนินงานไม่ถูกต้อง');
  const amount=Number(q.disbursed);
  if(!Number.isFinite(amount)||amount<0||amount>1e12||Math.round(amount*100)!==amount*100)throw Error('ยอดเบิกจ่ายไม่ถูกต้อง');
  const r=records[index],oldStatus=PROGRESS_STATUSES.includes(r[23])?r[23]:PROGRESS_STATUSES[0],oldAmount=Number(r[24])||0;
  if(q.previousStatus!==oldStatus||Number(q.previousDisbursed)!==oldAmount)throw Object.assign(Error('ข้อมูลมีการเปลี่ยนแปลง กรุณาโหลดหน้าใหม่'),{status:409});
  s.getRange(index+2,24,1,2).setValues([[q.progressStatus,amount]]);
  s.getRange(index+2,25).setNumberFormat('#,##0.00');
  s.getRange(index+2,15,1,2).setValues([[q.actor,new Date().toISOString()]]);
  return {progressStatus:q.progressStatus,disbursed:amount};
}
function list_(book){
  const s=overview_(book);
  syncResponsibilities_(book);
  return {currentFiscalYear:fiscalYear_(),rows:rows_(s).flatMap((r,i)=>{
    if(r[0]==='')return [];
    const project=readProject_(book,r);
    if(project.status!=='อนุมัติแล้ว'&&budgetKey_(project.items)!==budgetKey_(JSON.parse(r[10]||'[]'))){
      const original=originalBudgetKey_(r);
      s.getRange(i+2,10,1,2).setValues([[project.total,JSON.stringify(project.items)]]);
      s.getRange(i+2,20).setValue(original);
    }
    return [project];
  })};
}
function detail_(book,p,id,items,existing){
  const title=existing?existing.getName():title_(book,p.name,id);
  const tab=existing||book.insertSheet(title,book.getNumSheets()),multi=p.department==='โครงการจัดหลายกิจกรรม';
  const groups=[];items.forEach(it=>{const name=multi?it.activityName:'';let g=groups.find(x=>x.name===name);if(!g){g={name,items:[]};groups.push(g)}g.items.push(it)});
  const rows=[[p.name,'','',''],['ผู้เสนอโครงการ',p.proposer,'',''],['รหัสโครงการ',id,'',''],['ลำดับ','รายการค่าใช้จ่าย','วิธีคำนวณ','จำนวนเงิน (บาท)']],heads=[],subs=[];
  groups.forEach((g,gi)=>{
    if(multi){rows.push(['กิจกรรมที่ '+(gi+1),g.name,'','']);heads.push(rows.length)}
    const first=rows.length+1;
    g.items.forEach((it,j)=>{rows.push([j+1,it.name,calc_(it),it.total]);it.sheetRow=rows.length});
    if(multi){rows.push(['','รวมกิจกรรมนี้','','=SUM(D'+first+':D'+rows.length+')']);subs.push(rows.length)}
  });
  rows.push(['','รวมเงินโครงการทั้งสิ้น','',items.length?(multi?'=SUM('+subs.map(n=>'D'+n).join(',')+')':'=SUM(D5:D'+rows.length+')'):0]);
  // Prefix leading formula markers in user-entered labels.
  rows.forEach(row=>row.slice(0,3).forEach((value,i)=>{
    if(typeof value==='string'&&value.startsWith('='))row[i]="'"+value;
  }));
  const previous=tab.getLastRow();
  tab.getRange(1,1,1,4).breakApart();
  tab.getRange(1,1,Math.max(previous,rows.length),4).clearFormat();
  tab.getRange(1,1,rows.length,4).setValues(rows);
  tab.getRange(1,1,1,4).merge();
  tab.getRange(1,1,rows.length,4).setFontFamily('TH SarabunPSK').setFontSize(16).setVerticalAlignment('middle').setWrap(true);
  if(previous>rows.length)tab.getRange(rows.length+1,1,previous-rows.length,4).clearContent();
 tab.setFrozenRows(4);
  [120,390,360,170].forEach((n,i)=>tab.setColumnWidth(i+1,n));
  tab.getRange(1,1,1,4).setFontWeight('bold').setFontSize(18).setBackground('#fff0e5');
  tab.getRange(4,1,1,4).setFontWeight('bold').setFontSize(18).setBackground('#f8e3d3');
  heads.forEach(n=>tab.getRange(n,1,1,4).setFontWeight('bold').setBackground('#fff3e9'));
  subs.forEach(n=>tab.getRange(n,1,1,4).setFontWeight('bold').setBackground('#fff7ef'));
  tab.getRange(rows.length,1,1,4).setFontWeight('bold').setBackground('#f7d4bb');
  tab.getRange(5,4,rows.length-4,1).setNumberFormat('#,##0.00');return title;
}
function submit_(book,p){
  if(!p||!p.name||!Array.isArray(p.items)||!p.items.length)throw Error('ข้อมูลโครงการไม่ครบ');
  const s=overview_(book),id=nextId_(s),items=p.items.map(it=>({name:String(it.name),activityName:String(it.activityName||''),factors:it.factors,total:amount_(it.total)}));
  const total=items.reduce((n,it)=>n+it.total,0),title=detail_(book,p,id,items);
  s.appendRow([id,new Date(),p.name,p.type,p.objectives,p.target,p.period,p.proposer,p.department,total,JSON.stringify(items),p.notes||'','รออนุมัติ',title,'','','','','',budgetKey_(items),p.proposerEmail||'',JSON.stringify(items),'','','','',fiscalYear_()]);
  s.getRange(s.getLastRow(),1,1,HEADERS.length).setFontFamily('TH SarabunPSK').setFontSize(16).setVerticalAlignment('middle').setWrap(true);
  s.getRange(s.getLastRow(),1,1,HEADERS.length).setBorder(true,true,true,true,false,true,'#ded1c7',SpreadsheetApp.BorderStyle.SOLID);
  s.getRange(s.getLastRow(),1).setNumberFormat('@').setValue(id);
  s.getRange(s.getLastRow(),2).setNumberFormat('dd/MM/yyyy HH:mm:ss');
  linkProjectName_(book,s,s.getLastRow(),p.name,title);
  syncResponsibilities_(book);
  let emailSent=false,emailWarning='',pdfSaved=false,pdfWarning='';
  try{
    const pdf=sendPdf_(p,id,items,total,false,false,true);
    try{archiveProjectPdf_(id,false,pdf);pdfSaved=true}catch(error){pdfWarning=mailError_(error)}
    if(p.proposerEmail){try{sendProjectMail_(p,id,total,'ขอเสนอโครงการ '+p.name,pdf,'เสนอโครงการ วมว. เลขที่ '+id);emailSent=true}catch(error){emailWarning=mailError_(error)}}
    else emailWarning='ไม่พบอีเมลผู้เสนอ';
  }catch(error){pdfWarning=mailError_(error);emailWarning=pdfWarning}
  return{id,total,emailSent,emailWarning,pdfSaved,pdfWarning};
}
function review_(book,q){
  const s=overview_(book),rows=rows_(s);
  const i=rows.findIndex(r=>r[0]!==''&&String(r[0]).padStart(2,'0')===q.id);
  if(i<0)throw Error('ไม่พบโครงการ');
  const row=rows[i], project=readProject_(book,row), id=project.id;
  if(project.version!==q.version)throw Object.assign(Error('ข้อมูลโครงการเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่ก่อนดำเนินการ'),{status:409});
  const approved=project.status==='อนุมัติแล้ว';
  if(approved&&!q.approve)throw Error('โครงการนี้อนุมัติแล้ว');
  const changes=!approved&&q.projectChanges;
  const metadataChanged=Boolean(changes&&['name','objectives','target','period','notes'].some(key=>String(project[key]||'')!==String(changes[key]||'')));
  if(changes)Object.assign(project,changes);
  const before=budgetKey_(project.items), baseline=originalBudgetKey_(row);
  const items=approved?project.items:(q.items||project.items);
  if(!approved&&q.items&&(items.length<1||items.length>200||project.department==='โครงการจัดหลายกิจกรรม'&&items.some(it=>!it.activityName)))throw Error('ตรวจสอบจำนวนรายการและชื่อกิจกรรม');
  const after=budgetKey_(items), edited=!approved&&(before!==after||metadataChanged);
  const budgetChanged=baseline!==after;
  const now=new Date().toISOString(), total=items.reduce((sum,it)=>sum+it.total,0);
  const email=row[20]||(q.contacts||[]).find(person=>String(person.name).replace(/\s+/g,' ').trim()===String(project.proposer).replace(/\s+/g,' ').trim())?.email;
  if(!approved){
    if(!row[21])s.getRange(i+2,22).setValue(JSON.stringify(project.items));
    if(edited){
      const tab=book.getSheetByName(project.tabName);
      if(!tab)throw Error('ไม่พบแท็บรายละเอียดโครงการ');
      detail_(book,project,id,items,tab);
    }
    if(metadataChanged){
      const safeCell=value=>String(value||'').startsWith('=')?"'"+value:value;
      s.getRange(i+2,3).setValue(safeCell(project.name));
      s.getRange(i+2,5,1,3).setValues([[project.objectives,project.target,project.period].map(safeCell)]);
      linkProjectName_(book,s,i+2,project.name,project.tabName);
    }
    s.getRange(i+2,10,1,12).setValues([[total,JSON.stringify(items),
      String(project.notes||'').startsWith('=')?"'"+project.notes:project.notes||'',
      q.approve?'อนุมัติแล้ว':'รออนุมัติ',project.tabName,
      edited?q.actor:row[14],edited?now:row[15],
      q.approve?q.actor:'',q.approve?now:'',q.approve?'รอส่ง':'',baseline,email||'']]);
    SpreadsheetApp.flush();
  }
  syncResponsibilities_(book);
  const latest=()=>readProject_(book,s.getRange(i+2,1,1,HEADERS.length).getValues()[0]);
  if(!q.approve)return {approved:false,project:latest()};
  if(row[18]==='ส่งแล้ว')return {approved:true,emailSent:true,project:latest()};
  try{
    const p={...project,proposerEmail:email};
    const pdf=sendPdf_(p,id,items,total,true,false,true);
    archiveProjectPdf_(id,true,pdf);
    if(!email)throw Error('ไม่พบอีเมลผู้เสนอ');
    if(budgetChanged)sendProjectMail_(p,id,total,'โครงการ '+p.name+' ได้รับการอนุมัติและปรับงบประมาณเรียบร้อยแล้ว',pdf,'อนุมัติและปรับงบประมาณโครงการ วมว. เลขที่ '+id);
    else sendProjectMail_(p,id,total,'อนุมัติโครงการเรียบร้อยแล้ว');
  }catch(error){
    s.getRange(i+2,19).setValue('ส่งไม่สำเร็จ');
    return {approved:true,emailSent:false,emailWarning:mailError_(error),project:latest()};
  }
  s.getRange(i+2,19).setValue('ส่งแล้ว');
  const collaborators=notifyCollaborators_(book,s,i+2,latest(),q.contacts||[]);
  return {approved:true,emailSent:true,collaborators,project:latest()};
}
function mailError_(error){
  const message=String(error.message||error);
  if(/DocumentApp\.create|permission|authorization/i.test(message)){
    console.error(message);
    return 'บัญชีที่เผยแพร่ Apps Script ต้องอนุญาตสิทธิ์สร้าง PDF และส่งอีเมล';
  }
  return message.slice(0,250);
}
function authorizeProject(){
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
}
function archiveProjectPdf_(id,approved,pdf){
  const folder=DriveApp.getFolderById(approved?APPROVED_PDF_FOLDER_ID:PENDING_PDF_FOLDER_ID);
  const name='โครงการ-'+id+'-'+(approved?'อนุมัติแล้ว':'รออนุมัติ')+'.pdf';
  const existing=folder.getFilesByName(name);
  if(existing.hasNext())return existing.next().getId();
  return folder.createFile(pdf.copyBlob().setName(name)).getId();
}
function archiveExistingProjectPdfs(){
  const book=SpreadsheetApp.openById(SHEET_ID),rows=rows_(overview_(book));
  const result={created:0,existing:0,errors:[]};
  for(const row of rows){
    if(row[0]==='')continue;
    const id=String(row[0]).padStart(2,'0'),approved=row[12]==='อนุมัติแล้ว';
    const name='โครงการ-'+id+'-'+(approved?'อนุมัติแล้ว':'รออนุมัติ')+'.pdf';
    const folder=DriveApp.getFolderById(approved?APPROVED_PDF_FOLDER_ID:PENDING_PDF_FOLDER_ID);
    if(folder.getFilesByName(name).hasNext()){result.existing++;continue}
    if(result.created>=3)break;
    try{const p=readProject_(book,row);archiveProjectPdf_(id,approved,sendPdf_(p,id,p.items,p.total,approved,false,true));result.created++}
    catch(error){result.errors.push(id+': '+String(error.message||error))}
  }
  console.log(JSON.stringify(result));return result;
}
function sendPdf_(p,id,items,total,approved,preview,returnOnly){
  const doc=DocumentApp.create('แบบเสนอโครงการ '+id+' '+p.name);
  try{
  const body=doc.getBody();body.clear();
  body.setPageWidth(595.28).setPageHeight(841.89).setMarginTop(26).setMarginBottom(26).setMarginLeft(28).setMarginRight(28);
  body.setAttributes({[DocumentApp.Attribute.FONT_FAMILY]:'Sarabun',[DocumentApp.Attribute.FONT_SIZE]:16,[DocumentApp.Attribute.FOREGROUND_COLOR]:'#000000',[DocumentApp.Attribute.BOLD]:false});
  const heading=body.appendTable([['','แบบเสนอโครงการ วมว.\nSCIUS NU · ศูนย์มหาวิทยาลัยนเรศวร']]).setBorderWidth(0);
  heading.setColumnWidth(0,160).setColumnWidth(1,375);
  heading.getCell(0,0).setBackgroundColor('#302b28');
  try{heading.getCell(0,0).getChild(0).asParagraph().appendInlineImage(UrlFetchApp.fetch('https://sciusnu-proposals.vercel.app/assets/logo-banner-scius.png').getBlob()).setWidth(140).setHeight(31)}catch(error){heading.getCell(0,0).setText('SCIUS NU')}
  heading.getCell(0,1).getChild(0).asParagraph().setBold(true).setFontSize(18);
  orangeRule_(body);
  const meta=body.appendTable([
    ['ชื่อโครงการ '+p.name,'ประเภท โครงการ'+p.type],
    ['การจัดโครงการ '+p.department,'ผู้เสนอ '+p.proposer],
    ['ระยะเวลา '+p.period,'กลุ่มเป้าหมาย '+p.target]
  ]).setBorderWidth(0);
  meta.setColumnWidth(0,270).setColumnWidth(1,265);
  body.appendParagraph('วัตถุประสงค์ '+p.objectives).setSpacingBefore(8).setSpacingAfter(10);
  body.appendParagraph('รายละเอียดค่าใช้จ่าย').setBold(true).setFontSize(18);
  const groups=[];
  items.forEach(it=>{let group=groups.find(g=>g.name===it.activityName);if(!group){group={name:it.activityName,items:[]};groups.push(group)}group.items.push(it)});
  groups.forEach((group,index)=>{
    if(group.name)body.appendParagraph('กิจกรรมที่ '+(index+1)+' '+group.name).setBold(true).setFontSize(18);
    const rows=[['ลำดับ','รายการ','วิธีคำนวณ','จำนวนเงิน (บาท)']];
    group.items.forEach((item,i)=>rows.push([String(i+1),readableExpense_(item.name),calc_(item),moneyPdf_(item.total)]));
    rows.push(['','รวม'+(group.name?'กิจกรรมนี้':'ค่าใช้จ่าย')+'\nถัวเฉลี่ยทุกรายการ','',moneyPdf_(group.items.reduce((sum,it)=>sum+it.total,0))]);
    const table=body.appendTable(rows).setBorderColor('#e8dfd7').setBorderWidth(0.3);
    [38,240,157,100].forEach((width,i)=>table.setColumnWidth(i,width));
    table.editAsText().setFontFamily('Sarabun').setFontSize(16).setForegroundColor('#000000').setBold(false);
    for(let row=0;row<table.getNumRows();row++){
      for(let col=0;col<4;col++){
        const cell=table.getCell(row,col);
        cell.setPaddingTop(5).setPaddingBottom(5).setPaddingLeft(5).setPaddingRight(5);
        if(row===0)cell.setBackgroundColor('#faf3ed');
        for(let n=0;n<cell.getNumChildren();n++){
          const paragraph=cell.getChild(n).asParagraph();
          paragraph.setSpacingBefore(0).setSpacingAfter(0).setLineSpacing(1.05);
          if(col===3)paragraph.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
        }
      }
    }
    table.getRow(0).editAsText().setBold(true);
    table.getRow(table.getNumRows()-1).editAsText().setBold(true);

  });
  orangeRule_(body);
  const grand=body.appendTable([['รวมเป็นเงินทั้งสิ้น',moneyPdf_(total)+' บาท']]).setBorderWidth(0);
  grand.setColumnWidth(0,335).setColumnWidth(1,200);
  grand.getCell(0,0).getChild(0).asParagraph().setBold(true).setFontSize(18);
  grand.getCell(0,1).getChild(0).asParagraph().setBold(true).setFontSize(18).setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
  body.appendParagraph('หมายเหตุ '+(p.notes||'-')).setFontSize(16);
  for(let i=0;i<body.getNumChildren();i++){
    const child=body.getChild(i);
    if(child.getType()===DocumentApp.ElementType.PARAGRAPH){
      const paragraph=child.asParagraph();
      paragraph.setSpacingBefore(0).setSpacingAfter(4).setLineSpacing(1.05);
      if(!paragraph.getText().trim())paragraph.setFontSize(1).setSpacingAfter(0);
    }
  }
  for(let row=0;row<meta.getNumRows();row++){
    for(let col=0;col<2;col++){
      const cell=meta.getCell(row,col);
      cell.setPaddingTop(3).setPaddingBottom(3);
      for(let n=0;n<cell.getNumChildren();n++)cell.getChild(n).asParagraph().setSpacingBefore(0).setSpacingAfter(0).setLineSpacing(1.05).setBold(false);
    }
  }
  doc.saveAndClose();
  const pdf=doc.getAs('application/pdf').setName('แบบเสนอโครงการ-'+id+'.pdf');
  if(preview){const file=DriveApp.getFolderById(approved?APPROVED_PDF_FOLDER_ID:PENDING_PDF_FOLDER_ID).createFile(pdf);console.log(file.getUrl());return file.getUrl()}
  if(returnOnly)return pdf;
  const subject=approved?'อนุมัติและปรับงบประมาณโครงการ วมว. เลขที่ '+id:'เสนอโครงการ วมว. เลขที่ '+id;
  const message=approved?'โครงการ '+p.name+' ได้รับการอนุมัติและปรับงบประมาณเรียบร้อยแล้ว แนบเอกสาร PDF ฉบับปรับปรุงมาด้วย':'ขอเสนอโครงการ '+p.name;
  sendProjectMail_(p,id,total,message,pdf,subject);
  }finally{
    try{DriveApp.getFileById(doc.getId()).setTrashed(true)}catch(error){console.error(error.message)}
  }
}

function moneyPdf_(value){return Number(value).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2})}
function orangeRule_(body){
  const table=body.appendTable([['']]).setBorderWidth(0);
  table.getCell(0,0).setBackgroundColor('#e9631a').setPaddingTop(0).setPaddingBottom(0);
  table.getCell(0,0).getChild(0).asParagraph().setFontSize(1).setSpacingBefore(0).setSpacingAfter(0);
}
function htmlEscape_(value){return String(value==null?'':value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function sendProjectMail_(p,id,total,message,pdf,subject){
  const esc=htmlEscape_;
  const html='<div style="background:#f7f5f2;padding:28px 12px;font-family:Tahoma,Arial,sans-serif;color:#302b28"><table role="presentation" style="max-width:600px;width:100%;margin:auto;background:#fff;border:1px solid #eadfd5;border-radius:16px;border-collapse:separate;overflow:hidden" cellpadding="0" cellspacing="0"><tr><td style="background:#302b28;color:white;padding:24px 28px"><div style="color:#ffb47f;font-size:13px">SCIUS NU · ศูนย์มหาวิทยาลัยนเรศวร</div><h1 style="margin:10px 0 0;font-size:22px">แบบเสนอโครงการ วมว.</h1></td></tr><tr><td style="padding:28px"><p style="color:#a64815;margin:0 0 8px;font-size:13px">โครงการเลขที่ '+esc(id)+'</p><h2 style="margin:0 0 22px;font-size:22px;line-height:1.5">'+esc(p.name)+'</h2><p style="margin:0;color:#75695e;font-size:13px">ผู้เสนอโครงการ</p><p style="margin:6px 0 22px;font-size:17px">'+esc(p.proposer)+'</p><div style="padding:20px;background:#fff0e5;border-left:4px solid #e9631a"><div style="font-size:13px;color:#8d4c23">งบประมาณรวม</div><div style="font-size:28px;font-weight:bold;margin-top:8px">'+moneyPdf_(total)+' บาท</div></div><p style="line-height:1.8;margin:22px 0 0">'+esc(message)+'</p>'+(pdf?'<p style="font-size:13px;color:#75695e">แนบเอกสารรายละเอียดโครงการ PDF มาพร้อมอีเมลนี้</p>':'')+'</td></tr><tr><td style="padding:16px 28px;border-top:1px solid #eee5dc;color:#8d8176;font-size:12px">ระบบเสนอโครงการ วมว. · SCIUS NU</td></tr></table></div>';
  const options={to:p.proposerEmail,subject:subject||'ผลการพิจารณาโครงการ วมว. เลขที่ '+id,body:message+'\nชื่อโครงการ '+p.name+'\nผู้เสนอ '+p.proposer+'\nงบประมาณ '+moneyPdf_(total)+' บาท',htmlBody:html};
  if(pdf)options.attachments=[pdf];
  options.htmlBody=html.replace('<h2 style=', '<p style="margin:0 0 16px;line-height:1.8">เรียน '+esc(p.proposer)+'</p><h2 style=');
  MailApp.sendEmail(options);
  const executives=[
    {email:'thiraneek@nu.ac.th',title:'ผู้อำนวยการโครงการ วมว.'},
    {email:'thanongsakno@nu.ac.th',title:'รองผู้อำนวยการโครงการ วมว.'},
    {email:'pitakpo@nu.ac.th',title:'รองผู้อำนวยการโครงการ วมว.'}
  ];
  executives.forEach(person=>{
    const greeting='เรียน '+person.title;
    MailApp.sendEmail({...options,to:person.email,
      body:greeting+'\n\n'+options.body,
      htmlBody:html.replace('<h2 style=', '<p style="margin:0 0 16px;line-height:1.8">'+greeting+'</p><h2 style=')
    });
  });
}

function collaboratorMailHtml_(p,recipient){
  const esc=htmlEscape_, names=(p.assistants||[]).filter(Boolean);
  const people=names.map(name=>'<li style="padding:5px 0">'+esc(name)+'</li>').join('');
  return '<div style="background:#f7f5f2;padding:28px 12px;font-family:Tahoma,Arial,sans-serif;color:#302b28"><table role="presentation" style="max-width:620px;width:100%;margin:auto;background:#fff;border:1px solid #eadfd5;border-radius:16px;border-collapse:separate;overflow:hidden" cellpadding="0" cellspacing="0"><tr><td style="background:#302b28;color:#fff;padding:24px 28px"><div style="color:#ffb47f;font-size:13px">SCIUS NU · ศูนย์มหาวิทยาลัยนเรศวร</div><h1 style="margin:9px 0 0;font-size:22px">แจ้งผู้ร่วมรับผิดชอบโครงการ</h1></td></tr><tr><td style="padding:28px"><p style="margin:0 0 16px">เรียน '+esc(recipient)+'</p><p style="line-height:1.8">ท่านได้รับการระบุเป็นผู้ร่วมรับผิดชอบโครงการที่ได้รับอนุมัติแล้ว รายละเอียดดังนี้</p><div style="background:#fff2e8;border-left:4px solid #e9631a;padding:16px 20px;margin:18px 0"><div style="font-size:13px;color:#92532b">โครงการเลขที่ '+esc(p.id)+'</div><h2 style="margin:5px 0 12px;font-size:20px;line-height:1.5">'+esc(p.name)+'</h2><div style="font-size:13px;color:#765e4d">งบประมาณที่อนุมัติ</div><strong style="font-size:24px;color:#a94812">'+moneyPdf_(p.total)+' บาท</strong></div><table role="presentation" style="width:100%;font-size:14px;line-height:1.7" cellpadding="5" cellspacing="0"><tr><td style="color:#7a6a5c;width:145px;vertical-align:top">ผู้รับผิดชอบหลัก</td><td>'+esc(p.proposer)+'</td></tr><tr><td style="color:#7a6a5c;vertical-align:top">ระยะเวลาดำเนินการ</td><td>'+esc(p.period)+'</td></tr></table><div style="border-top:1px solid #eee3d8;margin-top:18px;padding-top:16px"><strong>ผู้ร่วมรับผิดชอบทั้งหมด</strong><ol style="margin:8px 0 0;padding-left:24px;line-height:1.6">'+people+'</ol></div><div style="background:#f6f2ee;border-radius:10px;padding:13px 16px;margin-top:22px;font-size:13px">📎 แนบไฟล์ PDF แบบเสนอโครงการฉบับที่อนุมัติแล้ว</div></td></tr><tr><td style="border-top:1px solid #eee5dc;padding:16px 28px;color:#8d8176;font-size:12px">ระบบเสนอโครงการ วมว. · SCIUS NU</td></tr></table></div>';
}
function notifyCollaborators_(book,summary,sheetRow,project,contacts){
  const names=[...new Set((project.assistants||[]).filter(Boolean))];
  if(project.status!=='อนุมัติแล้ว')return {status:'รออนุมัติโครงการ',sent:0};
  if(!COLLABORATOR_EMAILS_ENABLED)return {status:'โหมดทดสอบ ยังไม่ส่งอีเมล',sent:0};
  const cell=summary.getRange(sheetRow,26),notified=cell.getValue()?JSON.parse(cell.getValue()):[];
  const pending=names.filter(name=>!notified.includes(name));
  if(!pending.length)return {status:'ไม่มีผู้ร่วมรายใหม่',sent:0};
  const pdf=sendPdf_(project,project.id,project.items,project.total,true,false,true);
  let sent=0,warning='';
  for(const name of pending){
    const email=contacts.find(person=>person.name===name)?.email;
    if(!email){warning='ไม่พบอีเมลของ '+name;continue}
    try{
      MailApp.sendEmail({to:email,subject:'แจ้งการเป็นผู้ร่วมรับผิดชอบโครงการ วมว. เลขที่ '+project.id,
        body:'เรียน '+name+'\n\nท่านเป็นผู้ร่วมรับผิดชอบโครงการ '+project.name+'\nผู้รับผิดชอบหลัก '+project.proposer+'\nผู้ร่วมรับผิดชอบทั้งหมด '+names.join(', ')+'\nงบประมาณที่อนุมัติ '+moneyPdf_(project.total)+' บาท\nแนบแบบเสนอโครงการ PDF ฉบับอนุมัติ',
        htmlBody:collaboratorMailHtml_(project,name),attachments:[pdf]});
      notified.push(name);sent++;
    }catch(error){warning=mailError_(error);break}
  }
  cell.setValue(JSON.stringify(notified));
  return {status:warning?'ส่งบางส่วน':'ส่งแล้ว',sent,warning};
}

function organizeProjectSheets(){
  const book=SpreadsheetApp.openById(SHEET_ID),lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    const summary=overview_(book), records=rows_(summary).map((row,index)=>({row,index})).filter(x=>x.row[0]!=='');
    records.sort((a,b)=>String(a.row[0]).localeCompare(String(b.row[0]),'en',{numeric:true}));
    book.setActiveSheet(summary);book.moveActiveSheet(1);
    records.forEach((record,index)=>{
      const row=record.row,tab=book.getSheetByName(row[13]);
      if(!tab)return;
      const title=title_(book,String(row[2]),String(row[0]).padStart(2,'0'));
      const conflict=book.getSheetByName(title);
      if(conflict&&conflict.getSheetId()!==tab.getSheetId())throw Error('ชื่อแท็บซ้ำ '+title);
      if(tab.getName()!==title){tab.setName(title);summary.getRange(record.index+2,14).setValue(title)}
      book.setActiveSheet(tab);book.moveActiveSheet(index+2);
    });
    book.setActiveSheet(summary);SpreadsheetApp.flush();
  }finally{lock.releaseLock()}
}

function linkProjectName_(book,summary,row,name,title){
  const tab=book.getSheetByName(title);
  if(!tab)return;
  const link=SpreadsheetApp.newRichTextValue().setText(String(name)).setLinkUrl(book.getUrl()+'#gid='+tab.getSheetId()).build();
  summary.getRange(row,3).setFormula('=HYPERLINK("#gid='+tab.getSheetId()+'","'+String(name).replace(/"/g,'""')+'")');
}
function linkOverviewProjects(){
  const book=SpreadsheetApp.openById(SHEET_ID),lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    const summary=overview_(book);
    rows_(summary).forEach((row,index)=>{if(row[0]!=='')linkProjectName_(book,summary,index+2,row[2],row[13])});
    SpreadsheetApp.flush();
  }finally{lock.releaseLock()}
}

function fixSubmissionTimes(){
  const book=SpreadsheetApp.openById(SHEET_ID),lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    book.setSpreadsheetTimeZone('Asia/Bangkok');
    const summary=overview_(book),count=summary.getLastRow()-1;
    if(count>0){
      const range=summary.getRange(2,2,count,1);
      const values=range.getValues().map(([value])=>{
        if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)){
          const date=new Date(value);
          if(!isNaN(date.getTime()))return [date];
        }
        return [value];
      });
      range.setValues(values).setNumberFormat('dd/MM/yyyy HH:mm:ss');
    }
    SpreadsheetApp.flush();
  }finally{lock.releaseLock()}
}

function readableExpense_(name){
  return String(name).replace(/\s+(ช่วงที่ \d+)/g,'\n$1').replace(/\b\d{4,}(?:\.\d+)?\b/g,n=>Number(n).toLocaleString('th-TH',{maximumFractionDigits:10}));
}
function previewProposalPdf(){
  const book=SpreadsheetApp.openById(SHEET_ID);
  const project=list_(book).rows[0];
  if(!project)throw Error('ไม่พบโครงการ');
  sendPdf_(project,project.id,project.items,project.total,false,true);
}

function syncResponsibilities_(book){
  const title='ผู้รับผิดชอบโครงการ',summary=overview_(book);
  let tab=book.getSheetByName(title);
  if(!tab)tab=book.insertSheet(title,book.getNumSheets());
  const headers=['รหัสโครงการ','ชื่อโครงการ','งบประมาณ (บาท)','ผู้รับผิดชอบหลัก','ผู้ร่วมรับผิดชอบ 1','ผู้ร่วมรับผิดชอบ 2','ผู้ร่วมรับผิดชอบ 3','ผู้ร่วมรับผิดชอบ 4','ระยะเวลาดำเนินงาน','สถานะ'];
  const records=rows_(summary).filter(row=>row[0]!=='').sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'en',{numeric:true}));
  const values=[headers,...records.map(row=>{
    const assistants=row[22]?JSON.parse(row[22]):[];
    return [String(row[0]).padStart(2,'0'),row[2],Number(row[9]||0),row[7],...Array.from({length:4},(_,i)=>assistants[i]||''),row[6],row[12]==='อนุมัติแล้ว'?'อนุมัติแล้ว':'รออนุมัติ'];
  })];
  if(records.length)tab.getRange(2,1,records.length,1).setNumberFormat('@');
  tab.getRange(1,1,values.length,10).setValues(values.map(row=>row.map(value=>typeof value==='string'&&value.startsWith('=')?"'"+value:value)));
  tab.getRange(1,1,values.length,10).setFontFamily('TH SarabunPSK').setFontSize(16).setVerticalAlignment('middle');
  tab.getRange(1,1,values.length,10).setBorder(true,true,true,true,true,true,'#ded1c7',SpreadsheetApp.BorderStyle.SOLID);
  if(tab.getLastRow()>values.length)tab.getRange(values.length+1,1,tab.getLastRow()-values.length,10).clearContent();
  tab.setFrozenRows(1);tab.setFrozenColumns(2);
  tab.getRange(1,1,1,10).setBackground('#f8e3d3').setFontWeight('bold').setFontSize(18);
  tab.getRange(1,1,values.length,10).setWrap(true).setVerticalAlignment('top');
  tab.setColumnWidth(1,95);tab.setColumnWidth(2,350);tab.setColumnWidth(3,145);
  for(let col=4;col<=8;col++)tab.setColumnWidth(col,230);
  tab.setColumnWidth(9,200);tab.setColumnWidth(10,130);
  if(records.length){
    tab.getRange(2,3,records.length,1).setNumberFormat('#,##0.00');
    records.forEach((row,i)=>{
      const projectTab=book.getSheetByName(row[13]);
      if(projectTab)tab.getRange(i+2,2).setRichTextValue(SpreadsheetApp.newRichTextValue().setText(String(row[2])).setLinkUrl(book.getUrl()+'#gid='+projectTab.getSheetId()).build());
    });
  }
  book.setActiveSheet(tab);book.moveActiveSheet(book.getNumSheets());
}
function responsibilities_(book,q){
  const summary=overview_(book),records=rows_(summary),index=records.findIndex(row=>String(row[0]).padStart(2,'0')===q.id);
  if(index<0)throw Error('ไม่พบโครงการ');
  const row=records[index],current=row[22]||'[]';
  if(current!==q.previous)throw Object.assign(Error('รายชื่อเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่'),{status:409});
  if(!Array.isArray(q.assistants)||q.assistants.length!==4)throw Error('ตรวจสอบรายชื่อผู้ร่วมรับผิดชอบ');
  const names=q.assistants.filter(Boolean);
  if(new Set(names).size!==names.length||names.includes(row[7]))throw Error('รายชื่อผู้รับผิดชอบซ้ำกัน');
  summary.getRange(index+2,23).setValue(JSON.stringify(q.assistants));
  summary.getRange(index+2,15,1,2).setValues([[q.actor,new Date().toISOString()]]);
  const notified=row[25]?JSON.parse(row[25]):[];
  summary.getRange(index+2,26).setValue(JSON.stringify(notified.filter(name=>names.includes(name))));
  syncResponsibilities_(book);SpreadsheetApp.flush();
  const updated=readProject_(book,summary.getRange(index+2,1,1,HEADERS.length).getValues()[0]);
  return {assistants:q.assistants,collaborators:notifyCollaborators_(book,summary,index+2,updated,q.contacts||[])};
}
function setupResponsibilities(){
  const book=SpreadsheetApp.openById(SHEET_ID);
  syncResponsibilities_(book);
}

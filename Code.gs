const SHEET_ID='1ivUPdP_ktsbN5tIJenM7MQ5gWtWfSJW7GFzwUjMMMI8',OVERVIEW='ภาพรวมโครงการ';
const HEADERS=['รหัสโครงการ','วันที่ส่ง','ชื่อโครงการ','ประเภท','วัตถุประสงค์','กลุ่มเป้าหมาย','ระยะเวลาดำเนินงาน','ผู้เสนอโครงการ','การจัดโครงการ','งบประมาณรวม','รายละเอียดค่าใช้จ่าย JSON','หมายเหตุ','สถานะ','แท็บรายละเอียด'];
function json_(x){return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON)}
function doPost(e){
  try{
    const q=JSON.parse(e.postData.contents||'{}'),key=PropertiesService.getScriptProperties().getProperty('API_TOKEN');
    if(!key||q.token!==key)throw Error('ไม่ได้รับอนุญาตให้เชื่อมต่อชีต');
    const book=SpreadsheetApp.openById(SHEET_ID),lock=LockService.getScriptLock();lock.waitLock(30000);
    try{
      const result=q.action==='list'?list_(book):q.action==='submit'?submit_(book,q.proposal):q.action==='update'?update_(book,q.id,q.itemIndex,q.amount):null;
      if(!result)throw Error('คำสั่งไม่ถูกต้อง');
      return json_({ok:true,...result});
    }finally{lock.releaseLock()}
  }catch(error){return json_({ok:false,error:error.message})}
}
function overview_(book){
  let s=book.getSheetByName(OVERVIEW);if(!s)s=book.insertSheet(OVERVIEW,0);
  s.getRange(1,1,1,14).setValues([HEADERS]);s.setFrozenRows(1);s.getRange('A:A').setNumberFormat('@');return s;
}
function rows_(s){return s.getLastRow()<2?[]:s.getRange(2,1,s.getLastRow()-1,14).getValues()}
function amount_(v){const n=Number(v);if(!Number.isFinite(n)||n<0||n>1e12)throw Error('จำนวนเงินไม่ถูกต้อง');return n}
function nextId_(s){const n=rows_(s).reduce((m,r)=>/^\d+$/.test(String(r[0]))?Math.max(m,Number(r[0])):m,0);return String(n+1).padStart(2,'0')}
function title_(book,name,id){
  const base=String(name).replaceAll('[',' ').replaceAll(']',' ').replaceAll(':',' ').replaceAll('*',' ').replaceAll('?',' ').replaceAll('/',' ').replaceAll('\\',' ').trim().slice(0,90)||'โครงการ';
  return book.getSheetByName(base)?base+' ('+id+')':base;
}
function calc_(item){return(item.factors||[]).map(f=>f.quantity+' '+f.unit).join(' × ')}
function list_(book){
  const s=overview_(book);
  return {rows:rows_(s).filter(r=>r[0]!=='').map((r,i)=>{
    const items=JSON.parse(r[10]||'[]'),tab=book.getSheetByName(r[13]);let changed=false;
    if(tab)items.forEach((it,j)=>{const v=Number(tab.getRange(it.sheetRow||j+5,4).getValue());if(Number.isFinite(v)&&v>=0&&v!==Number(it.total)){it.total=v;it.factors=[{quantity:v,unit:'บาท (แก้ในชีต)'}];changed=true}});
    if(changed){r[9]=items.reduce((n,it)=>n+Number(it.total),0);s.getRange(i+2,10,1,2).setValues([[r[9],JSON.stringify(items)]])}
    return{id:String(r[0]).padStart(2,'0'),submittedAt:r[1],name:r[2],type:r[3],objectives:r[4],target:r[5],period:r[6],proposer:r[7],department:r[8],total:Number(r[9]||0),items,notes:r[11],status:r[12],tabName:r[13]};
  })};
}
function detail_(book,p,id,items){
  const title=title_(book,p.name,id),tab=book.insertSheet(title),multi=p.department==='โครงการจัดหลายกิจกรรม';
  const groups=[];items.forEach(it=>{const name=multi?it.activityName:'';let g=groups.find(x=>x.name===name);if(!g){g={name,items:[]};groups.push(g)}g.items.push(it)});
  const rows=[[p.name,'','',''],['ผู้เสนอโครงการ',p.proposer,'',''],['รหัสโครงการ',id,'',''],['ลำดับ','รายการค่าใช้จ่าย','วิธีคำนวณ','จำนวนเงิน (บาท)']],heads=[],subs=[];
  groups.forEach((g,gi)=>{
    if(multi){rows.push(['กิจกรรมที่ '+(gi+1),g.name,'','']);heads.push(rows.length)}
    const first=rows.length+1;
    g.items.forEach((it,j)=>{rows.push([j+1,it.name,calc_(it),it.total]);it.sheetRow=rows.length});
    if(multi){rows.push(['','รวมกิจกรรมนี้','','=SUM(D'+first+':D'+rows.length+')']);subs.push(rows.length)}
  });
  rows.push(['','รวมเงินโครงการทั้งสิ้น','',multi?'=SUM('+subs.map(n=>'D'+n).join(',')+')':'=SUM(D5:D'+rows.length+')']);
  tab.getRange(1,1,rows.length,4).setValues(rows);tab.setFrozenRows(4);
  [120,390,360,170].forEach((n,i)=>tab.setColumnWidth(i+1,n));
  tab.getRange(1,1,1,4).setFontWeight('bold').setFontSize(14).setBackground('#fff0e5');
  tab.getRange(4,1,1,4).setFontWeight('bold').setBackground('#f8e3d3');
  heads.forEach(n=>tab.getRange(n,1,1,4).setFontWeight('bold').setBackground('#fff3e9'));
  subs.forEach(n=>tab.getRange(n,1,1,4).setFontWeight('bold').setBackground('#fff7ef'));
  tab.getRange(rows.length,1,1,4).setFontWeight('bold').setBackground('#f7d4bb');
  tab.getRange(5,4,rows.length-4,1).setNumberFormat('#,##0.00');return title;
}
function submit_(book,p){
  if(!p||!p.name||!Array.isArray(p.items)||!p.items.length)throw Error('ข้อมูลโครงการไม่ครบ');
  const s=overview_(book),id=nextId_(s),items=p.items.map(it=>({name:String(it.name),activityName:String(it.activityName||''),factors:it.factors,total:amount_(it.total)}));
  const total=items.reduce((n,it)=>n+it.total,0),title=detail_(book,p,id,items);
  s.appendRow([id,new Date().toISOString(),p.name,p.type,p.objectives,p.target,p.period,p.proposer,p.department,total,JSON.stringify(items),p.notes||'','ส่งแล้ว',title]);
  s.getRange(s.getLastRow(),1).setNumberFormat('@').setValue(id);
  let emailSent=false,emailWarning='';
  if(p.proposerEmail){try{sendPdf_(p,id,items,total);emailSent=true}catch(error){emailWarning=String(error.message||error).slice(0,250)}}
  else emailWarning='ไม่พบอีเมลผู้เสนอ';
  return{id,total,emailSent,emailWarning};
}
function update_(book,id,itemIndex,value){
  const amount=amount_(value),s=overview_(book),rows=rows_(s),i=rows.findIndex(r=>String(r[0]).padStart(2,'0')===String(id).padStart(2,'0'));
  if(i<0)throw Error('ไม่พบโครงการ');
  const row=rows[i],items=JSON.parse(row[10]||'[]'),j=Number(itemIndex);
  if(!Number.isInteger(j)||j<0||j>=items.length)throw Error('ไม่พบรายการค่าใช้จ่าย');
  const tab=book.getSheetByName(row[13]);if(!tab)throw Error('ไม่พบแท็บรายละเอียดโครงการ');
  tab.getRange(items[j].sheetRow||j+5,3,1,2).setValues([['ปรับยอดในเว็บ',amount]]);
  items[j].total=amount;items[j].factors=[{quantity:amount,unit:'บาท (ปรับยอดในเว็บ)'}];
  const total=items.reduce((n,it)=>n+Number(it.total),0);
  s.getRange(i+2,10,1,2).setValues([[total,JSON.stringify(items)]]);return{total};
}
function sendPdf_(p,id,items,total){
  const doc=DocumentApp.create('แบบเสนอโครงการ '+id+' '+p.name),body=doc.getBody();body.clear();
  try { body.appendImage(UrlFetchApp.fetch('https://sciusnu-proposals.vercel.app/assets/logo-banner-scius.png').getBlob()).setWidth(390); } catch(error) { /* The text heading remains readable if the logo is unavailable. */ }
  body.appendParagraph('แบบเสนอโครงการ วมว.').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('SCIUS NU · ศูนย์มหาวิทยาลัยนเรศวร');
  const meta=[['รหัสโครงการ',id],['ชื่อโครงการ',p.name],['ประเภท','โครงการ'+p.type],['การจัดโครงการ',p.department],['ผู้เสนอโครงการ',p.proposer],['ระยะเวลาดำเนินงาน',p.period],['กลุ่มเป้าหมาย',p.target],['วัตถุประสงค์',p.objectives]];
  body.appendTable(meta).setBorderWidth(0);
  body.appendParagraph('รายละเอียดค่าใช้จ่าย').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  const groups=[];items.forEach(it=>{let g=groups.find(x=>x.name===it.activityName);if(!g){g={name:it.activityName,items:[]};groups.push(g)}g.items.push(it)});
  groups.forEach((g,gi)=>{
    if(g.name)body.appendParagraph('กิจกรรมที่ '+(gi+1)+': '+g.name).setHeading(DocumentApp.ParagraphHeading.HEADING3);
    const rows=[['ลำดับ','รายการ','วิธีคำนวณ','จำนวนเงิน (บาท)']];
    g.items.forEach((it,j)=>rows.push([String(j+1),it.name,calc_(it),it.total.toLocaleString('th-TH',{minimumFractionDigits:2})]));
    if(g.name)rows.push(['','รวมกิจกรรมนี้','',g.items.reduce((n,it)=>n+it.total,0).toLocaleString('th-TH',{minimumFractionDigits:2})]);
    body.appendTable(rows);
  });
  body.appendParagraph('รวมเป็นเงินทั้งสิ้น '+total.toLocaleString('th-TH',{minimumFractionDigits:2})+' บาท').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('หมายเหตุ: '+(p.notes||'-'));doc.saveAndClose();
  const pdf=doc.getAs('application/pdf').setName('แบบเสนอโครงการ-'+id+'.pdf');
  MailApp.sendEmail({to:p.proposerEmail,subject:'สำเนาแบบเสนอโครงการ วมว. เลขที่ '+id,body:'แนบสำเนาแบบเสนอโครงการ '+p.name+' งบประมาณรวม '+total.toLocaleString('th-TH')+' บาท',attachments:[pdf]});
  DriveApp.getFileById(doc.getId()).setTrashed(true);
}

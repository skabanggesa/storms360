import { listTournaments } from "./tournament-service.js";
import { listHouses, listAssignments } from "./house-service.js";
import { listCategories, listEvents } from "./event-category-service.js";
import { getParticipantRules, saveParticipantRules, listParticipants, saveParticipant, saveParticipantEntries, listTeacherTournamentAccess } from "./participant-service.js";
import { db } from "./firebase.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { SCHOOL_ID } from "./constants.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

const isTeam=e=>["relay","team"].includes(e.format);

function parseCSV(text) {
 const rows=[]; let row=[], cell="", quoted=false;
 for(let i=0;i<text.length;i++){
  const ch=text[i], next=text[i+1];
  if(ch==='"' && quoted && next==='"'){cell+='"';i++;}
  else if(ch==='"'){quoted=!quoted;}
  else if(ch===","&&!quoted){row.push(cell);cell="";}
  else if((ch==="\n"||ch==="\r")&&!quoted){
   if(ch==="\r"&&next==="\n")i++;
   row.push(cell);cell="";
   if(row.some(v=>String(v).trim()!==""))rows.push(row);
   row=[];
  } else cell+=ch;
 }
 row.push(cell);
 if(row.some(v=>String(v).trim()!==""))rows.push(row);
 if(!rows.length) throw new Error("Fail CSV kosong.");
 const norm=s=>String(s||"").replace(/^\uFEFF/,"").trim().toUpperCase().replace(/[\s-]+/g,"_");
 const headers=rows.shift().map(norm);
 const required=["NO_BADAN","NAMA_PENUH","TAHUN_LAHIR","JANTINA","INDIVIDU_1","INDIVIDU_2","INDIVIDU_3","BERPASUKAN_1","BERPASUKAN_2"];
 const missing=required.filter(h=>!headers.includes(h));
 if(missing.length) throw new Error(`Lajur CSV tidak lengkap: ${missing.join(", ")}.`);
 const indexes=Object.fromEntries(required.map(h=>[h,headers.indexOf(h)]));
 return rows.map((r,i)=>{
  const rawGender=String(r[indexes.JANTINA]||"").trim().toUpperCase();
  const gender=["L","LELAKI","MALE","M"].includes(rawGender)?"male":
    ["P","PEREMPUAN","FEMALE","F"].includes(rawGender)?"female":"";
  const noBadan=String(r[indexes.NO_BADAN]||"").trim().toUpperCase();
  const name=String(r[indexes.NAMA_PENUH]||"").trim().toUpperCase();
  const birthYear=Number(String(r[indexes.TAHUN_LAHIR]||"").trim());
  const individualCodes=[1,2,3].map(n=>String(r[indexes[`INDIVIDU_${n}`]]||"").trim()).filter(v=>v&&v!=="-");
  const teamCodes=[1,2].map(n=>String(r[indexes[`BERPASUKAN_${n}`]]||"").trim()).filter(v=>v&&v!=="-");
  return {line:i+2,noBadan,name,birthYear,gender,individualCodes,teamCodes,errors:[]};
 });
}
function downloadParticipantCSVTemplate() {
 const csv=[
  "NO_BADAN,NAMA_PENUH,TAHUN_LAHIR,JANTINA,INDIVIDU_1,INDIVIDU_2,INDIVIDU_3,BERPASUKAN_1,BERPASUKAN_2",
  "001,ALI BIN ABU,2015,L,100M-L12,200M-L12,LOMPAT JAUH-L12,4X100M-L12,-",
  "002,SITI BINTI AHMAD,2015,P,100M-P12,LOMPAT JAUH-P12,-,4X100M-P12,-"
 ].join("\r\n")+"\r\n";
 const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8;"});
 const url=URL.createObjectURL(blob); const a=document.createElement("a");
 a.href=url;a.download="TEMPLATE_PESERTA_DAN_ACARA_STORMS360.csv";a.click();URL.revokeObjectURL(url);
}
function validateImportedRow(row, events, categories, rules) {
 const errors=[...row.errors], findEvent=code=>events.find(e=>String(e.code||"").trim().toUpperCase()===String(code).trim().toUpperCase());
 const individualEvents=row.individualCodes.map(code=>findEvent(code)), teamEvents=row.teamCodes.map(code=>findEvent(code));
 if(row.individualCodes.length>Number(rules.maxIndividualEvents)) errors.push(`Melebihi had ${rules.maxIndividualEvents} acara individu`);
 if(row.teamCodes.length>Number(rules.maxTeamEvents)) errors.push(`Melebihi had ${rules.maxTeamEvents} acara berpasukan`);
 if(new Set(row.individualCodes.map(x=>x.toUpperCase())).size!==row.individualCodes.length) errors.push("Kod acara individu berulang");
 if(new Set(row.teamCodes.map(x=>x.toUpperCase())).size!==row.teamCodes.length) errors.push("Kod acara berpasukan berulang");
 const chosen=[...individualEvents,...teamEvents];
 [...row.individualCodes,...row.teamCodes].forEach((code,i)=>{if(!chosen[i])errors.push(`Kod acara tidak ditemui: ${code}`);});
 const disciplines=new Set();
 chosen.forEach((e,i)=>{
  if(!e)return;
  if(e.status!=="active")errors.push(`Acara tidak aktif: ${e.code}`);
  const expectedTeam=i>=individualEvents.length;
  if(isTeam(e)!==expectedTeam)errors.push(`Jenis acara tidak sepadan: ${e.code}`);
  const cat=categories.find(c=>c.id===e.categoryId);
  if(!cat||cat.status!=="active")errors.push(`Kategori tidak aktif/tidak ditemui: ${e.code}`);
  else if(!(cat.eligibleBirthYears||[]).map(Number).includes(Number(row.birthYear))||(cat.gender!=="mixed"&&cat.gender!==row.gender))errors.push(`Tidak layak kategori: ${e.code}`);
  const key=String(e.disciplineKey||e.baseEventCode||e.code||e.name).toUpperCase().replace(/[-_ ](L|P)?\d{1,2}$/," ").replace(/\s+/g," ").trim();
  if(disciplines.has(key))errors.push(`Pertindihan disiplin: ${key}`);
  disciplines.add(key);
 });
 return {...row,individualEventIds:individualEvents.filter(Boolean).map(e=>e.id),teamEventIds:teamEvents.filter(Boolean).map(e=>e.id),errors:[...new Set(errors)]};
}

export async function renderParticipantManagement(container, notify, user, profile){
 const admin=profile.role==="admin";
 container.innerHTML=`<section class="user-management"><div class="section-heading"><div><span class="role-chip">PENGURUSAN PESERTA</span><h2>Participant Management</h2><p class="muted">Pendaftaran peserta dan acara mengikut kejohanan serta rumah sukan.</p></div><button class="secondary-button" id="pm-refresh">MUAT SEMULA</button></div><div class="pm-tournament-picker"><label for="pm-tournament">PILIH KEJOHANAN</label><div class="pm-select-wrap"><select id="pm-tournament"><option value="">Memuatkan senarai kejohanan…</option></select><span class="pm-select-chevron" aria-hidden="true">⌄</span></div><p class="pm-picker-hint">Pilih kejohanan untuk memaparkan maklumat penyertaan.</p></div><div id="pm-workspace"></div></section>`;
 const $=s=>container.querySelector(s); let tid="",houses=[],assignments=[],categories=[],events=[],participants=[],rules={maxIndividualEvents:3,maxTeamEvents:2},houseId="";
 let tournaments;
 if(admin) {
  tournaments=await listTournaments();
 } else {
  const accessList=await listTeacherTournamentAccess(user.uid);
  tournaments=await Promise.all(accessList.map(async access=>{
   const snap=await getDoc(doc(db,"schools",SCHOOL_ID,"tournaments",access.id));
   return snap.exists()?{id:access.id,...snap.data()}:null;
  }));
  tournaments=tournaments.filter(Boolean);
 }
 $("#pm-tournament").innerHTML='<option value="">Pilih kejohanan</option>'+tournaments.map(t=>`<option value="${esc(t.id)}">${esc(t.name||"Nama kejohanan belum ditetapkan")}${t.year?` (${esc(t.year)})`:""}</option>`).join("");
 async function load(){
  if(admin) houseId=""; else {const access=await getDoc(doc(db,"schools",SCHOOL_ID,"members",user.uid,"tournamentAccess",tid));houseId=access.exists()?access.data().assignedHouseId:"";if(!houseId)throw new Error("Akaun ini belum ditugaskan kepada rumah sukan bagi kejohanan ini.");}
  [houses,assignments,categories,events,participants,rules]=await Promise.all([listHouses(tid),admin?listAssignments(tid):Promise.resolve([]),listCategories(tid),listEvents(tid),listParticipants(tid,admin?(houseId||null):houseId),getParticipantRules(tid)]);
  if(admin && !rules.configured){await saveParticipantRules(tid,3,2,user.uid);rules=await getParticipantRules(tid);}
  render();
 }
 function render(){
  const own=participants.filter(p=>admin?(houseId?p.houseId===houseId:true):p.houseId===houseId);
  const houseOptions=houses.filter(h=>h.status!=="disabled").map(h=>`<option value="${esc(h.id)}">${esc(h.name)}</option>`).join("");
  $("#pm-workspace").innerHTML=`<div id="pm-feedback" class="message-panel" hidden></div>
   ${admin?`<div class="edit-card"><h3>Tetapan had penyertaan</h3><p class="muted">Had individu dan berpasukan dikira secara berasingan. Perubahan tidak memadam pendaftaran sedia ada.</p><div class="ec-form"><label>Maksimum acara individu<input id="pm-max-ind" type="number" min="0" max="20" value="${Number(rules.maxIndividualEvents??3)}"></label><label>Maksimum acara berpasukan<input id="pm-max-team" type="number" min="0" max="20" value="${Number(rules.maxTeamEvents??2)}"></label><button class="primary-button" id="pm-save-rules">SIMPAN HAD PENYERTAAN</button></div></div><label>Tapis rumah sukan<select id="pm-house-filter"><option value="">Semua rumah</option>${houseOptions}</select></label>`:`<p class="message-panel success">Rumah sukan anda: <strong>${esc(houses.find(h=>h.id===houseId)?.name||houseId)}</strong></p>`}
   ${!admin?`<div class="pm-register-panel"><div class="pm-panel-heading"><div><span class="role-chip">GURU SUKAN</span><h3>Daftar peserta</h3><p class="muted">Pendaftaran hanya untuk peserta rumah sukan yang ditugaskan kepada anda.</p></div></div><div class="ec-form"><label>No. badan<input id="pm-bib" maxlength="20" placeholder="CONTOH: 001"></label><label>Nama penuh<input id="pm-name" maxlength="120" placeholder="NAMA PESERTA"></label><label>Tahun lahir<input id="pm-year" type="number" min="1990" max="2100" placeholder="2022"></label><label>Jantina<select id="pm-gender"><option value="male">Lelaki</option><option value="female">Perempuan</option></select></label><input id="pm-house" type="hidden" value="${esc(houseId)}"><button class="primary-button" id="pm-add">DAFTAR PESERTA</button></div><div class="pm-csv-tools"><div><strong>Import senarai peserta (CSV)</strong><p class="muted">Import peserta bersama pilihan sehingga 3 acara individu dan 2 acara berpasukan. Rumah sukan ditetapkan mengikut penugasan anda.</p></div><div class="pm-csv-actions"><button type="button" class="secondary-button" id="pm-csv-template">MUAT TURUN TEMPLATE CSV</button><button type="button" class="secondary-button" id="pm-csv-choose">PILIH FAIL CSV</button><input type="file" id="pm-csv-file" accept=".csv,text/csv" hidden></div><div id="pm-csv-preview"></div></div></div>`:`<div class="pm-admin-note"><strong>Mod pemantauan Admin</strong><span>Admin menetapkan peraturan dan memantau data peserta. Pendaftaran serta pengurusan penyertaan peserta dilakukan oleh Guru Sukan.</span></div>`}
   <h3>${admin?"Pemantauan peserta":"Senarai peserta rumah sukan"} (${own.length})</h3><div class="table-wrap"><table><thead><tr><th>No. badan</th><th>Nama peserta</th><th>Tahun lahir</th><th>Rumah</th><th>Individu</th><th>Berpasukan</th>${admin?"":"<th>Tindakan</th>"}</tr></thead><tbody>${own.map(p=>`<tr><td><strong>${esc(p.noBadan||"—")}</strong></td><td><strong>${esc(p.name)}</strong><small>${esc(p.id)}</small></td><td>${esc(p.birthYear)}</td><td>${esc(houses.find(h=>h.id===p.houseId)?.name||p.houseId)}</td><td>${(p.individualEventIds||[]).length}/${rules.maxIndividualEvents}</td><td>${(p.teamEventIds||[]).length}/${rules.maxTeamEvents}</td>${admin?"":`<td><button class="small-button" data-entries="${esc(p.id)}">Urus acara</button></td>`}</tr>`).join("")||`<tr><td colspan="${admin?6:7}">Belum ada peserta.</td></tr>`}</tbody></table></div><div id="pm-entry-editor"></div>`;
  if(admin){$("#pm-house-filter").addEventListener("change",e=>{houseId=e.target.value;render();$("#pm-house-filter").value=houseId;});$("#pm-save-rules").addEventListener("click",async e=>{try{e.currentTarget.disabled=true;await saveParticipantRules(tid,$("#pm-max-ind").value,$("#pm-max-team").value,user.uid);notify("Had penyertaan berjaya dikemaskini.","success");await load();}catch(err){notify(err.message,"error");e.currentTarget.disabled=false;}});}
  if(!admin){
   $("#pm-add").addEventListener("click",async e=>{try{e.currentTarget.disabled=true;await saveParticipant(tid,{noBadan:$("#pm-bib").value,name:$("#pm-name").value,birthYear:$("#pm-year").value,gender:$("#pm-gender").value,houseId:$("#pm-house").value},null,user.uid);notify("Peserta berjaya didaftarkan.","success");await load();}catch(err){notify(err.message,"error");e.currentTarget.disabled=false;}});
   $("#pm-csv-template").addEventListener("click",downloadParticipantCSVTemplate);
   $("#pm-csv-choose").addEventListener("click",()=>$("#pm-csv-file").click());
   let csvRows=[];
   $("#pm-csv-file").addEventListener("change",async e=>{
    const file=e.target.files?.[0]; if(!file)return;
    try{
     if(!file.name.toLowerCase().endsWith(".csv"))throw new Error("Sila pilih fail berformat .csv.");
     const parsed=parseCSV(await file.text());
     csvRows=parsed.map(r=>{
      const errors=[];
      if(!r.noBadan)errors.push("No. badan kosong");
      if(!r.name)errors.push("Nama kosong");
      if(!Number.isInteger(r.birthYear)||r.birthYear<1990||r.birthYear>2100)errors.push("Tahun lahir tidak sah");
      if(!r.gender)errors.push("Jantina tidak sah (L/P)");
      return validateImportedRow({...r,errors},events,categories,rules);
     });
     const valid=csvRows.filter(r=>!r.errors.length), invalid=csvRows.filter(r=>r.errors.length);
     const eventLabel=ids=>ids.map(id=>{const ev=events.find(x=>x.id===id);return ev?.code||id;}).join(", ")||"—";
     $("#pm-csv-preview").innerHTML=`<div class="pm-csv-summary"><strong>${valid.length} rekod lengkap dan layak</strong><span>${invalid.length} rekod perlu diperbetulkan</span></div><div class="table-wrap"><table><thead><tr><th>Baris</th><th>No. badan</th><th>Nama</th><th>Individu</th><th>Berpasukan</th><th>Status</th></tr></thead><tbody>${csvRows.slice(0,50).map(r=>`<tr><td>${r.line}</td><td>${esc(r.noBadan||"—")}</td><td>${esc(r.name)}</td><td>${esc(r.individualCodes.join(", ")||"—")}</td><td>${esc(r.teamCodes.join(", ")||"—")}</td><td>${r.errors.length?`<span class="error-text">${esc(r.errors.join("; "))}</span>`:'<span class="success-text">Sedia</span>'}</td></tr>`).join("")}</tbody></table></div>${csvRows.length>50?`<p class="muted">Paparan 50 daripada ${csvRows.length} rekod.</p>`:""}<button type="button" class="primary-button" id="pm-csv-import" ${valid.length?"":"disabled"}>IMPORT ${valid.length} PESERTA + ACARA</button>`;
     $("#pm-csv-import")?.addEventListener("click",async ev=>{
      const btn=ev.currentTarget;btn.disabled=true;let success=0,failed=[];
      for(const r of valid){
       try{
        await saveParticipant(tid,{noBadan:r.noBadan,name:r.name,birthYear:r.birthYear,gender:r.gender,houseId,individualEventIds:r.individualEventIds,teamEventIds:r.teamEventIds},null,user.uid);
        success++;
       }catch(err){failed.push(`Baris ${r.line}: ${err.message}`);}
      }
      notify(`${success} peserta bersama pilihan acara berjaya diimport.${failed.length?` ${failed.length} gagal.`:""}`,"success");
      if(failed.length)$("#pm-csv-preview").innerHTML+=`<div class="message-panel error">${failed.map(esc).join("<br>")}</div>`;
      if(success)await load();
     });
    }catch(err){notify(err.message,"error");$("#pm-csv-preview").innerHTML=`<div class="message-panel error">${esc(err.message)}</div>`;}
   });
   container.querySelectorAll("[data-entries]").forEach(btn=>btn.addEventListener("click",()=>entryEditor(btn.dataset.entries)));
  }
 }
 function entryEditor(id){
  const p=participants.find(x=>x.id===id);const area=$("#pm-entry-editor");
  const selectedI=new Set(p.individualEventIds||[]),selectedT=new Set(p.teamEventIds||[]);
  const eligibleForParticipant=e=>{
   const c=categories.find(x=>x.id===e.categoryId);
   return e.status==="active"&&c?.status==="active"&&(c?.eligibleBirthYears||[]).map(Number).includes(Number(p.birthYear))&&(c?.gender==="mixed"||c?.gender===p.gender);
  };
  const allIndividual=events.filter(e=>!isTeam(e));
  const allTeam=events.filter(e=>isTeam(e));
  const inds=allIndividual.filter(eligibleForParticipant);
  const teams=allTeam.filter(eligibleForParticipant);
  // Keep existing selections visible for review even if eligibility/status changed;
  // this lets the teacher remove them instead of silently hiding saved data.
  const oldInvalidI=allIndividual.filter(e=>selectedI.has(e.id)&&!eligibleForParticipant(e));
  const oldInvalidT=allTeam.filter(e=>selectedT.has(e.id)&&!eligibleForParticipant(e));
  const make=(list,set,prefix,oldInvalid=false)=>list.map(e=>{
   const c=categories.find(x=>x.id===e.categoryId);
   const note=oldInvalid?"Penyertaan sedia ada tidak lagi layak/aktif — nyahpilih untuk membuang":"Layak berdasarkan tahun lahir dan jantina";
   return `<label class="check-row${oldInvalid?" check-row-warning":""}"><input type="checkbox" data-${prefix}="${esc(e.id)}" ${set.has(e.id)?"checked":""}><span><strong>${esc(e.code)} — ${esc(e.name)}</strong><small>${esc(c?.code||"Kategori")} · ${note}</small></span></label>`;
  }).join("");
  const invalidNotice=(oldInvalidI.length||oldInvalidT.length)?`<div class="message-panel error pm-entry-warning"><strong>Semakan penyertaan sedia ada</strong><p>Peserta mempunyai acara yang tidak lagi memenuhi syarat atau sudah tidak aktif. Nyahpilih acara berkenaan jika mahu membuangnya. Jika dikekalkan, sistem tidak akan membenarkan simpanan.</p></div>`:"";
  area.innerHTML=`<div class="pm-modal-backdrop" id="pm-modal-backdrop"><section class="pm-entry-modal" role="dialog" aria-modal="true" aria-labelledby="pm-entry-title"><div class="pm-modal-head"><div><span class="role-chip">PENETAPAN ACARA</span><h3 id="pm-entry-title">${esc(p.name)}</h3><p class="muted">Tahun lahir ${esc(p.birthYear)} · ${esc(houses.find(h=>h.id===p.houseId)?.name||p.houseId)}</p></div><button type="button" class="pm-modal-close" id="pm-modal-close" aria-label="Tutup">×</button></div><p class="muted">Hanya acara yang layak dipaparkan. Had: ${rules.maxIndividualEvents} individu dan ${rules.maxTeamEvents} berpasukan.</p>${invalidNotice}${oldInvalidI.length?`<h4>Acara individu sedia ada — perlu semakan</h4><div class="pm-checklist">${make(oldInvalidI,selectedI,"individual",true)}</div>`:""}<h4>Acara individu yang layak (${inds.length})</h4><div class="pm-checklist">${make(inds,selectedI,"individual")||"Tiada acara individu yang layak untuk peserta ini."}</div>${oldInvalidT.length?`<h4>Acara berpasukan sedia ada — perlu semakan</h4><div class="pm-checklist">${make(oldInvalidT,selectedT,"team",true)}</div>`:""}<h4>Acara berpasukan yang layak (${teams.length})</h4><div class="pm-checklist">${make(teams,selectedT,"team")||"Tiada acara berpasukan yang layak untuk peserta ini."}</div><div class="pm-modal-actions"><button type="button" class="secondary-button" id="pm-modal-cancel">BATAL</button><button class="primary-button" id="pm-save-entries">SIMPAN PENYERTAAN</button></div></section></div>`;
  const close=()=>area.innerHTML="";
  $("#pm-modal-close").addEventListener("click",close);$("#pm-modal-cancel").addEventListener("click",close);
  $("#pm-modal-backdrop").addEventListener("click",e=>{if(e.target.id==="pm-modal-backdrop")close();});
  area.querySelector("#pm-save-entries").addEventListener("click",async e=>{
   try{e.currentTarget.disabled=true;const i=[...area.querySelectorAll("[data-individual]:checked")].map(x=>x.dataset.individual);const t=[...area.querySelectorAll("[data-team]:checked")].map(x=>x.dataset.team);await saveParticipantEntries(tid,p,i,t,events,categories,rules,user.uid);notify("Penyertaan acara berjaya dikemaskini.","success");close();await load();}
   catch(err){notify(err.message,"error");e.currentTarget.disabled=false;}
  });
 }
 $("#pm-tournament").addEventListener("change",async e=>{tid=e.target.value;if(!tid){$("#pm-workspace").innerHTML="";return;}try{await load();}catch(err){notify(err.message,"error");$("#pm-workspace").innerHTML=`<div class="message-panel error">${esc(err.message)}</div>`;}});
 $("#pm-refresh").addEventListener("click",()=>tid?load().catch(e=>notify(e.message,"error")):notify("Pilih kejohanan dahulu.","error"));
}

import { listChampionshipRecords, listChampionshipRecordHistory, approveRecordProposalAsOfficial, saveChampionshipRecord, removeChampionshipRecord, listRecordProposals, watchRecordProposals, decideRecordProposal, importLegacyRecords } from "./championship-record-service.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export async function renderChampionshipRecordManagement(mount,showMessage,user){
 let stopProposalWatch=null;
 function updatePendingProposals(proposals){
  const pending=proposals.filter(p=>p.status==="pending");
  const summary=mount.querySelector("#record-pending-summary");
  if(summary)summary.textContent=String(pending.length);
  const panel=mount.querySelector("#record-proposals-panel");
  if(panel)panel.innerHTML=`<h3>Calon rekod menunggu pengesahan (${pending.length})</h3><div class="table-wrap"><table><thead><tr><th>Acara / Kategori</th><th>Keputusan</th><th>Pemegang</th><th>Tindakan</th></tr></thead><tbody>${pending.map(p=>`<tr><td>${esc(p.eventName)} · ${esc(p.categoryCode)}</td><td>${esc(p.recordValue)} ${esc(p.unit)}</td><td>${esc(p.holderName)}</td><td><button class="small-button" data-approve="${esc(p.id)}">Lulus</button> <button class="small-button" data-reject="${esc(p.id)}">Tolak</button></td></tr>`).join("")||'<tr><td colspan="4">Tiada calon rekod menunggu.</td></tr>'}</tbody></table></div>`;
  panel?.querySelectorAll("[data-approve],[data-reject]").forEach(b=>b.onclick=async()=>{
   const p=pending.find(x=>x.id===(b.dataset.approve||b.dataset.reject));
   if(!p)return;
   const decision=b.dataset.approve?"approved":"rejected";
   const note=prompt(decision==="rejected"?"Sebab penolakan:":"Catatan Admin (pilihan):","")||"";
   try{await decideRecordProposal(p,decision,user.uid,note);if(decision==="approved")await approveRecordProposalAsOfficial(p,user.uid);showMessage("Keputusan calon rekod dikemaskini.","success");}
   catch(e){showMessage(e.message,"error");}
  });
 }
 async function render(){
  const [records,proposals]=await Promise.all([listChampionshipRecords(),listRecordProposals()]);
  mount.innerHTML=`<section class="record-management">
   <div class="section-heading"><div><span class="role-chip">PENGURUSAN REKOD SEKOLAH</span><h2>Rekod Kejohanan</h2><p class="muted">Rekod induk sekolah merentas tahun kejohanan.</p></div><button class="secondary-button" id="record-refresh">MUAT SEMULA</button></div>
   <div class="ae-summary"><div><strong>${records.length}</strong><span>Rekod rasmi</span></div><div><strong>${records.filter(r=>r.holderType==="team").length}</strong><span>Rekod pasukan</span></div><div><strong id="record-pending-summary">${proposals.filter(p=>p.status==="pending").length}</strong><span>Calon menunggu</span></div></div>
   <div class="record-tools" role="group" aria-label="Tindakan rekod kejohanan"><button type="button" class="record-action record-action-primary" id="record-add"><span class="record-action-icon" aria-hidden="true">＋</span><span>Tambah Rekod</span></button><label class="record-action record-action-secondary record-upload"><span class="record-action-icon" aria-hidden="true">↑</span><span>Import CSV</span><input id="record-csv" type="file" accept=".csv,text/csv" hidden></label><a class="record-action record-action-outline" href="./assets/rekod-kejohanan-template.csv" download><span class="record-action-icon" aria-hidden="true">↓</span><span>Muat Turun Templat CSV</span></a></div>
   <div id="record-editor"></div>
   <h3>Rekod rasmi</h3><div class="table-wrap"><table><thead><tr><th>Acara</th><th>Kategori</th><th>Rekod</th><th>Tahun</th><th>Pemegang</th><th>Tindakan</th></tr></thead><tbody>${records.map(r=>`<tr><td>${esc(r.eventName)}<small>${esc(r.eventCode)} · ${esc(r.eventType)}</small></td><td>${esc(r.categoryCode)}</td><td>${esc(r.recordValue)} ${esc(r.unit)}</td><td>${esc(r.recordYear)}</td><td>${esc(r.holderName)}${r.teamMembers?.length?`<small>${esc(r.teamMembers.join(", "))}</small>`:""}</td><td><button class="small-button" data-history="${esc(r.id)}">Sejarah</button> <button class="small-button" data-edit="${esc(r.id)}">Edit</button> <button class="small-button" data-delete="${esc(r.id)}">Padam</button></td></tr>`).join("")||'<tr><td colspan="6">Belum ada rekod rasmi. Kategori tanpa rekod dianggap belum mempunyai rekod.</td></tr>'}</tbody></table></div><div id="record-history-panel"></div>
   <div id="record-proposals-panel"><h3>Calon rekod menunggu pengesahan (${proposals.filter(p=>p.status==="pending").length})</h3><div class="table-wrap"><table><thead><tr><th>Acara / Kategori</th><th>Keputusan</th><th>Pemegang</th><th>Tindakan</th></tr></thead><tbody>${proposals.filter(p=>p.status==="pending").map(p=>`<tr><td>${esc(p.eventName)} · ${esc(p.categoryCode)}</td><td>${esc(p.recordValue)} ${esc(p.unit)}</td><td>${esc(p.holderName)}</td><td><button class="small-button" data-approve="${esc(p.id)}">Lulus</button> <button class="small-button" data-reject="${esc(p.id)}">Tolak</button></td></tr>`).join("")||'<tr><td colspan="4">Tiada calon rekod menunggu.</td></tr>'}</tbody></table></div></div>
  </section>`;
  const editor=document.getElementById("record-editor");
  const formHtml=(r={})=>`<form id="record-form" class="record-form">
   <label>Kod acara<input name="eventCode" required value="${esc(r.eventCode||"")}"></label><label>Nama acara<input name="eventName" required value="${esc(r.eventName||"")}"></label>
   <label>Jenis<select name="eventType"><option value="Balapan" ${r.eventType==="Balapan"?"selected":""}>Balapan</option><option value="Padang" ${r.eventType==="Padang"?"selected":""}>Padang</option></select></label>
   <label>Kategori<input name="categoryCode" required placeholder="L9 / P9" value="${esc(r.categoryCode||"")}"></label><label>Nilai rekod<input name="recordValue" type="number" step="any" min="0.001" required value="${esc(r.recordValue??"")}"></label>
   <label>Unit<select name="unit"><option value="saat" ${r.unit==="saat"?"selected":""}>Saat</option><option value="meter" ${r.unit==="meter"?"selected":""}>Meter</option><option value="mata" ${r.unit==="mata"?"selected":""}>Mata</option></select></label>
   <label>Jenis pemegang<select name="holderType"><option value="individual" ${r.holderType!=="team"?"selected":""}>Individu</option><option value="team" ${r.holderType==="team"?"selected":""}>Pasukan / Relay</option></select></label>
   <label>Nama pemegang<input name="holderName" required value="${esc(r.holderName||"")}"></label><label>Ahli pasukan (asingkan dengan |)<input name="teamMembers" value="${esc((r.teamMembers||[]).join(" | "))}"></label><label>Tahun rekod dicapai<input name="recordYear" type="number" min="1900" max="2100" required value="${esc(r.recordYear||new Date().getFullYear())}"></label>
   <div><button class="primary-button" type="submit">SIMPAN</button> <button class="secondary-button" type="button" id="record-cancel">BATAL</button></div></form>`;
  function bindForm(r=null){editor.innerHTML=formHtml(r||{});document.getElementById("record-cancel").onclick=()=>editor.innerHTML="";document.getElementById("record-form").onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));try{await saveChampionshipRecord(data,user.uid,r?.id||null);showMessage("Rekod berjaya disimpan.","success");await render();}catch(err){showMessage(err.message,"error");}};}
  document.getElementById("record-add").onclick=()=>bindForm();
  document.getElementById("record-refresh").onclick=()=>render().catch(e=>showMessage(e.message,"error"));
  document.querySelectorAll("[data-history]").forEach(b=>b.onclick=async()=>{const panel=document.getElementById("record-history-panel");panel.innerHTML="<p class=muted>Memuatkan sejarah rekod...</p>";try{const r=records.find(x=>x.id===b.dataset.history);const history=await listChampionshipRecordHistory(r.id);const rows=[...history,{...r,id:"current",historyReason:"active_record",archivedAt:null}].sort((a,b)=>Number(a.recordYear||0)-Number(b.recordYear||0));panel.innerHTML=`<h3>Sejarah Rekod: ${esc(r.eventName)} · ${esc(r.categoryCode)}</h3><div class="table-wrap"><table><thead><tr><th>Tahun</th><th>Pemegang</th><th>Pencapaian</th><th>Status</th><th>Catatan</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.recordYear||"—")}</td><td>${esc(x.holderName||"—")}${x.teamMembers?.length?`<small>${esc(x.teamMembers.join(", "))}</small>`:""}</td><td>${esc(x.recordValue)} ${esc(x.unit)}</td><td>${x.id==="current"?'<span class="role-chip">REKOD AKTIF</span>':'<span class="muted">Telah dipecahkan</span>'}</td><td>${esc(x.historyReason||"—")}</td></tr>`).join("")}</tbody></table></div>`;}catch(e){panel.innerHTML=`<p class="muted">${esc(e.message)}</p>`;}});
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>bindForm(records.find(r=>r.id===b.dataset.edit)));
  document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(confirm("Padam rekod ini? Sejarah subkoleksi juga perlu diurus berasingan.")){try{await removeChampionshipRecord(b.dataset.delete);await render();showMessage("Rekod dipadam.","success");}catch(e){showMessage(e.message,"error");}}});
  document.querySelectorAll("[data-approve],[data-reject]").forEach(b=>b.onclick=async()=>{const p=proposals.find(x=>x.id===(b.dataset.approve||b.dataset.reject));const decision=b.dataset.approve?"approved":"rejected";const note=prompt(decision==="rejected"?"Sebab penolakan:":"Catatan Admin (pilihan):","")||"";try{await decideRecordProposal(p,decision,user.uid,note);if(decision==="approved")await approveRecordProposalAsOfficial(p,user.uid);await render();showMessage("Keputusan calon rekod dikemaskini.","success");}catch(e){showMessage(e.message,"error");}});
  document.getElementById("record-csv").onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const text=await file.text();const lines=text.replace(/^\uFEFF/,"").split(/\r?\n/).filter(Boolean);const headers=lines.shift().split(",").map(x=>x.trim().toUpperCase());const rows=lines.map(line=>{const vals=line.split(",");return Object.fromEntries(headers.map((h,i)=>[h,(vals[i]||"").trim().replace(/^"|"$/g,"")]))});const result=await importLegacyRecords(rows,user.uid);showMessage(`Import selesai: ${result.count} berjaya, ${result.errors.length} gagal. ${result.errors.slice(0,5).join(" | ")}`,"info");await render();}catch(err){showMessage(err.message,"error");}};
 }
 await render();
 if(!stopProposalWatch){
  stopProposalWatch=watchRecordProposals(updatePendingProposals,error=>{
   console.error("STORMS360: gagal menerima kemas kini calon rekod secara langsung.",error);
   showMessage("Kemas kini calon rekod langsung terputus. Gunakan MUAT SEMULA untuk menyemak semula.","warning");
  });
 }
}

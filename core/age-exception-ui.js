import { listTournaments } from "./tournament-service.js";
import { listCategories,listEvents } from "./event-category-service.js";
import { getParticipantRules,listParticipants,listTeacherTournamentAccess } from "./participant-service.js";
import { createAgeExceptionRequest,listAgeExceptionRequests,reviewAgeExceptionRequest } from "./age-exception-service.js";
import { db } from "./firebase.js";
import { doc,getDoc } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { SCHOOL_ID } from "./constants.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const genderLabel=v=>({male:"Lelaki",female:"Perempuan"}[v]||v||"—");
const roleLabel=v=>({main:"Utama",reserve:"Simpanan"}[v]||v||"—");
const statusLabel=v=>({pending:"Menunggu",approved:"Diluluskan",rejected:"Ditolak"}[v]||v);
const dateLabel=v=>v?.toDate? v.toDate().toLocaleString("ms-MY"):"—";
// Selaraskan kunci disiplin dengan semakan pada age-exception-service.js.
const disciplineKey=e=>String(e?.disciplineKey||e?.baseEventCode||e?.code||e?.name||"").toUpperCase().replace(/[-_ ](L|P)?\d{1,2}$/," ").replace(/\s+/g," ").trim();
// Pengecualian hanya ditawarkan untuk kategori yang lebih tinggi daripada umur asal peserta.
// eligibleBirthYears menyimpan tahun lahir yang layak bagi setiap kategori.
const isHigherAgeCategory=(category,participantBirthYear)=>{
 const years=(category?.eligibleBirthYears||[]).map(Number).filter(Number.isFinite);
 if(!years.length||!Number.isFinite(Number(participantBirthYear))) return false;
 return Math.max(...years)<Number(participantBirthYear);
};

export async function renderAgeExceptionManagement(container,notify,user,role){
 const admin=role==="admin";
 container.innerHTML=`<section class="user-management"><div class="section-heading"><div><span class="role-chip">${admin?"ADMIN":"GURU SUKAN"}</span><h2>Permohonan Pengecualian Kategori Umur</h2><p class="muted">${admin?"Semak, lulus atau tolak permohonan pengecualian umur Guru Sukan.":"Mohon kebenaran menyertai acara di luar kategori umur asal peserta. Semua permohonan tertakluk kepada kelulusan Admin."}</p></div><button class="secondary-button" id="ae-refresh">MUAT SEMULA</button></div><div class="pm-tournament-picker"><label for="ae-tournament">PILIH KEJOHANAN</label><div class="pm-select-wrap"><select id="ae-tournament"><option value="">Memuatkan kejohanan…</option></select></div></div><div id="ae-workspace"></div></section>`;
 const $=s=>container.querySelector(s); let tid="",houseId="",participants=[],categories=[],events=[],rules={},requests=[];
 let tournaments=[];
 if(admin) tournaments=await listTournaments();
 else {const accesses=await listTeacherTournamentAccess(user.uid);tournaments=(await Promise.all(accesses.map(async a=>{const s=await getDoc(doc(db,"schools",SCHOOL_ID,"tournaments",a.id));return s.exists()?{id:a.id,...s.data()}:null;}))).filter(Boolean);}
 $("#ae-tournament").innerHTML='<option value="">Pilih kejohanan</option>'+tournaments.map(t=>`<option value="${esc(t.id)}">${esc(t.name||t.id)}${t.year?` (${esc(t.year)})`:""}</option>`).join("");
 async function load(){
  if(!tid)return;
  if(!admin){const a=await getDoc(doc(db,"schools",SCHOOL_ID,"members",user.uid,"tournamentAccess",tid));houseId=a.exists()?a.data().assignedHouseId:"";if(!houseId)throw new Error("Akaun ini belum ditugaskan kepada rumah sukan bagi kejohanan ini.");}
  [participants,categories,events,rules,requests]=await Promise.all([listParticipants(tid,admin?null:houseId),listCategories(tid),listEvents(tid),getParticipantRules(tid),listAgeExceptionRequests(tid,admin?null:houseId)]);
  render();
 }
 function render(){
  const pending=requests.filter(r=>r.status==="pending");
  const rows=requests.map(r=>`<tr><td><strong>${esc(r.participantName)}</strong><small>${esc(r.noBadan)} · ${esc(r.houseId)}</small></td><td>${esc(r.birthYear)} tahun</td><td>${esc(r.eventCode||r.eventName)}<small>${esc(r.categoryName)}</small></td><td>${esc(roleLabel(r.requestedRole))}</td><td><span class="ae-status ae-${esc(r.status)}">${esc(statusLabel(r.status))}</span></td><td>${esc(r.reason)}</td>${admin?`<td>${r.status==="pending"?`<button class="small-button" data-review="${esc(r.id)}">Semak</button>`:`${esc(r.adminNote||"—")}<small>${esc(dateLabel(r.reviewedAt))}</small>`}</td>`:""}</tr>`).join("");
  const teacherForm=!admin?`<div class="edit-card"><h3>Buat permohonan baharu</h3><form id="ae-form"><div class="pm-reserve-fields"><label>PESERTA<select name="participantId" id="ae-participant" required><option value="">Pilih peserta</option>${participants.filter(p=>p.status!=="disabled").map(p=>`<option value="${esc(p.id)}">${esc(p.noBadan||"—")} · ${esc(p.name)} (${esc(p.birthYear)})</option>`).join("")}</select></label><label>ACARA DIPOHON<select name="eventId" id="ae-event" required><option value="">Pilih peserta dahulu</option></select></label><label>PERANAN DIPOHON<select name="requestedRole" required><option value="main">Peserta utama</option><option value="reserve">Peserta simpanan</option></select></label></div><label>SEBAB PERMOHONAN<textarea name="reason" rows="3" minlength="10" maxlength="1000" required placeholder="Nyatakan sebab peserta memohon menyertai kategori umur ini..."></textarea></label><p class="muted">Pengecualian hanya untuk syarat umur. Syarat jantina, had acara dan larangan pertindihan disiplin tetap dikuatkuasakan.</p><button class="primary-button" type="submit">HANTAR PERMOHONAN</button></form></div>`:"";
  $("#ae-workspace").innerHTML=`${!admin?`<p class="message-panel success">Rumah sukan anda: <strong>${esc(houseId)}</strong></p>${teacherForm}`:`<div class="ae-summary"><div><strong>${requests.length}</strong><span>Jumlah permohonan</span></div><div><strong>${pending.length}</strong><span>Menunggu keputusan</span></div></div>`}<div class="edit-card"><h3>${admin?"Senarai permohonan Guru Sukan":"Sejarah permohonan rumah sukan"}</h3><div class="table-wrap"><table><thead><tr><th>Peserta</th><th>Umur</th><th>Acara / Kategori</th><th>Peranan</th><th>Status</th><th>Sebab</th>${admin?"<th>Tindakan</th>":""}</tr></thead><tbody>${rows||`<tr><td colspan="${admin?7:6}">Tiada permohonan direkodkan.</td></tr>`}</tbody></table></div><div id="ae-review-area"></div></div>`;
  if(!admin){
   const participantSelect=$("#ae-participant"),eventSelect=$("#ae-event");
   participantSelect.addEventListener("change",()=>{
    const p=participants.find(x=>x.id===participantSelect.value); if(!p){eventSelect.innerHTML='<option value="">Pilih peserta dahulu</option>';return;}
    // Ambil semua penyertaan utama dan simpanan supaya disiplin yang sama
    // tidak boleh dipohon semula dalam kategori lain.
    const joinedIds=[...(p.individualEventIds||[]),...(p.teamEventIds||[]),...(p.reserveIndividualEventIds||[]),...(p.reserveTeamEventIds||[])];
    const joinedDisciplines=new Set(joinedIds.map(id=>events.find(e=>e.id===id)).filter(Boolean).map(disciplineKey));
    // Elakkan permohonan berganda bagi disiplin yang masih menunggu keputusan.
    const pendingDisciplines=new Set(requests.filter(r=>r.participantId===p.id&&r.status==="pending").map(r=>disciplineKey(events.find(e=>e.id===r.eventId))));
    const options=events.filter(e=>e.status==="active").filter(e=>{
     const c=categories.find(x=>x.id===e.categoryId&&x.status==="active");
     if(!c||!isHigherAgeCategory(c,p.birthYear)||(c.gender!=="mixed"&&c.gender!==p.gender))return false;
     const key=disciplineKey(e);
     return key&&!joinedDisciplines.has(key)&&!pendingDisciplines.has(key);
    });
    eventSelect.innerHTML='<option value="">Pilih acara yang dimohon</option>'+options.map(e=>{const c=categories.find(x=>x.id===e.categoryId);return `<option value="${esc(e.id)}">${esc(e.code||e.name)} — ${esc(e.name)} (${esc(c?.name||c?.code||"Kategori")})</option>`;}).join("");
    if(!options.length)eventSelect.innerHTML='<option value="">Tiada acara yang layak dan bebas pertindihan disiplin</option>';
   });
   $("#ae-form").addEventListener("submit",async ev=>{ev.preventDefault();const form=ev.currentTarget,btn=form.querySelector("button[type=submit]"),fd=new FormData(form);const p=participants.find(x=>x.id===fd.get("participantId"));try{btn.disabled=true;await createAgeExceptionRequest(tid,{participant:p,eventId:fd.get("eventId"),requestedRole:fd.get("requestedRole"),reason:fd.get("reason")},events,categories,rules,user.uid);notify("Permohonan pengecualian umur berjaya dihantar kepada Admin.","success");await load();}catch(e){notify(e.message,"error");btn.disabled=false;}});
  }else{
   container.querySelectorAll("[data-review]").forEach(btn=>btn.addEventListener("click",()=>{
    const r=requests.find(x=>x.id===btn.dataset.review),area=$("#ae-review-area");
    area.innerHTML=`<div class="edit-card ae-review-card"><h3>Semakan permohonan: ${esc(r.participantName)}</h3><p><strong>${esc(r.eventCode||r.eventName)}</strong> · ${esc(r.categoryName)} · ${esc(r.birthYear)} tahun · ${esc(roleLabel(r.requestedRole))}</p><p>${esc(r.reason)}</p><label>Catatan Admin <textarea id="ae-note" rows="3" maxlength="1000" placeholder="Catatan kelulusan atau sebab penolakan"></textarea></label><div class="pm-modal-actions"><button class="primary-button" id="ae-approve">LULUSKAN</button><button class="secondary-button" id="ae-reject">TOLAK PERMOHONAN</button></div></div>`;
    const decide=async decision=>{const action=decision==="approved"?$("#ae-approve") : $("#ae-reject");action.disabled=true;try{await reviewAgeExceptionRequest(tid,r,decision,$("#ae-note").value,events,categories,rules,user.uid);notify(decision==="approved"?"Permohonan diluluskan dan acara ditambah pada rekod peserta.":"Permohonan telah ditolak.","success");await load();}catch(e){notify(e.message,"error");action.disabled=false;}};
    $("#ae-approve").addEventListener("click",()=>decide("approved"));$("#ae-reject").addEventListener("click",()=>decide("rejected"));
   }));
  }
 }
 $("#ae-tournament").addEventListener("change",async e=>{tid=e.target.value;if(!tid){$("#ae-workspace").innerHTML="";return;}try{await load();}catch(err){notify(err.message,"error");$("#ae-workspace").innerHTML=`<div class="message-panel error">${esc(err.message)}</div>`;}});
 $("#ae-refresh").addEventListener("click",()=>tid?load().catch(e=>notify(e.message,"error")):notify("Pilih kejohanan dahulu.","error"));
}

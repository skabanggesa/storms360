import { listTournaments } from "./tournament-service.js";
import { listCategories, listEvents } from "./event-category-service.js";
import { getParticipantRules, listParticipants, listTeacherTournamentAccess, saveParticipantReserves, registerNewReserveParticipant } from "./participant-service.js";
import { db } from "./firebase.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { SCHOOL_ID } from "./constants.js";

const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const isTeam=e=>["relay","team"].includes(e.format);

export async function renderReserveManagement(container, notify, user) {
  container.innerHTML=`<section class="user-management"><div class="section-heading"><div><span class="role-chip">GURU SUKAN</span><h2>Pengurusan Peserta Simpanan</h2><p class="muted">Pilih peserta sedia ada atau daftar peserta baharu terus sebagai simpanan.</p></div><button class="secondary-button" id="pr-refresh">MUAT SEMULA</button></div><div class="pm-tournament-picker"><label for="pr-tournament">PILIH KEJOHANAN</label><div class="pm-select-wrap"><select id="pr-tournament"><option value="">Memuatkan senarai kejohanan…</option></select><span class="pm-select-chevron" aria-hidden="true">⌄</span></div><p class="pm-picker-hint">Rumah sukan ditentukan secara automatik berdasarkan penugasan akaun Guru Sukan.</p></div><div id="pr-workspace"></div></section>`;
  const $=s=>container.querySelector(s);
  let tid="", houseId="", participants=[], categories=[], events=[], rules={maxIndividualEvents:3,maxTeamEvents:2};
  const accessList=await listTeacherTournamentAccess(user.uid);
  const tournaments=await Promise.all(accessList.map(async access=>{
    const snap=await getDoc(doc(db,"schools",SCHOOL_ID,"tournaments",access.id));
    return snap.exists()?{id:access.id,...snap.data()}:null;
  }));
  const validTournaments=tournaments.filter(Boolean);
  $("#pr-tournament").innerHTML='<option value="">Pilih kejohanan</option>'+validTournaments.map(t=>`<option value="${esc(t.id)}">${esc(t.name||"Nama kejohanan belum ditetapkan")}${t.year?` (${esc(t.year)})`:""}</option>`).join("");

  async function load(){
    const access=await getDoc(doc(db,"schools",SCHOOL_ID,"members",user.uid,"tournamentAccess",tid));
    houseId=access.exists()?access.data().assignedHouseId:"";
    if(!houseId) throw new Error("Akaun ini belum ditugaskan kepada rumah sukan bagi kejohanan ini.");
    [participants,categories,events,rules]=await Promise.all([listParticipants(tid,houseId),listCategories(tid),listEvents(tid),getParticipantRules(tid)]);
    render();
  }
  function render(){
    const active=participants.filter(p=>p.status!=="disabled");
    const reserveCount=participants.reduce((n,p)=>n+(p.reserveIndividualEventIds||[]).length+(p.reserveTeamEventIds||[]).length,0);
    $("#pr-workspace").innerHTML=`<p class="message-panel success">Rumah sukan anda: <strong>${esc(houseId)}</strong></p><div class="edit-card"><h3>Daftar peserta simpanan baharu</h3><p class="muted">Untuk peserta yang belum mempunyai rekod dalam kejohanan ini.</p><form id="pr-new-form"><div class="pm-reserve-fields"><label>NO. BADAN<input name="noBadan" required maxlength="30"></label><label>NAMA PENUH<input name="name" required maxlength="150"></label><label>TAHUN LAHIR<input name="birthYear" type="number" min="1990" max="2100" required></label><label>JANTINA<select name="gender" required><option value="">Pilih jantina</option><option value="male">LELAKI</option><option value="female">PEREMPUAN</option></select></label></div><label>ACARA SIMPANAN<select name="eventId" required><option value="">Pilih acara</option>${events.filter(e=>e.status==="active"&&categories.some(c=>c.id===e.categoryId&&c.status==="active")).map(e=>`<option value="${esc(e.id)}">${esc(e.code||e.name)} — ${esc(e.name)}</option>`).join("")}</select></label><p class="muted">Sistem akan menyemak kelayakan umur, jantina dan rekod berganda.</p><button class="primary-button" type="submit">DAFTAR SEBAGAI SIMPANAN</button></form></div><div class="edit-card"><h3>Penetapan peserta simpanan</h3><p class="muted">Pilih seorang peserta untuk melihat acara yang layak. Peserta utama dan simpanan menggunakan rekod peserta yang sama.</p><label>Pilih peserta<select id="pr-participant"><option value="">Pilih peserta</option>${active.map(p=>`<option value="${esc(p.id)}">${esc(p.noBadan||"—")} · ${esc(p.name)} (${esc(p.birthYear)})</option>`).join("")}</select></label><div id="pr-editor"></div></div><div class="edit-card"><h3>Ringkasan peserta simpanan</h3><p class="muted">Jumlah penetapan simpanan semasa: ${reserveCount}. Had acara dikira bersama penyertaan utama bagi setiap peserta.</p><div class="table-wrap"><table><thead><tr><th>Peserta</th><th>Acara individu simpanan</th><th>Acara berpasukan simpanan</th></tr></thead><tbody>${active.map(p=>`<tr><td><strong>${esc(p.name)}</strong><small>${esc(p.noBadan||"—")}</small></td><td>${(p.reserveIndividualEventIds||[]).map(id=>esc(events.find(e=>e.id===id)?.code||id)).join(", ")||"—"}</td><td>${(p.reserveTeamEventIds||[]).map(id=>esc(events.find(e=>e.id===id)?.code||id)).join(", ")||"—"}</td></tr>`).join("")||'<tr><td colspan="3">Belum ada peserta.</td></tr>'}</tbody></table></div></div>`;
    $("#pr-participant").addEventListener("change",e=>showEditor(e.target.value));
    $("#pr-new-form").addEventListener("submit",async ev=>{
      ev.preventDefault();
      const form=ev.currentTarget, btn=form.querySelector('button[type="submit"]');
      const fd=new FormData(form);
      const input={noBadan:String(fd.get("noBadan")||"").trim().toUpperCase(),name:String(fd.get("name")||"").trim().toUpperCase(),birthYear:Number(fd.get("birthYear")),gender:String(fd.get("gender")||""),houseId,eventId:String(fd.get("eventId")||"")};
      try{
        btn.disabled=true;
        await registerNewReserveParticipant(tid,input,events,categories,rules,user.uid);
        notify("Peserta baharu berjaya didaftarkan sebagai simpanan.","success");
        await load();
      }catch(err){notify(err.message,"error");btn.disabled=false;}
    });
  }
  function showEditor(id){
    const area=$("#pr-editor");
    if(!id){area.innerHTML="";return;}
    const p=participants.find(x=>x.id===id); if(!p)return;
    const mainI=new Set(p.individualEventIds||[]), mainT=new Set(p.teamEventIds||[]);
    const reserveI=new Set(p.reserveIndividualEventIds||[]), reserveT=new Set(p.reserveTeamEventIds||[]);
    const eligible=e=>{
      const c=categories.find(x=>x.id===e.categoryId);
      return e.status==="active"&&c?.status==="active"&&(c.eligibleBirthYears||[]).map(Number).includes(Number(p.birthYear))&&(c.gender==="mixed"||c.gender===p.gender);
    };
    const make=(list,main,reserve,key)=>list.map(e=>{
      const c=categories.find(x=>x.id===e.categoryId);
      if(main.has(e.id)) return `<label class="check-row check-row-warning"><input type="checkbox" checked disabled><span><strong>${esc(e.code)} — ${esc(e.name)}</strong><small>${esc(c?.code||"Kategori")} · Peserta utama; tidak boleh ditetapkan sebagai simpanan acara sama</small></span></label>`;
      return `<label class="check-row"><input type="checkbox" data-${key}="${esc(e.id)}" ${reserve.has(e.id)?"checked":""}><span><strong>${esc(e.code)} — ${esc(e.name)}</strong><small>${esc(c?.code||"Kategori")} · Layak berdasarkan tahun lahir dan jantina</small></span></label>`;
    }).join("");
    const individual=events.filter(e=>!isTeam(e)&&eligible(e));
    const team=events.filter(e=>isTeam(e)&&eligible(e));
    area.innerHTML=`<div class="pm-reserve-editor"><h4>${esc(p.name)} · ${esc(p.noBadan||"—")}</h4><p class="muted">Tahun lahir ${esc(p.birthYear)}. Had keseluruhan: ${rules.maxIndividualEvents} acara individu dan ${rules.maxTeamEvents} acara berpasukan, termasuk acara simpanan.</p><h4>Acara individu (${individual.length})</h4><div class="pm-checklist">${make(individual,mainI,reserveI,"reserve-individual")||"Tiada acara individu yang layak."}</div><h4>Acara berpasukan (${team.length})</h4><div class="pm-checklist">${make(team,mainT,reserveT,"reserve-team")||"Tiada acara berpasukan yang layak."}</div><div class="pm-modal-actions"><button type="button" class="primary-button" id="pr-save">SIMPAN PESERTA SIMPANAN</button></div></div>`;
    area.querySelector("#pr-save").addEventListener("click",async e=>{
      const btn=e.currentTarget;
      try{
        btn.disabled=true;
        const i=[...area.querySelectorAll("[data-reserve-individual]:checked")].map(x=>x.dataset.reserveIndividual);
        const t=[...area.querySelectorAll("[data-reserve-team]:checked")].map(x=>x.dataset.reserveTeam);
        await saveParticipantReserves(tid,p,i,t,events,categories,rules,user.uid);
        notify("Senarai peserta simpanan berjaya dikemaskini.","success");
        await load(); $("#pr-participant").value=id; showEditor(id);
      }catch(err){notify(err.message,"error");btn.disabled=false;}
    });
  }
  $("#pr-tournament").addEventListener("change",async e=>{
    tid=e.target.value;
    if(!tid){$("#pr-workspace").innerHTML="";return;}
    try{await load();}catch(err){notify(err.message,"error");$("#pr-workspace").innerHTML=`<div class="message-panel error">${esc(err.message)}</div>`;}
  });
  $("#pr-refresh").addEventListener("click",()=>tid?load().catch(e=>notify(e.message,"error")):notify("Pilih kejohanan dahulu.","error"));
}

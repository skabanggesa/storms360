import { collection, doc, getDocs, getDoc, setDoc, serverTimestamp, writeBatch, query, where } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";

const root=t=>["schools",SCHOOL_ID,"tournaments",t];
const col=(t,name)=>collection(db,...root(t),name);
const participantRef=(t,id)=>doc(db,...root(t),"participants",id);
const requestRef=(t,id)=>doc(db,...root(t),"ageExceptionRequests",id);
const teamEvent=e=>["relay","team"].includes(e?.format);
const discipline=e=>String(e?.disciplineKey||e?.baseEventCode||e?.code||e?.name||"").toUpperCase().replace(/[-_ ](L|P)?\d{1,2}$/," ").replace(/\s+/g," ").trim();

export async function listAgeExceptionRequests(tournamentId,houseId=null){
  const base=col(tournamentId,"ageExceptionRequests");
  const snap=await getDocs(houseId?query(base,where("houseId","==",houseId)):base);
  return snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
}
export async function createAgeExceptionRequest(tournamentId,{participant,eventId,requestedRole,reason},events,categories,rules,uid){
  if(!participant?.id) throw new Error("Pilih peserta yang sah.");
  const event=events.find(e=>e.id===eventId&&e.status==="active");
  if(!event) throw new Error("Acara tidak sah atau tidak aktif.");
  const category=categories.find(c=>c.id===event.categoryId&&c.status==="active");
  if(!category) throw new Error("Kategori acara tidak aktif.");
  if(category.gender!=="mixed"&&category.gender!==participant.gender) throw new Error("Jantina peserta tidak sepadan dengan kategori acara. Pengecualian ini hanya untuk umur.");
  if((category.eligibleBirthYears||[]).map(Number).includes(Number(participant.birthYear))) throw new Error("Peserta sudah memenuhi syarat umur. Gunakan pendaftaran acara biasa, bukan permohonan pengecualian.");
  if(!["main","reserve"].includes(requestedRole)) throw new Error("Pilih peranan peserta yang sah.");
  reason=String(reason||"").trim();
  if(reason.length<10) throw new Error("Nyatakan sebab permohonan sekurang-kurangnya 10 aksara.");
  const allIds=[...(participant.individualEventIds||[]),...(participant.teamEventIds||[]),...(participant.reserveIndividualEventIds||[]),...(participant.reserveTeamEventIds||[])];
  const chosen=allIds.map(id=>events.find(e=>e.id===id)).filter(Boolean);
  const key=discipline(event);
  if(chosen.some(e=>discipline(e)===key)) throw new Error(`Permohonan tidak boleh dihantar. Peserta sudah mempunyai penyertaan dalam disiplin ${key}. Pertindihan disiplin dilarang merentas kategori dan status simpanan.`);
  const team=teamEvent(event);
  const count=team?(participant.teamEventIds||[]).length+(participant.reserveTeamEventIds||[]).length:(participant.individualEventIds||[]).length+(participant.reserveIndividualEventIds||[]).length;
  const limit=team?Number(rules.maxTeamEvents):Number(rules.maxIndividualEvents);
  if(count>=limit) throw new Error(`Had ${team?"acara berpasukan":"acara individu"} telah penuh (${limit}). Permohonan tidak boleh dihantar.`);
  const existing=await listAgeExceptionRequests(tournamentId,participant.houseId);
  if(existing.some(r=>r.participantId===participant.id&&r.status==="pending"&&(r.eventId===event.id||discipline(events.find(e=>e.id===r.eventId))===key))) throw new Error("Permohonan bagi peserta dan disiplin ini masih menunggu keputusan Admin.");
  const id=`aer-${crypto.randomUUID()}`;
  await setDoc(requestRef(tournamentId,id),{requestId:id,participantId:participant.id,participantName:participant.name,noBadan:participant.noBadan||"",birthYear:Number(participant.birthYear),gender:participant.gender,houseId:participant.houseId,eventId:event.id,eventCode:event.code||"",eventName:event.name||"",categoryId:category.id,categoryName:category.name||category.code||"",requestedRole,reason,status:"pending",requestedBy:uid,createdAt:serverTimestamp(),reviewedBy:null,reviewedAt:null,adminNote:""});
  return id;
}
export async function reviewAgeExceptionRequest(tournamentId,request,decision,adminNote,events,categories,rules,uid){
  if(!["approved","rejected"].includes(decision)) throw new Error("Keputusan Admin tidak sah.");
  const note=String(adminNote||"").trim();
  if(decision==="rejected"&&note.length<5) throw new Error("Nyatakan sebab penolakan sekurang-kurangnya 5 aksara.");
  const fresh=await getDoc(requestRef(tournamentId,request.id));
  if(!fresh.exists()) throw new Error("Permohonan tidak ditemui.");
  const data=fresh.data();
  if(data.status!=="pending") throw new Error("Permohonan ini telah diputuskan sebelum ini.");
  const batch=writeBatch(db);
  if(decision==="approved"){
    const ps=await getDoc(participantRef(tournamentId,data.participantId));
    if(!ps.exists()) throw new Error("Rekod peserta tidak ditemui. Permohonan tidak boleh diluluskan.");
    const p={id:ps.id,...ps.data()};
    if(p.houseId!==data.houseId) throw new Error("Rumah sukan peserta tidak sepadan dengan rekod permohonan.");
    const event=events.find(e=>e.id===data.eventId&&e.status==="active");
    const category=categories.find(c=>c.id===data.categoryId&&c.status==="active");
    if(!event||!category||event.categoryId!==category.id) throw new Error("Acara atau kategori sudah tidak aktif atau telah berubah.");
    if(category.gender!=="mixed"&&category.gender!==p.gender) throw new Error("Jantina peserta tidak sepadan. Pengecualian umur tidak mengetepikan syarat jantina.");
    if((category.eligibleBirthYears||[]).map(Number).includes(Number(p.birthYear))) throw new Error("Peserta kini memenuhi syarat umur. Gunakan pendaftaran biasa.");
    const mainI=[...(p.individualEventIds||[])],mainT=[...(p.teamEventIds||[])],resI=[...(p.reserveIndividualEventIds||[])],resT=[...(p.reserveTeamEventIds||[])];
    const all=[...mainI,...mainT,...resI,...resT].map(id=>events.find(e=>e.id===id)).filter(Boolean);
    const key=discipline(event);
    if(all.some(e=>discipline(e)===key)) throw new Error(`Tidak boleh diluluskan: pertindihan disiplin ${key} dikesan.`);
    const team=teamEvent(event),count=team?mainT.length+resT.length:mainI.length+resI.length,limit=team?Number(rules.maxTeamEvents):Number(rules.maxIndividualEvents);
    if(count>=limit) throw new Error(`Had ${team?"acara berpasukan":"acara individu"} telah penuh (${limit}).`);
    const target=data.requestedRole==="reserve"?(team?resT:resI):(team?mainT:mainI);
    if(target.includes(event.id)) throw new Error("Peserta sudah mempunyai penyertaan dalam acara ini.");
    target.push(event.id);
    batch.update(participantRef(tournamentId,p.id),{individualEventIds:mainI,teamEventIds:mainT,reserveIndividualEventIds:resI,reserveTeamEventIds:resT,updatedBy:uid,updatedAt:serverTimestamp()});
  }
  batch.update(requestRef(tournamentId,request.id),{status:decision,adminNote:note,reviewedBy:uid,reviewedAt:serverTimestamp()});
  await batch.commit();
}

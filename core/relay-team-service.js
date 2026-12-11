import { collection, doc, getDocs, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { getCachedDocs, invalidateFirestoreCache } from "./firestore-cache.js";
import { SCHOOL_ID } from "./constants.js";

const base = t => ["schools", SCHOOL_ID, "tournaments", t];
const teamsRef = t => collection(db, ...base(t), "relayTeams");
const teamRef = (t,id) => doc(teamsRef(t),id);

export async function listRelayTeams(tournamentId) {
  const snap = await getCachedDocs(teamsRef(tournamentId));
  return snap.docs.map(d => ({id:d.id,...d.data()})).sort((a,b)=>String(a.eventCode||"").localeCompare(String(b.eventCode||"")) || String(a.houseName||"").localeCompare(String(b.houseName||"")));
}

export async function saveRelayTeam(tournamentId, input, uid) {
  const eventId=String(input.eventId||"").trim();
  const houseId=String(input.houseId||"").trim();
  const participantIds=[...new Set((input.participantIds||[]).map(String))];
  const reserveParticipantIds=[...new Set((input.reserveParticipantIds||[]).map(String))];
  if(!eventId||!houseId) throw new Error("Pilih acara relay dan rumah sukan.");
  if(!participantIds.length) throw new Error("Pilih sekurang-kurangnya seorang ahli utama.");
  if(participantIds.some(id=>reserveParticipantIds.includes(id))) throw new Error("Peserta yang sama tidak boleh menjadi ahli utama dan simpanan.");
  const [eventSnap,categorySnap,participantsSnap,teams]=await Promise.all([
    getDoc(doc(db,...base(tournamentId),"events",eventId)),
    Promise.resolve(null),
    getDocs(collection(db,...base(tournamentId),"participants")),
    listRelayTeams(tournamentId)
  ]);
  if(!eventSnap.exists()) throw new Error("Acara tidak ditemui.");
  const event=eventSnap.data();
  if(event.status!=="active"||event.eventType!=="track"||event.format!=="team") throw new Error("Acara relay mestilah acara Trek / Berpasukan yang aktif.");
  const participants=participantsSnap.docs.map(d=>({id:d.id,...d.data()}));
  const byId=new Map(participants.map(p=>[p.id,p]));
  const selected=[...participantIds,...reserveParticipantIds].map(id=>byId.get(id));
  if(selected.some(p=>!p)) throw new Error("Satu atau lebih peserta tidak ditemui.");
  const categoryId=event.categoryId;
  const cat=await getDoc(doc(db,...base(tournamentId),"categories",categoryId));
  if(!cat.exists()||cat.data().status!=="active") throw new Error("Kategori acara tidak aktif.");
  const category=cat.data();
  for(const p of selected){
    if(p.status!=="active") throw new Error(`${p.name}: peserta tidak aktif.`);
    if(p.houseId!==houseId) throw new Error(`${p.name}: peserta bukan daripada rumah sukan yang dipilih.`);
    if(!(p.teamEventIds||[]).includes(eventId) && !(p.reserveTeamEventIds||[]).includes(eventId)) throw new Error(`${p.name}: belum didaftarkan untuk acara relay ini.`);
    if(!(category.eligibleBirthYears||[]).map(Number).includes(Number(p.birthYear))) throw new Error(`${p.name}: tahun lahir tidak memenuhi kategori acara.`);
    if(category.gender!=="mixed"&&category.gender!==p.gender) throw new Error(`${p.name}: jantina tidak memenuhi kategori acara.`);
  }
  for(const p of participants){
    if(p.houseId!==houseId) continue;
    if(participantIds.includes(p.id)&&!(p.teamEventIds||[]).includes(eventId)) throw new Error(`${p.name}: bukan ahli utama berdaftar bagi acara ini.`);
    if(reserveParticipantIds.includes(p.id)&&!(p.reserveTeamEventIds||[]).includes(eventId)) throw new Error(`${p.name}: bukan ahli simpanan berdaftar bagi acara ini.`);
  }
  const id=`${eventId}__${houseId}`;
  const existing=teams.find(t=>t.id!==id&&t.eventId===eventId);
  const allSelected=new Set([...participantIds,...reserveParticipantIds]);
  if(existing){
    for(const t of teams.filter(t=>t.eventId===eventId&&t.id!==id)){
      const occupied=new Set([...(t.participantIds||[]),...(t.reserveParticipantIds||[])]);
      const conflict=[...allSelected].find(pid=>occupied.has(pid));
      if(conflict) throw new Error(`${byId.get(conflict)?.name||conflict} sudah digunakan dalam pasukan rumah lain bagi acara ini.`);
    }
  }
  const payload={teamId:id,eventId,eventCode:event.code||eventId,eventName:event.name||eventId,categoryId,categoryCode:category.code||categoryId,houseId,houseName:String(input.houseName||houseId),participantIds,reserveParticipantIds,status:input.confirmed?"confirmed":"draft",updatedBy:uid,updatedAt:serverTimestamp()};
  const ref=teamRef(tournamentId,id), old=await getDoc(ref);
  if(old.exists()&&old.data().status==="confirmed"&&!input.confirmed) throw new Error("Pasukan telah disahkan. Admin perlu menggunakan tindakan Buka Semula sebelum mengubahnya.");
  if(old.exists()&&old.data().status==="confirmed"&&input.confirmed!==true) throw new Error("Pasukan telah disahkan.");
  await setDoc(ref,{...payload,...(!old.exists()?{createdBy:uid,createdAt:serverTimestamp()}:{} )},{merge:true});
  invalidateFirestoreCache(ref.path, teamsRef(tournamentId).path);
  return id;
}

export async function reopenRelayTeam(tournamentId,id,uid){
  const ref=teamRef(tournamentId,id),snap=await getDoc(ref);
  if(!snap.exists()) throw new Error("Pasukan tidak ditemui.");
  await updateDoc(ref,{status:"draft",reopenedBy:uid,reopenedAt:serverTimestamp(),updatedBy:uid,updatedAt:serverTimestamp()});
  invalidateFirestoreCache(ref.path, teamsRef(tournamentId).path);
}

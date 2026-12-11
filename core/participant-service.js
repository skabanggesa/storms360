import { collection, doc, getDocs, getDoc, setDoc, updateDoc, serverTimestamp, query, where } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";
import { getCachedDoc, getCachedDocs, invalidateFirestoreCache } from "./firestore-cache.js";

const root = (t) => ["schools", SCHOOL_ID, "tournaments", t];
const ref = (t, c) => collection(db, ...root(t), c);
const settingsRef = (t) => doc(db, ...root(t), "settings", "participantRules");
export async function getParticipantRules(tournamentId) {
  const snap = await getCachedDoc(settingsRef(tournamentId));
  return snap.exists() ? snap.data() : { maxIndividualEvents: 3, maxTeamEvents: 2, updatedAt: null, configured: false };
}
export async function saveParticipantRules(tournamentId, individual, team, uid) {
  const a = Number(individual), b = Number(team);
  if (!Number.isInteger(a) || a < 0 || a > 20) throw new Error("Had acara individu mesti antara 0 hingga 20.");
  if (!Number.isInteger(b) || b < 0 || b > 20) throw new Error("Had acara berpasukan mesti antara 0 hingga 20.");
  await setDoc(settingsRef(tournamentId), { maxIndividualEvents:a, maxTeamEvents:b, updatedBy:uid, updatedAt:serverTimestamp() }, { merge:true });
  invalidateFirestoreCache(settingsRef(tournamentId).path);
}
export async function listParticipants(tournamentId, houseId=null) {
  const base=ref(tournamentId,"participants");
  const snap = await (houseId ? getDocs(query(base, where("houseId","==",houseId))) : getCachedDocs(base));
  return snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.name||"").localeCompare(String(b.name||"")));
}
export async function saveParticipant(tournamentId, input, existingId=null, uid) {
  const name=String(input.name||"").trim().toUpperCase();
  const birthYear=Number(input.birthYear), gender=String(input.gender||"");
  const noBadan=String(input.noBadan||"").trim().toUpperCase();
  const houseId=String(input.houseId||"").trim();
  if(!noBadan) throw new Error("Nombor badan diperlukan.");
  if(!name) throw new Error("Nama peserta diperlukan.");
  if(!Number.isInteger(birthYear)||birthYear<1990||birthYear>2100) throw new Error("Tahun lahir tidak sah.");
  if(!["male","female"].includes(gender)) throw new Error("Pilih jantina peserta.");
  if(!houseId) throw new Error("Rumah sukan diperlukan.");
  const id=existingId || `p-${crypto.randomUUID()}`;
  const r=doc(ref(tournamentId,"participants"),id);
  const old=existingId?await getDoc(r):null;
  const payload={participantId:id,noBadan,name,birthYear,gender,houseId,status:input.status||"active",individualEventIds:input.individualEventIds||old?.data()?.individualEventIds||[],teamEventIds:input.teamEventIds||old?.data()?.teamEventIds||[],reserveIndividualEventIds:old?.data()?.reserveIndividualEventIds||[],reserveTeamEventIds:old?.data()?.reserveTeamEventIds||[],createdBy:old?.data()?.createdBy||uid,updatedBy:uid,updatedAt:serverTimestamp()};
  if(old?.exists()) await updateDoc(r,payload); else await setDoc(r,{...payload,createdAt:serverTimestamp()});
  invalidateFirestoreCache(r.path, ref(tournamentId,"participants").path);
  return id;
}
export async function saveParticipantEntries(tournamentId, participant, individualIds, teamIds, events, categories, rules, uid) {
  const individual=[...new Set(individualIds)], team=[...new Set(teamIds)];
  const reserveIndividual=participant.reserveIndividualEventIds||[], reserveTeam=participant.reserveTeamEventIds||[];
  if(individual.length+reserveIndividual.length>Number(rules.maxIndividualEvents)) throw new Error(`Jumlah acara individu utama dan simpanan melebihi had ${rules.maxIndividualEvents}.`);
  if(team.length+reserveTeam.length>Number(rules.maxTeamEvents)) throw new Error(`Jumlah acara berpasukan utama dan simpanan melebihi had ${rules.maxTeamEvents}.`);
  const chosen=[...individual,...team,...reserveIndividual,...reserveTeam];
  const chosenEvents=chosen.map(id=>events.find(e=>e.id===id));
  if(chosenEvents.some(e=>!e||e.status!=="active")) throw new Error("Terdapat acara yang tidak sah atau tidak aktif.");
  for(const e of chosenEvents){
    const cat=categories.find(c=>c.id===e.categoryId);
    if(!cat||cat.status!=="active"||!(cat.eligibleBirthYears||[]).map(Number).includes(Number(participant.birthYear))||(cat.gender!=="mixed"&&cat.gender!==participant.gender)) throw new Error(`Peserta tidak layak untuk acara ${e.code||e.name} berdasarkan tahun lahir atau jantina.`);
    const isTeam=["relay","team"].includes(e.format);
    if(isTeam!==[...team,...reserveTeam].includes(e.id)) throw new Error(`Jenis pendaftaran tidak sepadan untuk acara ${e.code||e.name}.`);
  }
  const disciplines=new Map();
  for(const e of chosenEvents){
    const key=String(e.disciplineKey||e.baseEventCode||e.code||e.name).toUpperCase().replace(/[-_ ](L|P)?\d{1,2}$/," ").replace(/\s+/g," ").trim();
    if(disciplines.has(key)) throw new Error(`Pertindihan disiplin dikesan: ${key}. Peserta tidak boleh menyertai disiplin sama dalam dua kategori.`);
    disciplines.set(key,e.id);
  }
  const r=doc(ref(tournamentId,"participants"),participant.id);
  await updateDoc(r,{individualEventIds:individual,teamEventIds:team,reserveIndividualEventIds:reserveIndividual,reserveTeamEventIds:reserveTeam,updatedBy:uid,updatedAt:serverTimestamp()});
  invalidateFirestoreCache(r.path, ref(tournamentId,"participants").path);
}

export async function saveParticipantReserves(tournamentId, participant, reserveIndividualIds, reserveTeamIds, events, categories, rules, uid) {
  const reserveIndividual=[...new Set(reserveIndividualIds)], reserveTeam=[...new Set(reserveTeamIds)];
  const individual=[...new Set(participant.individualEventIds||[])], team=[...new Set(participant.teamEventIds||[])];
  if(individual.length+reserveIndividual.length>Number(rules.maxIndividualEvents)) throw new Error(`Jumlah acara individu utama dan simpanan melebihi had ${rules.maxIndividualEvents}.`);
  if(team.length+reserveTeam.length>Number(rules.maxTeamEvents)) throw new Error(`Jumlah acara berpasukan utama dan simpanan melebihi had ${rules.maxTeamEvents}.`);
  if(reserveIndividual.some(id=>individual.includes(id))||reserveTeam.some(id=>team.includes(id))) throw new Error("Acara yang sama tidak boleh ditetapkan sebagai utama dan simpanan serentak.");
  const all=[...individual,...team,...reserveIndividual,...reserveTeam];
  const selected=all.map(id=>events.find(e=>e.id===id));
  if(selected.some(e=>!e||e.status!=="active")) throw new Error("Terdapat acara yang tidak sah atau tidak aktif.");
  for(const e of selected){
    const cat=categories.find(c=>c.id===e.categoryId);
    if(!cat||cat.status!=="active"||!(cat.eligibleBirthYears||[]).map(Number).includes(Number(participant.birthYear))||(cat.gender!=="mixed"&&cat.gender!==participant.gender)) throw new Error(`Peserta tidak layak untuk acara ${e.code||e.name} berdasarkan tahun lahir atau jantina.`);
    if(isTeamFormat(e)!==([...(team),...reserveTeam].includes(e.id))) throw new Error(`Jenis pendaftaran tidak sepadan untuk acara ${e.code||e.name}.`);
  }
  const disciplines=new Map();
  for(const e of selected){
    const key=String(e.disciplineKey||e.baseEventCode||e.code||e.name).toUpperCase().replace(/[-_ ](L|P)?\d{1,2}$/," ").replace(/\s+/g," ").trim();
    if(disciplines.has(key)) throw new Error(`Pertindihan disiplin dikesan: ${key}. Peserta tidak boleh menjadi utama atau simpanan dalam disiplin sama merentas kategori.`);
    disciplines.set(key,e.id);
  }
  const participantRef=doc(ref(tournamentId,"participants"),participant.id);
  await updateDoc(participantRef,{reserveIndividualEventIds:reserveIndividual,reserveTeamEventIds:reserveTeam,updatedBy:uid,updatedAt:serverTimestamp()});
  invalidateFirestoreCache(participantRef.path, ref(tournamentId,"participants").path);
}
const isTeamFormat=e=>["relay","team"].includes(e.format);

export async function listTeacherTournamentAccess(uid) {
  const accessRef=collection(db,"schools",SCHOOL_ID,"members",uid,"tournamentAccess");
  const snap=await getCachedDocs(accessRef);
  return snap.docs.map(d=>({id:d.id,...d.data()})).filter(x=>typeof x.assignedHouseId==="string"&&x.assignedHouseId.length>0);
}

// Daftar peserta baharu terus sebagai simpanan dalam koleksi peserta yang sama.
export async function registerNewReserveParticipant(tournamentId, input, events, categories, rules, uid) {
  const name=String(input.name||"").trim().toUpperCase();
  const noBadan=String(input.noBadan||"").trim().toUpperCase();
  const birthYear=Number(input.birthYear), gender=String(input.gender||"");
  const houseId=String(input.houseId||"").trim();
  const event=events.find(e=>e.id===input.eventId);
  if(!name||!noBadan||!houseId) throw new Error("Nama, nombor badan dan rumah sukan diperlukan.");
  if(!Number.isInteger(birthYear)||birthYear<1990||birthYear>2100) throw new Error("Tahun lahir tidak sah.");
  if(!["male","female"].includes(gender)) throw new Error("Jantina tidak sah.");
  if(!event||event.status!=="active") throw new Error("Pilih acara aktif yang sah.");
  const cat=categories.find(c=>c.id===event.categoryId);
  if(!cat||cat.status!=="active"||!(cat.eligibleBirthYears||[]).map(Number).includes(birthYear)||(cat.gender!=="mixed"&&cat.gender!==gender)) throw new Error("Peserta tidak layak untuk acara ini. Pengecualian umur memerlukan kelulusan Admin.");
  const team=isTeamFormat(event);
  if((team?Number(rules.maxTeamEvents):Number(rules.maxIndividualEvents))<1) throw new Error("Had acara tidak membenarkan pendaftaran simpanan.");
  const all=await listParticipants(tournamentId);
  if(all.some(p=>String(p.noBadan||"").trim().toUpperCase()===noBadan)) throw new Error("Nombor badan telah digunakan. Pilih peserta sedia ada.");
  if(all.some(p=>String(p.name||"").trim().toUpperCase()===name&&Number(p.birthYear)===birthYear&&p.gender===gender)) throw new Error("Peserta dengan nama, tahun lahir dan jantina yang sama sudah wujud. Semak senarai peserta sedia ada.");
  const id=`p-${crypto.randomUUID()}`;
  const payload={participantId:id,noBadan,name,birthYear,gender,houseId,status:"active",individualEventIds:[],teamEventIds:[],reserveIndividualEventIds:team?[]:[event.id],reserveTeamEventIds:team?[event.id]:[],createdBy:uid,updatedBy:uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
  await setDoc(doc(ref(tournamentId,"participants"),id),payload);
  invalidateFirestoreCache(ref(tournamentId,"participants").path);
  return id;
}

import { collection, doc, getDocs, getDoc, setDoc, updateDoc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";
import { getCachedDocs, invalidateFirestoreCache } from "./firestore-cache.js";
const base=(t,e)=>["schools",SCHOOL_ID,"tournaments",t,"finalEventGenerations",e];
const sessionCol=(t,e)=>collection(db,...base(t,e),"decisionSessions");
const recordCol=collection(db,"schools",SCHOOL_ID,"championshipRecords");
const proposalCol=collection(db,"schools",SCHOOL_ID,"recordProposals");
const norm=v=>String(v??"").trim().toUpperCase();
function canonicalEventCode(value,categoryCode=""){
 const raw=norm(value),category=norm(categoryCode);
 const withoutCategory=category?raw.replace(new RegExp(`[\\s_-]*${category.replace(/[.*+?^${}()|[\\]\\\\]/g,"\\\\$&")}$`),""):raw;
 return withoutCategory.replace(/[^A-Z0-9]/g,"");
}
function eventAliases(code,name,categoryCode){
 return new Set([code,name].map(v=>canonicalEventCode(v,categoryCode)).filter(Boolean));
}
function isTrackType(value){const t=norm(value);return ["TRACK","BALAPAN","TREK","RELAY"].includes(t);}
function isBetterRecord(value,record,eventType){
 const n=Number(value),old=Number(record);
 if(!Number.isFinite(n)||n<=0||!Number.isFinite(old)||old<=0)return false;
 const type=norm(eventType);
 return isTrackType(type)?n<old:n>old;
}
async function detectRecordProposals(t,e,results,uid,meta={}){
 const [recordSnap,tournamentSnap,proposalSnap]=await Promise.all([
  getDocs(recordCol),getDoc(doc(db,"schools",SCHOOL_ID,"tournaments",t)),getDocs(proposalCol)
 ]);
 const year=Number(tournamentSnap.data()?.year||new Date().getFullYear());
 const records=recordSnap.docs.map(d=>({id:d.id,...d.data()}));
 const existingIds=new Set(proposalSnap.docs.map(d=>d.id));
 const categoryCode=norm(meta.categoryCode);
 if(!categoryCode)return [];
 // Match by either event code OR event name. Example: LT-L12 and
 // LOMPAT TINGGI are aliases for the same field event.
 const currentAliases=eventAliases(meta.eventCode,meta.eventName,categoryCode);
 if(!currentAliases.size)return [];
 const old=records.find(x=>{
  if(norm(x.categoryCode)!==categoryCode||norm(x.status)!=="OFFICIAL")return false;
  const oldAliases=eventAliases(x.eventCode,x.eventName,categoryCode);
  return [...currentAliases].some(key=>oldAliases.has(key));
 });
 if(!old)return [];
 const candidates=[];
 for(const [pid,result] of Object.entries(results||{})){
  if(result?.recordBreakConfirmed===true)continue;
  const value=Number(result?.bestMark);
  if(!Number.isFinite(value)||value<=0||!isBetterRecord(value,old.recordValue,meta.eventType))continue;
  const entry=(meta.entries||[]).find(x=>x.id===pid)||{};
  candidates.push({pid,value,entry});
 }
 if(!candidates.length)return [];
 // One best candidate per event/category: lowest time for track events,
 // highest mark for field events. Ties are left for Admin review.
 candidates.sort((a,b)=>isTrackType(meta.eventType)?a.value-b.value:b.value-a.value);
 const best=candidates[0];
 const tied=candidates.filter(x=>x.value===best.value);
 const baseId=`${t}_${e}_${best.pid}`.replace(/[^a-zA-Z0-9_-]/g,"_");
 if(existingIds.has(baseId))return [];
 const proposal={
  eventCode:norm(meta.eventCode),eventName:meta.eventName||meta.eventCode,
  eventType:isTrackType(meta.eventType)?"Balapan":"Padang",
  categoryCode,recordValue:best.value,
  unit:isTrackType(meta.eventType)?"saat":(meta.unit||"meter"),
  holderType:meta.format==="team"?"team":"individual",
  holderName:best.entry.name||best.pid,teamMembers:[],
  recordYear:year,status:"pending",tournamentId:t,eventId:e,
  participantId:best.pid,previousRecordValue:Number(old.recordValue),
  previousHolderName:old.holderName||"",createdBy:uid,
  tiedCandidateIds:tied.length>1?tied.map(x=>x.pid):[],createdAt:serverTimestamp()
 };
 await setDoc(doc(proposalCol,baseId),proposal);
 return [{id:baseId,participantId:best.pid,recordValue:best.value}];
}
export async function listDecisionSessions(t,e,options={}){const s=await getCachedDocs(sessionCol(t,e),{force:options.force===true});return s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.sequence||0)-(b.sequence||0));}
export async function createDecisionSession(t,e,input,uid){
 const name=String(input.name||"").trim();const purpose=String(input.purpose||"general");const participantIds=[...new Set(input.participantIds||[])];
 if(!name)throw new Error("Nama sesi diperlukan.");if(!participantIds.length)throw new Error("Pilih sekurang-kurangnya seorang peserta.");
 if(!["general","third_place","other_placement"].includes(purpose))throw new Error("Tujuan sesi tidak sah.");
 const old=await listDecisionSessions(t,e);const id=crypto.randomUUID();
 const session={sessionId:id,name,purpose,scopeLabel:purpose==="third_place"?"Penentuan tempat ketiga":purpose==="other_placement"?"Penentuan kedudukan lain":"Sesi pertandingan",sequence:old.length+1,status:"open",participantIds,participants:input.participants.filter(p=>participantIds.includes(p.id)),startHeight:Number(input.startHeight)||null,heightIncrement:Number(input.heightIncrement)||null,heights:Number(input.startHeight)?[Number(input.startHeight)]:[],results:Object.fromEntries(participantIds.map(pid=>[pid,{attemptsByHeight:{},bestMark:null,position:null,note:""}])),reason:String(input.reason||"").trim(),createdBy:uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await setDoc(doc(sessionCol(t,e),id),session);invalidateFirestoreCache(sessionCol(t,e).path);return id;
}
export async function saveDecisionSession(t,e,id,patch){await updateDoc(doc(sessionCol(t,e),id),{...patch,updatedAt:serverTimestamp()});invalidateFirestoreCache(sessionCol(t,e).path);}
export async function saveOfficialDecisionResults(t,e,results,uid,meta={}){
 const ref=doc(db,...base(t,e));const snap=await getDoc(ref);if(!snap.exists())throw new Error("Rekod acara akhir tidak ditemui.");
 const previous=snap.data().decisionResults||{};const merged={...previous};
 for(const [pid,value] of Object.entries(results)){
  const old=previous[pid]||{};
  if(Number(old.position)>0 && Number(value.position)!==Number(old.position)) throw new Error("Kedudukan peserta yang telah disahkan tidak boleh diubah melalui sesi tambahan. Hubungi Admin untuk semakan rasmi.");
  merged[pid]={...old,...value,position:Number(old.position)>0?old.position:(Number(value.position)||null)};
 }
 const ranking=Object.entries(merged).filter(([,v])=>Number(v.position)>0).sort((a,b)=>Number(a[1].position)-Number(b[1].position)).map(([participantId,v])=>({participantId,position:Number(v.position),note:v.note||""}));
 await updateDoc(ref,{decisionResults:merged,decisionRanking:ranking,decisionConfirmedBy:uid,decisionConfirmedAt:serverTimestamp(),updatedAt:serverTimestamp()});invalidateFirestoreCache(ref.path);
 const recordProposals=await detectRecordProposals(t,e,merged,uid,meta);
 return {decisionResults:merged,decisionRanking:ranking,recordProposals};
}
export async function confirmDecisionResults(t,e,session,uid,meta={},onCommitted=null){
 const finalRef=doc(db,...base(t,e));
 const sessionRef=doc(sessionCol(t,e),session.id);
 const snap=await getDoc(finalRef);
 if(!snap.exists())throw new Error("Rekod acara akhir tidak ditemui.");
 const current=snap.data();
 const decisions={...(current.decisionResults||{})};
 for(const [pid,result] of Object.entries(session.results||{})) {
  const heights=session.heights||[];
  const successful=heights.filter(h=>(result.attemptsByHeight?.[String(h)]||[]).includes("O"));
  const bestMark=successful.length?Math.max(...successful):result.bestMark??null;
  decisions[pid]={...decisions[pid],...result,position:decisions[pid]?.position??result.position??null,bestMark,sourceSessionId:session.id,sourceSessionName:session.name,placementScope:session.purpose};
 }
 const ranking=Object.entries(decisions).filter(([,v])=>Number(v.position)>0).sort((a,b)=>Number(a[1].position)-Number(b[1].position)).map(([participantId,v])=>({participantId,position:Number(v.position),note:v.note||""}));
 // Commit the official result and confirmed session together. This avoids two
 // sequential writes and prevents a partially-confirmed session state.
 const batch=writeBatch(db);
 batch.update(finalRef,{decisionResults:decisions,decisionRanking:ranking,decisionConfirmedBy:uid,decisionConfirmedAt:serverTimestamp(),updatedAt:serverTimestamp()});
 batch.update(sessionRef,{heights:session.heights||[],results:session.results||{},status:"confirmed",confirmedBy:uid,confirmedAt:serverTimestamp(),updatedAt:serverTimestamp()});
 await batch.commit();
 invalidateFirestoreCache(finalRef.path,sessionCol(t,e).path);
 if(typeof onCommitted==="function")onCommitted({decisionResults:decisions,decisionRanking:ranking});
 try{
  const recordProposals=await detectRecordProposals(t,e,decisions,uid,meta);
  return {decisionResults:decisions,decisionRanking:ranking,recordProposals,recordDetectionError:null};
 }catch(recordError){
  console.error("STORMS360: pengesanan calon rekod gagal selepas keputusan disahkan.",recordError);
  return {decisionResults:decisions,decisionRanking:ranking,recordProposals:[],recordDetectionError:recordError?.message||"Pengesanan calon rekod gagal."};
 }
}

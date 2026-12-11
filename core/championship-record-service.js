import { collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, addDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";

const records = collection(db,"schools",SCHOOL_ID,"championshipRecords");
const proposals = collection(db,"schools",SCHOOL_ID,"recordProposals");
export async function listChampionshipRecords(){
 const snap=await getDocs(records); return snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.eventCode).localeCompare(String(b.eventCode))||String(a.categoryCode).localeCompare(String(b.categoryCode)));
}
export async function saveChampionshipRecord(data,uid,id=null){
 const payload={eventCode:String(data.eventCode).trim().toUpperCase(),eventName:String(data.eventName).trim(),eventType:data.eventType,categoryCode:String(data.categoryCode).trim().toUpperCase(),recordValue:Number(data.recordValue),unit:data.unit,holderType:data.holderType,holderName:String(data.holderName).trim().toUpperCase(),teamMembers:String(data.teamMembers||"").split("|").map(x=>x.trim().toUpperCase()).filter(Boolean),recordYear:Number(data.recordYear),status:"official",updatedBy:uid,updatedAt:serverTimestamp()};
 if(!payload.eventCode||!payload.eventName||!payload.categoryCode||!payload.holderName||!Number.isFinite(payload.recordValue)||payload.recordValue<=0||!Number.isInteger(payload.recordYear)) throw new Error("Lengkapkan semua maklumat rekod dengan nilai yang sah.");
 if(id){
  const ref=doc(records,id);
  await addDoc(collection(ref,"history"),{...payload,recordId:id,archivedAt:serverTimestamp(),archivedBy:uid,historyReason:"record_updated"});
  await updateDoc(ref,payload);
  return id;
 }
 const ref=doc(records);
 await setDoc(ref,{...payload,recordId:ref.id,createdBy:uid,createdAt:serverTimestamp()});
 return ref.id;
}
export async function removeChampionshipRecord(id){await deleteDoc(doc(records,id));}
export async function listChampionshipRecordHistory(recordId){
 const snap=await getDocs(collection(doc(records,recordId),"history"));
 return snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>Number(a.recordYear||0)-Number(b.recordYear||0));
}
export async function approveRecordProposalAsOfficial(proposal,uid){
 const all=await listChampionshipRecords();
 const norm=v=>String(v||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
 const existing=all.find(r=>norm(r.eventCode)===norm(proposal.eventCode)&&norm(r.categoryCode)===norm(proposal.categoryCode));
 const data={eventCode:proposal.eventCode,eventName:proposal.eventName,eventType:proposal.eventType,categoryCode:proposal.categoryCode,recordValue:proposal.recordValue,unit:proposal.unit,holderType:proposal.holderType||"individual",holderName:proposal.holderName,teamMembers:(proposal.teamMembers||[]).join("|"),recordYear:proposal.recordYear};
 if(existing) return saveChampionshipRecord(data,uid,existing.id);
 return saveChampionshipRecord(data,uid);
}
export async function listRecordProposals(){
 const snap=await getDocs(proposals);return snap.docs.map(d=>({id:d.id,...d.data()}));
}
export function watchRecordProposals(onChange,onError=console.error){
 return onSnapshot(proposals,snapshot=>{
  onChange(snapshot.docs.map(d=>({id:d.id,...d.data()})));
 },onError);
}
export async function decideRecordProposal(proposal,decision,uid,note=""){
 if(!["approved","rejected"].includes(decision)) throw new Error("Keputusan tidak sah.");
 await updateDoc(doc(proposals,proposal.id),{status:decision,adminNote:String(note),reviewedBy:uid,reviewedAt:serverTimestamp()});
 if(decision==="approved"&&proposal.tournamentId&&proposal.eventId&&proposal.participantId){
  const resultRef=doc(db,"schools",SCHOOL_ID,"tournaments",proposal.tournamentId,"finalEventGenerations",proposal.eventId);
  const snap=await getDoc(resultRef);
  if(snap.exists()){
   const data=snap.data(),results={...(data.decisionResults||{})},current=results[proposal.participantId]||{};
   results[proposal.participantId]={...current,recordBreakConfirmed:true,recordBreakCount:1,recordProposalId:proposal.id,recordConfirmedBy:uid,recordConfirmedAt:serverTimestamp()};
   await updateDoc(resultRef,{decisionResults:results,updatedAt:serverTimestamp()});
  }
 }
}
export async function importLegacyRecords(rows,uid){
 let count=0; const errors=[];
 for(let i=0;i<rows.length;i++){
  try{
   const r=rows[i];
   await saveChampionshipRecord({eventCode:r.EVENT_CODE||r.ACARA,eventName:r.EVENT_NAME||r.ACARA,eventType:r.EVENT_TYPE||r.JENIS,categoryCode:r.CATEGORY_CODE||r.KATEGORI,recordValue:r.RECORD_VALUE||r.REKOD,unit:r.UNIT||((r.JENIS||"").toLowerCase()==="balapan"?"saat":"meter"),holderType:r.HOLDER_TYPE||"individual",holderName:r.HOLDER_NAME||r.NAMA,teamMembers:r.TEAM_MEMBERS||"",recordYear:r.RECORD_YEAR||r.TAHUN},uid);
   count++;
  }catch(e){errors.push(`Baris ${i+2}: ${e.message}`);}
 }
 return {count,errors};
}

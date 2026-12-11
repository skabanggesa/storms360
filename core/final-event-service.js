import { collection, doc, getDocs, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";
import { getCachedDoc, getCachedDocs, invalidateFirestoreCache } from "./firestore-cache.js";
const root=t=>["schools",SCHOOL_ID,"tournaments",t];
const genRef=(t,e)=>doc(db,...root(t),"finalEventGenerations",e);
const historyRef=(t,e)=>collection(db,...root(t),"finalEventGenerations",e,"history");
export async function getFinalEventState(t,e,options={}){
 const s=await getCachedDoc(genRef(t,e),{force:options.force===true});
 if(!s.exists())return null;
 const data=s.data();
 if(options.includeHistory===false)return {...data,history:[]};
 const h=await getCachedDocs(historyRef(t,e),{force:options.force===true});
 return {...data,history:h.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))};
}
export async function saveFinalDraft(t,e,payload,uid){const ref=genRef(t,e),old=await getDoc(ref);const draftId=crypto.randomUUID();const draft={...payload,draftId,status:"draft",createdBy:uid,createdAt:serverTimestamp()};await setDoc(ref,{eventId:e,currentDraft:draft,...(old.exists()?{}:{createdAt:serverTimestamp()}),updatedAt:serverTimestamp()},{merge:true});invalidateFirestoreCache(ref.path);return draftId;}
export async function confirmFinalDraft(t,e,uid){const ref=genRef(t,e),snap=await getDoc(ref);if(!snap.exists()||!snap.data().currentDraft)throw new Error("Tiada draf acara akhir untuk disahkan.");const data=snap.data(),draft=data.currentDraft;if(!draft.entries?.length)throw new Error("Draf tidak mempunyai peserta.");const historyId=crypto.randomUUID();if(data.official){await setDoc(doc(historyRef(t,e),historyId),{...data.official,archivedAt:serverTimestamp(),archivedBy:uid});}const official={...draft,status:"official",confirmedBy:uid,confirmedAt:serverTimestamp()};await updateDoc(ref,{official,currentDraft:null,updatedAt:serverTimestamp()});invalidateFirestoreCache(ref.path,historyRef(t,e).path);return official;}

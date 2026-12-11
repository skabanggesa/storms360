import { collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";

const tournamentPath = (id) => ["schools", SCHOOL_ID, "tournaments", id];
const slug = value => String(value || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
const categoriesRef = id => collection(db, ...tournamentPath(id), "categories");
const eventsRef = id => collection(db, ...tournamentPath(id), "events");

export async function listCategories(tournamentId) {
  const snap = await getDocs(categoriesRef(tournamentId));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => Number(a.displayOrder||0)-Number(b.displayOrder||0) || String(a.name||"").localeCompare(String(b.name||"")));
}
export async function saveCategory(tournamentId, input, existingId=null) {
  const name=String(input.name||"").trim().toLocaleUpperCase("ms-MY"), code=slug(input.code).toUpperCase();
  const gender=String(input.gender||"");
  const years=[...new Set((input.eligibleBirthYears||[]).map(Number).filter(Number.isInteger))].sort((a,b)=>b-a);
  const displayOrder=Number(input.displayOrder||0);
  if(!name) throw new Error("Nama kategori diperlukan.");
  if(!/^[A-Z0-9_-]{1,12}$/.test(code)) throw new Error("Kod kategori mesti 1–12 aksara (huruf, nombor, - atau _).");
  if(!["male","female","mixed"].includes(gender)) throw new Error("Pilih jantina kategori.");
  if(!years.length || years.some(y=>y<1990 || y>2100)) throw new Error("Masukkan sekurang-kurangnya satu tahun kelahiran yang sah (1990–2100).");
  if(!Number.isInteger(displayOrder) || displayOrder<0 || displayOrder>999) throw new Error("Susunan kategori tidak sah.");
  const id=existingId || slug(code);
  const ref=doc(categoriesRef(tournamentId),id);
  const duplicate=await getDoc(ref);
  if(!existingId && duplicate.exists()) throw new Error("Kod kategori ini sudah digunakan.");
  const payload={categoryId:id,code,name,gender,eligibleBirthYears:years,ageRule:"birthYear",displayOrder,status:input.status||"active",updatedAt:serverTimestamp()};
  if(existingId) await updateDoc(ref,payload); else await setDoc(ref,{...payload,createdAt:serverTimestamp()});
  return id;
}
export async function setCategoryStatus(tournamentId,id,status) {
  if(!["active","disabled"].includes(status)) throw new Error("Status kategori tidak sah.");
  await updateDoc(doc(categoriesRef(tournamentId),id),{status,updatedAt:serverTimestamp()});
}
export async function listEvents(tournamentId) {
  const snap=await getDocs(eventsRef(tournamentId));
  return snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.name||"").localeCompare(String(b.name||"")));
}
export async function saveEvent(tournamentId,input,existingId=null) {
  const name=String(input.name||"").trim().toLocaleUpperCase("ms-MY"), code=slug(input.code).toUpperCase();
  const categoryId=String(input.categoryId||"").trim();
  const eventType=String(input.eventType||""), format=String(input.format||"");
  const measurementType=String(input.measurementType||""), unit=String(input.unit||""), winnerRule=String(input.winnerRule||"");
  const fieldMode=eventType==="field"?String(input.fieldMode||"distance"):null;
  const laneCapacity=eventType==="track"?Number(input.laneCapacity??0):null;
  const attemptCount=eventType==="field"&&fieldMode==="distance"?Number(input.attemptCount??0):null;
  const startHeight=eventType==="field"&&fieldMode==="height"?Number(input.startHeight):null;
  const heightIncrement=eventType==="field"&&fieldMode==="height"?Number(input.heightIncrement):null;
  if(!name) throw new Error("Nama acara diperlukan.");
  if(!/^[A-Z0-9_-]{1,16}$/.test(code)) throw new Error("Kod acara mesti 1–16 aksara.");
  if(!categoryId) throw new Error("Pilih kategori untuk acara ini.");
  const cat=await getDoc(doc(categoriesRef(tournamentId),categoryId));
  if(!cat.exists() || cat.data().status!=="active") throw new Error("Kategori tidak wujud atau tidak aktif.");
  if(!["track","field"].includes(eventType)) throw new Error("Jenis acara tidak sah.");
  if(!["individual","relay","team"].includes(format)) throw new Error("Format acara tidak sah.");
  if(!["time","distance","points"].includes(measurementType)) throw new Error("Jenis ukuran tidak sah.");
  const units={time:["s"],distance:["m","cm"],points:["points"]};
  if(!units[measurementType].includes(unit)) throw new Error("Unit ukuran tidak sepadan dengan jenis ukuran.");
  if(!["lowest","highest"].includes(winnerRule)) throw new Error("Kaedah pemenang tidak sah.");
  if(eventType==="track"&&(!Number.isInteger(laneCapacity)||laneCapacity<0||laneCapacity>16)) throw new Error("Kapasiti lorong mesti antara 0 hingga 16.");
  if(eventType==="field"&&fieldMode==="distance"&&(!Number.isInteger(attemptCount)||attemptCount<1||attemptCount>12)) throw new Error("Bilangan percubaan acara padang mesti antara 1 hingga 12.");
  if(eventType==="field"&&fieldMode==="height"&&(!Number.isFinite(startHeight)||startHeight<=0||!Number.isFinite(heightIncrement)||heightIncrement<=0)) throw new Error("Masukkan ketinggian permulaan dan kenaikan ketinggian yang sah.");
  if(eventType==="field"&&fieldMode==="height"&&(measurementType!=="distance"||winnerRule!=="highest")) throw new Error("Lompat Tinggi mesti menggunakan ukuran jarak dan nilai tertinggi.");
  const id=existingId || slug(code), ref=doc(eventsRef(tournamentId),id), duplicate=await getDoc(ref);
  if(!existingId && duplicate.exists()) throw new Error("Kod acara ini sudah digunakan.");
  const eventConfig=eventType==="track"?{laneCapacity}:{fieldMode,...(fieldMode==="distance"?{attemptCount}:{startHeight,heightIncrement,maxConsecutiveFailures:3,allowHeightSkip:true})};
  const payload={eventId:id,code,name,eventType,format,categoryId,measurementType,unit,winnerRule,status:input.status||"active",updatedAt:serverTimestamp(),...eventConfig};
  if(existingId) await updateDoc(ref,payload); else await setDoc(ref,{...payload,createdAt:serverTimestamp()});
  return id;
}
export async function setEventStatus(tournamentId,id,status) {
  if(!["active","disabled"].includes(status)) throw new Error("Status acara tidak sah.");
  await updateDoc(doc(eventsRef(tournamentId),id),{status,updatedAt:serverTimestamp()});
}

/**
 * Permanently deletes an event only when no participant registrations,
 * stages, or results reference it. Admin-only access is enforced by Firestore Rules.
 */
export async function deleteEvent(tournamentId,id) {
  const eventRef=doc(eventsRef(tournamentId),id);
  const eventSnap=await getDoc(eventRef);
  if(!eventSnap.exists()) throw new Error("Acara tidak ditemui atau telah dipadam.");
  const event=eventSnap.data();

  const participantsRef=collection(db,...tournamentPath(tournamentId),"participants");
  const [individualRefs,teamRefs,stageSnap,resultSnap]=await Promise.all([
    getDocs(query(participantsRef,where("individualEventIds","array-contains",id))),
    getDocs(query(participantsRef,where("teamEventIds","array-contains",id))),
    getDocs(collection(eventRef,"stages")),
    getDocs(collection(eventRef,"results"))
  ]);

  const references=individualRefs.size+teamRefs.size+stageSnap.size+resultSnap.size;
  if(references>0) {
    throw new Error(
      `Acara ${event.code||id} tidak boleh dipadam kerana sudah mempunyai ${references} rekod berkaitan `+
      `(penyertaan peserta, saringan atau keputusan). Nyahaktifkan acara melalui Urus jika tidak mahu acara ini digunakan lagi.`
    );
  }

  await deleteDoc(eventRef);
  return {id,code:event.code||id};
}


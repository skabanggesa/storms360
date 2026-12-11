import { collection, getDocs } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { SCHOOL_ID } from "./constants.js";
import { getAwardSettings } from "./award-service.js";
const root=t=>["schools",SCHOOL_ID,"tournaments",t];
export async function getTournamentAnalysis(tid){
 const [eventSnap,peopleSnap,houseSnap,settings]=await Promise.all([
  getDocs(collection(db,...root(tid),"finalEventGenerations")),
  getDocs(collection(db,...root(tid),"participants")),
  getDocs(collection(db,...root(tid),"houses")),getAwardSettings(tid)
 ]);
 const generations=eventSnap.docs.map(d=>({id:d.id,...d.data()}));
 const participants=peopleSnap.docs.map(d=>({id:d.id,...d.data()}));
 const houses=houseSnap.docs.map(d=>({id:d.id,...d.data()}));
 const houseName=new Map(houses.map(h=>[h.id,h.name||h.houseName||h.id]));
 const athleteMap=new Map(participants.map(p=>[p.id,{...p,houseName:p.houseName||houseName.get(p.houseId)||"Tidak diketahui",medals:{gold:0,silver:0,bronze:0},events:0,records:0}]));
 const houseMap=new Map(houses.map(h=>[h.name||h.houseName||h.id,{name:h.name||h.houseName||h.id,gold:0,silver:0,bronze:0,points:0,events:0}]));
 const eventRows=[];let officialCount=0,withResults=0,pending=0,recordCount=0,confirmedPlacements=0;
 for(const g of generations){
  const official=g.official;
  if(!official||official.status!=="official"){pending++;continue;}
  officialCount++;
  const results=g.decisionResults||{};
  const ranked=Object.entries(results).filter(([,v])=>Number(v.position)>0).sort((a,b)=>Number(a[1].position)-Number(b[1].position));
  if(ranked.length)withResults++;
  confirmedPlacements+=ranked.length;
  const medals={gold:0,silver:0,bronze:0};
  for(const [pid,result] of ranked){
   const pos=Number(result.position);const entry=(official.entries||[]).find(x=>x.id===pid)||{};
   const hname=entry.houseName||houseName.get(entry.houseId)||"Tidak diketahui";
   if(!houseMap.has(hname))houseMap.set(hname,{name:hname,gold:0,silver:0,bronze:0,points:0,events:0});
   const h=houseMap.get(hname);h.events++;
   if(pos===1){h.gold++;medals.gold++;} else if(pos===2){h.silver++;medals.silver++;} else if(pos===3){h.bronze++;medals.bronze++;}
   h.points+=Number(settings.points?.[pos]||0);
   const athlete=athleteMap.get(pid);
   const isRelay=official.format==="team"||official.eventType==="relay";
   if(athlete&&!isRelay){athlete.events++;if(pos===1)athlete.medals.gold++;if(pos===2)athlete.medals.silver++;if(pos===3)athlete.medals.bronze++;}
   if(result.recordBreakConfirmed===true){const n=Math.max(1,Number(result.recordBreakCount)||1);recordCount+=n;if(athlete)athlete.records+=n;}
  }
  eventRows.push({id:g.id,code:official.eventCode||g.id,name:official.eventName||g.id,category:official.categoryCode||"—",type:official.eventType==="field"?"Padang":"Trek",format:official.format==="team"?"Relay":"Individu",entries:(official.entries||[]).length,resultCount:ranked.length,medals,recordBreaks:Object.values(results).reduce((n,v)=>n+(v.recordBreakConfirmed===true?Math.max(1,Number(v.recordBreakCount)||1):0),0)});
 }
 const houseRows=[...houseMap.values()].sort((a,b)=>settings.championMethod==="points"?(b.points-a.points||b.gold-a.gold||b.silver-a.silver||b.bronze-a.bronze):(b.gold-a.gold||b.silver-a.silver||b.bronze-a.bronze));
 const athletes=[...athleteMap.values()].sort((a,b)=>b.records-a.records||b.medals.gold-a.medals.gold||b.medals.silver-a.medals.silver||b.medals.bronze-a.medals.bronze);
 return {settings,participants:participants.length,houses:houses.length,totalGenerations:generations.length,officialCount,pending,withResults,confirmedPlacements,recordCount,houseRows,eventRows,athletes};
}

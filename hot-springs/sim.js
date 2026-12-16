'use strict';
/* Hot Springs sim core — pure logic, no DOM/canvas/rAF. Seeded mulberry32 only.
   Money scale: dossier dollars ($ = ¥100). Build costs from DOSSIER.md.
   Facility *use* prices / base popularity are our own tuning (dossier lists
   build costs only) — see BUILD-NOTES.md deviations. */
function mulberry32(seed){let a=seed>>>0;return function(){a|=0;a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}

const FACILITIES={
 tatami_room:{name:'Tatami Room',build:150,pop:10,price:20,kind:'room'},
 western_room:{name:'Western Room',build:150,pop:12,price:22,kind:'room',locked:'store'},
 vip_room:{name:'VIP Room',build:900,pop:25,price:60,kind:'room',locked:'investment'},
 bath_m:{name:'Bath (Men)',build:360,pop:15,price:15,kind:'bath',sex:'m'},
 bath_f:{name:'Bath (Women)',build:360,pop:15,price:15,kind:'bath',sex:'f'},
 large_bath_m:{name:'Large Bath (Men)',build:1200,pop:30,price:25,kind:'bath',sex:'m',locked:'investment'},
 large_bath_f:{name:'Large Bath (Women)',build:1200,pop:30,price:25,kind:'bath',sex:'f',locked:'investment'},
 vending:{name:'Vending Machine',build:100,pop:5,price:5,kind:'facility'},
 massage_chair:{name:'Massage Chair',build:250,pop:12,price:10,kind:'facility',locked:'store'},
 reception:{name:'Reception',build:500,pop:5,price:0,kind:'facility'},
 restaurant:{name:'Restaurant',build:300,pop:15,price:25,kind:'store'},
 souvenir:{name:'Souvenir Stand',build:350,pop:12,price:18,kind:'store'},
 pachinko:{name:'Pachinko Machine',build:220,pop:10,price:12,kind:'store'},
 arcade:{name:'Arcade',build:320,pop:12,price:10,kind:'store'},
 reading_room:{name:'Reading Room',build:340,pop:10,price:8,kind:'store'},
 salon:{name:'Salon',build:420,pop:15,price:20,kind:'store',locked:'special'},
 cafe:{name:'Cafe',build:480,pop:15,price:15,kind:'store',locked:'special'},
 fortuneteller:{name:'Fortuneteller',build:0,pop:15,price:15,kind:'store',locked:'special'},
 ping_pong:{name:'Ping Pong Table',build:500,pop:12,price:8,kind:'store'},
 tea_room:{name:'Tea Room',build:380,pop:14,price:14,kind:'store'},
 karaoke:{name:'Karaoke Room',build:450,pop:12,price:16,kind:'store'},
};
const DECORATIONS={
 pine:{name:'Pine Tree',scenery:6},hydrangea:{name:'Hydrangea',scenery:6},
 stone:{name:'Natural Stone',scenery:10},azalea:{name:'Azalea',scenery:12},
 lantern:{name:'Lantern',scenery:13},bamboo:{name:'Bamboo',scenery:16},
 plum:{name:'Plum Tree',scenery:20},maple:{name:'Maple Tree',scenery:18},
 pond:{name:'Pond',scenery:22},
};
const GROUPS=['youth_m','youth_f','adult_m','adult_f','senior_m','senior_f','group'];
// pair: [typeA,typeB,targetType,groups,delta]
const COMBOS=[
 ['massage_chair','tatami_room','tatami_room',['adult_m','adult_f','senior_m','senior_f'],0.5],
 ['vending','tatami_room','tatami_room',GROUPS,0.5],
 ['vending','western_room','western_room',GROUPS,0.5],
 ['restaurant','western_room','western_room',['adult_m','adult_f'],0.5],
 ['salon','western_room','western_room',['adult_f','senior_f'],0.5],
 ['massage_chair','bath_m','bath_m',['adult_m','senior_m'],0.5],
 ['massage_chair','bath_f','bath_f',['adult_f','senior_f'],0.5],
 ['restaurant','tatami_room','restaurant',GROUPS,0.5],
 ['tea_room','tatami_room','tea_room',['senior_m','senior_f'],0.5],
 ['ping_pong','karaoke','ping_pong',['group'],0.5],
 ['karaoke','tatami_room','tatami_room',GROUPS,-0.5],
 ['karaoke','western_room','western_room',GROUPS,-0.5],
];
const BATH_EFFECTS={
 jacuzzi:{name:'Jacuzzi',groups:['senior_m','senior_f'],recipe:{vending:1},decor:{stone:2}},
 spa:{name:'Spa',groups:['adult_m','adult_f'],recipe:{pachinko:2,massage_chair:1},decor:{lantern:1}},
 silky:{name:'Silky Smooth',groups:['youth_f','adult_f','senior_f'],recipe:{salon:2},decor:{azalea:1,stone:2},needsMilk:true},
 fast_friends:{name:'Fast Friends',groups:['group'],recipe:{karaoke:2,ping_pong:1},decor:{azalea:1}},
 in_crowd:{name:'In-Crowd',groups:['youth_m','youth_f'],recipe:{souvenir:2},decor:{azalea:2}},
 forever_young:{name:'Forever Young',groups:['adult_m','adult_f','senior_m','senior_f'],recipe:{fortuneteller:2},decor:{plum:2,pond:1}},
 springerade:{name:'Springerade',groups:['adult_m','senior_m','youth_m'],recipe:{cafe:2,vending:2},decor:{bamboo:1}},
};
const TARGETS={
 student:{name:'Student',group:'youth_m'},housewife:{name:'Housewife',group:'adult_f'},
 biz_man:{name:'Biz-Man',group:'adult_m'},biz_woman:{name:'Biz-Woman',group:'adult_f'},
 antique:{name:'Antique Dealer',group:'senior_m'},
 programmer:{name:'Programmer',group:'adult_m'},fisherman:{name:'Fisherman',group:'senior_m'},
 illustrator:{name:'Illustrator',group:'youth_f'},manager:{name:'Manager',group:'adult_m'},
 historian:{name:'Historian',group:'senior_f'},researcher:{name:'Researcher',group:'adult_f'},
 pastry_chef:{name:'Pastry Chef',group:'adult_f'},hiker:{name:'Hiker',group:'adult_m'},
 ceo:{name:'CEO',group:'senior_m'},governor:{name:'Governor',group:'senior_m'},
 pop_singer:{name:'Pop Singer',group:'youth_f'},nobleman:{name:'Nobleman',group:'senior_m'},
 tea_expert:{name:'Tea Expert',group:'senior_f'},comedian:{name:'Comedian',group:'adult_m'},
 young_couple:{name:'Young Couple',group:'group'},family:{name:'Young Family',group:'group'},
};
const START_TARGETS=['student','housewife','biz_man','biz_woman','antique'];
// duration in days (dossier durations are weeks/months of game time; compressed — see notes)
const INVESTMENTS={
 game_company:{name:'Game Company',from:'student',cost:800,days:7,unlockTarget:'programmer'},
 fishing_grounds:{name:'Fishing Grounds',from:'housewife',cost:800,days:7,unlockTarget:'fisherman'},
 design_studio:{name:'Design Studio',from:'biz_woman',cost:1300,days:7,unlockTarget:'illustrator',unlockItem:'poster'},
 start_venture:{name:'Start Venture',from:'biz_man',cost:900,days:7,unlockTarget:'manager'},
 antique_fair:{name:'Antique Fair',from:'antique',cost:1100,days:7,unlockTarget:'historian'},
 move_lab:{name:'Move Lab',from:'programmer',cost:1600,days:14,unlockTarget:'researcher'},
 bakery_school:{name:'Bakery School',from:'illustrator',cost:1600,days:14,unlockTarget:'pastry_chef'},
 hiking_course:{name:'Hiking Course',from:'fisherman',cost:1400,days:14,unlockTarget:'hiker',unlockItem:'mushrooms'},
 heliport:{name:'Heliport',from:'manager',cost:4800,days:14,unlockTarget:'ceo'},
 career_change:{name:'Career Change',from:'ceo',cost:4800,days:14,unlockTarget:'governor'},
 concert_hall:{name:'Concert Hall',from:'pastry_chef',cost:3000,days:14,unlockTarget:'pop_singer'},
 airport:{name:'Airport',from:'historian',cost:4200,days:14,unlockTarget:'nobleman'},
 tea_contest:{name:'Tea Contest',from:'researcher',cost:1600,days:7,unlockTarget:'tea_expert'},
 comedy_jam:{name:'Comedy Jam',from:'hiker',cost:3200,days:14,unlockTarget:'comedian'},
 church:{name:'Church',from:'young_couple',cost:2000,days:14,unlockTarget:'family'},
 wedding_hall:{name:'Wedding Hall',from:'pop_singer',cost:2600,days:14,unlockTarget:'young_couple'},
 vip_suite:{name:'VIP Suite Project',from:'manager',cost:2400,days:14,unlockFacility:'vip_room'},
 large_bath_project:{name:'Large Bath Project',from:'tea_expert',cost:3600,days:14,unlockFacility:'large_bath_m',unlockFacility2:'large_bath_f'},
 cafe_owner_visit:{name:'Cafe Owner Visit',from:'biz_woman',cost:400,days:3,special:true,passMark:40,unlockFacility:'cafe'},
 beautician_visit:{name:'Beautician Visit',from:'housewife',cost:400,days:3,special:true,passMark:40,unlockFacility:'salon'},
 fortuneteller_visit:{name:'Fortuneteller Visit',from:'antique',cost:400,days:3,special:true,passMark:30,unlockFacility:'fortuneteller'},
};
const ITEMS={
 popularity_seed:{name:'Popularity Seed',cost:300,bestOn:['tatami_room','western_room','bath_m','bath_f'],maxUses:16,pop:10,price:0},
 price_seed:{name:'Price Seed',cost:400,bestOn:['tatami_room','western_room','bath_m','bath_f'],maxUses:16,pop:0,price:10},
 iced_tea:{name:'Iced Tea',cost:44,bestOn:['vending'],maxUses:4,pop:5,price:5},
 green_tea:{name:'Green Tea',cost:50,bestOn:['restaurant','tea_room'],maxUses:5,pop:5,price:5},
 milk:{name:'Milk',cost:62,bestOn:['bath_f','vending'],maxUses:4,pop:5,price:5,setsMilk:true},
 honey:{name:'Honey',cost:68,bestOn:['restaurant'],maxUses:4,pop:5,price:5,negativeOn:['bath_m','bath_f','large_bath_m','large_bath_f']},
 seaweed:{name:'Seaweed',cost:56,bestOn:['restaurant'],maxUses:4,pop:5,price:5,negativeOn:['vending']},
 mushrooms:{name:'Mushrooms',cost:74,bestOn:['restaurant'],maxUses:4,pop:5,price:5,negativeOn:['tatami_room','western_room','vip_room']},
 poster:{name:'Flower Poster',cost:100,bestOn:['western_room','souvenir'],maxUses:5,pop:5,price:5,locked:true},
 comic_books:{name:'Comic Books',cost:140,bestOn:['reading_room','western_room'],maxUses:5,pop:5,price:5},
 glamour_seed:{name:'Glamour Seed',cost:0,guideOnly:true,maxUses:1,femaleCompat:1},
 fame_seed:{name:'Fame Seed',cost:0,guideOnly:true,maxUses:1,bathBoost:1},
 gourmet_seed:{name:'Gourmet Seed',cost:0,guideOnly:true,maxUses:1,pop:30,price:60,bestOn:['restaurant']},
 relaxation_seed:{name:'Relaxation Seed',cost:0,guideOnly:true,maxUses:1,sceneryBase:30},
};
const GUIDES={
 local:{name:'Local Springs',targets:['housewife','student','biz_woman'],slice:'pop',threshold:50,cash:1000,seed:'popularity_seed'},
 relaxing:{name:'Relaxing Springs',targets:['programmer','hiker','housewife'],slice:'scenery',threshold:60,cash:2500,seed:'relaxation_seed'},
 glamour:{name:'Glamour Springs',targets:['biz_woman','young_couple','illustrator'],slice:'glamour',threshold:40,cash:1500,seed:'glamour_seed'},
 gourmet:{name:'Gourmet Springs',targets:['biz_woman','pastry_chef','young_couple'],slice:'gourmet',threshold:40,cash:1500,seed:'gourmet_seed'},
};
const LAND_DEEDS=[{cost:200,dw:2,dh:1},{cost:400,dw:3,dh:1},{cost:500,dw:3,dh:1},{cost:1500,dw:1,dh:3},{cost:2500,dw:0,dh:4}];
const STORE_UPGRADES={western_room:200,massage_chair:150};

function seasonOf(month){if(month>=3&&month<=5)return'spring';if(month>=6&&month<=8)return'summer';if(month>=9&&month<=11)return'autumn';return'winter';}
function key(x,y){return x+','+y;}
function newGame(seed){
 const s={version:1,seed:seed>>>0,rngS:(seed>>>0)||1,cash:5000,innPopularity:15,
  width:12,height:9,time:{year:1,month:1,day:1,hour:9},nextId:1,facilities:[],decorations:[],
  targets:{},unlockedFacilities:{},unlockedItems:{poster:false,mushrooms:false},
  investments:{},activeInvestments:[],discoveredCombos:[],inventory:{},purchaseCounts:{},
  enteredGuides:[],guideWins:{},guests:[],bailoutUsed:false,deedsBought:0,ended:false,clearPoints:null,
  stats:{totalGuests:0,totalIncome:0,lastDayGuests:0}};
 for(const id of Object.keys(TARGETS))s.targets[id]={popularity:0,unlocked:START_TARGETS.includes(id)};
 for(const t of Object.keys(FACILITIES))if(!FACILITIES[t].locked)s.unlockedFacilities[t]=true;
 // starting inn, free of charge
 placeFree(s,'bath_m',1,1);placeFree(s,'tatami_room',4,1);placeFree(s,'tatami_room',6,1);placeFree(s,'vending',4,3);
 s.decorations.push({id:s.nextId++,type:'pine',x:2,y:3},{id:s.nextId++,type:'pine',x:7,y:3},{id:s.nextId++,type:'stone',x:2,y:1});
 return s;
}
function placeFree(s,type,x,y){s.facilities.push({id:s.nextId++,type,x,y,boostPop:0,boostPrice:0,boostScenery:0,femaleCompat:0,bathBoost:0,milk:false,itemUses:{}});}
function rng(s){const f=mulberry32(s.rngS);const v=f();s.rngS=(s.rngS+0x6D2B79F5)>>>0;/*advance deterministically*/s.rngS=(Math.imul(s.rngS^(s.rngS>>>15),1|s.rngS)+s.rngS)>>>0;return v;}
function tileAt(s,x,y){return s.facilities.find(f=>f.x===x&&f.y===y)||s.decorations.find(d=>d.x===x&&d.y===y)||null;}
function isUnlocked(s,type){return !!s.unlockedFacilities[type];}
function build(s,type,x,y){
 const isDecor=!!DECORATIONS[type];const def=isDecor?DECORATIONS[type]:FACILITIES[type];
 if(!def)return{ok:false,reason:'unknown type'};
 if(x<0||y<0||x>=s.width||y>=s.height)return{ok:false,reason:'out of bounds'};
 if(tileAt(s,x,y))return{ok:false,reason:'occupied'};
 if(!isDecor&&FACILITIES[type].locked&&!isUnlocked(s,type))return{ok:false,reason:'locked'};
 if(type==='pond'&&s.decorations.some(d=>d.type==='pond'))return{ok:false,reason:'pond limit 1'};
 const cost=isDecor?50:def.build;
 if(s.cash<cost)return{ok:false,reason:'cannot afford'};
 s.cash-=cost;
 if(isDecor)s.decorations.push({id:s.nextId++,type,x,y});
 else{placeFree(s,type,x,y);refreshCombos(s);}
 return{ok:true,cost};
}
function demolish(s,x,y){
 const fi=s.facilities.findIndex(f=>f.x===x&&f.y===y);if(fi>=0){s.facilities.splice(fi,1);refreshCombos(s);return{ok:true};}
 const di=s.decorations.findIndex(d=>d.x===x&&d.y===y);if(di>=0){s.decorations.splice(di,1);return{ok:true};}
 return{ok:false,reason:'empty'};
}
function decorSceneryValue(s,d){
 if(seasonOf(s.time.month)==='winter')return 0;
 let v=DECORATIONS[d.type].scenery;const season=seasonOf(s.time.month);
 if(d.type==='azalea'&&season==='spring')v=15;
 if(d.type==='hydrangea'&&season==='summer')v=8;
 if(d.type==='maple'&&season==='autumn')v=22;
 if(d.type==='lantern'&&(s.time.hour>=18||s.time.hour<6))v=16;
 return v;
}
function falloff(dx,dy){const a=Math.max(Math.abs(dx),Math.abs(dy)),b=Math.min(Math.abs(dx),Math.abs(dy));if(a===0)return 0;if(a===1&&b===0)return 1;if(a===1&&b===1)return 0.5;if(a===2&&b===0)return 0.25;if(a===2&&b===1)return 0.125;if(a===2&&b===2)return 0.1;return 0;}
function sceneryFor(s,f){
 let total=f.boostScenery||0;
 for(const d of s.decorations){const fo=falloff(d.x-f.x,d.y-f.y);if(fo>0)total+=Math.floor(decorSceneryValue(s,d)*fo);}
 return total;
}
function combosFor(s,f){
 const out=[];
 for(const c of COMBOS){if(c[2]!==f.type)continue;
  if(s.facilities.some(o=>o.id!==f.id&&o.type===(c[0]===f.type?c[1]:c[0])&&(c[0]===f.type||c[1]===f.type)&&Math.max(Math.abs(o.x-f.x),Math.abs(o.y-f.y))<=2))
   out.push({with:c[0]===f.type?c[1]:c[0],groups:c[3],delta:c[4]});}
 return out;
}
function refreshCombos(s){
 const found=new Set(s.discoveredCombos);
 for(const f of s.facilities)for(const c of combosFor(s,f))found.add([f.type,c.with].sort().join('+'));
 s.discoveredCombos=[...found].sort();
}
function bathEffects(s,f){
 if(FACILITIES[f.type].kind!=='bath')return{};
 const near={fac:{},dec:{}};
 for(const o of s.facilities){if(o.id===f.id)continue;if(Math.max(Math.abs(o.x-f.x),Math.abs(o.y-f.y))<=2)near.fac[o.type]=(near.fac[o.type]||0)+1;}
 for(const d of s.decorations){if(Math.max(Math.abs(d.x-f.x),Math.abs(d.y-f.y))<=2)near.dec[d.type]=(near.dec[d.type]||0)+1;}
 const out={};
 for(const[id,e]of Object.entries(BATH_EFFECTS)){
  if(e.needsMilk&&!f.milk)continue;
  let lv=3;
  for(const[t,n]of Object.entries(e.recipe))lv=Math.min(lv,Math.floor((near.fac[t]||0)/n));
  for(const[t,n]of Object.entries(e.decor||{}))lv=Math.min(lv,Math.floor((near.dec[t]||0)/n));
  if(lv>0)out[id]=Math.min(3,lv+(f.bathBoost||0));
 }
 return out;
}
function derivedStats(s,f){
 const sc=sceneryFor(s,f);const def=FACILITIES[f.type];
 return{popularity:def.pop+f.boostPop+Math.floor(sc/5),price:def.price+f.boostPrice+Math.floor(sc/2),scenery:sc};
}
function compatibility(s,f,group){
 let c=0;for(const cb of combosFor(s,f))if(cb.groups.includes(group))c+=cb.delta;
 const eff=bathEffects(s,f);for(const[id,lv]of Object.entries(eff))if(BATH_EFFECTS[id].groups.includes(group))c+=0.5*lv;
 if(f.femaleCompat&&(group.endsWith('_f')||group==='group'))c+=f.femaleCompat;
 return c;
}
function routineFor(targetId){
 const g=TARGETS[targetId].group;
 if(g==='group')return['tatami_room','ping_pong','karaoke','souvenir'];
 if(g.endsWith('_f'))return['tatami_room','bath_f','salon','massage_chair','vending'];
 return['tatami_room','bath_m','massage_chair','vending'];
}
function runDay(s){
 // guest count from inn popularity + rooms
 const rooms=s.facilities.filter(f=>FACILITIES[f.type].kind==='room').length;
 let count=Math.max(1,Math.floor(s.innPopularity/10)+Math.floor(rng(s)*3));
 if(s.time.month===5)count*=3; // Golden Week surge
 count=Math.min(count,Math.max(1,rooms*4));
 const unlocked=Object.keys(TARGETS).filter(id=>s.targets[id].unlocked);
 const variety=new Set(s.facilities.map(f=>f.type)).size;
 let dayIncome=0,guestsToday=[];
 for(let i=0;i<count;i++){
  const tid=unlocked[Math.floor(rng(s)*unlocked.length)];const t=s.targets[tid];const group=TARGETS[tid].group;
  let wallet=60+Math.floor(rng(s)*80),sat=0,visits=0;
  for(const want of routineFor(tid)){
   const cands=s.facilities.filter(f=>f.type===want||(want==='tatami_room'&&FACILITIES[f.type].kind==='room'));
   if(!cands.length)continue;
   const f=cands[Math.floor(rng(s)*cands.length)];const st=derivedStats(s,f);
   if(wallet<st.price)continue;wallet-=st.price;dayIncome+=st.price;visits++;
   sat+=25+st.popularity*2+compatibility(s,f,group)*10+Math.min(20,st.scenery/3);
  }
  const satisfaction=visits?Math.round(sat/visits):0;
  /* Word of mouth needs something to talk about: popularity only grows when
     the inn offers real variety (>= 5 distinct facility types). The starter
     inn has 3 — it can earn its keep, but not a reputation (M1 fix). */
  if(satisfaction>40&&variety>=5)t.popularity+=Math.max(1,Math.round((satisfaction-40)/10));
  guestsToday.push({target:tid,satisfaction,spent:dayIncome});
 }
 s.cash+=dayIncome;s.stats.totalIncome+=dayIncome;s.stats.totalGuests+=count;s.stats.lastDayGuests=count;s.guests=guestsToday;
 s.innPopularity=15+Math.floor(Object.values(s.targets).reduce((a,t)=>a+(t.unlocked?t.popularity:0),0)/10);
 return{guests:count,income:dayIncome};
}
/* Upkeep is dominated by a FIXED operating cost (staff, heating the water,
   the building itself) plus a small per-facility term — an idle inn must
   roughly pay for its own existence instead of compounding (M1 fix). */
function maintenance(s){return 58+s.facilities.length*2+s.decorations.length;}
function advanceDay(s){
 const before=s.time.day;
 const result=runDay(s);
 // midnight maintenance
 s.cash-=maintenance(s);
 if(s.cash<400&&!s.bailoutUsed){s.cash+=1500;s.bailoutUsed=true;}
 // investments progress
 for(const a of s.activeInvestments){a.daysLeft--;}
 const done=s.activeInvestments.filter(a=>a.daysLeft<=0);
 s.activeInvestments=s.activeInvestments.filter(a=>a.daysLeft>0);
 for(const a of done)completeInvestment(s,a);
 // calendar
 s.time.day++;s.time.hour=9;
 if(s.time.day>28){s.time.day=1;s.time.month++;if(s.time.month>12){s.time.month=1;s.time.year++;}
  if(s.time.month===3||s.time.month===9)resolveGuides(s);
  if(s.time.year===16&&s.time.month===3&&!s.ended){s.clearPoints=computeClearPoints(s);s.ended=true;}}
 return result;
}
function advanceHour(s){s.time.hour++;if(s.time.hour>=24){s.time.hour=0;advanceDay(s);} }
function availableInvestments(s){
 if(s.time.year===1&&s.time.month<11)return[];
 return Object.keys(INVESTMENTS).filter(id=>{const inv=INVESTMENTS[id];return s.targets[inv.from]&&s.targets[inv.from].unlocked&&s.targets[inv.from].popularity>=30&&!s.investments[id]&&!s.activeInvestments.some(a=>a.id===id);});
}
function startInvestment(s,id){
 if(!availableInvestments(s).includes(id))return{ok:false,reason:'not available'};
 const inv=INVESTMENTS[id];if(s.cash<inv.cost)return{ok:false,reason:'cannot afford'};
 s.cash-=inv.cost;s.activeInvestments.push({id,daysLeft:inv.days,special:!!inv.special});return{ok:true,cost:inv.cost};
}
function specialGuestSatisfaction(s){
 // a special guest samples the best bath + best other facility
 let best=0;for(const f of s.facilities){const st=derivedStats(s,f);best=Math.max(best,st.popularity+st.scenery/3);}
 return Math.round(best*3+10);
}
function completeInvestment(s,a){
 const inv=INVESTMENTS[a.id];
 if(inv.special){if(specialGuestSatisfaction(s)<inv.passMark){s.investments[a.id]='failed';return{passed:false};}
  s.investments[a.id]='passed';}
 else s.investments[a.id]='done';
 if(inv.unlockTarget)s.targets[inv.unlockTarget].unlocked=true;
 if(inv.unlockFacility)s.unlockedFacilities[inv.unlockFacility]=true;
 if(inv.unlockFacility2)s.unlockedFacilities[inv.unlockFacility2]=true;
 if(inv.unlockItem)s.unlockedItems[inv.unlockItem]=true;
 return{passed:true};
}
function isStoreOpen(s){return s.time.year>1||s.time.month>=7;}
function buyItem(s,id){
 const it=ITEMS[id];if(!it||it.guideOnly)return{ok:false,reason:'not for sale'};
 if(!isStoreOpen(s))return{ok:false,reason:'store closed'};
 if(it.locked&&!s.unlockedItems[id==='poster'?'poster':id])return{ok:false,reason:'locked'};
 const n=s.purchaseCounts[id]||0;const cost=Math.round(it.cost*(1+0.1*n));
 if(s.cash<cost)return{ok:false,reason:'cannot afford'};
 s.cash-=cost;s.purchaseCounts[id]=n+1;s.inventory[id]=(s.inventory[id]||0)+1;return{ok:true,cost};
}
function buyStoreUpgrade(s,type){
 if(!STORE_UPGRADES[type])return{ok:false};if(!isStoreOpen(s))return{ok:false,reason:'store closed'};
 const cost=STORE_UPGRADES[type];if(s.cash<cost)return{ok:false,reason:'cannot afford'};
 s.cash-=cost;s.unlockedFacilities[type]=true;return{ok:true,cost};
}
function buyLandDeed(s){
 const d=LAND_DEEDS[s.deedsBought];if(!d)return{ok:false,reason:'max size'};
 if(s.cash<d.cost)return{ok:false,reason:'cannot afford'};
 s.cash-=d.cost;s.width+=d.dw;s.height+=d.dh;s.deedsBought++;return{ok:true,cost:d.cost};
}
function useItem(s,itemId,facilityId){
 const it=ITEMS[itemId];const f=s.facilities.find(x=>x.id===facilityId);
 if(!it||!f)return{ok:false,reason:'bad target'};
 if(!(s.inventory[itemId]>0))return{ok:false,reason:'none in inventory'};
 f.itemUses[itemId]=(f.itemUses[itemId]||0);
 if(it.setsMilk){f.milk=true;s.inventory[itemId]--;f.itemUses[itemId]++;refreshCombos(s);return{ok:true,applied:true};}
 if(f.itemUses[itemId]>=(it.maxUses||1))return{ok:false,reason:'no longer effective'};
 s.inventory[itemId]--;f.itemUses[itemId]++;
 if(it.negativeOn&&it.negativeOn.includes(f.type)){f.boostPop-=5;return{ok:true,applied:true,negative:true};}
 const full=!it.bestOn||it.bestOn.includes(f.type);
 f.boostPop+=Math.round((it.pop||0)*(full?1:0.5));f.boostPrice+=Math.round((it.price||0)*(full?1:0.5));
 if(it.femaleCompat)f.femaleCompat+=it.femaleCompat;
 if(it.bathBoost)f.bathBoost+=it.bathBoost;
 if(it.sceneryBase)f.boostScenery+=it.sceneryBase;
 return{ok:true,applied:true};
}
function guideScore(s,id){
 const g=GUIDES[id];let slice=0;
 if(g.slice==='pop')slice=s.facilities.reduce((a,f)=>a+derivedStats(s,f).popularity,0);
 if(g.slice==='scenery')slice=s.facilities.reduce((a,f)=>a+derivedStats(s,f).scenery,0);
 if(g.slice==='gourmet')slice=s.facilities.filter(f=>f.type==='restaurant').reduce((a,f)=>a+derivedStats(s,f).popularity+derivedStats(s,f).price,0)*3;
 if(g.slice==='glamour')slice=s.facilities.reduce((a,f)=>a+derivedStats(s,f).popularity+compatibility(s,f,'adult_f')*10,0);
 const popBonus=g.targets.reduce((a,t)=>a+(s.targets[t]?s.targets[t].popularity:0),0);
 return Math.round(slice+popBonus);
}
function enterGuide(s,id){if(!GUIDES[id])return{ok:false};if(!s.enteredGuides.includes(id))s.enteredGuides.push(id);return{ok:true};}
function resolveGuides(s){
 const results=[];
 for(const id of s.enteredGuides){const score=guideScore(s,id);const won=score>=GUIDES[id].threshold;
  if(won){s.cash+=GUIDES[id].cash;if(!s.guideWins[id]){s.guideWins[id]=true;const seed=GUIDES[id].seed;s.inventory[seed]=(s.inventory[seed]||0)+1;}}
  results.push({guide:id,score,won});}
 s.enteredGuides=[];return results;
}
function computeClearPoints(s){
 let maxEff=0;for(const f of s.facilities){const e=bathEffects(s,f);maxEff=Math.max(maxEff,Object.values(e).reduce((a,b)=>a+b,0));}
 return Object.values(s.targets).filter(t=>t.unlocked).length*100+s.discoveredCombos.length*250+maxEff*3000+Math.floor(Math.max(0,s.cash)/100);
}
function serialize(s){return JSON.stringify(s);}
function deserialize(json){
 let o;try{o=typeof json==='string'?JSON.parse(json):json;}catch(e){return null;}
 if(!o||typeof o!=='object')return null;
 if(o.version===undefined){ // old-shaped: minimal legacy save
  if(typeof o.cash==='number'&&Array.isArray(o.facilities)){const s=newGame(1);s.cash=o.cash;return s;}
  return null;}
 if(o.version!==1)return null;
 if(typeof o.cash!=='number'||!Array.isArray(o.facilities)||!Array.isArray(o.decorations)||!o.targets||!o.time)return null;
 return o;
}
const API={mulberry32,FACILITIES,DECORATIONS,COMBOS,BATH_EFFECTS,TARGETS,INVESTMENTS,ITEMS,GUIDES,LAND_DEEDS,GROUPS,
 newGame,build,demolish,isUnlocked,sceneryFor,decorSceneryValue,derivedStats,compatibility,combosFor,bathEffects,routineFor,
 advanceDay,advanceHour,runDay,maintenance,seasonOf,availableInvestments,startInvestment,completeInvestment,specialGuestSatisfaction,
 isStoreOpen,buyItem,buyStoreUpgrade,buyLandDeed,useItem,guideScore,enterGuide,resolveGuides,computeClearPoints,serialize,deserialize};
if(typeof module!=='undefined'&&module.exports)module.exports=API;
if(typeof globalThis!=='undefined')globalThis.HotSpringsSim=API;

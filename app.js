'use strict';
const $=id=>document.getElementById(id);
const STORE='nutristudio_mobile_test_v1_encrypted';
let snapshot=null, current=null, tab='anagrafica', planIndex=0, dayIndex=0, generation=0, idleTimer=null, stored='';
const dateISO=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmtDate=value=>{const s=String(value||'');return /^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('/'):s||'—'};
const stamp=value=>{const d=new Date(value);return Number.isNaN(+d)?'Data non disponibile':d.toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'})};
const N=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=String(text);if(cls)e.className=cls;return e};
const clear=e=>e.replaceChildren();
const show=(id,on)=>$(id).hidden=!on;
const value=v=>v==null||v===''?'—':String(v);
const fullName=p=>[p.data.lastName,p.data.firstName].filter(Boolean).join(' ')||'Paziente senza nome';
const initials=p=>[p.data.firstName,p.data.lastName].filter(Boolean).map(s=>s.trim().charAt(0).toUpperCase()).join('')||'NS';
const fold=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const textObject=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&keys.every(k=>typeof o[k]==='string');
function validateSnapshot(s){
  if(!s||s.schema!=='nutristudio-mobile-test-v1'||typeof s.createdAt!=='string'||!Number.isFinite(Date.parse(s.createdAt))||typeof s.includesNotes!=='boolean'||!Array.isArray(s.patients)||s.patients.length<1||s.patients.length>10)throw Error('Copia Mobile TEST non valida.');
  const ids=new Set();
  const validPlan=p=>p&&textObject(p,['planDate','savedAt','objective56','generalPlan','hydration56','patientNote16','recommendationExtra'])&&Array.isArray(p.recommendations)&&p.recommendations.every(v=>typeof v==='string')&&Array.isArray(p.week)&&p.week.length===7&&p.week.every(d=>textObject(d,['day'])&&Array.isArray(d.meals)&&d.meals.every(m=>textObject(m,['label','text'])));
  for(const p of s.patients){
    if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id)||!textObject(p.data,['firstName','lastName','birthDate','sex','phone','email','address','municipality','workActivity','workHours','goal','activity','sportType','sportFrequency','allergies','medications'])||! /^(collaudo|prova|test)$/i.test(p.data.lastName.trim())||!Array.isArray(p.data.pathologies)||!p.data.pathologies.every(v=>typeof v==='string')||!Array.isArray(p.visits)||!p.visits.every(v=>textObject(v,['date','weight','height','bmi','waist','hips','fatPct']))||!Array.isArray(p.follow)||!p.follow.every(v=>textObject(v,['date','time','type','status','duration']))||!Array.isArray(p.supplements)||!p.supplements.every(v=>textObject(v,['name','dose','time','duration']))||!(p.plan===null||validPlan(p.plan))||!Array.isArray(p.history)||!p.history.every(validPlan))throw Error('Scheda di prova non valida o non compatibile.');
    ids.add(p.id);
    // Do not display anything except explicitly supported fields.
    if(s.includesNotes&&(!textObject(p.data,['generalNotes','conditions'])||!p.visits.every(v=>textObject(v,['notes']))||!p.follow.every(v=>textObject(v,['note']))))throw Error('Note della copia non valide.');
  }
  return s;
}
function status(s){$('lockStatus').textContent=s}
function updateStored(){show('forget',!!stored);$('savedInfo').textContent=stored?'Una copia cifrata è disponibile su questo dispositivo.':'Importa un file Mobile TEST esportato dal PC.'}
try{stored=localStorage.getItem(STORE)||'';if(stored)NSMobileCrypto.envelope(stored)}catch{stored='';status('La copia locale non è disponibile. Seleziona un file valido.')}
updateStored();
function lock(message='Archivio bloccato.'){
  generation++;clearTimeout(idleTimer);snapshot=null;current=null;tab='anagrafica';planIndex=0;dayIndex=0;
  ['list','detailBody','tabs','agendaList'].forEach(id=>clear($(id)));
  ['patientName','patientSub','initials','snapshotDate','patientCount'].forEach(id=>$(id).textContent='');
  $('search').value='';$('password').value='';$('file').value='';
  show('workspace',false);show('locked',true);show('lock',false);$('unlock').disabled=false;
  updateStored();status(message);window.scrollTo(0,0);
}
function idle(){clearTimeout(idleTimer);if(snapshot)idleTimer=setTimeout(()=>lock('Blocco automatico per inattività.'),120000)}
['pointerdown','keydown','touchstart'].forEach(e=>document.addEventListener(e,idle,{passive:true}));
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(snapshot||$('unlock').disabled))lock('Archivio bloccato quando l’app è in secondo piano.')});
window.addEventListener('pagehide',()=>{if(snapshot||$('unlock').disabled)lock('Archivio bloccato.')});
$('lock').onclick=()=>lock();
$('newImport').onclick=()=>lock('Seleziona un nuovo file oppure riapri la copia presente.');
$('forget').onclick=()=>{if(!confirm('Rimuovere la copia cifrata da questo browser? Il file originale sul PC rimane intatto.'))return;try{localStorage.removeItem(STORE);stored='';lock('Copia rimossa dal browser. I file scaricati non vengono eliminati.')}catch{status('Impossibile rimuovere la copia. Controlla le impostazioni del browser.')}};
$('file').onchange=()=>status('');
$('password').addEventListener('keydown',e=>{if(e.key==='Enter')$('unlock').click()});
$('unlock').onclick=async()=>{
  if(!NSMobileCrypto.supported()){status('Per l’archivio cifrato apri l’app con HTTPS oppure localhost.');return}
  let password=$('password').value;const file=$('file').files[0];
  if(!file&&!stored){status('Seleziona il file cifrato esportato dal PC.');return}
  if(file&&file.size>3*1024*1024){status('File troppo grande per questa versione di prova.');return}
  const run=++generation;$('unlock').disabled=true;status('Decifratura in corso…');
  try{
    const raw=file?await file.text():stored;
    const candidate=validateSnapshot(await NSMobileCrypto.decrypt(raw,password));
    if(generation!==run||document.hidden)return;
    let warning='';
    if(file){try{localStorage.setItem(STORE,raw);stored=raw}catch{warning=' · Copia non conservata dal browser'}}
    snapshot=candidate;$('snapshotDate').textContent='Copia del '+stamp(snapshot.createdAt)+warning;
    $('password').value='';$('file').value='';status('');show('locked',false);show('workspace',true);show('lock',true);
    $('agendaDate').value=dateISO();$('search').value='';toPatients();idle();
  }catch(e){if(run===generation)status(e.message||'Impossibile aprire l’archivio.')}
  finally{password='';if(run===generation){$('password').value='';$('unlock').disabled=false;updateStored()}}
};
function setNav(nav){$('navPatients').toggleAttribute('aria-current',nav==='patients');$('navAgenda').toggleAttribute('aria-current',nav==='agenda');if(nav==='patients')$('navPatients').setAttribute('aria-current','page');else $('navAgenda').setAttribute('aria-current','page')}
function toPatients(){if(!snapshot)return;current=null;setNav('patients');show('patientList',true);show('patientDetail',false);show('agenda',false);clear($('detailBody'));clear($('tabs'));renderList();window.scrollTo(0,0)}
function toAgenda(){if(!snapshot)return;current=null;setNav('agenda');show('patientList',false);show('patientDetail',false);show('agenda',true);clear($('detailBody'));clear($('tabs'));renderAgenda();window.scrollTo(0,0)}
$('navPatients').onclick=toPatients;$('navAgenda').onclick=toAgenda;$('backPatients').onclick=toPatients;$('search').oninput=renderList;$('agendaDate').onchange=renderAgenda;
function renderList(){if(!snapshot)return;const q=fold($('search').value),out=$('list');clear(out);const arr=snapshot.patients.slice().sort((a,b)=>fullName(a).localeCompare(fullName(b),'it',{sensitivity:'base'})).filter(p=>fold(fullName(p)).includes(q)||fold(p.data.firstName+' '+p.data.lastName).includes(q));$('patientCount').textContent='('+arr.length+')';
  for(const p of arr){const b=N('button',null,'person');b.type='button';const t=N('div',null,'personText');t.append(N('strong',fullName(p)),N('small',p.plan?.planDate?'Piano: '+fmtDate(p.plan.planDate):'Nessun piano datato'));b.append(N('span',initials(p),'avatar'),t,N('span','›','arrow'));b.onclick=()=>openPatient(p);out.append(b)}
  if(!arr.length)out.append(N('p','Nessun paziente trovato.','empty'));
}
function openPatient(p){if(!snapshot)return;current=p;tab='anagrafica';dayIndex=0;planIndex=0;setNav('patients');show('patientList',false);show('agenda',false);show('patientDetail',true);$('patientName').textContent=fullName(p);$('initials').textContent=initials(p);$('patientSub').textContent=p.data.birthDate?'Nato/a il '+fmtDate(p.data.birthDate):'Scheda di prova';renderDetail();window.scrollTo(0,0)}
function kv(rows){const out=N('div',null,'kv');for(const row of rows){const [label,v,full]=row;if(v==null||v==='')continue;const item=N('div',null,full?'full':'');item.append(N('strong',label),N('span',v,'pre'));out.append(item)}if(!out.childElementCount)out.append(N('p','Nessun dato registrato.','muted'));return out}
function card(title,rows){const out=N('section',null,'record');out.append(N('h2',title),kv(rows));return out}
function empty(text){return N('p',text,'dayEmpty')}
function renderDetail(){if(!current||!snapshot)return;const p=current,out=$('detailBody');clear(out);clear($('tabs'));for(const [key,label] of [['anagrafica','Anagrafica'],['visite','Misure'],['dieta','Diete'],['follow','Follow-up'],['integratori','Integratori']]){const b=N('button',label);if(tab===key)b.setAttribute('aria-current','page');b.onclick=()=>{tab=key;renderDetail()};$('tabs').append(b)}
  if(tab==='anagrafica'){const d=p.data;out.append(card('Anagrafica',[['Nome',d.firstName],['Cognome',d.lastName],['Nascita',d.birthDate?fmtDate(d.birthDate):''],['Sesso',d.sex],['Telefono',d.phone],['Email',d.email],['Indirizzo',d.address,true],['Comune',d.municipality],['Attività lavorativa',d.workActivity],['Ore di lavoro',d.workHours]]),card('Anamnesi',[['Obiettivo',d.goal,true],['Attività',d.activity],['Sport',d.sportType],['Frequenza',d.sportFrequency],['Allergie / intolleranze',d.allergies,true],['Patologie',d.pathologies.join(', '),true],['Farmaci / integratori',d.medications,true],...(snapshot.includesNotes?[['Condizioni',d.conditions,true],['Note generali',d.generalNotes,true]]:[])]));if(!snapshot.includesNotes)out.append(N('p','Note cliniche riservate non incluse nella copia.','muted'))}
  if(tab==='visite'){if(!p.visits.length)out.append(empty('Nessuna misurazione registrata.'));for(const v of p.visits){const c=N('section',null,'record'),h=N('div',null,'recordTitle');h.append(N('h3',fmtDate(v.date)),N('span',v.weight?v.weight+' kg':'—','measure'));c.append(h,kv([['Altezza',v.height?v.height+' cm':''],['BMI',v.bmi],['Vita',v.waist?v.waist+' cm':''],['Fianchi',v.hips?v.hips+' cm':''],['Massa grassa',v.fatPct?v.fatPct+' %':''],...(snapshot.includesNotes?[['Note visita',v.notes,true]]:[])]));out.append(c)}}
  if(tab==='dieta')renderDiet(out,p);
  if(tab==='follow'){if(!p.follow.length)out.append(empty('Nessun follow-up registrato.'));for(const v of p.follow){const c=N('section',null,'record');c.append(N('h3',fmtDate(v.date)+' · '+value(v.time)),N('p',value(v.type)+' · '+value(v.status)),...(snapshot.includesNotes&&v.note?[N('p',v.note,'noteText')]:[]));out.append(c)}if(!snapshot.includesNotes)out.append(N('p','Promemoria e note riservate non inclusi nella copia.','muted'))}
  if(tab==='integratori'){if(!p.supplements.length)out.append(empty('Nessun integratore registrato.'));for(const v of p.supplements)out.append(card(value(v.name),[['Posologia',v.dose,true],['Orario',v.time],['Durata',v.duration]]))}
}
function renderDiet(out,p){
  const plans=[{label:'Piano attuale',value:p.plan},...p.history.map(v=>({label:'Storico · '+fmtDate(v.planDate||v.savedAt?.slice(0,10)),value:v}))].filter(x=>x.value);
  if(!plans.length){out.append(empty('Nessun piano disponibile.'));return}
  if(planIndex>=plans.length)planIndex=0;
  const label=N('label','Versione del piano');const select=N('select');select.setAttribute('aria-label','Versione del piano');plans.forEach((v,i)=>{const o=N('option',v.label);o.value=String(i);select.append(o)});select.value=String(planIndex);select.onchange=()=>{planIndex=Number(select.value);dayIndex=0;renderDetail()};label.append(select);out.append(label);
  const plan=plans[planIndex].value;out.append(N('p','Data piano: '+fmtDate(plan.planDate),'muted'));
  const daynav=N('div',null,'daynav');plan.week.forEach((d,i)=>{const b=N('button',d.day.slice(0,3));b.setAttribute('aria-label',d.day);if(i===dayIndex)b.setAttribute('aria-current','true');b.onclick=()=>{dayIndex=i;renderDetail()};daynav.append(b)});out.append(daynav,N('h2',plan.week[dayIndex].day));for(const m of plan.week[dayIndex].meals){const c=N('section',null,'meal');c.append(N('h3',m.label),N('p',m.text,'pre'));out.append(c)}
  if(!plan.week[dayIndex].meals.length)out.append(empty('Nessun pasto compilato per questo giorno.'));
  out.append(card('Indicazioni',[['Obiettivo',plan.objective56,true],['Indicazioni generali',plan.generalPlan,true],['Idratazione',plan.hydration56,true],['Indicazioni personalizzate',plan.patientNote16,true]]));if(plan.recommendations.length||plan.recommendationExtra){const c=N('section',null,'record');c.append(N('h2','Raccomandazioni generali'));const ul=N('ul');for(const r of plan.recommendations)ul.append(N('li',r));c.append(ul,N('p',plan.recommendationExtra,'pre'));out.append(c)}
}
function renderAgenda(){if(!snapshot)return;const out=$('agendaList'),date=$('agendaDate').value||dateISO();clear(out);const entries=snapshot.patients.flatMap(p=>p.follow.filter(v=>v.date>=date&&v.status!=='Annullato').map(v=>({p,v}))).sort((a,b)=>(a.v.date+a.v.time).localeCompare(b.v.date+b.v.time));let last='';for(const {p,v} of entries){if(last!==v.date){last=v.date;out.append(N('h2',fmtDate(last),'dateHeading'))}const r=N('section',null,'record agendaRow'),info=N('div');const b=N('button',fullName(p),'agendaPatient');b.onclick=()=>openPatient(p);info.append(b,N('p',value(v.type)+' · '+value(v.status)),...(snapshot.includesNotes&&v.note?[N('p',v.note,'noteText')]:[]));r.append(N('span',value(v.time),'time'),info);out.append(r)}if(!entries.length)out.append(empty('Nessun appuntamento nella copia da questa data.'))}
if('serviceWorker' in navigator&&NSMobileCrypto.supported()){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('offlineInfo').textContent='App predisposta per la consultazione offline. Verificala sul telefono.'}).catch(()=>{$('offlineInfo').textContent='Modalità offline non disponibile su questo browser.'});
}else $('offlineInfo').textContent='Utilizza un browser moderno su HTTPS o localhost.';

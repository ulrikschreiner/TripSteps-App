import {readPdf,parseTripText,parseAIResult,chatGPTPrompt} from './trip-import.mjs';
import {categories,modes} from './domain.mjs';

export function makeImportUI({dialog,modal,E,btn,field,options,manual,receive,saveTrip,notify}){
 const hideSave=()=>{dialog.querySelector('button[type="submit"]').hidden=true};
 function chooser(){
  modal('Ny rejse','<div class="new-trip-choices"><button type="button" class="import-choice" id="new-manual"><span class="import-choice-icon">＋</span><span><strong>Opret rejse manuelt</strong><small>Byg dagsplanen fra bunden.</small></span></button><button type="button" class="import-choice" id="new-receive"><span class="import-choice-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><path d="M15 15h3v3h3v3h-6v-3M12 12h.01M21 12h.01"/></svg></span><span><strong>Modtag rejse</strong><small>Scan en QR-kode eller indsæt et delingslink.</small></span></button><button type="button" class="import-choice" id="new-pdf"><span class="import-choice-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h7"/></svg></span><span><strong>Importér eksisterende rejseplan</strong><small>Upload en PDF eller indsæt rejsetekst.</small></span></button></div>',()=>false);
  hideSave();
  dialog.querySelector('#new-manual').onclick=manual;
  dialog.querySelector('#new-receive').onclick=()=>receive();
  dialog.querySelector('#new-pdf').onclick=()=>upload();
 }
 function assistantPanel(textProvider,filename,onResult){
  const html='<details class="import-ai"><summary>Få hjælp fra ChatGPT</summary><p>Hvis det automatiske forslag mangler detaljer, kan du kopiere en instruktion til ChatGPT og indsætte svaret her. Du vælger selv, om dokumentets tekst skal deles. Fjern eventuelle personlige oplysninger før deling.</p><div class="import-inline"><button type="button" id="import-copy-prompt" class="btn secondary">Kopiér instruktion</button><a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" class="btn secondary">Åbn ChatGPT</a></div><textarea id="import-prompt-fallback" rows="4" readonly hidden aria-label="Instruktion til ChatGPT"></textarea><p id="import-copy-status" class="hint" role="status"></p><label>Indsæt JSON-svaret fra ChatGPT<textarea id="import-ai-json" rows="5" placeholder="Indsæt hele svaret her"></textarea></label><button type="button" id="import-parse-ai" class="btn secondary">Brug ChatGPT-svaret</button><p class="hint" id="import-ai-status" role="status"></p></details>';
  function bind(){
   const copy=dialog.querySelector('#import-copy-prompt');
   copy.onclick=async()=>{
    const prompt=chatGPTPrompt(textProvider());
    const status=dialog.querySelector('#import-copy-status');
    try{await navigator.clipboard.writeText(prompt);if(status.isConnected)status.textContent='Instruktion kopieret. Indsæt den i ChatGPT. Hvis teksten er tom, vedhæft selv PDF-filen dér.'}
    catch{if(!status.isConnected)return;const fallback=dialog.querySelector('#import-prompt-fallback');fallback.hidden=false;fallback.value=prompt;fallback.focus();fallback.select();status.textContent='Kopiér den markerede instruktion manuelt.'}
   };
   dialog.querySelector('#import-parse-ai').onclick=()=>{
    try{const draft=parseAIResult(dialog.querySelector('#import-ai-json').value);onResult(draft,textProvider(),filename())}
    catch(e){dialog.querySelector('#import-ai-status').textContent=e.message}
   };
  }
  return {html,bind};
 }
 function upload(sourceText='',filename='Rejseplan.pdf',message=''){
  let source=sourceText,fileName=filename;
  const panel=assistantPanel(()=>source,()=>fileName,(draft,text,name)=>review(draft,text,name,'Forslag fra ChatGPT. Kontrollér alle oplysninger før oprettelse.'));
  const body='<div class="import-intro"><p>Vælg en PDF med en eksisterende rejseplan. TripSteps aflæser tekst og forsøger at finde datoer og rejsepunkter. Der oprettes først en ny rejse, når du godkender forslaget.</p></div><label class="import-upload">Upload PDF<input type="file" id="import-pdf-file" accept=".pdf,application/pdf"><small>Op til 25 MB og 120 sider. Dokumentet behandles på din enhed.</small></label><p class="import-status" id="import-status" role="status">'+E(message)+'</p><details class="import-source"'+(source?' open':'')+'><summary>Indsæt eller se dokumenttekst</summary><textarea id="import-source-text" rows="7" placeholder="Indsæt din rejseplan som tekst her" aria-label="Dokumenttekst">'+E(source)+'</textarea></details><div class="form-grid"><label>Startår (kun hvis det mangler i dokumentet)<input id="import-year" type="number" min="1900" max="2100" placeholder="Fx 2027"></label></div><button type="button" class="btn primary wide" id="import-suggest">Lav forslag til rejseplan</button>'+panel.html;
  modal('Importér rejseplan',body,()=>false,btn('add-trip','Tilbage','btn secondary'));
  hideSave();
  const file=dialog.querySelector('#import-pdf-file'),sourceField=dialog.querySelector('#import-source-text'),status=dialog.querySelector('#import-status'),suggest=dialog.querySelector('#import-suggest');
  sourceField.addEventListener('input',()=>{source=sourceField.value});
  function propose(){
   if(!source.trim()){status.textContent='Vælg en PDF eller indsæt dokumenttekst først.';return}
   const year=dialog.querySelector('#import-year').value;
   if(year&&(!Number.isInteger(Number(year))||Number(year)<1900||Number(year)>2100)){status.textContent='Angiv et gyldigt årstal.';return}
   const draft=parseTripText(source,{filename:fileName,year});
   if(!draft.rows.length){status.textContent=draft.year?'Der blev ikke fundet daterede rejsepunkter. Ret teksten eller brug ChatGPT-hjælp nedenfor.':'Der blev ikke fundet et sikkert årstal. Angiv startåret, eller brug ChatGPT-hjælp.';dialog.querySelector('.import-source').open=true;return}
   review(draft,source,fileName,draft.summary?'Forslaget er baseret på dokumentets dagsoversigt. Brug ChatGPT-hjælp, hvis detaljer eller tider mangler.':'Automatisk forslag ud fra dokumentets tekst. Kontrollér datoer og kategorier.');
  }
  suggest.onclick=propose;
  file.onchange=async()=>{
   const selected=file.files[0];if(!selected)return;
   fileName=selected.name;source='';sourceField.value='';suggest.disabled=true;file.disabled=true;status.textContent='Åbner PDF …';
   try{
    const text=await readPdf(selected,(i,total)=>{if(status.isConnected)status.textContent='Aflæser side '+i+' af '+total+' …'});
    if(!status.isConnected||!dialog.open)return;
    source=text;sourceField.value=text;dialog.querySelector('.import-source').open=true;status.textContent='PDF-teksten er aflæst.';propose();
   }catch(e){if(status.isConnected){status.textContent=e.message||'PDF-filen kunne ikke læses.';dialog.querySelector('.import-source').open=true}}
   finally{if(file.isConnected){file.disabled=false;suggest.disabled=false;file.value=''}}
  };
  panel.bind();
 }
 function rowHTML(r){
  return '<article class="import-row"><div class="import-row-top"><label>Rejsepunkt<input required maxlength="160" data-import-field="name" value="'+E(r.name)+'" placeholder="Fx Central Park"></label><button aria-label="Fjern rejsepunkt" type="button" class="iconbutton import-remove" title="Fjern rejsepunkt">×</button></div><div class="import-row-fields"><label>Dato<input required data-import-field="date" type="date" value="'+E(r.date)+'"></label><label>Tidspunkt<input data-import-field="time" type="time" value="'+E(r.time)+'"></label><label>Kategori<select data-import-field="category">'+options(categories,r.category||'other')+'</select></label></div><details class="import-row-details"><summary>Adresse, transport og noter</summary><label>Adresse eller søgning i Maps<input maxlength="240" data-import-field="query" value="'+E(r.query)+'" placeholder="Valgfrit"></label><label>Transport hertil<select data-import-field="mode">'+options(modes,r.mode||'unset')+'</select></label><label>Transportnoter<input maxlength="300" data-import-field="transport" value="'+E(r.transport)+'"></label><label>Noter<textarea data-import-field="note" rows="2" maxlength="1500">'+E(r.note)+'</textarea></label></details></article>';
 }
 function review(draft,source,filename,message){
  const panel=assistantPanel(()=>source,()=>filename,(d,t,n)=>{if(confirm('Erstat det nuværende forslag med ChatGPT-svaret?'))review(d,t,n,'Forslag fra ChatGPT. Kontrollér alle oplysninger før oprettelse.')});
  const body='<p class="import-status">'+E(message)+'</p>'+field('Rejsens navn','name',draft.name,'Fx New York','text',true)+field('Destination','destination',draft.destination,'Fx New York, USA','text',true)+'<div class="form-grid">'+field('Fra','start',draft.start,'','date',true)+field('Til','end',draft.end,'','date',true)+'</div>'+field('Antal rejsende (valgfrit)','travelers',draft.travelers??'','','number')+'<section class="import-review"><div class="import-review-head"><h3>Rejsepunkter <span id="import-point-count"></span></h3><button type="button" class="btn secondary" id="import-add-row">＋ Tilføj</button></div><p class="hint">Ret navne, datoer, kategori og øvrige oplysninger. Fjern punkter, du ikke ønsker at importere.</p><div id="import-rows">'+draft.rows.map(rowHTML).join('')+'</div></section>'+panel.html+'<p class="import-status" id="import-review-status" role="status"></p>';
  modal('Gennemgå rejseplan',body,values=>{
   const rows=[...dialog.querySelectorAll('.import-row')].map(row=>Object.fromEntries([...row.querySelectorAll('[data-import-field]')].map(el=>[el.dataset.importField,el.value.trim()])));
   const d={name:values.name.trim(),destination:values.destination.trim(),start:values.start,end:values.end,travelers:values.travelers.trim()===''?null:Number(values.travelers),rows};
   try{return saveTrip(d)}
   catch(e){dialog.querySelector('#import-review-status').textContent=e.message||'Rejsen kunne ikke gemmes.';return false}
  },'<button type="button" class="btn secondary" id="import-back">Tilbage</button>');
  dialog.classList.add('import-wide');dialog.querySelector('button[type="submit"]').textContent='Opret rejse';
  const holder=dialog.querySelector('#import-rows'),count=dialog.querySelector('#import-point-count');
  const updateCount=()=>{count.textContent='('+holder.children.length+')'};
  updateCount();
  holder.addEventListener('click',e=>{const remove=e.target.closest('.import-remove');if(remove){remove.closest('.import-row').remove();updateCount()}});
  dialog.querySelector('#import-add-row').onclick=()=>{if(holder.children.length>=500){notify('Højst 500 rejsepunkter pr. import.');return}const date=holder.lastElementChild?.querySelector('[data-import-field="date"]')?.value||dialog.querySelector('[name="start"]').value;holder.insertAdjacentHTML('beforeend',rowHTML({date,name:'',query:'',category:'other',time:'',mode:'unset',note:'',transport:''}));updateCount();holder.lastElementChild.querySelector('[data-import-field="name"]').focus()};
  dialog.querySelector('#import-back').onclick=()=>{if(confirm('Gå tilbage til dokumentet? Ændringer i forslaget bliver ikke gemt.'))upload(source,filename)};
  panel.bind();
 }
 return {chooser};
}

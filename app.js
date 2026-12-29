'use strict';
const $ = s => document.querySelector(s);
const main = $('#main'), dialog = $('#popup');
const icons = {
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  menu:'M3 6h18M3 12h18M3 18h18',close:'M6 6l12 12M18 6 6 18',
  quote:'M10 5H4v7h4q0 4-4 6m6-13v7q0 6-6 8M21 5h-6v7h4q0 4-4 6m6-13v7q0 6-6 8',
  copy:'M9 8h11v13H9zM15 8V3H4v13h5',
  pdf:'M5 2h9l5 5v15H5zM14 2v6h5M8.5 12H15m-6.5 4H15',
  down:'M6 9l6 6 6-6',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
  check:'M4 13l5 5L20 6',filter:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z'
};
const icon = (name,size=20)=>`<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pages = {overview:'Overview',papers:'Papers',benchmarks:'Benchmarks',methods:'Testing Methods',studies:'Empirical Studies',replication:'Replication'};
const kinds = {benchmarks:'named_benchmark',methods:'method_paper',studies:'empirical_paper'};
const roles = {benchmark:'Benchmark',testing_method:'Testing method',empirical_study:'Empirical study',infrastructure:'Infrastructure'};
const names = {papers:'Primary papers',benchmarks:'Benchmark entries',methods:'Testing methods',studies:'Empirical studies'};
const intro = {
 papers:'Browse the primary works included in the survey. A paper can contribute to more than one category.',
 benchmarks:'Explore named benchmarks, tracks, and subsets across 18 families. Open an entry to see its tasks, evaluation criteria and resources.',
 methods:'Explore how researchers construct tests, run them, and assess agent behavior. Each entry represents one paper.',
 studies:'Explore the questions, study designs, and findings reported in the survey. Each entry represents one empirical paper.'
};
const authors = [
 {name:'Bo Yang',url:'https://b0yan9.github.io/'},
 {name:'Fazle Rabbi',url:'https://frabbisw.github.io/'},
 {name:'Zeyang Ma',url:'https://zeyang919.github.io/'},
 {name:'Jinqiu Yang',url:'https://jinqiuyang.github.io/'}
];
let abstractText = '';
const pageSize = 15;
let survey, P, C, T, S, passages, context, bib, page, params, collections, filters;
const entries = Object.entries, values = Object.values;
const label = (f,k)=>T[f]?.[k]?.label ?? k;
const labels = (f,keys)=>keys?.map(k=>label(f,k)).join(', ');
const recordTitle = r=>r.name || r.theme || P[r.bibkey].title;
const listOf = p=>p.contribution_ids.map(id=>C[id]);
const link = (target,args={})=> '#'+target+(Object.keys(args).length?'?'+new URLSearchParams(args):'');
const norm = str=>String(str).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{Letter}\p{Number}]+/gu,' ').trim();
const authorLine = (p,short=false)=>p.authors.slice(0,short?3:Infinity).join(', ')+(p.authors_truncated || (short && p.authors.length>3)?' et al.':'');
const citation = p=>p.venue || (p.publication_status==='other_release'?'Benchmark release':'Preprint');
const urls = ['survey.json','stats.json','citations.json','context_references.json','primary.bib'];
async function init(){
 for(const action of ['search','menu']) $(`[data-do="${action}"]`).innerHTML=icon(action,21);
 $('.actions [download]').insertAdjacentHTML('afterbegin',icon('download',17));
 // Replication is independent of the paper index, even on a slow connection.
 window.addEventListener('hashchange',route);
 route();
 $('[data-do="search"]').disabled=true;
 const abstractRequest = fetch('./abstract.txt')
   .then(res=>res.ok ? res.text() : '')
   .catch(()=> '');
 const data = await Promise.all(urls.map(async file=>{
   const res=await fetch('./data/'+file);
   if(!res.ok)throw Error(file);
   return file.endsWith('bib')?res.text():res.json();
 }));
 abstractText=(await abstractRequest).trim();
 [survey,S,passages,context]=data;
 P=survey.papers; C=survey.contributions; T=survey.taxonomy;
 bib=Object.fromEntries(data[4].trim().split(/\n(?=@\w+\s*\{)/).map(t=>[t.match(/^@\w+\s*\{\s*([^,]+),/)[1].trim(),t.trim()]));
 if(values(P).some(p=>!bib[p.bibkey]))throw Error('Missing citation');
 collections={papers:values(P)};
 for(const [key,kind] of entries(kinds))collections[key]=values(C).filter(r=>r.kind===kind);
 prepareFilters();
 $('[data-do="search"]').disabled=false;
 if(page!=='replication' || params.has('paper'))route();
}
// Fragment-based routes work under both domain roots and project subdirectories.
function route(){
 const [key,query] = location.hash.slice(1).split('?');
 page = Object.hasOwn(pages,key)?key:'overview';
 params = new URLSearchParams(query);
 if(dialog.open)dialog.close();
 toggleMenu(false);
 for(const a of $('#nav').children){
   if(a.hash==='#'+page)a.setAttribute('aria-current','page');
   else a.removeAttribute('aria-current');
 }
 const replication=page==='replication';
 main.hidden=replication;
 $('#study-selection').hidden=!replication;
 if(!replication && !collections)return;
 document.title=page==='overview'?survey.title:pages[page]+' | Agent Testing';
 if(replication)loadReplication();
 else if(page==='overview')overview();
 else catalog();
 if(key==='search'){
   history.replaceState(null,'','#overview');
   search();
 }
 if(key==='statistics')$('#statistics').scrollIntoView();
 else window.scrollTo(0,0);
 if(collections&&params.has('paper')&&Object.hasOwn(P,params.get('paper')))paperDetail(params.get('paper'),params.get('item'));
}
// Read each original file independently. Updating one file also updates its preview.
function loadReplication(){
 const panel=$('#study-selection');
 for(const slot of panel.querySelectorAll('[data-file]')){
  if(slot.dataset.state)continue;
  slot.dataset.state='loading';
  const file=slot.dataset.file;
  fetch('./replication/'+file,{cache:'no-cache'}).then(res=>{
   if(!res.ok)throw Error(file);
   return res.text();
  }).then(text=>{
   if(file==='selection.csv')slot.innerHTML=selectionTable(text);
   else slot.innerHTML='<pre>'+esc(text)+'</pre>';
   slot.dataset.state='ready';
  }).catch(()=>{
   delete slot.dataset.state;
   slot.textContent='Could not display '+file+'. Try the download link or reload the page.';
  });
 }
}

function selectionTable(text){
 const rows=[];
 let row=[],field='',quoted=false;
 const csv=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd()+'\n';
 for(let i=0;i<csv.length;i++){
  const ch=csv[i];
  if(ch==='"'){
   if(quoted && csv[i+1]==='"'){field+='"';i++}
   else quoted=!quoted;
  }else if(!quoted && (ch===',' || ch==='\n')){
   row.push(field);field='';
   if(ch==='\n'){rows.push(row);row=[]}
  }else field+=ch;
 }
 const columns=rows.shift();
 if(quoted || columns.join(',')!=='stage,retained_or_total,removed,added' || rows.some(r=>r.length!==4))throw Error('Invalid selection CSV');
 const number=v=>/^\d+$/.test(v)?Number(v).toLocaleString('en-US'):esc(v);
 const headings=['Stage','Retained or total','Removed','Added'].map(h=>'<th scope="col">'+h+'</th>').join('');
 const body=rows.map(([stage,...counts])=>'<tr><th scope="row">'+esc(stage)+'</th>'+
   counts.map(v=>'<td>'+number(v)+'</td>').join('')+'</tr>').join('');
 return '<table aria-labelledby="selection-title" aria-describedby="selection-note"><thead><tr>'+headings+'</tr></thead><tbody>'+body+'</tbody></table>';
}

// Once the survey is published, set these two values to the publication URL and BibTeX.
const publication = { url: '', bibtex: '' };

function overview(){
 const [title,subtitle]=survey.title.split(': ',2);
 const paper=publication.url
   ? `<a class="publication-action" href="${esc(publication.url)}" target="_blank" rel="noopener">Paper</a>`
   : '<button type="button" class="publication-action" disabled>Paper</button>';
 main.innerHTML=`<div class="wrap overview">
 <section class="titleblock">
 <h1>${esc(title).replace('LLM-Based','<span class="nowrap">LLM-Based</span>')}: <span class="subtitle">${esc(subtitle)}</span></h1>
 <div class="authors">${authors.map(({name,url})=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)}</a>`).join('')}</div>
 <div class="publication-actions">${paper}
 <button type="button" class="publication-action" data-do="cite" ${publication.bibtex?'':'disabled'}>Cite</button></div>
 </section>
 ${abstractText ? `<section class="abstract"><h2>Abstract</h2>
 ${abstractText.split(/\r?\n\s*\r?\n/).map(paragraph=>'<p>'+esc(paragraph)+'</p>').join('')}
 </section>` : ''}
 ${stats()}</div>`;
}
function years(){
 return `<div class="years">${entries(S.years).map(([y,n])=>`<a href="${link('papers',{year:y})}" aria-label="Browse ${n} ${n===1?"paper":"papers"} from ${y}"><b>${n}</b><i style="height:${Math.max(2,Math.round(n/Math.max(...values(S.years))*105))}px"></i><span>${y}${y==='2026'?'*':''}</span></a>`).join('')}</div><div class="note">* 2026 coverage is partial. Years follow the bibliography.</div>`;
}
const terms=new Map();
const dims={web_setting:'Web setting',execution:'Execution',workload:'Workload',security_task:'Security task'};
const settingName=z=>z?T.settings[z.dimension][z.category].label+' ('+dims[z.dimension].toLowerCase()+')':'';
function prepareFilters(){
 filters={
 papers:{roles:'Contribution',year:'Year',publication_status:'Publication type'},
 benchmarks:{family:'Benchmark family',qualities:'Quality attribute',mechanisms:'Oracle mechanism',group_ids:'Task group',setting:'Setting or task',inventory:'Available details',year:'Year'},
 methods:{stages:'Testing stage',targets:'Target',qualities:'Quality attribute',framework:'Method type',interventions:'Intervention',construction_methods:'Test construction',primary_capability:'Framework capability',year:'Year'},
 studies:{questions:'Research question',designs:'Study design',year:'Year'}
 };
 // A paper search includes all of its own contributions. Directory searches stay scoped to one record.
 const searchRecord = r=>[r.name,r.summary,r.objective,r.study_design,r.theme,r.mode,r.target,r.observation_unit,settingName(r.setting),...values(r.oracle_description||{}),...inventoryTerms(r.task_inventory),
   ...Object.keys(filters[{named_benchmark:'benchmarks',method_paper:'methods',empirical_paper:'studies'}[r.kind]]||{}).flatMap(k=>attr(r,k).map(v=>optionName(k,v)))].join(' ');
 for(const p of values(P)){
   const base=[p.bibkey,p.title,...p.authors,p.year,citation(p),p.doi].join(' ');
   const all=listOf(p).map(r=>{let s=searchRecord(r);terms.set(r,norm(base+' '+s));return s});
   terms.set(p,norm(base+' '+all.join(' ')));
 }
}
// Use the parent paper's year for every contribution. Other facets are role-specific.
function attr(r,k){
 if(k==='inventory')return inventoryOptions(r.task_inventory);
 let v=k==='year'?P[r.bibkey].year:k==='mechanisms'?r.oracle?.mechanisms:k==='setting'?settingName(r.setting)||null:r[k];
 return v==null?[]:Array.isArray(v)?v:[String(v)];
}
function optionName(k,v){
 if(k==='inventory')return inventoryLabels[v];
 if(k==='framework')return v==='true'?'Framework':'Other method';
 if(k==='roles')return roles[v];
 if(k==='publication_status')return {venue_listed:'Venue listed',preprint_listed:'Preprint',other_release:'Benchmark release'}[v];
 if(k==='group_ids'){
  const group=label('groups',v);
  if(values(T.groups).filter(g=>g.label===group).length>1){
   const family=collections.benchmarks.find(r=>r.group_ids.includes(v))?.family;
   return group+' ('+label('families',family)+')';
  }
  return group;
 }
 return label(k==='family'?'families':k,v);
}
const matches = (r,q)=>q.every(t=>terms.get(r).includes(t));
const compactLabels={family:'Family',qualities:'Quality',mechanisms:'Oracle',questions:'Question',publication_status:'Type',stages:'Stage',roles:'Role',designs:'Design'};
function catalog(){
 const advanced=Object.keys(filters[page]).slice(3).some(k=>params.has(k));
 main.innerHTML=`<div class="wrap catalog"><h1>${pages[page]}</h1><p class="intro">${intro[page]}</p>
 <div class="filters"><label class="searchbox">${icon('search')}<input type="search" id="query" aria-label="Search ${pages[page]}" value="${esc(params.get('q'))}" placeholder="Search titles, authors, keywords…"></label>
 <div class="selects">${entries(filters[page]).map(([k,l],i)=>{
 const options=[...new Set(collections[page].flatMap(r=>attr(r,k)))].sort((a,b)=>k==='year'?b-a:optionName(k,a).localeCompare(optionName(k,b)));
 return `<label class="select ${i>=3?'extra':''}"><select aria-label="${l}" data-filter="${k}"><option value="">${window.innerWidth<540?compactLabels[k]||l:l}</option>${options.map(v=>`<option value="${esc(v)}" ${params.get(k)===v?'selected':''}>${esc(optionName(k,v))}</option>`).join('')}</select>${icon('down',16)}</label>`
 }).join('')}${Object.keys(filters[page]).length>3?`<button class="btn outline more" data-do="more" aria-expanded="${advanced}">${icon('filter',17)}<span>${advanced?'Fewer':'More'} filters</span></button>`:''}</div></div>
 <div class="row toolbar"><span id="found" role="status"></span><button data-do="clear" class="textbtn" hidden>Clear filters</button>
 <label class="select sort"><select aria-label="Sort results" id="sort">${(page==='benchmarks'?['az','new','old']:['new','old','az']).map(k=>`<option value="${k}" ${params.get('sort')===k?'selected':''}>${{az:'Alphabetical',new:'Newest first',old:'Oldest first'}[k]}</option>`).join('')}</select>${icon('down',16)}</label></div><div id="selected"></div><div id="results"></div><div class="pagination"></div></div>`;
 $('#query').oninput=e=>apply('q',e.target.value);
 for(const sel of main.querySelectorAll('select'))sel.onchange=()=>apply(sel.dataset.filter||'sort',sel.value);
 results();
}
function apply(k,v){
 if(k!=='p')params.delete('p');
 if(v)params.set(k,v);else params.delete(k);
 history.replaceState(null,'',link(page,Object.fromEntries(params)));
 results();
}
function results(){
 const words=norm($('#query').value).split(' '),sort=$('#sort').value;
 const fields=Object.keys(filters[page]).filter(k=>params.get(k));
 const rows=collections[page].filter(r=>matches(r,words)&&fields.every(k=>attr(r,k).includes(params.get(k))));
 rows.sort((a,b)=>(sort==='az'?0:(P[a.bibkey].year-P[b.bibkey].year)*(sort==='new'?-1:1))||recordTitle(a).localeCompare(recordTitle(b),'en',{numeric:true}));
 const total=Math.ceil(rows.length/pageSize);
 const current=Math.max(1,Math.min(total,parseInt(params.get('p'))||1));
 $('#found').textContent=rows.length+' of '+collections[page].length+' '+(page==='papers'?'papers':page==='studies'?'studies':'entries');
 $('[data-do="clear"]').hidden=!fields.length&&!params.get('q');
 $('#selected').innerHTML=fields.map(k=>`<button class="chip" data-remove="${k}">${esc(optionName(k,params.get(k)))} ${icon('close',14)}</button>`).join('');
 $('#results').innerHTML=rows.length?rows.slice((current-1)*pageSize,current*pageSize).map(rowHTML).join(''):'<div class="empty"><h3>No matching records</h3><p>Try a shorter search or remove a filter.</p><button data-do="clear" class="btn outline">Clear filters</button></div>';
 const pn=(n,caption,desc)=>`<button data-p="${n}" aria-label="${desc||'Page '+n}" ${n===current?'aria-current="page"':''} ${n<1||n>total?'disabled':''}>${caption}</button>`;
 let nums='';
 for(let i=1;i<=total;i++)if(i===1||i===total||Math.abs(current-i)<=1)nums+=pn(i,i);else if(i===current-2||i===current+2)nums+='<span>…</span>';
 $('.pagination').innerHTML=total>1?pn(current-1,icon('left',16),'Previous page')+nums+pn(current+1,icon('right',16),'Next page'):'';
}
function tag(t){return '<span class="tag">'+esc(t)+'</span>'}
function rowHTML(r){
 const p=P[r.bibkey];
 const tags=page==='papers'?p.roles.map(v=>roles[v]):page==='benchmarks'?[label('families',r.family),...r.qualities.map(q=>label('qualities',q))]:page==='methods'?[...(r.framework?['Framework']:[]),...r.stages.map(v=>label('stages',v))]:r.designs.map(v=>label('designs',v));
 return `<button class="record" data-paper="${esc(p.bibkey)}" data-item="${esc(r.contribution_id)}"><span class="yr">${p.year}</span><span class="record-body"><strong>${esc(recordTitle(r))}</strong>
 ${r.summary?`<span class="desc">${esc(r.summary)}</span>`:''}
 <span class="meta">${esc(authorLine(p,true))} <em>${esc(citation(p))}</em></span><span class="tags">${tags.map(tag).join('')}</span></span>${icon('right',18)}</button>`;
}
function stats(){
 const blocks=[
 ['papers','Contribution roles','roles',S.roles],['papers','Publication type','publication_status',S.publication_status],
 ['benchmarks','Benchmark families','family',S.benchmarks.families],
 ['benchmarks','Quality attributes','qualities',S.benchmarks.qualities],['benchmarks','Oracle mechanisms','mechanisms',S.benchmarks.mechanisms],
 ['methods','Testing stages','stages',S.methods.stages],['methods','Quality attributes','qualities',S.methods.qualities],
 ['methods','Test targets','targets',S.methods.targets],['methods','Interventions','interventions',S.methods.interventions],
 ['studies','Research questions','questions',S.empirical.questions],['studies','Study designs','designs',S.empirical.designs]
 ];
 const chart=([pg,title,field,counts])=>`<section class="chart"><h4>${title}</h4>${entries(counts).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<a href="${esc(link(pg,{[field]:k}))}"><span title="${esc(T[field]?.[k]?.description||'')}">${esc(optionName(field,k))}</span><b>${n}</b><i style="--pct:${100*n/collections[pg].length}%"></i></a>`).join('')}</section>`;
 return `<section class="stats" id="statistics">
 <h2>Statistics</h2>
 <div class="contents">${entries(names).map(([k,l])=>`<button data-jump="${k}">${collections[k].length} ${l.toLowerCase()}</button>`).join('')}</div>
 <p class="note">Select a bar to browse the corresponding records. Categories can overlap.</p>
 ${entries(names).map(([k])=>`<section class="statpart" id="stats-${k}">
   <h3>${pages[k]} <small>n = ${collections[k].length}</small></h3>
   ${k==='benchmarks'?'<p class="note">425 works contribute 433 named entries. One additional work contributes embedded tasks only. Oracle counts include partial classifications.</p>':''}
   <div class="charts">${k==='papers'?'<section class="yearpanel"><h4>Papers by year</h4>'+years()+'</section>':''}
   ${blocks.filter(b=>b[0]===k).map(chart).join('')}</div>
 </section>`).join('')}</section>`;
}
function openDialog(title,html,wide=false){
 dialog.className=wide?'wide':'';
 dialog.innerHTML=`<div class="dialogbar"><h2 id="dialog-heading">${esc(title)}</h2><button class="iconbtn" aria-label="Close" data-do="close">${icon('close')}</button></div><div class="content">${html}</div>`;
 if(!dialog.open)dialog.showModal();
 else dialog.querySelector('button').focus({preventScroll:true});
 dialog.scrollTop=0;
}
function citeBox(text){
 return `<div class="cite"><pre>${esc(text)}</pre><button class="btn outline" data-do="copy">${icon('copy',16)}Copy BibTeX</button></div>`;
}
function detailLink(key,item=''){
 const p=P[key]||context[key];
 if(!p)return '';
 if(P[key])return `<button class="textbtn" data-paper="${esc(key)}" data-item="${esc(item)}">${esc(p.title)}</button>`;
 return p.url?`<a target="_blank" rel="noopener" class="textbtn" href="${esc(p.url)}">${esc(p.title)}</a>`:esc(p.title);
}
// Inventory fields describe individual entries. Sizes can refer to very different units.
const inventoryLabels={config:'Configurations or splits',difficulty:'Difficulty information',budget:'Example run budget',complexity:'Complexity or limits',links:'Resource links'};
function inventoryOptions(t){
 if(!t)return [];
 return [t.configurations.length && 'config',t.difficulty_description && 'difficulty',
   t.example_budget && t.example_budget!=='Unconfirmed' && 'budget',t.complexity_facets.length && 'complexity',t.artifact_links.length && 'links'].filter(Boolean);
}
function inventoryTerms(t){
 if(!t)return [];
 return [t.size,t.unit,t.size_basis,t.scope_note,t.task_design,t.environment,t.interfaces_or_resources,
   t.complexity_indicator,t.difficulty_description,t.example_budget==='Unconfirmed'?'':t.example_budget,
   t.artifact_status==='unconfirmed'?'':t.artifact_statement,
   ...t.configurations.flatMap(x=>[x.configuration,x.unit,x.scope]),...t.artifact_links.map(l=>l.label)];
}
const measure=(size,unit)=> (/^\d+$/.test(size)?Number(size).toLocaleString('en-US'):size)+' '+unit;
function scaleText(t){
 if(!t.size || t.size_status==='unconfirmed')return 'Count unconfirmed';
 const prefix={'greater than':'More than ','at least':'At least ',approximate:'About '}[t.size_status]||'';
 const scope=[t.size_basis,{derived:'derived',track:'track',corpus:'corpus',original:'original version',snapshot:'snapshot'}[t.size_status]].filter(Boolean);
 return prefix+measure(t.size,t.unit)+' ('+scope.join(', ')+')';
}
function inventoryDetails(t,summary){
 const rows=[];
 const pages=v=>v?' <span class="page-ref">(PDF '+(/[,-]/.test(v)?'pp. ':'p. ')+esc(String(v).replaceAll(',',', '))+')</span>':'';
 const row=(title,html)=>{if(html)rows.push('<dt>'+esc(title)+'</dt><dd>'+html+'</dd>')};
 const field=(title,value,page)=>{if(value && value!=='Unconfirmed')row(title,esc(value)+pages(page))};
 const source=(url,text)=>/^https?:\/\//i.test(url)?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(text)+'</a>':esc(text);
 if(t.task_design!==summary)field('Task design',t.task_design);
 field('Interfaces and tools',t.interfaces_or_resources);
 if(t.configurations.length)row('Configurations',t.configurations.map(x=>
  '<div><b>'+esc(x.configuration)+'</b> — '+esc(measure(x.size,x.unit))+
  (x.scope && x.scope!==x.configuration?' ('+esc(x.scope)+')':'')+pages(x.pdf_page)+'</div>').join(''));
 if(t.complexity_indicator!==t.difficulty_description && t.complexity_indicator!==t.example_budget){
  field(({horizon:'Task length',history:'Available history',design:'Task structure'})[t.complexity_type]||'Complexity',t.complexity_indicator,t.complexity_pdf_pages);
 }
 if(t.difficulty_description)field(t.difficulty_levels?'Difficulty ('+t.difficulty_levels+' levels)':'Difficulty',t.difficulty_description,t.difficulty_pdf_pages);
 field('Example run budget',t.example_budget,t.budget_pdf_page);
 if(t.artifact_status!=='linked')field(t.artifact_status==='announced'?'Planned release':'Reported resources',t.artifact_statement,t.artifact_pdf_page);
 if(t.artifact_links.length)row('Resource links',t.artifact_links.map(l=>
  '<div>'+source(l.url,l.label+' ('+new URL(l.url).hostname+')')+pages(l.page)+'</div>').join(''));
 const title=t.source_type==='release'?'Release announcement':'Reviewed paper'+(t.source_version?' ('+t.source_version+')':'');
 row('Source',source(t.source_url,title)+(t.size_pdf_pages?'<div>Benchmark size'+pages(t.size_pdf_pages)+'</div>':''));
 return '<details class="inventory"><summary>Task details and resources</summary><dl>'+rows.join('')+'</dl>'+
  (t.artifact_links.length?'<p class="note">The source lists these links. We have not checked their current availability.</p>':'')+'</details>';
}
function contribution(r){
 const fields=[];
 const add=(name,value)=>{if(value)fields.push('<dt>'+name+'</dt><dd>'+esc(value)+'</dd>')};
 const tags=(name,k)=>add(name,labels(k,r[k]));
 if(r.family)add('Family',label('families',r.family));
 if(r.related_family)add('Related family',label('families',r.related_family));
 tags('Groups','group_ids');tags('Quality attributes','qualities');
 add('Setting',settingName(r.setting));add('Target',r.target);add('Mode',r.mode);
 if(r.oracle){
  add('Oracle mechanisms',labels('mechanisms',r.oracle.mechanisms));
  add('Information source',r.oracle_description.information_source);
  add('Checking relation',r.oracle_description.checking_relation);
  add('Execution data',r.oracle_description.execution_data);
 }
 if(r.task_inventory){
   const t=r.task_inventory;
   add('Benchmark size',scaleText(t));
   add('Scope',t.scope_note);
   if(t.environment!==r.mode)add('Environment',t.environment);
 }
 add('Objective',r.objective);tags('Stages','stages');tags('Targets','targets');tags('Interventions','interventions');tags('Test construction','construction_methods');
 add('Observation unit',r.observation_unit);
 if(r.primary_capability)add('Framework capability',label('primary_capability',r.primary_capability));
 tags('Research questions','questions');tags('Designs','designs');add('Study design',r.study_design);
 const heading=r.name||r.theme||roles[r.role];
 return `<section class="contrib"><div class="tags">${tag(r.kind==='embedded_tasks'?'Embedded tasks':r.framework?'Testing framework':roles[r.role])}</div>
 ${heading===roles[r.role]?'':'<h3>'+esc(heading)+'</h3>'}
 <p>${r.kind==='empirical_paper'?'<b>Finding. </b>':''}${esc(r.summary)}</p><dl>${fields.join('')}</dl>
 ${r.task_inventory?inventoryDetails(r.task_inventory,r.summary):''}
 ${r.supporting_bibkeys?.length?'Supporting work — '+r.supporting_bibkeys.map(k=>detailLink(k)).join(', '):''}</section>`;
}
// The selected contribution comes first. Preserve the source order of its siblings.
function paperDetail(key,item){
 const p=P[key];
 const items=listOf(p);
 if(item)items.sort((a,b)=>Number(b.contribution_id===item)-Number(a.contribution_id===item));

 const count=p.passage_ids.length;
 const details=p.passage_ids.map(id=>{
  const t=passages[id];
  const others=t.bibkeys.filter(k=>k!==key).map(k=>{
   const ref=P[k]||context[k];
   return `<li>[${esc(ref.reference_number)}] ${detailLink(k)}${P[k]?'':' (background reference)'}</li>`;
  }).join('');
  return `<article><b>§ ${esc(t.section)} ${esc(t.heading)}</b>${t.topic?' — '+esc(t.topic):''}
  ${others?'<div class="refs">Also cited in this passage<ul>'+others+'</ul></div>':'<div class="refs">This passage cites only this work.</div>'}</article>`;
 }).join('');
 openDialog('Paper details',`<div class="paper-meta">${esc(citation(p))} (${p.year})</div><h2 class="paper-title">${esc(p.title)}</h2><p class="byline">${esc(authorLine(p))}</p>
 <div class="buttons"><a class="btn primary" href="${esc(p.url)}" target="_blank" rel="noopener">${icon('pdf',17)}Open ${p.publication_status==='other_release'?'release':'paper'}</a>
 <button data-do="bib" class="btn outline">${icon('quote',17)}BibTeX</button></div>
 <div class="bib" hidden>${citeBox(bib[key])}</div>
 ${items.map(contribution).join('')}
 ${p.supports.map(id=>'<p>Also supports '+detailLink(C[id].bibkey,id)+'</p>').join('')}
 <details class="locations"><summary>Cited in ${count} survey ${count===1?'passage':'passages'}</summary>
 <p class="note">Each entry shows where the survey cites this work [${esc(p.reference_number)}] in Sections 4–6. A section can contain several passages. Numbers in brackets refer to the survey bibliography.</p>${details}</details>`,true);
}
function search(){
 openDialog('Search the collection',`<label class="searchbox">${icon('search')}<input id="quick" aria-label="Search all papers" type="search" placeholder="Search papers and benchmarks…"></label><div id="suggest"></div>`);
 const q=$('#quick');
 function update(){
  const words=norm(q.value).split(' ');
  const rows=collections.papers.filter(p=>matches(p,words));
  $('#suggest').innerHTML=q.value.trim()?`<a class="textbtn all" href="${esc(link('papers',{q:q.value}))}">${rows.length===1?"View 1 result":"View all "+rows.length+" results"} in Papers</a>`+rows.slice(0,6).map(p=>`<button class="suggest" data-paper="${esc(p.bibkey)}">${esc(p.title)}<span>${esc(authorLine(p,true))} (${p.year})</span></button>`).join(''):'<p>Try '+['WebArena','PaperBench','tool use','robustness'].map(v=>`<button data-term="${v}" class="chip">${v}</button>`).join(' ')+'</p>';
 }
 q.oninput=update;q.onkeydown=e=>{if(e.key==='Enter'){dialog.close();location.hash=link('papers',{q:q.value})}};
 update();q.focus();
}
function toggleMenu(show){
 $('#nav').classList.toggle('open',show);
 $('[data-do="menu"]').setAttribute('aria-expanded',show);
}
function closeDialog(){
 if(dialog.open)dialog.close();
 if(params?.has('paper')){
  params.delete('paper');params.delete('item');
  history.replaceState(null,'',link(page,Object.fromEntries(params)));
 }
}
dialog.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
dialog.addEventListener('click',e=>{
 const b=dialog.getBoundingClientRect();
 if(e.target===dialog&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))closeDialog();
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')toggleMenu(false);
 if(e.key==='/'&&!dialog.open&&!e.ctrlKey&&!e.metaKey&& !['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)&&collections){e.preventDefault();search()}
});
document.addEventListener('click',async e=>{
 const el=e.target.closest('button,a');if(!el)return;
 const d=el.dataset;
 if(d.do!=='menu')toggleMenu(false);
 if(!collections&&d.do==='search')return;
 if(el.tagName==='A'&&el.getAttribute('href').startsWith('#')){
  if(el.classList.contains('skip')){e.preventDefault();$('#content').focus();return}
  if(dialog.open)closeDialog();
  if(el.hash===location.hash){e.preventDefault();window.scrollTo(0,0)}
 }
 if(d.paper){
   params.set('paper',d.paper);
   if(d.item)params.set('item',d.item);else params.delete('item');
   history.replaceState(null,'',link(page,Object.fromEntries(params)));
   paperDetail(d.paper,d.item);return;
 }
 if(d.jump)$('#stats-'+d.jump).scrollIntoView();
 if(d.term){$('#quick').value=d.term;$('#quick').oninput();$('#quick').focus()}
 if(d.p){apply('p',d.p);$('.toolbar').scrollIntoView();$('.record')?.focus({preventScroll:true})}
 if(d.remove){$(`[data-filter="${d.remove}"]`).value='';apply(d.remove,'')}
 switch(d.do){
  case 'close':closeDialog();break;
  case 'menu':toggleMenu(!$('#nav').classList.contains('open'));break;
  case 'cite':if(publication.bibtex)openDialog('Cite',citeBox(publication.bibtex));break;
  case 'search':search();break;
  case 'clear':params=new URLSearchParams();history.replaceState(null,'','#'+page);catalog();break;
  case 'bib':$('.bib').hidden=!$('.bib').hidden;break;
  case 'more':{
   const open=el.getAttribute('aria-expanded')!=='true';
   el.setAttribute('aria-expanded',open);el.querySelector('span').textContent=(open?'Fewer':'More')+' filters';break;
  }
  case 'copy':{
   const pre=el.previousElementSibling;
   try{await navigator.clipboard.writeText(pre.textContent);el.innerHTML=icon('check',16)+'Copied'}
   catch{const range=document.createRange();range.selectNodeContents(pre);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);el.textContent='Selected for copying'}
   break;
  }
 }
});
init().catch(error=>{console.error(error);main.innerHTML='<section class="wrap catalog"><h2>Survey data could not load</h2><p>Open this site through a web server and reload the page.</p><button class="btn primary" onclick="location.reload()">Reload</button></section>'});

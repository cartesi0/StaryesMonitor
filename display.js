const $=id=>document.getElementById(id);
let last='',scrollUntil=0,lastSuccess=0,lastCart='',lastEventView='';
let eventSignature='',cartSignature='',summarySignature='',motionScope='',cartScope='',virtualTimerNode=null;
let receiptSignature='';
const quoteHistory={events:new Map(),cart:new Map(),summary:new Map()},quoteNext={};
let cartHistory=null;
const reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const recordKey=item=>JSON.stringify([item.competition,item.alias,item.time,item.teams]);
function motionValue(node,area,key,value){
 const token=JSON.stringify(key);if(quoteNext[area])quoteNext[area].set(token,value);
 if(!reducedMotion()&&quoteHistory[area].has(token)&&quoteHistory[area].get(token)!==value)node.className+=' quote-updated';
 return node;
}
function tracked(area,draw){quoteNext[area]=new Map();draw();quoteHistory[area]=quoteNext[area];delete quoteNext[area];}
function resetMotion(){eventSignature='';cartSignature='';summarySignature='';motionScope='';cartScope='';cartHistory=null;virtualTimerNode=null;for(const area of Object.keys(quoteHistory))quoteHistory[area]=new Map();}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function empty(root,text){root.replaceChildren(el('div','empty',text));}
const norm=s=>(s||'').replace(/\s+/g,' ').trim().toUpperCase();
function renderReceipt(receipt){
 const root=$('receipt-content'),oldScroll=root.scrollTop;root.replaceChildren();
 const overview=$('receipt-outcomes');overview.replaceChildren();
 for(const ticket of receipt.tickets||[]){
  const settlement=ticket.settlement||{label:ticket.status||'Stato non disponibile',state:'other',amount:''};
  const banner=el('div','receipt-outcome '+settlement.state),status=el('div','receipt-outcome-info');
  status.append(el('span','receipt-outcome-title',ticket.title||'Ticket'),el('strong','receipt-outcome-state',settlement.label));banner.append(status);
  if(settlement.state==='won'&&settlement.amount){const amount=el('div','receipt-outcome-amount');amount.append(el('span','',settlement.amountLabel||'Vincita'),el('strong','',settlement.amount));banner.append(amount);}
  overview.append(banner);
 }
 for(const ticket of receipt.tickets||[]){
  const card=el('article','receipt-ticket'),heading=el('div','receipt-ticket-heading');
  heading.append(el('h2','',ticket.title||'Dettaglio schedina'));if(ticket.status)heading.append(el('strong','receipt-overall-status',ticket.status));card.append(heading);
  for(const [index,event]of(ticket.events||[]).entries()){
   const row=el('article','receipt-event'),meta=el('div','receipt-event-meta');meta.append(el('span','',String(index+1).padStart(2,'0')+' · '+event.time),el('span','',event.competition));row.append(meta);
   const match=el('div','receipt-match');match.append(el('h3','',event.teams));if(event.score)match.append(el('strong','receipt-score',event.score));row.append(match);
   if(event.details)row.append(el('div','receipt-details',event.details));
   const selections=event.selections?.length?event.selections:[event];
   for(const [selectionIndex,entry]of selections.entries()){
    const result=el('div','receipt-result'),selection=el('div','receipt-choice');selection.append(el('span','receipt-label',selections.length>1?'Pronostico '+(selectionIndex+1):'Pronostico'),el('strong','',entry.selection));result.append(selection);
    if(entry.odds){const odds=el('div','receipt-odds');odds.append(el('span','receipt-label','Quota'),el('b','',entry.odds));result.append(odds);}
    if(entry.status)result.append(el('strong','receipt-event-status '+entry.state,entry.status));row.append(result);
   }
   card.append(row);
  }
  const summary=el('div','receipt-summary');for(const item of ticket.summary||[]){const box=el('div','receipt-summary-item');box.append(el('span','receipt-label',item.label),el('strong','',item.value));summary.append(box);}card.append(summary);
  if(ticket.systems?.length){const systems=el('section','receipt-systems');systems.append(el('h3','','Dettaglio sistema'));for(const [i,system]of ticket.systems.entries()){const block=el('div','receipt-system-block');block.append(el('div','receipt-system-title','Gruppo '+(i+1)));const fields=el('div','receipt-system-fields');for(const field of system.fields){const value=el('div','receipt-system-field');value.append(el('span','receipt-label',field.label),el('strong','',field.value));fields.append(value);}block.append(fields);systems.append(block);}card.append(systems);}
  if(ticket.footer)card.append(el('div','receipt-footer',ticket.footer));root.append(card);
 }
 if(!root.childNodes.length)empty(root,receipt.fallback||'Dettaglio ticket non disponibile');
 if(receipt.legend?.length){const legend=el('div','receipt-legend');for(const item of receipt.legend)legend.append(el('span',item.state,item.label));root.append(legend);}root.scrollTop=oldScroll;
}
function renderVirtual(data){
 const root=$('events'),view='virtual|'+(data.virtual?.selected||[]).join('|');
 const oldScroll=data.syncViewport?0:lastEventView===view?root.scrollTop:0;lastEventView=view;root.replaceChildren();
 if(!data.virtual?.tables?.length&&!data.virtual?.extraMarkets?.length){empty(root,data.fallbackEvents||'In attesa degli eventi virtuali');return;}
 const session=el('div','virtual-session');session.append(el('span','virtual-round',(data.virtual.selected||[]).join(' · ')));
 virtualTimerNode=data.virtual.timer?el('strong','virtual-timer',data.virtual.timer):null;if(virtualTimerNode)session.append(virtualTimerNode);root.append(session);
 for(const item of data.virtual.tables){
  const section=el('div','table-group');if(item.title)section.append(el('div','competition-heading',item.title));
  const table=el('table','odds-table virtual-table'+(item.columns.filter(c=>c.quote).length<=4?' virtual-race-table':''));table.setAttribute('aria-label','Eventi virtuali '+item.title);
  const cols=el('colgroup');item.columns.forEach((col,index)=>cols.append(el('col',col.quote?'virtual-price-col':index===0?'virtual-id-col':'virtual-teams-col')));table.append(cols);
  const head=el('thead'),top=el('tr','market-header'),bottom=el('tr','outcome-header');
  for(let i=0;i<item.columns.length;){
   const col=item.columns[i];
   if(!col.quote){const th=el('th','identity-header',col.label);th.rowSpan=item.singleHeader?1:2;th.scope='col';top.append(th);i++;continue;}
   let span=1;while(i+span<item.columns.length&&item.columns[i+span].quote&&item.columns[i+span].group===col.group)span++;
   const short=col.group.replace(/DOPPIA CHANCE/gi,'DC').replace(/OVER\/UNDER/gi,'U/O');
   const th=el('th','market-heading',short);th.colSpan=span;th.scope='colgroup';th.setAttribute('title',col.group);top.append(th);
   if(!item.singleHeader)for(let j=0;j<span;j++){const cell=el('th','',item.columns[i+j].label);cell.scope='col';bottom.append(cell);}i+=span;
  }
  if(item.singleHeader)head.append(top);else head.append(top,bottom);table.append(head);const body=el('tbody');
  for(const values of item.rows){const row=el('tr');values.forEach((value,index)=>{const col=item.columns[index];const cls=col.quote?'price-cell'+(value.length>=7?' price-extra-long':value.length>=5?' price-long':''):index===0?'virtual-id':'virtual-team';const cell=el('td',cls,value||'—');if(!col.quote)cell.setAttribute('title',value);else motionValue(cell,'events',['virtual',item.title,values[0],values[1],col.group,col.label],value);row.append(cell);});body.append(row);}table.append(body);section.append(table);root.append(section);
 }
 for(const market of data.virtual.extraMarkets||[]){const block=el('section','virtual-combinations');block.append(el('div','competition-heading',market.name));const grid=el('div','virtual-combinations-grid');for(const odd of market.odds){const cell=el('div','virtual-combination');cell.append(el('span','',odd.label),motionValue(el('b','',odd.value),'events',['virtual-extra',market.name,odd.label],odd.value));grid.append(cell);}block.append(grid);root.append(block);}
 root.scrollTop=oldScroll;
}
function timeParts(value){const time=(value||'').match(/\b\d{1,2}:\d{2}\b/);return{hour:time?time[0]:'—',date:(value||'').replace(/\s*-?\s*\b\d{1,2}:\d{2}\b/,'').trim()};}
function schemaFor(events){
 const schema=[];
 for(const event of events)for(const market of event.markets||[]){
  const key=norm(market.name);let group=schema.find(g=>g.key===key);
  if(!group){group={key,name:market.name,labels:[],line:false};schema.push(group);}
  if(market.line)group.line=true;
  for(const odd of market.odds||[])if(odd.label&&!group.labels.some(l=>norm(l)===norm(odd.label)))group.labels.push(odd.label);
 }
 return schema;
}
function renderEvents(data){
 const root=$('events');
 const view=JSON.stringify([data.marketSelection,[...new Set((data.events||[]).flatMap(e=>(e.markets||[]).map(m=>m.name+'|'+(m.format||''))))]]);
 const oldScroll=data.syncViewport?0:view===lastEventView?root.scrollTop:0;lastEventView=view;root.replaceChildren();
 if(!data.events?.length){empty(root,data.eventsFound?(data.fallbackEvents||'Nessun evento disponibile'):'Area eventi non trovata');return;}
 const groups=[];
 for(const event of data.events){const date=timeParts(event.time).date,key=(event.competition||'Eventi')+'|'+date;let group=groups[groups.length-1];if(!group||group.key!==key){group={key,title:event.competition||'Eventi',date,events:[]};groups.push(group);}group.events.push(event);}
 for(const group of groups){
  const section=el('div','table-group');section.append(el('div','competition-heading',group.title),el('div','date-heading',group.date));
  const schema=schemaFor(group.events);
  const expanded=group.events.some(e=>e.markets?.some(m=>m.format==='expanded'||m.format==='contextual'))||schema.reduce((n,m)=>n+m.labels.length+(m.line?1:0),0)>11;
  if(expanded){
   for(const event of group.events){
    const card=el('article','expanded-event'),heading=el('div','expanded-heading'),identity=el('div','expanded-identity');
    identity.append(el('span','expanded-alias',event.alias||'—'),el('span','expanded-time',timeParts(event.time).hour));heading.append(identity,el('strong','expanded-teams',event.teams));card.append(heading);
    for(const market of event.markets||[]){
     const contextual=market.format==='contextual';
     const block=el('div',contextual?'expanded-market contextual-market':'expanded-market');
     const title=[market.name,market.line].filter(Boolean).join(' ');
     block.append(el('div','expanded-market-name',contextual&&market.category?market.category+' › '+title:title));
     const body=el('div',contextual?'contextual-body':'expanded-body');
     if(contextual){const context=el('div','market-context');for(const [index,parameter]of(market.context||[]).entries())context.append(el('div',index===0?'market-participant':'market-description',parameter));body.append(context);}
     const grid=el('div',contextual?'contextual-odds':'expanded-grid');
     for(const odd of market.odds){const cell=el('div','expanded-odd');cell.setAttribute('title',odd.label);cell.append(el('span','expanded-label',odd.displayLabel||odd.label),motionValue(el('b','expanded-price',odd.value),'events',[recordKey(event),market.name,market.line,market.context,odd.label],odd.value));grid.append(cell);}
     body.append(grid);block.append(body);card.append(block);
    }
    if(!event.markets?.length)card.append(el('div','market-fallback',event.marketFallback||'Esiti non disponibili nel blocco visualizzato'));
    section.append(card);
   }
   root.append(section);continue;
  }
  const table=el('table','odds-table');table.setAttribute('aria-label',group.title+' '+group.date);
  const cols=el('colgroup');for(const cls of ['alias-col','time-col','teams-col'])cols.append(el('col',cls));for(const market of schema){if(market.line)cols.append(el('col','line-col'));for(const label of market.labels)cols.append(el('col','price-col'));}table.append(cols);
  const head=el('thead'),top=el('tr','market-header'),sub=el('tr','outcome-header');
  for(const title of ['Alias','Ora','Evento']){const th=el('th','identity-header',title);th.rowSpan=2;th.scope='col';top.append(th);}
  for(const market of schema){const th=el('th','market-heading',market.name);th.colSpan=market.labels.length+(market.line?1:0);th.scope='colgroup';top.append(th);if(market.line){const line=el('th','',norm(market.name).includes('U/O')?'GOL':'LINEA');line.scope='col';sub.append(line);}for(const label of market.labels){const cell=el('th','',label);cell.scope='col';sub.append(cell);}}
  head.append(top,sub);table.append(head);const body=el('tbody');
  for(const event of group.events){
   const row=el('tr');row.append(el('td','alias-cell',event.alias||'—'),el('td','time-cell',timeParts(event.time).hour));
   const teams=el('td','teams-cell'),list=event.teamsList?.length?event.teamsList:(event.teams||'').split(/\s+(?:vs|–|—)\s+/i);for(const team of list)teams.append(el('span','team',team));row.append(teams);
   for(const market of schema){const value=(event.markets||[]).find(m=>norm(m.name)===market.key);if(market.line)row.append(el('td','line-cell',value?.line||'—'));for(const label of market.labels){const odd=value?.odds.find(o=>norm(o.label)===norm(label));const size=(odd?.value||'').length>=7?' price-extra-long':(odd?.value||'').length>=5?' price-long':'';const cell=el('td',(odd?'price-cell':'price-cell unavailable')+size,odd?.value||'—');if(odd)motionValue(cell,'events',[recordKey(event),market.name,value?.line,label],odd.value);row.append(cell);}}
   body.append(row);
   if(!event.markets?.length && event.marketFallback){const fallback=el('tr'),cell=el('td','market-fallback',event.marketFallback);cell.colSpan=3+schema.reduce((n,m)=>n+m.labels.length+(m.line?1:0),0);fallback.append(cell);body.append(fallback);}
  }
  table.append(body);section.append(table);root.append(section);
 }
 root.scrollTop=oldScroll;
}
function renderCart(data){
 const root=$('cart'),oldScroll=root.scrollTop;root.replaceChildren();
 const nextCart=new Map();
 function markCard(card,item){
  const key=item.rawLines?JSON.stringify(['raw',item.rawLines.slice(0,2)]):recordKey(item);
  const labels=new Set(item.rawLines?item.rawLines.filter(line=>!/^\d+[.,]\d{1,3}(?:\s*€)?$/.test(line)):(item.bets||[]).map(bet=>bet.label));
  const previous=cartHistory?.get(key);
  if(cartHistory&&!reducedMotion()&&(!previous||[...labels].some(label=>!previous.has(label))))card.className+=' selection-added';
  nextCart.set(key,labels);return key;
 }
 for(const [index,item]of(data.cart||[]).entries()){
  if(item.rawLines){const card=el('article','ticket-event ticket-event-raw'),key=markCard(card,item);for(const [i,line]of item.rawLines.entries()){const isPrice=/^\d+[.,]\d{1,3}(?:\s*€)?$/.test(line);const node=el('div',isPrice?'ticket-raw-line ticket-raw-price':i===0?'ticket-raw-line ticket-raw-heading':'ticket-raw-line',line);if(isPrice)motionValue(node,'cart',[key,'raw',i],line);card.append(node);}root.append(card);continue;}
  const card=el('article','ticket-event'),key=markCard(card,item);const meta=el('div','ticket-meta');meta.append(el('span','',item.competition),el('span','ticket-order',String(index+1).padStart(2,'0')));
  card.append(meta,el('div','ticket-time',item.time),el('div','ticket-teams',(item.alias?item.alias+'  ':'')+item.teams));
  for(const bet of item.bets||[]){const row=el('div','ticket-bet'),label=el('div','ticket-bet-label');const split=bet.label.lastIndexOf(':');if(split>=0){label.append(el('span','',bet.label.slice(0,split+1)+' '),el('strong','',bet.label.slice(split+1).trim()));}else label.textContent=bet.label;row.append(label,motionValue(el('b','ticket-price',bet.value),'cart',[key,bet.label],bet.value));card.append(row);}root.append(card);
 }
 if(!root.childNodes.length)empty(root,data.cartFound?(data.fallbackCart||'Nessuna selezione nel carrello'):'Area carrello non trovata');root.scrollTop=oldScroll;
 cartHistory=nextCart;
}
function renderSummary(data){
 const root=$('summary');root.replaceChildren();const pairs=Object.entries(data.summary||{}),used=new Set();
 const quota=pairs.find(([key])=>/quota totale/i.test(key)),total=pairs.find(([key])=>/importo totale/i.test(key)),payout=pairs.find(([key])=>/vincita.*pot/i.test(key));
 const rows=[];if(data.stake)rows.push(['Puntata',data.stake,'']);else if(total){rows.push([total[0],total[1],'']);used.add(total[0]);}
 if(quota){rows.push(['Quota totale',quota[1],'']);used.add(quota[0]);}
 for(const [key,value]of pairs)if(!used.has(key)&&key!==payout?.[0])rows.push([key,value,'secondary']);
 if(payout)rows.push(['Vincita potenziale',payout[1],'payout']);
 for(const [label,value,cls]of rows){const row=el('div','summary-item '+cls);row.append(el('span','',label),motionValue(el('b','',value),'summary',label,value));root.append(row);}
}
function render(data){
 $('status').textContent=data.connected?'Aggiornato in tempo reale':'Collegamento assente';$('status').classList.toggle('error',!data.connected);
 if(!data.connected){last='';lastCart='';lastEventView='';receiptSignature='';$('receipt-view').hidden=true;$('receipt-content').replaceChildren();$('receipt-outcomes').replaceChildren();resetMotion();empty($('events'),data.message||'Pagina operatore non raggiungibile');empty($('cart'),'In attesa dei dati aggiornati');$('summary').replaceChildren();$('events-count').textContent='—';$('cart-count').textContent='—';return;}
 if(data.mode==='receipt'){
  $('receipt-view').hidden=false;const signature=JSON.stringify(data.receipt||{});
  if(signature!==receiptSignature){if(!receiptSignature){resetMotion();last='';$('receipt-content').scrollTop=0;}renderReceipt(data.receipt||{});receiptSignature=signature;}
  return;
 }
 $('receipt-view').hidden=true;if(receiptSignature){$('receipt-content').replaceChildren();$('receipt-outcomes').replaceChildren();}receiptSignature='';
 const signature=JSON.stringify([data.syncViewport,data.mode,data.virtual,data.marketSelection,data.events,data.cart,data.cartCount,data.summary,data.stake,data.eventsFound,data.cartFound,data.fallbackEvents,data.fallbackCart]);if(signature===last)return;last=signature;
 const isVirtual=data.mode==='virtual';
 $('view-label').textContent=isVirtual?'GIOCHI VIRTUALI':'IL PALINSESTO';$('view-title').textContent=isVirtual?'Eventi virtuali':'Eventi disponibili';$('view-caption').textContent=isVirtual?'Giornata e mercati della postazione operatore':data.marketSelection?'Mercato: '+data.marketSelection:'Eventi e quote dalla postazione operatore';
 for(const name of ['events','cart']){const count=name==='events'&&isVirtual?(data.virtual?.tables||[]).reduce((n,t)=>n+t.rows.length,0):name==='cart'&&Number.isFinite(data.cartCount)?data.cartCount:(data[name]||[]).length;const races=name==='events'&&isVirtual&&data.virtual?.tables?.length&&data.virtual.tables.every(t=>t.kind==='race');$(name+'-count').textContent=count+' '+(races?(count===1?'concorrente':'concorrenti'):(count===1?'evento':'eventi'));}
 const scope=JSON.stringify([data.mode,data.marketSelection]);if(scope!==motionScope){quoteHistory.events=new Map();motionScope=scope;}
 if(cartScope!==(data.mode||'sport')){cartScope=data.mode||'sport';cartHistory=null;quoteHistory.cart=new Map();quoteHistory.summary=new Map();}
 const virtualContent=data.virtual?{...data.virtual,timer:undefined}:null;
 const eventsNow=JSON.stringify([data.syncViewport,data.mode,data.marketSelection,virtualContent,data.events,data.eventsFound,data.fallbackEvents]);
 if(eventsNow!==eventSignature){tracked('events',()=>isVirtual?renderVirtual(data):renderEvents(data));eventSignature=eventsNow;}
 else if(isVirtual&&virtualTimerNode)virtualTimerNode.textContent=data.virtual?.timer||'';
 const cartNow=JSON.stringify([data.mode,data.cart,data.cartFound,data.fallbackCart]);if(cartNow!==cartSignature){tracked('cart',()=>renderCart(data));cartSignature=cartNow;}
 const summaryNow=JSON.stringify([data.mode,data.summary,data.stake]);if(summaryNow!==summarySignature){tracked('summary',()=>renderSummary(data));summarySignature=summaryNow;}
}
async function poll(){try{const response=await fetch('/state',{cache:'no-store'});if(!response.ok)throw Error();const data=await response.json();lastSuccess=Date.now();render(data);}catch{if(Date.now()-lastSuccess>8000)render({connected:false,message:'Programma locale non raggiungibile: dati precedenti nascosti.'});}finally{setTimeout(poll,500);}}
for(const id of ['events','cart','receipt-content'])$(id).addEventListener('wheel',()=>scrollUntil=Date.now()+15000,{passive:true});
let bottomPause={events:0,cart:0,'receipt-content':0},topPause={events:Date.now(),cart:Date.now(),'receipt-content':Date.now()};setInterval(()=>{if(Date.now()<scrollUntil||matchMedia('(prefers-reduced-motion: reduce)').matches)return;for(const id of ['cart','receipt-content']){const receiptOpen=!$('receipt-view').hidden;if((receiptOpen&&id!=='receipt-content')||(!receiptOpen&&id==='receipt-content'))continue;const root=$(id);if(root.scrollHeight<=root.clientHeight+2)continue;if(root.scrollTop<1&&Date.now()-topPause[id]<7000)continue;if(root.scrollTop+root.clientHeight>=root.scrollHeight-2){if(!bottomPause[id])bottomPause[id]=Date.now();if(Date.now()-bottomPause[id]>7000){root.scrollTop=0;topPause[id]=Date.now();bottomPause[id]=0;}}else{root.scrollTop+=5;bottomPause[id]=0;}}},100);
function clock(){$('clock').textContent=new Date().toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'});}clock();setInterval(clock,1000);
poll();



(() => {
  const all=(el,s)=>[...(el?.querySelectorAll(s)||[])];
  const q=(el,s)=>el?.querySelector(s);
  const visible=el=>!!el && el.getClientRects().length>0 && getComputedStyle(el).visibility!=='hidden';
  function onScreen(el){
    if(!visible(el))return false;
    if(typeof window==='undefined'||typeof el.getBoundingClientRect!=='function')return true;
    const r=el.getBoundingClientRect();
    let left=Math.max(0,r.left),top=Math.max(0,r.top),right=Math.min(window.innerWidth,r.right),bottom=Math.min(window.innerHeight,r.bottom);
    // Intersect with every scrollable ancestor, not only the browser viewport.
    for(let parent=el.parentElement;parent;parent=parent.parentElement){
      const css=getComputedStyle(parent),box=parent.getBoundingClientRect();
      const clipX=/(auto|scroll|hidden|clip)/.test(css.overflowX||''),clipY=/(auto|scroll|hidden|clip)/.test(css.overflowY||'');
      if(clipX){left=Math.max(left,box.left+(parent.clientLeft||0));right=Math.min(right,box.left+(parent.clientLeft||0)+(parent.clientWidth||box.right-box.left));}
      if(clipY){top=Math.max(top,box.top+(parent.clientTop||0));bottom=Math.min(bottom,box.top+(parent.clientTop||0)+(parent.clientHeight||box.bottom-box.top));}
    }
    if(right-left<3||bottom-top<3)return false;
    // Exclude rows completely covered by sticky headers or other overlays.
    if(typeof document.elementFromPoint==='function'){
      const x=(left+right)/2;
      return [top+1,(top+bottom)/2,bottom-1].some(y=>{const hit=document.elementFromPoint(x,y);return hit&&(hit===el||el.contains(hit));});
    }
    return true;
  }
  function text(el){
    if(!el)return '';
    const clone=el.cloneNode(true);
    for(const unwanted of all(clone,'script,style,svg,noscript,template,.circleIcon'))unwanted.remove();
    return(clone.textContent||'').replace(/\s+/g,' ').trim();
  }
  function textLines(el){
    const lines=[];let line='';
    const flush=()=>{const clean=line.replace(/\s+/g,' ').trim();if(clean)lines.push(clean);line='';};
    const blocks=new Set(['DIV','P','LI','TR','BR','SECTION','ARTICLE','H1','H2','H3']);
    function walk(node){
      if(node.nodeType===3){line+=' '+node.textContent+' ';return;}
      if(node.nodeType!==1)return;
      const tag=node.tagName;
      if(['SCRIPT','STYLE','SVG','NOSCRIPT','TEMPLATE','BUTTON','INPUT'].includes(tag))return;
      if(!visible(node))return;
      if(blocks.has(tag))flush();
      for(const child of node.childNodes)walk(child);
      if(blocks.has(tag))flush();
    }
    if(el)walk(el);flush();return lines;
  }
  // Original nodes determine visibility. Clones are used only for safe text reads.
  function readReceipt(root){
    const states=[['esito-v','Vincente'],['esito-p','Perdente'],['esito-nd','In corso'],['esito-vd','Annullato']];
    const tickets=all(root,'.mybet-container').filter(visible).map(ticket=>{
      const heading=q(ticket,'.details-toggle');
      const events=all(q(ticket,'.mybet-events-container'),':scope > div').filter(visible).map(event=>{
        const info=q(event,'.event-info'),description=q(info,'.desc-event-checkbet');
        if(!info)return null;
        const names=description?.cloneNode(true);if(names)for(const score of all(names,'span'))score.remove();
        const spans=all(info,':scope > span').filter(visible);
        const selections=all(event,'.grey-box').filter(visible).map(choice=>{
          const parts=all(choice,':scope > div').filter(visible),state=states.find(([cls])=>q(choice,'.'+cls));
          return{selection:text(parts[0]),odds:text(all(parts[1],'.bold').find(visible)),state:state?.[0]||'',status:state?.[1]||''};
        });
        const first=selections[0]||{};
        return{time:text(spans[0]),teams:text(names),score:text(q(description,'span')),competition:text(spans[1]),
          details:text(q(info,'.score-details')),selections,selection:first.selection||'',odds:first.odds||'',state:first.state||'',status:first.status||''};
      }).filter(Boolean);
      const summary=all(q(ticket,'.bet-info'),':scope > div').filter(visible).map(item=>{const spans=all(item,':scope > span').filter(visible);return{label:text(spans[0]),value:text(spans[1])};}).filter(item=>item.label||item.value);
      const winnings=q(ticket,'.bet-info .winnings-box');
      const explicitStatus=text(q(heading,'.cg-mybet-status-label'));
      const status=explicitStatus||(winnings?.matches('.won')?'VINCENTE':winnings?.matches('.lost')?'PERDENTE':'');
      const isWinning=explicitStatus?/^(VINCENTE|VINTO|VINTA|PAGATO)(?:\s|$)/i.test(explicitStatus):!!winnings?.matches('.won');
      const payoutSpans=all(winnings,':scope > span').filter(visible);
      const settlement={label:status||'Stato non disponibile',state:isWinning?'won':/^(PERDENTE|PERSO|PERSA)(?:\s|$)/i.test(status)?'lost':'other',
        amount:isWinning?text(payoutSpans[1]):'',amountLabel:text(payoutSpans[0])||'Vincita'};
      const systems=[];
      for(const block of all(ticket,':scope > .light-grey-bg'))for(const group of all(block,':scope > div').filter(visible)){
        const fields=all(group,'div').filter(visible).map(item=>{
          const spans=all(item,':scope > span').filter(visible);
          return spans.length===2?{label:text(spans[0]).replace(/:\s*$/,''),value:text(spans[1])}:null;
        }).filter(Boolean);
        if(fields.some(field=>/^Sistema$/i.test(field.label)))systems.push({fields});
      }
      return{title:text(q(heading,'.text-big')),status,settlement,events,summary,systems,
        footer:text(q(ticket,'.light-grey-bg > .margin-top'))};
    });
    const legend=all(q(root,'#checkbet-legend-container'),'tbody tr').map(row=>{
      const cells=all(row,':scope > td'),state=states.find(([cls])=>q(cells[0],'.'+cls));return{state:state?.[0]||'',label:text(cells[1])};
    }).filter(item=>item.label);
    const clean=root.cloneNode(true);for(const actions of all(clean,'.checkbet-operator-functions'))actions.remove();
    return{mode:'receipt',receipt:{tickets,legend,fallback:tickets.length?'':text(clean)}};
  }
  const receipt=all(document,'#cg-mybet-body').find(node=>visible(node)&&!!node.closest('.modal__content'));
  if(receipt)return readReceipt(receipt);
  function virtualPage(){
    const root=document.querySelector('#paginaSportBody');
    const central=q(root,'.virtualCentralContent');
    const timerText=text(q(central,'.virtual-event-timer, .virtualEventTimerWithDesc'));
    const timer=timerText.match(/\d{1,3}:\d{2}/)?.[0]||timerText;
    const raceTitle=all(central,'.virtualEventHeader .manifestazione__headerNomeEvento').filter(visible).map(text).filter(Boolean).join(' · ');
    const selected=[...new Set(all(central,'.manifestazione__filtroSingolo--selected').filter(visible).map(text))];
    const tables=[];
    for(const table of all(central,'.tabellaEventi').filter(visible)){
      const header=q(table,'thead, .tabellaEventi__thead');
      const body=q(table,'.tabellaEventi__tbody')||all(table,':scope > tbody').find(el=>el!==header);
      const rows=all(body,':scope > tr').filter(row=>onScreen(row)&&all(row,':scope > td').length>0);
      if(!rows.length)continue;
      // Expand the original rowspan/colspan headers into column coordinates.
      const matrix=[];
      const headRows=all(header,':scope > tr');
      headRows.forEach((tr,r)=>{
        if(!matrix[r])matrix[r]=[];let col=0;
        for(const cell of all(tr,':scope > th, :scope > td')){
          while(matrix[r][col])col++;
          const across=Math.max(1,Number(cell.getAttribute('colspan'))||1),down=Math.max(1,Number(cell.getAttribute('rowspan'))||1);
          const entry={label:text(cell),node:cell};
          for(let y=r;y<r+down;y++){if(!matrix[y])matrix[y]=[];for(let x=col;x<col+across;x++)matrix[y][x]=entry;}
          col+=across;
        }
      });
      const first=all(rows[0],':scope > td, :scope > th');
      const columns=[];
      first.forEach((cell,index)=>{
        const quote=!!q(cell,'.quotaSemplice')||cell.matches('.tabellaEventi__cellaQuota');
        if(quote&&!onScreen(cell))return;
        if(!quote&&!text(cell))return; // Discard empty collapse/action columns.
        const top=matrix[0]?.[index],bottom=matrix[matrix.length-1]?.[index];
        const identity=columns.filter(c=>!c.quote).length;
        const identityLabel=/^(N\.?|NUMERO|ID|ALIAS|DESCRIZIONE|EVENTO)$/i.test(top?.label||'')?top.label:(identity===0?'ID':'Evento');
        columns.push({index,quote,group:quote?(top?.label||'Quote'):identityLabel,label:quote?(bottom?.label||top?.label||'Esito'):identityLabel});
      });
      const values=rows.map(row=>{
        const cells=all(row,':scope > td, :scope > th');
        return columns.map(col=>{const cell=cells[col.index];return text(q(cell,'.quotaSemplice'))||text(cell);});
      });
      const info=matrix[0]?.filter((item,index,array)=>index<2&&item&&array.indexOf(item)===index).map(item=>item.label).filter(Boolean)||[];
      tables.push({title:raceTitle||info.join(' · '),kind:raceTitle?'race':'events',singleHeader:headRows.length===1,columns,rows:values});
    }
    const extraMarkets=[];
    for(const block of all(central,'.listEventContainer').filter(visible)){
      const headings=all(block,'.listEvent__betsHeader__betDesc');
      all(block,'.listEvent__oddsContainer').forEach((group,index)=>{
        if(!visible(group))return;
        const odds=all(group,'.listEvent__oddsContainer__odd').filter(onScreen).map(odd=>({label:text(q(odd,'.listEvent__oddsContainer__odd__desc')),value:text(q(odd,'.listEvent__oddsContainer__odd__value'))})).filter(odd=>odd.label&&odd.value);
        if(odds.length)extraMarkets.push({name:text(headings[index])||'Altri esiti',odds});
      });
    }
    const coupon=all(root,'.schedina').find(visible);
    const bets=q(coupon,'.containerScommesse');
    const cart=Array.from(bets?.children||[]).filter(visible).map(child=>({competition:'Virtuali',time:'',teams:'',bets:[],rawLines:textLines(child)})).filter(item=>item.rawLines.length);
    const countMatch=text(q(coupon,'.schedina__header')).match(/N\.\s*eventi\s*:\s*(\d+)/i);
    const summary={};
    for(const row of all(coupon,'.schedinaMultipla__infoSchedina__riga').filter(visible)){
      const label=text(q(row,'.schedinaMultipla__infoSchedina__descrizione'));
      if(label)summary[label]=text(q(row,'.schedinaMultipla__infoSchedina__valore'));
    }
    const stake=all(coupon,'.schedinaMultipla__inserimentoPuntata__input').find(visible);
    return{mode:'virtual',syncViewport:true,eventsFound:visible(central),cartFound:!!coupon,events:[],cart,cartCount:countMatch?Number(countMatch[1]):cart.length,summary,stake:stake?.value||'',marketSelection:selected.join(' · '),
      virtual:{timer,selected,tables,extraMarkets},fallbackEvents:tables.length||extraMarkets.length?'':'Nessun evento nell’area visibile della pagina operatore.',fallbackCart:cart.length?'':text(bets)};
  }
  if(/^\/xshop\/virtual(?:\/|$)/.test(typeof location==='undefined'?'':location.pathname))return virtualPage();
  const central=document.querySelector('#div-centrale')||document.querySelector('.partite-del-giorno.active');
  const selected=all(central,'.aggregate .icona-selezionata, .elenco-macro .icona-selezionata').filter(visible).map(text);
  const selection=[...new Set(selected)].join(' · ');
  const coupons=document.querySelector('.tabelleSchedineNumerate');
  const active=all(coupons,':scope > .tabpane, :scope > .tab-pane').find(visible);
  const multi=all(active,'.widget-schedina > .tab-pane').find(visible);
  const cartRoot=multi||active||(visible(coupons)?coupons:null);
  function readOdd(node){
    const standard=q(node,'.titoloQuotazione');
    if(standard){return{label:text(standard),value:text(q(node,'[class^="tipoQuotazione"], [class*=" tipoQuotazione"]'))};}
    const spans=all(node,':scope > span').filter(visible);
    if(spans.length>=2)return{label:text(spans[0]),value:text(spans[spans.length-1])};
    const label=q(node,'.nome-quota, .nomeQuota, .quota-nome, [data-outcome-name]');
    const value=q(node,'.valore-quota, .valoreQuota, .quota-valore');
    return{label:text(label),value:text(value)};
  }
  function competition(row){
    const classic=text(q(row.closest('.competizione-sport'),'.nome-competizione-sport'));
    if(classic)return classic;
    const table=row.closest('.contenitore-table');
    return text(q(table,'.tabellaQuoteTorneo p'))||text(q(table,'.tabellaQuoteTorneo'))||'Eventi';
  }
  function extraName(parent,container,selectedName){
    const collapse=parent.closest('.collapse');
    const heading=collapse?.previousElementSibling;
    if(heading && heading.matches('.tabellaQuoteRisultatoEsattoEspandi, .toggle-nascondi-live'))return text(heading);
    // Adjacent controls (e.g. +1555 other markets) are never market titles.
    return selectedName||selection||text(q(container,'.tabellaQuoteRisultatoEsattoEspandi'))||'Altri esiti';
  }
  const events=all(central,'.tabellaQuoteNew').filter(row=>onScreen(row.closest('.contenitoreRiga')||row)).map(row=>{
    const container=row.closest('.contenitoreRiga')||row;
    const scope=row.closest('.partite-del-giorno')||central;
    const category=text(all(scope,'.elenco-macro .icona-selezionata').find(visible));
    const aggregate=text(all(scope,'.aggregate .icona-selezionata').find(visible));
    const names=all(row,'.tabellaQuoteSquadre p[title]').map(n=>(n.getAttribute('title')||text(n)).trim()).filter(Boolean);
    const markets=[];
    for(const group of all(row,'.contenitoreSetQuotazioni').filter(onScreen)){
      const odds=all(group,'.contenitoreSingolaQuota').filter(onScreen).map(readOdd).filter(o=>o.label&&o.value);
      if(odds.length)markets.push({name:text(q(group,'.tipologiaQuotazione_FormaCompatta'))||selection||'Esiti',line:text(all(group,'.uo-selezionato').find(visible)),odds});
    }
    // Expanded markets are siblings of the standard event row, not its children.
    const extraGroups=new Map();
    for(const node of all(container,'.quota-con-nome, .quota, .contenitoreSingolaQuota').filter(onScreen)){
      if(node.closest('.contenitoreSetQuotazioni'))continue;
      const odd=readOdd(node);if(!odd.label||!odd.value)continue;
      const parent=node.parentElement;
      if(!extraGroups.has(parent)){
        const quoteArea=node.closest('.tabellaQuoteContenitoreQuotazioni');
        const context=quoteArea?[...new Set(all(quoteArea,'.uo-selezionato').filter(visible).map(text).filter(Boolean))]:[];
        extraGroups.set(parent,{name:extraName(parent,container,aggregate),category,line:'',format:context.length?'contextual':'expanded',context,odds:[]});
      }
      const market=extraGroups.get(parent);
      for(const parameter of market.context){const suffix=' ('+parameter+')';if(odd.label.endsWith(suffix)){odd.displayLabel=odd.label.slice(0,-suffix.length).trim();break;}}
      extraGroups.get(parent).odds.push(odd);
    }
    markets.push(...extraGroups.values());
    return{alias:text(q(row,'.tabellaQuoteAlias')),competition:competition(row),time:text(q(row,'.tabellaQuoteTempo')),
      teamsList:names,teams:names.length?names.join(' – '):text(q(row,'.tabellaQuoteSquadre')),
      markets,marketFallback:''};
  }).filter(event=>event.teams);
  const cart=all(cartRoot,'.evento-schedina').filter(visible).map(row=>({
    alias:text(q(row,'.grid-schedina-body_evento_alias')),
    competition:text(q(row,'.grid-schedina-intestazione_contenitore-testo')),
    time:text(q(row,'.grid-schedina > .grid-schedina-body_evento_nome-squadra')),
    teams:all(row,'.grid-schedina-body_evento .grid-schedina-body_evento_nome-squadra').map(text).join(' – '),
    bets:all(row,'.grid-schedina-body_quote-riga').filter(visible).map(bet=>({label:text(q(bet,'.grid-schedina-body_quote-riga_descrizione-quota')),value:text(q(bet,'.grid-schedina-body_quote-riga_valore-quota'))}))
  }));
  const summary={};
  const cells=all(q(cartRoot,'.vincita-potenziale'),':scope > .box-vincita-potenziale').filter(visible);
  for(let i=0;i+1<cells.length;i+=2)summary[text(cells[i])]=text(cells[i+1]);
  const stake=all(cartRoot,'input[id^="input-calc-for-bet-"]').find(visible);
  return{mode:'sport',syncViewport:true,eventsFound:visible(central),cartFound:!!cartRoot,marketSelection:selection,events,cart,summary,stake:stake?.value||'',
    fallbackEvents:events.length?'':'Nessun evento nell’area visibile della pagina operatore.',fallbackCart:cart.length?'':text(q(cartRoot,'.lista-eventi-schedina'))};
})()

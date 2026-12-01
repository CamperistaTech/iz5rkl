(()=>{
'use strict';
const $=id=>document.getElementById(id), base='https://services.swpc.noaa.gov/';
const clock=()=>{if($('utc'))$('utc').textContent=new Date().toISOString().slice(11,19)+' UTC'};clock();setInterval(clock,1000);
const fields=['solar_flux','kp','a_index','sunspots','xray_class','solar_wind_speed'];
const daily=new Set(['solar_flux','a_index','sunspots']);const data={};let busy=false;
const stamp=t=>Date.parse(String(t).replace(' ','T')+(/(?:Z|[+-]\d\d:\d\d)$/.test(t)?'': 'Z'));
const valid=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0;
function put(k,v,t){if(!valid(v)||!Number.isFinite(stamp(t)))return; if(!data[k]||stamp(t)>=stamp(data[k].t))data[k]={v:Number(v),t};}
async function get(path,json=true){const r=await fetch(base+path,{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('HTTP '+r.status);return json?r.json():r.text();}
function rows(a){if(!Array.isArray(a))return [a];if(Array.isArray(a[0])){const [h,...r]=a;return r.map(x=>Object.fromEntries(h.map((k,i)=>[k,x[i]])));}return a;}
function date(a){return a.slice(0,3).join('-')+'T00:00:00Z';}
function lines(t){return t.split(/\r?\n/).filter(l=>/^\s*\d{4}\s+\d{2}\s+\d{2}\s/.test(l)).map(l=>l.trim().split(/\s+/));}
const tasks=[async()=>{for(const r of lines(await get('text/daily-solar-indices.txt',false))){put('solar_flux',r[3],date(r));put('sunspots',r[4],date(r));}},async()=>{for(const r of lines(await get('text/daily-geomagnetic-indices.txt',false)))if(r.length>=12)put('a_index',r.at(-9),date(r));},async()=>{for(const r of rows(await get('products/noaa-planetary-k-index.json')))put('kp',r.Kp??r.kp,r.time_tag);},async()=>{for(const r of rows(await get('products/summary/solar-wind-speed.json')))put('solar_wind_speed',r.proton_speed,r.time_tag);},async()=>{for(const r of rows(await get('json/goes/primary/xrays-6-hour.json')))if(r.energy==='0.1-0.8nm'&&!r.eclipse&&!r.electron_contaminaton&&!r.electron_contamination&&Number(r.flux)>0)put('xray_class',r.flux,r.time_tag);}];
function xclass(n){for(const [c,v] of [['X',1e-4],['M',1e-5],['C',1e-6],['B',1e-7],['A',1e-8]])if(n>=v||c==='A')return c+(n/v).toFixed(1);}
const fmt=t=>new Date(stamp(t)).toISOString().slice(0,16).replace('T',' ')+' UTC';
function fresh(k){return data[k]&&Date.now()-stamp(data[k].t)<=(daily.has(k)?48*3600000:k==='kp'?4*3600000:60*60000)&&stamp(data[k].t)<=Date.now()+300000;}
function render(fails){let old=0,missing=0;for(const k of fields){const el=$('solar-'+k), d=data[k];if(!el)continue;el.textContent=d?(k==='xray_class'?xclass(d.v):d.v.toLocaleString('it-IT',{maximumFractionDigits:2})):'—';let sub=el.parentNode.querySelector('.noaa-time');if(!sub){sub=document.createElement('small');sub.className='noaa-time';sub.style.cssText='display:block;margin-top:8px;font-size:11px;overflow-wrap:anywhere';el.parentNode.append(sub);}sub.textContent=d?(daily.has(k)?'Data: '+d.t.slice(0,10):fmt(d.t))+(fresh(k)?'':' · non recente'):'Non disponibile';sub.style.color=d&&fresh(k)?'var(--muted)':'#facc15';if(!d)missing++;else if(!fresh(k))old++;}
const status=$('solar-status');status.textContent=(missing===6?'🔴 Fonte non disponibile':old||missing||fails?'🟠 Dati parziali, non recenti o richiesta fallita':'🟢 Dati recenti secondo la cadenza della fonte')+' · Ultima richiesta: '+new Date().toISOString().slice(11,19)+' UTC';
const tbody=$('solar-bands');tbody.replaceChildren();if(!fresh('solar_flux')||!fresh('kp')){tbody.innerHTML='<tr><td colspan="3">Stime sospese: SFI o Kp non disponibili o non recenti.</td></tr>';return;}
const s=data.solar_flux.v,k=data.kp.v;const bands=[['80m–40m',1,2],['30m–20m',2,1],['17m–15m',s>=120?2:s>=90?1:0,s>=160?1:0],['12m–10m',s>=150?2:s>=100?1:0,s>=190?1:0]];for(const [b,d,n] of bands){const tr=document.createElement('tr');for(const [i,v] of [b,d,n].entries()){const td=document.createElement('td');if(i===0)td.textContent=v;else{const level=Math.max(0,v-(k>=5?2:k>=4?1:0));td.textContent=['Scarsa','Discreta','Buona'][level];td.className=['poor','fair','good'][level];}tr.append(td);}tbody.append(tr);}}
async function refresh(){if(busy)return;busy=true;try{const results=await Promise.allSettled(tasks.map(t=>t()));render(results.filter(r=>r.status==='rejected').length);}finally{busy=false;}}refresh();setInterval(refresh,300000);
})();

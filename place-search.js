/* Cycling Buddy SG · online-only Photon client. Local search stays in app.js. */
(function(global){
  'use strict';
  const cache=new Map();
  let lastRequest=-1000, cooldown=0;
  const now=()=>performance.now();
  function cancelled(signal){ if(signal.aborted) throw new DOMException('Cancelled','AbortError'); }
  function pause(ms,signal){
    return new Promise((resolve,reject)=>{
      const abort=()=>{ clearTimeout(timer); reject(new DOMException('Cancelled','AbortError')); };
      const timer=setTimeout(()=>{ signal.removeEventListener('abort',abort); resolve(); },ms);
      signal.addEventListener('abort',abort,{once:true});
    });
  }
  function normalise(data,query){
    const out=[];
    for(const f of Array.isArray(data.features)?data.features:[]){
      if(!f || typeof f!=='object') continue;
      const p=f.properties||{}, c=f.geometry?.coordinates;
      if(f.geometry?.type!=='Point' || !Array.isArray(c) || c.length!==2 || !c.every(Number.isFinite)
        || c[0]<103.5 || c[0]>104.2 || c[1]<1.1 || c[1]>1.6 || String(p.countrycode).toUpperCase()!=='SG') continue;
      const name=String(p.name||[p.housenumber,p.street].filter(Boolean).join(' ')).trim();
      if(!name || !['N','W','R'].includes(p.osm_type) || !Number.isSafeInteger(p.osm_id) || p.osm_id<=0) continue;
      if(out.some(h=>h.rv.id===p.osm_id && h.rv.type===p.osm_type)) continue;
      out.push({name,lng:c[0],lat:c[1],kind:p.osm_value||'Place',
        address:[p.housenumber,p.street,p.postcode].filter(Boolean).join(' '),
        rk:'photon',rv:{query,type:p.osm_type,id:p.osm_id}});
    }
    return out;
  }
  async function search(query,signal){
    cancelled(signal);
    const key=query.trim().toLowerCase(), hit=cache.get(key);
    if(hit && hit.expires>now()) return hit.list;
    if(now()<cooldown) throw new Error('Search is busy — please try again in a minute.');
    while(now()<lastRequest+1000) await pause(lastRequest+1000-now(),signal);
    cancelled(signal);
    if(now()<cooldown) throw new Error('Search is busy — please try again in a minute.');
    lastRequest=now();
    const controller=new AbortController(), abort=()=>controller.abort();
    signal.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,8000);
    try{
      const params=new URLSearchParams({q:query,countrycode:'SG',lang:'en',limit:'7'});
      const response=await fetch('https://photon.komoot.io/api/?'+params,{signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
      if(response.status===429){ cooldown=now()+60000; throw new Error('Search is busy — please try again in a minute.'); }
      if(!response.ok) throw new Error('Search unavailable');
      const data=await response.json();
      if(!Array.isArray(data.features)) throw new Error('Invalid search response');
      const list=normalise(data,query);
      cache.delete(key); cache.set(key,{list,expires:now()+300000});
      if(cache.size>50) cache.delete(cache.keys().next().value);
      return list;
    } finally { clearTimeout(timer); signal.removeEventListener('abort',abort); }
  }
  global.PlaceSearch={search,normalise};
})(globalThis);

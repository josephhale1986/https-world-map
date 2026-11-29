const origins=new Set(["https://josephhale1986.github.io","https://map.httpsmarket.com"]);
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://josephhale1986.github.io","Access-Control-Allow-Headers":"apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Content-Type":"application/json","Cache-Control":"no-store"};
 const reply=(status:number,message:string)=>new Response(JSON.stringify({message}),{status,headers});
 if(!origins.has(origin))return reply(403,"Origin not allowed");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,"POST required");
 try{
 const raw=await req.text();if(raw.length>2048)return reply(413,"Request too large");
 const d=JSON.parse(raw), place=typeof d.place==="string"?d.place.trim():"", code=typeof d.sticker_code==="string"?d.sticker_code.trim():"";
 if(d.consent!==true||!Number.isFinite(d.lat)||!Number.isFinite(d.lon)||Math.abs(d.lat)>90||Math.abs(d.lon)>180||!place||place.length>80||code&&!/^[a-zA-Z0-9_-]{1,40}$/.test(code)||typeof d.invite!=="string"||!/^[a-f0-9]{32}$/.test(d.invite))return reply(400,"Check consent, location, city and pilot code.");
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(d.invite)))).map(b=>b.toString(16).padStart(2,"0")).join("");
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");const url=Deno.env.get("SUPABASE_URL");
 if(!key||!url)return reply(503,"Registration temporarily unavailable");
 const r=await fetch(url+"/rest/v1/rpc/submit_pilot_sighting",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_hash:hash,p_lat:d.lat,p_lon:d.lon,p_place:place,p_code:code||null})});
 if(!r.ok)return reply(409,"Could not register; check for a duplicate or try later.");
 if(await r.json()!==true)return reply(403,"Pilot code invalid, expired or already used.");
 return reply(200,"Submitted for review. Thank you!");
 }catch{return reply(400,"Invalid request or registration unavailable.");}
});
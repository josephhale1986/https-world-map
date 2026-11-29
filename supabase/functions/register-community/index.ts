const origins=new Set(["https://josephhale1986.github.io","https://map.httpsmarket.com"]);
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://josephhale1986.github.io","Access-Control-Allow-Headers":"apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Content-Type":"application/json","Cache-Control":"no-store"};
 const reply=(status:number,message:string)=>new Response(JSON.stringify({message}),{status,headers});
 if(!origins.has(origin))return reply(403,"Origin not allowed");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,"POST required");
 try{
 if(Number(req.headers.get("content-length")||0)>2048)return reply(413,"Request too large");
 const raw=await req.text();if(raw.length>2048)return reply(413,"Request too large");
 const d=JSON.parse(raw),place=typeof d.place==="string"?d.place.trim():"",country=typeof d.country==="string"?d.country.trim().toUpperCase():"",code=typeof d.sticker_code==="string"?d.sticker_code.trim():"",nickname=typeof d.nickname==="string"?d.nickname.trim():"";
 if(d.consent!==true||!Number.isFinite(d.lat)||!Number.isFinite(d.lon)||Math.abs(d.lat)>90||Math.abs(d.lon)>180||!place||place.length>80||!(/^[A-Z]{2}$/.test(country))||code&&!/^[a-zA-Z0-9_-]{1,40}$/.test(code)||nickname&&!/^[a-zA-Z0-9_]{1,24}$/.test(nickname)||d.website)return reply(400,"Check consent, location, city, country and optional fields.");
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),url=Deno.env.get("SUPABASE_URL");
 if(!key||!url)return reply(503,"Registration temporarily unavailable");
 const ip=(req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]||"unknown").trim().slice(0,128);
 const macKey=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const hash=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",macKey,new TextEncoder().encode("registration:"+ip)))).map(b=>b.toString(16).padStart(2,"0")).join("");
 const r=await fetch(url+"/rest/v1/rpc/submit_community_sighting",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_bucket:hash,p_lat:d.lat,p_lon:d.lon,p_place:place,p_country:country,p_code:code||null,p_nickname:nickname||null})});
 if(!r.ok)return reply(503,"Registration unavailable. Please try again.");
 const result=await r.json();
 if(result==="limited")return reply(429,"Registration limit reached. Please try later.");
 if(result==="duplicate")return reply(409,"A matching sticker location is already on the map.");
 if(result!=="ok")return reply(400,"Invalid submission.");
 return reply(200,"Sticker registered! You're on the map.");
 }catch{return reply(400,"Invalid request or registration unavailable.");}
});
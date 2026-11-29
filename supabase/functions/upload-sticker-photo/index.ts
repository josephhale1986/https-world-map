const origins=new Set(["https://josephhale1986.github.io","https://map.httpsmarket.com"]);
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://josephhale1986.github.io","Access-Control-Allow-Headers":"apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Content-Type":"application/json","Cache-Control":"no-store"};
 const reply=(status:number,message:string)=>new Response(JSON.stringify({message}),{status,headers});
 if(!origins.has(origin))return reply(403,"Origin not allowed");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,"POST required");
 try{
 const reader=req.body?.getReader();if(!reader)return reply(400,"Missing photo");
 const chunks=[];let size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>140000){await reader.cancel();return reply(413,"Photo too large");}chunks.push(value)}
 const raw=new Uint8Array(size);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length}
 const d=JSON.parse(new TextDecoder().decode(raw));
 if(d.consent!==true||typeof d.sighting!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(d.sighting)||typeof d.jpeg!=="string"||d.jpeg.length>136536||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(d.jpeg))return reply(400,"Invalid image or consent.");
 const bytes=atob(d.jpeg);
 if(bytes.length>102400||bytes.charCodeAt(0)!==255||bytes.charCodeAt(1)!==216||bytes.charCodeAt(bytes.length-2)!==255||bytes.charCodeAt(bytes.length-1)!==217)return reply(400,"JPEG required.");
 // Accept baseline JPEG from the browser canvas; strip APP and comment metadata.
 let clean=bytes.slice(0,2),i=2,dimensions=false,scan=false;
 while(i+4<=bytes.length){
 if(bytes.charCodeAt(i)!==255)return reply(400,"Invalid JPEG.");
 const marker=bytes.charCodeAt(i+1),len=bytes.charCodeAt(i+2)*256+bytes.charCodeAt(i+3),end=i+2+len;
 if(len<2||end>bytes.length)return reply(400,"Invalid JPEG.");
 if(marker===192){if(len<8)return reply(400,"Invalid dimensions.");const h=bytes.charCodeAt(i+5)*256+bytes.charCodeAt(i+6),w=bytes.charCodeAt(i+7)*256+bytes.charCodeAt(i+8);if(!w||!h||w>1200||h>1200)return reply(400,"Photo dimensions too large.");dimensions=true}
 if(marker===218){clean+=bytes.slice(i);scan=true;break}
 if(!(marker>=224&&marker<=239)&&marker!==254)clean+=bytes.slice(i,end);
 i=end;
 }
 if(!dimensions||!scan)return reply(400,"Unsupported JPEG. Choose another photo.");
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),url=Deno.env.get("SUPABASE_URL");
 if(!key||!url)return reply(503,"Photo service unavailable");
 const ip=(req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]||"unknown").trim().slice(0,128);
 const mac=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const hash=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",mac,new TextEncoder().encode("photo:"+ip)))).map(b=>b.toString(16).padStart(2,"0")).join("");
 const r=await fetch(url+"/rest/v1/rpc/submit_sticker_photo",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_bucket:hash,p_sighting:d.sighting,p_jpeg:btoa(clean)})});
 if(!r.ok)return reply(503,"Photo upload unavailable.");
 const result=await r.json();
 if(result==="limited")return reply(429,"Photo upload limit reached. Try again later.");
 if(result==="full")return reply(409,"Photo gallery has reached its current capacity.");
 if(result==="missing")return reply(404,"Sticker location unavailable.");
 if(result!=="ok")return reply(400,"Invalid photo.");
 return reply(200,"Photo added to this location.");
 }catch{return reply(400,"Unable to process photo.");}
});
import {cookies} from 'next/headers';
const BACKEND_ROOT=(process.env.BACKEND_URL??process.env.QARAR_BACKEND_URL??'http://127.0.0.1:8000/api').replace(/\/$/,'');
const BACKEND=BACKEND_ROOT.endsWith('/api')?BACKEND_ROOT:`${BACKEND_ROOT}/api`;
// Only set for automated preview-to-preview testing (Phase 1B): lets this server-side call reach
// a Vercel-protection-enabled backend preview without disabling protection for anyone else.
// Absent in production - has no effect there. Uses Vercel's documented "Protection Bypass for
// Automation" header, distinct from the interactive share-link mechanism.
const bypassHeaders:Record<string,string>=process.env.BACKEND_PROTECTION_BYPASS?{'x-vercel-protection-bypass':process.env.BACKEND_PROTECTION_BYPASS}:{};
export async function POST(req:Request){
  const body=await req.json().catch(()=>({}));
  const key=String(body?.key||'').trim();
  let sessionKey=key,identity;
  try{
  if(body?.email&&body?.password&&body?.workspace_code){
    const login=await fetch(`${BACKEND}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json',...bypassHeaders},body:JSON.stringify({email:body.email,password:body.password,workspace_code:body.workspace_code}),cache:'no-store'});
    if(!login.ok)return Response.json(await login.json().catch(()=>({detail:'Invalid credentials'})),{status:login.status});
    const result=await login.json();sessionKey=result.token;identity=result.identity;
  }else{
    if(!key)return Response.json({detail:'Credentials required'},{status:400});
    const verify=await fetch(`${BACKEND}/whoami`,{headers:{'X-Qarar-API-Key':key,...bypassHeaders},cache:'no-store'});
    if(!verify.ok)return Response.json({detail:'Invalid credentials'},{status:401});
    identity=await verify.json();
  }
  }catch(error){
    console.error('[session-login] backend unavailable',error instanceof Error?error.message:String(error));
    return Response.json({detail:'Qarar backend is unavailable',code:'BACKEND_UNAVAILABLE',retryable:true},{status:503,headers:{'Retry-After':'30'}});
  }
  const store=await cookies();
  store.set('qarar_session_key',sessionKey,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/',maxAge:60*60*8});
  return Response.json(identity);
}

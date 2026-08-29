const BACKEND_ROOT=(process.env.BACKEND_URL??process.env.QARAR_BACKEND_URL??'http://127.0.0.1:8000/api').replace(/\/$/,'');
const BACKEND=BACKEND_ROOT.endsWith('/api')?BACKEND_ROOT:`${BACKEND_ROOT}/api`;
// Only set for automated preview-to-preview testing (Phase 1B): lets this server-side call reach
// a Vercel-protection-enabled backend preview without disabling protection for anyone else.
// Absent in production - has no effect there. Uses Vercel's documented "Protection Bypass for
// Automation" header, distinct from the interactive share-link mechanism.
const bypassHeaders:Record<string,string>=process.env.BACKEND_PROTECTION_BYPASS?{'x-vercel-protection-bypass':process.env.BACKEND_PROTECTION_BYPASS}:{};
export async function POST(req:Request){
  const body=await req.json().catch(()=>({}));
  try{
    const response=await fetch(`${BACKEND}/auth/register`,{method:'POST',headers:{'Content-Type':'application/json',...bypassHeaders},body:JSON.stringify(body),cache:'no-store'});
    return Response.json(await response.json().catch(()=>({detail:'Registration service unavailable'})),{status:response.status});
  }catch(error){
    console.error('[session-register] backend unavailable',error instanceof Error?error.message:String(error));
    return Response.json({detail:'Qarar backend is unavailable',code:'BACKEND_UNAVAILABLE',retryable:true},{status:503,headers:{'Retry-After':'30'}});
  }
}

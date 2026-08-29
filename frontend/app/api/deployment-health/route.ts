const configuredBackend=(process.env.BACKEND_URL??process.env.QARAR_BACKEND_URL)?.replace(/\/$/,'');
const backendApi=configuredBackend?(configuredBackend.endsWith('/api')?configuredBackend:`${configuredBackend}/api`):undefined;
// Only set for automated preview-to-preview testing (Phase 1B): lets this server-side call reach
// a Vercel-protection-enabled backend preview without disabling protection for anyone else.
// Absent in production - has no effect there. Uses Vercel's documented "Protection Bypass for
// Automation" header, distinct from the interactive share-link mechanism.
const bypassHeaders:Record<string,string>=process.env.BACKEND_PROTECTION_BYPASS?{'x-vercel-protection-bypass':process.env.BACKEND_PROTECTION_BYPASS}:{};

type SafeBackendHealth={
  version?:string;
  ai_enabled?:boolean;
  provider?:string;
  database?:string;
  object_storage?:string;
  storage_provider?:string;
  auth?:string;
};

export async function GET(){
  if(!configuredBackend){
    return Response.json({
      status:'degraded',
      frontend:'ready',
      backend:'not_configured',
      missing:['QARAR_BACKEND_URL'],
    },{status:503,headers:{'Cache-Control':'no-store'}});
  }
  try{
    const [readyResponse,healthResponse]=await Promise.all([
      fetch(`${backendApi}/readyz`,{
        headers:bypassHeaders,
        cache:'no-store',
        signal:AbortSignal.timeout(5000),
      }),
      fetch(`${backendApi}/health`,{
        headers:bypassHeaders,
        cache:'no-store',
        signal:AbortSignal.timeout(5000),
      }).catch(()=>null),
    ]);

    let backendHealth:SafeBackendHealth|undefined;
    if(healthResponse?.ok){
      const raw=await healthResponse.json().catch(()=>({})) as Record<string,unknown>;
      backendHealth={
        version:typeof raw.version==='string'?raw.version:undefined,
        ai_enabled:typeof raw.ai_enabled==='boolean'?raw.ai_enabled:undefined,
        provider:typeof raw.provider==='string'?raw.provider:undefined,
        database:typeof raw.database==='string'?raw.database:undefined,
        object_storage:typeof raw.object_storage==='string'?raw.object_storage:undefined,
        storage_provider:typeof raw.storage_provider==='string'?raw.storage_provider:undefined,
        auth:typeof raw.auth==='string'?raw.auth:undefined,
      };
    }

    return Response.json({
      status:readyResponse.ok?'ready':'degraded',
      frontend:'ready',
      backend:readyResponse.ok?'ready':'not_ready',
      backendHealth,
    },{status:readyResponse.ok?200:503,headers:{'Cache-Control':'no-store'}});
  }catch(error){
    console.error('[deployment-health] backend unreachable',error instanceof Error?error.message:String(error));
    return Response.json({
      status:'degraded',
      frontend:'ready',
      backend:'unreachable',
    },{status:503,headers:{'Cache-Control':'no-store','Retry-After':'30'}});
  }
}

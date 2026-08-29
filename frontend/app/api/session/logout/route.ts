import {cookies} from 'next/headers';
const BACKEND_ROOT=(process.env.BACKEND_URL??process.env.QARAR_BACKEND_URL??'http://127.0.0.1:8000/api').replace(/\/$/,'');
const BACKEND=BACKEND_ROOT.endsWith('/api')?BACKEND_ROOT:`${BACKEND_ROOT}/api`;
// Only set for automated preview-to-preview testing (Phase 1B): lets this server-side call reach
// a Vercel-protection-enabled backend preview without disabling protection for anyone else.
// Absent in production - has no effect there. Uses Vercel's documented "Protection Bypass for
// Automation" header, distinct from the interactive share-link mechanism.
const bypassHeaders:Record<string,string>=process.env.BACKEND_PROTECTION_BYPASS?{'x-vercel-protection-bypass':process.env.BACKEND_PROTECTION_BYPASS}:{};
export async function POST(){const store=await cookies();const token=store.get('qarar_session_key')?.value;store.delete('qarar_session_key');if(token)await fetch(`${BACKEND}/auth/logout`,{method:'POST',headers:{'Content-Type':'application/json',...bypassHeaders},body:JSON.stringify({token})}).catch(()=>{});return Response.json({status:'ok'});}

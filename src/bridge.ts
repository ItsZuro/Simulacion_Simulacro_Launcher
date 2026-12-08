export type Mode='pc'|'vr'
export type Account={id:string;participant_id:string;username:string;role:'participant'|'admin'}
export type Auth={account:Account;expires:number}
export type ReleaseItem={mode:Mode;installed:string|null;available:string|null;bytes:number|null;update:boolean}
export type Library={items:ReleaseItem[];busy:Mode|null;running:Mode|null;devLocal:string|null;devMode:boolean}
export type ProgressEvent={mode:Mode;phase:'download'|'extract'|'idle';done:number;total:number}
export type Training={id:string;modality:string;emergency_type:string;status:string;evacuation_time:number|null;started_at:string}
export type Evaluation={score:number;status:string;analysis:string|null;recommendations:string[]|null}
type Result<T>={ok:true;data:T}|{ok:false;error:string}
declare global {interface Window {cebe:{
 login:(u:string,p:string)=>Promise<Result<Auth>>;register:(u:string,p:string)=>Promise<Result<Account>>;me:()=>Promise<Result<Auth>>;logout:()=>Promise<Result<null>>;
 history:(page:number)=>Promise<Result<Training[]>>;detail:(id:string)=>Promise<Result<{training:Training;evaluation:Evaluation|null}>>;
 library:()=>Promise<Result<Library>>;refresh:()=>Promise<Result<Library>>;install:(mode:Mode)=>Promise<Result<Library>>;cancel:()=>Promise<Result<null>>;
 play:(mode:Mode)=>Promise<Result<Library>>;remove:(mode:Mode)=>Promise<Result<Library>>;folder:()=>Promise<Result<null>>;local:()=>Promise<Result<Library>>;
 window:(action:'minimize'|'maximize'|'close')=>Promise<Result<null>>;onProgress:(callback:(event:ProgressEvent)=>void)=>()=>void
}}}
export async function unwrap<T>(result:Promise<Result<T>>){const r=await result;if(!r.ok)throw new Error(r.error);return r.data}

// Bound both the network request and body decoding. Abort alone is not enough:
// blocked adapters and stalled response bodies do not always settle on abort.
export async function loadGameJson(url,{fetcher=(...args)=>fetch(...args),timeout=8000,attempts=2}={}){
  let lastError;
  for(let attempt=0;attempt<attempts;attempt++){
    const controller=typeof AbortController==='function'?new AbortController():null;
    let timer;
    try{
      return await Promise.race([
        Promise.resolve().then(async()=>{
          const response=await fetcher(url,{cache:attempt?'reload':'default',signal:controller?.signal});
          if(!response.ok)throw new Error('Game data could not be downloaded.');
          return response.json();
        }),
        new Promise((_,reject)=>{timer=setTimeout(()=>{controller?.abort();reject(new Error('Game data timed out. Please retry.'));},timeout);})
      ]);
    }catch(error){lastError=error;}
    finally{clearTimeout(timer);}
  }
  throw lastError||new Error('Game data unavailable.');
}

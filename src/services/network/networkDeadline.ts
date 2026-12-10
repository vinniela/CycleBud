export class NetworkTimeoutError extends Error {
  constructor() { super('Connection timed out. Check your connection and retry. Existing local rides were kept.'); this.name='NetworkTimeoutError' }
}
/** One deadline shared by all network steps. Late results cannot advance the workflow. */
export class NetworkDeadline {
  private readonly end: number
  constructor(milliseconds=25000) { this.end=Date.now()+milliseconds }
  async run<T>(work:(signal:AbortSignal)=>PromiseLike<T>):Promise<T> {
    const remaining=this.end-Date.now()
    if(remaining<=0)throw new NetworkTimeoutError()
    const controller=new AbortController()
    let timer:ReturnType<typeof setTimeout>|undefined
    try {
      return await Promise.race([
        new Promise<never>((_,reject)=>{timer=setTimeout(()=>{reject(new NetworkTimeoutError());controller.abort()},remaining)}),
        Promise.resolve().then(()=>work(controller.signal))
      ])
    } finally { if(timer)clearTimeout(timer) }
  }
}

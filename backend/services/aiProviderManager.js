'use strict';
const axios = require('axios');
const base = 'http://127.0.0.1:8002';
const getProviderPriority = () => ['local'];
async function generate(messages, {web=false,json=false,onToken,signal,timeoutMs,maxNewTokens}={}) {
  signal?.throwIfAborted();
  if (web) throw new Error('WEB_UNAVAILABLE');
  const input = json ? [...messages,{role:'user',content:'Return only valid JSON, without Markdown fences.'}] : messages;
  const timeout = Math.min(timeoutMs ?? Infinity, Number(process.env.LOCAL_LLM_TIMEOUT_MS) || 180000);
  const payload = { messages: input, ...(maxNewTokens ? { max_new_tokens: maxNewTokens } : {}) };
  const {data} = await axios.post(base+'/generate',payload,{timeout,signal,proxy:false,maxRedirects:0});
  if (typeof data?.text !== 'string' || !data.text.trim()) throw new Error('AI_UNAVAILABLE');
  if(onToken) onToken(data.text);
  return {text:data.text,provider:'local',model:data.model,citations:[]};
}
async function getProviderHealth(){
  const info = await axios.get(base+'/health',{timeout:3000,proxy:false,maxRedirects:0}).then(r=>r.data,()=>null);
  return {primary_provider:'local',priority_order:['local'],providers:{local:{configured:!!info,reachable:!!info,ready:info?.ready===true,active_model:info?.model||null}}};
}
module.exports={generate,getProviderPriority,getProviderHealth};

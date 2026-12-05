'use strict';
const axios = require('axios');

const base = 'https://api.openai.com/v1';
const textModel = () => process.env.OPENAI_MODEL?.trim() || 'gpt-5.5';
const imageModel = () => process.env.OPENAI_IMAGE_MODEL?.trim() || 'gpt-image-2.5-flare';
const getProviderPriority = () => ['openai'];

function requestOptions(signal, timeoutMs = 120000) {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error('OPENAI_NOT_CONFIGURED');
  return { headers: { Authorization: 'Bearer ' + key }, timeout: timeoutMs, signal, maxRedirects: 0 };
}

async function generate(messages, { web = false, json = false, onToken, signal, timeoutMs, maxNewTokens } = {}) {
  if (web) throw new Error('WEB_UNAVAILABLE');
  const payload = { model: textModel(), input: messages, store: false };
  if (json) payload.text = { format: { type: 'json_object' } };
  if (maxNewTokens) payload.max_output_tokens = Math.max(256, maxNewTokens);
  const { data } = await axios.post(base + '/responses', payload, requestOptions(signal, timeoutMs));
  const answer = (data.output || []).filter(item => item.type === 'message' && item.role === 'assistant')
    .flatMap(item => item.content || []).filter(part => part.type === 'output_text')
    .map(part => part.text).join('');
  if (!answer.trim() || data.status === 'incomplete') throw new Error('OPENAI_EMPTY_RESPONSE');
  onToken?.(answer);
  return { text: answer, provider: 'openai', model: data.model || payload.model, citations: [] };
}

async function generateImage(prompt, signal) {
  const model = imageModel();
  const { data } = await axios.post(base + '/images/generations', {
    model, prompt, n: 1, size: '1024x1024', output_format: 'png',
  }, requestOptions(signal, 180000));
  const base64 = data.data?.[0]?.b64_json;
  if (!base64) throw new Error('OPENAI_EMPTY_IMAGE');
  return { provider: 'openai', model, image: { media_type: 'image/png', base64 } };
}

async function getProviderHealth() {
  const configured = Boolean(process.env.OPENAI_API_KEY?.trim());
  const model = textModel();
  const image = imageModel();
  const checkModel = async modelId => {
    if (!configured) return null;
    const response = await axios.get(base + '/models/' + encodeURIComponent(modelId), {
      ...requestOptions(undefined, 5000), validateStatus: () => true,
    }).catch(() => null);
    return response?.status ?? null;
  };
  const [textStatus, imageStatus] = await Promise.all([checkModel(model), checkModel(image)]);
  return { primary_provider: 'openai', priority_order: ['openai'], providers: {
    openai: { configured, reachable: textStatus !== null || imageStatus !== null, ready: textStatus === 200,
      image_ready: imageStatus === 200, text_status: textStatus, image_status: imageStatus,
      active_model: model, image_model: image },
  } };
}

module.exports = { generate, generateImage, getProviderPriority, getProviderHealth };

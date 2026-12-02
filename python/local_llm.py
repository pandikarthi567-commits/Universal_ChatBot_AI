"""Offline inference service. Run separately from the NLP server."""
from contextlib import asynccontextmanager
import os
from pathlib import Path
from threading import Lock
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.getenv('LOCAL_LLM_WARMUP') == '1':
        response = generate(Request(messages=[{'role': 'user', 'content': 'Reply with OK.'}]))
        if not response['text'].strip():
            raise RuntimeError('Local model warmup returned an empty answer.')
    yield


app = FastAPI(title='Universal Local LLM', lifespan=lifespan)
lock = Lock()
model = tokenizer = None

class Request(BaseModel):
    messages: list[dict[str, str]]
    max_new_tokens: int = Field(default=384, ge=1, le=384)

@app.get('/health')
def health():
    from importlib.metadata import version, PackageNotFoundError
    def installed(name):
        try: return version(name)
        except PackageNotFoundError: return None
    return {'ready': model is not None, 'model': os.path.basename(os.getenv('LOCAL_MODEL_PATH', '').rstrip('/\\')), 'torch': installed('torch'), 'transformers': installed('transformers'), 'device': str(model.device) if model is not None else None}

@app.post('/generate')
def generate(req: Request):
    global model, tokenizer
    if sum(len(m.get('content','')) for m in req.messages) > 50000:
        raise HTTPException(413, 'Input too long')
    with lock:
        try:
            import torch
            from transformers import AutoTokenizer, AutoModelForCausalLM
            if model is None:
                path = Path(os.environ['LOCAL_MODEL_PATH']).resolve(strict=True)
                if not (path / 'config.json').is_file():
                    raise ValueError('Local checkpoint must contain config.json')
                loaded_tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True, trust_remote_code=False)
                loaded_model = AutoModelForCausalLM.from_pretrained(path, local_files_only=True, trust_remote_code=False, torch_dtype='auto').eval()
                if torch.cuda.is_available():
                    loaded_model = loaded_model.to('cuda')
                tokenizer, model = loaded_tokenizer, loaded_model
            prompt = tokenizer.apply_chat_template(req.messages, tokenize=False, add_generation_prompt=True)
            inputs = tokenizer(prompt, return_tensors='pt', add_special_tokens=False).to(model.device)
            if inputs.input_ids.shape[1] > 8192: raise HTTPException(413, 'Context too long')
            with torch.inference_mode():
                ids = model.generate(**inputs, max_new_tokens=req.max_new_tokens, do_sample=False)
            text = tokenizer.decode(ids[0, inputs.input_ids.shape[1]:], skip_special_tokens=True)
            return {'text': text, 'provider': 'local', 'model': os.path.basename(os.environ['LOCAL_MODEL_PATH']), 'citations': []}
        except HTTPException: raise
        except Exception as exc:
            raise HTTPException(503, 'Local model unavailable; check model files and hardware') from exc


if __name__ == '__main__':
    info = health()
    missing = [name for name in ('torch', 'transformers') if info[name] is None]
    if missing:
        raise SystemExit('Missing local inference dependencies: ' + ', '.join(missing))
    if not os.getenv('LOCAL_MODEL_PATH'):
        raise SystemExit('Set LOCAL_MODEL_PATH to the local model checkpoint directory.')

    request = Request(messages=[{'role': 'user', 'content': 'What is a database? Answer in one short sentence.'}])
    try:
        response = generate(request)
    except HTTPException as exc:
        raise SystemExit(f'Local inference check failed: {exc.__cause__ or exc.detail}') from None
    if not response['text'].strip():
        raise SystemExit('Local inference returned an empty answer.')
    print(f"Local inference passed with {response['model']} on {health()['device']}.")
    print(response['text'])

"""Offline inference service. Run separately from the NLP server."""
import os
from threading import Lock
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title='Universal Local LLM')
lock = Lock()
model = tokenizer = None

class Request(BaseModel):
    messages: list[dict[str, str]]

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
                path = os.environ['LOCAL_MODEL_PATH']
                tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True, trust_remote_code=False)
                model = AutoModelForCausalLM.from_pretrained(path, local_files_only=True, trust_remote_code=False, torch_dtype='auto').eval()
                if torch.cuda.is_available(): model = model.to('cuda')
            prompt = tokenizer.apply_chat_template(req.messages, tokenize=False, add_generation_prompt=True)
            inputs = tokenizer(prompt, return_tensors='pt').to(model.device)
            if inputs.input_ids.shape[1] > 8192: raise HTTPException(413, 'Context too long')
            with torch.inference_mode():
                ids = model.generate(**inputs, max_new_tokens=384, do_sample=False)
            text = tokenizer.decode(ids[0, inputs.input_ids.shape[1]:], skip_special_tokens=True)
            return {'text': text, 'provider': 'local', 'model': os.path.basename(os.environ['LOCAL_MODEL_PATH']), 'citations': []}
        except HTTPException: raise
        except Exception: raise HTTPException(503, 'Local model unavailable; check model files and hardware')

"""Download an approved open-weight model once, for offline inference."""
import argparse
from huggingface_hub import snapshot_download

if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--model', default='Qwen/Qwen2.5-1.5B-Instruct')
    p.add_argument('--output', required=True)
    args = p.parse_args()
    snapshot_download(repo_id=args.model, local_dir=args.output, allow_patterns=['*.json','*.safetensors','*.txt','*.model','*.jinja','LICENSE*','README*'])
    print('Model files downloaded to', args.output)

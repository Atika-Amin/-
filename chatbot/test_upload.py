# test_upload.py
import argparse, requests, os

parser = argparse.ArgumentParser()
parser.add_argument("--file", required=True, help="path to image/pdf")
parser.add_argument("--url", required=True, help="endpoint URL")
args = parser.parse_args()

path = args.file
if not os.path.exists(path):
    print(f"[!] File not found: {path}")
    raise SystemExit(1)

with open(path, "rb") as f:
    files = {"file": (os.path.basename(path), f, "application/octet-stream")}
    print(f"[>] POST {args.url}  file={path}")
    r = requests.post(args.url, files=files, timeout=60)
    print("[<] Status:", r.status_code)
    print(r.text[:2000])
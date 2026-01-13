import os
import json
import base64
from datetime import datetime

from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
import boto3
from botocore.client import Config
from botocore.exceptions import BotoCoreError, ClientError

load_dotenv()

app = Flask(__name__)

# ---------- ENV ----------
FILEBASE_ACCESS_KEY = os.getenv("FILEBASE_ACCESS_KEY", "")
FILEBASE_SECRET_KEY = os.getenv("FILEBASE_SECRET_KEY", "")
FILEBASE_BUCKET = os.getenv("FILEBASE_BUCKET", "")
FILEBASE_ENDPOINT = os.getenv("FILEBASE_ENDPOINT", "https://s3.filebase.com")
FILEBASE_REGION = os.getenv("FILEBASE_REGION", "us-east-1")

# DApp config (used by templates -> window.APP_CONFIG)
def build_cfg():
    return {
        "FOGGY_TOKEN": os.getenv("NEXT_PUBLIC_FOGGY_TOKEN", "").strip(),
        "FOGGY_NFT": os.getenv("NEXT_PUBLIC_FOGGY_NFT", "").strip(),
        "MARKETPLACE": os.getenv("NEXT_PUBLIC_MARKETPLACE", "").strip(),
        "CHAIN_ID": int(os.getenv("NEXT_PUBLIC_CHAIN_ID", "11155111").strip()),
        "FILEBASE_GATEWAY": "https://ipfs.filebase.io/ipfs",
    }

# ---------- Filebase S3 client ----------
s3 = boto3.client(
    "s3",
    endpoint_url=FILEBASE_ENDPOINT,
    aws_access_key_id=FILEBASE_ACCESS_KEY,
    aws_secret_access_key=FILEBASE_SECRET_KEY,
    region_name=FILEBASE_REGION,
    config=Config(signature_version="s3v4"),
)

def _now_stamp():
    return datetime.utcnow().strftime("%Y%m%d_%H%M%S")

def _safe_name(name: str) -> str:
    # minimal safe filename (no folders)
    name = (name or "file").replace("\\", "/").split("/")[-1]
    name = name.replace("..", ".")
    return name

def get_filebase_cid(bucket: str, key: str) -> str:
    """
    Filebase IPFS-enabled buckets usually expose CID via:
    - head_object()['Metadata']['cid']
    - or ResponseMetadata HTTP header 'x-amz-meta-cid'
    """
    try:
        head = s3.head_object(Bucket=bucket, Key=key)

        # 1) Metadata (boto3 lowercases metadata keys)
        meta = head.get("Metadata") or {}
        cid = meta.get("cid")
        if cid:
            return cid.strip()

        # 2) Sometimes CID is in HTTP headers
        hdrs = (head.get("ResponseMetadata") or {}).get("HTTPHeaders") or {}
        cid2 = hdrs.get("x-amz-meta-cid") or hdrs.get("x-amz-meta-ipfs-hash")
        if cid2:
            return cid2.strip()

        return ""
    except Exception:
        return ""

def object_url(bucket: str, key: str) -> str:
    # S3 object URL (may or may not be publicly accessible depending on bucket policy)
    base = FILEBASE_ENDPOINT.rstrip("/")
    return f"{base}/{bucket}/{key}"

# ---------- pages ----------
@app.get("/")
def index():
    # if your Home is mint page, keep it.
    # otherwise change to render_template("index.html", cfg=build_cfg())
    return render_template("mint.html", cfg=build_cfg())

@app.get("/mint")
def mint():
    return render_template("mint.html", cfg=build_cfg())

@app.get("/marketplace")
def marketplace():
    return render_template("marketplace.html", cfg=build_cfg())

@app.get("/walletbot")
def walletbot():
    return render_template("walletbot.html", cfg=build_cfg())

# ---------- API: upload base64 image ----------
@app.post("/api/filebase/uploadBase64")
def upload_base64():
    data = request.get_json(force=True) or {}
    filename = _safe_name(data.get("filename", "image.png"))
    b64 = data.get("base64", "")
    content_type = data.get("contentType", "application/octet-stream")

    if not FILEBASE_BUCKET:
        return jsonify({"ok": False, "error": "FILEBASE_BUCKET missing"}), 400
    if not b64:
        return jsonify({"ok": False, "error": "base64 missing"}), 400

    try:
        raw = base64.b64decode(b64)
    except Exception:
        return jsonify({"ok": False, "error": "Invalid base64"}), 400

    key = f"images/{_now_stamp()}_{filename}"

    try:
        s3.put_object(
            Bucket=FILEBASE_BUCKET,
            Key=key,
            Body=raw,
            ContentType=content_type,
        )
    except (BotoCoreError, ClientError) as e:
        return jsonify({"ok": False, "error": str(e)}), 500

    cid = get_filebase_cid(FILEBASE_BUCKET, key)

    out = {
        "ok": True,
        "key": key,
        "cid": cid or "",
        "ipfs": f"ipfs://{cid}" if cid else "",
        "gateway": f"https://ipfs.filebase.io/ipfs/{cid}" if cid else "",
        "object_url": object_url(FILEBASE_BUCKET, key),
    }
    return jsonify(out)

# ---------- API: upload metadata JSON ----------
@app.post("/api/filebase/uploadJSON")
def upload_json():
    data = request.get_json(force=True) or {}
    filename = _safe_name(data.get("filename", "meta.json"))
    meta = data.get("json", None)

    if not FILEBASE_BUCKET:
        return jsonify({"ok": False, "error": "FILEBASE_BUCKET missing"}), 400
    if meta is None:
        return jsonify({"ok": False, "error": "json missing"}), 400

    key = f"metadata/{_now_stamp()}_{filename}"
    raw = json.dumps(meta, ensure_ascii=False).encode("utf-8")

    try:
        s3.put_object(
            Bucket=FILEBASE_BUCKET,
            Key=key,
            Body=raw,
            ContentType="application/json",
        )
    except (BotoCoreError, ClientError) as e:
        return jsonify({"ok": False, "error": str(e)}), 500

    cid = get_filebase_cid(FILEBASE_BUCKET, key)

    out = {
        "ok": True,
        "key": key,
        "cid": cid or "",
        "ipfs": f"ipfs://{cid}" if cid else "",
        "gateway": f"https://ipfs.filebase.io/ipfs/{cid}" if cid else "",
        "object_url": object_url(FILEBASE_BUCKET, key),
    }
    return jsonify(out)

if __name__ == "__main__":
    # MetaMask localhost works best on 127.0.0.1
    app.run(host="127.0.0.1", port=5000, debug=True)

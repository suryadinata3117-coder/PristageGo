"""
Prestige Laundry - Authentication & Security Module
Provides robust password hashing (PBKDF2-HMAC-SHA256), token signing, and auth dependencies.
"""

import hashlib
import hmac
import secrets
import time
import json
import base64
from typing import Optional
from fastapi import HTTPException, Security, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

SECRET_KEY = "prestige_laundry_secret_key_2026_super_secure_salt"
TOKEN_EXPIRATION_SECONDS = 86400 * 7  # 7 days

security_scheme = HTTPBearer(auto_error=False)

def hash_password(password: str) -> str:
    """Hash password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    key = hashlib.pbkdf2_hmac(
        'sha256',
        password.encode('utf-8'),
        salt.encode('utf-8'),
        100000
    )
    return f"{salt}:{key.hex()}"

def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Verify plain password against stored salt:hash string."""
    try:
        parts = stored_hash.split(":")
        if len(parts) != 2:
            return False
        salt, expected_hash = parts
        key = hashlib.pbkdf2_hmac(
            'sha256',
            plain_password.encode('utf-8'),
            salt.encode('utf-8'),
            100000
        )
        return hmac.compare_digest(key.hex(), expected_hash)
    except Exception:
        return False

def create_access_token(payload: dict) -> str:
    """Create a signed base64 token with expiration and HMAC-SHA256 signature."""
    data = payload.copy()
    data["exp"] = int(time.time()) + TOKEN_EXPIRATION_SECONDS
    
    payload_json = json.dumps(data, separators=(',', ':'), sort_keys=True).encode('utf-8')
    payload_b64 = base64.urlsafe_b64encode(payload_json).decode('utf-8').rstrip('=')
    
    sig = hmac.new(SECRET_KEY.encode('utf-8'), payload_b64.encode('utf-8'), hashlib.sha256).hexdigest()
    return f"{payload_b64}.{sig}"

def decode_access_token(token: str) -> Optional[dict]:
    """Verify HMAC signature and decode payload; returns None if invalid or expired."""
    try:
        parts = token.split(".")
        if len(parts) != 2:
            return None
        payload_b64, sig = parts
        
        expected_sig = hmac.new(SECRET_KEY.encode('utf-8'), payload_b64.encode('utf-8'), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
            
        # Add padding back if necessary
        padding = '=' * (-len(payload_b64) % 4)
        payload_json = base64.urlsafe_b64decode(payload_b64 + padding).decode('utf-8')
        data = json.loads(payload_json)
        
        if data.get("exp", 0) < int(time.time()):
            return None
            
        return data
    except Exception:
        return None

def get_current_user_payload(credentials: Optional[HTTPAuthorizationCredentials] = Security(security_scheme)) -> dict:
    """Dependency to extract authenticated user payload from Bearer token."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token otentikasi tidak ditemukan. Silakan login kembali.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_access_token(credentials.credentials)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesi telah kedaluwarsa atau token tidak valid.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return payload

"""
مدير الحسابات الشامل - خادم API آمن (Flask) وخدمة واجهة React المبنية (SPA)
"""
from __future__ import annotations

import functools
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlparse

from cryptography.fernet import Fernet, InvalidToken
from flask import (
    Flask,
    Response,
    jsonify,
    request,
    send_from_directory,
    session,
)
from werkzeug.security import check_password_hash, generate_password_hash


# ==============================================================================
# 1. CONFIGURATION & ENVIRONMENT VARIABLES
# ==============================================================================

BASE_DIR = Path(__file__).resolve().parent


def _load_dotenv_file(dotenv_path: Path) -> None:
    """Load simple KEY=VALUE entries from a local .env file without overriding existing env vars."""
    if not dotenv_path.is_file():
        return
    try:
        for raw_line in dotenv_path.read_text(encoding='utf-8').splitlines():
            line = raw_line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            key, value = line.split('=', 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
    except OSError:
        return


_load_dotenv_file(BASE_DIR / '.env')

APP_ENV = os.environ.get('APP_ENV', 'development').strip().lower()
IS_PRODUCTION = APP_ENV == 'production'

SITE_NAME = 'مدير الحسابات الشامل'
SITE_URL = os.environ.get('SITE_URL', 'https://password-manager-g47g.onrender.com').rstrip('/')
CONTACT_EMAIL = os.environ.get('CONTACT_EMAIL', '').strip()
ENABLE_FORMSUBMIT_RELAY = os.environ.get('ENABLE_FORMSUBMIT_RELAY', 'false').strip().lower() == 'true'

SESSION_TIMEOUT_SECONDS = int(os.environ.get('SESSION_TIMEOUT_SECONDS', '900'))
EXTENSION_TOKEN_TTL_SECONDS = int(os.environ.get('EXTENSION_TOKEN_TTL_SECONDS', str(7 * 86400)))

def _normalize_database_url(raw_url: str) -> str:
    url = (raw_url or '').strip()
    if not url:
        return ''
    if url.startswith('postgres://'):
        url = 'postgresql://' + url[len('postgres://'):]
    return url


DATABASE_URL = _normalize_database_url(os.environ.get('DATABASE_URL', ''))
if IS_PRODUCTION and not DATABASE_URL:
    print(
        'FATAL: Missing required environment variable "DATABASE_URL" in production mode. '
        'Set "DATABASE_URL" to your PostgreSQL connection string before starting the server.',
        file=sys.stderr,
    )
    raise RuntimeError('Missing required environment variable: DATABASE_URL')

if DATABASE_URL and not DATABASE_URL.startswith('postgresql://'):
    print(
        'FATAL: Invalid DATABASE_URL scheme. Expected a PostgreSQL URL starting with postgresql:// or postgres://.',
        file=sys.stderr,
    )
    raise RuntimeError('Invalid DATABASE_URL scheme.')

USE_POSTGRES = bool(DATABASE_URL)

if USE_POSTGRES:
    try:
        import psycopg2
        from psycopg2 import errors as pg_errors
        from psycopg2 import extensions as pg_extensions
        from psycopg2.extras import RealDictCursor
    except ImportError:
        print(
            'FATAL: psycopg2-binary is required when DATABASE_URL is configured. '
            'Install dependencies from requirements.txt.',
            file=sys.stderr,
        )
        raise RuntimeError('Missing psycopg2-binary dependency for PostgreSQL.') from None
    INTEGRITY_ERRORS: tuple[type[BaseException], ...] = (
        sqlite3.IntegrityError,
        psycopg2.IntegrityError,
        pg_errors.UniqueViolation,
    )
else:
    psycopg2 = None  # type: ignore[assignment]
    pg_errors = None  # type: ignore[assignment]
    pg_extensions = None  # type: ignore[assignment]
    RealDictCursor = None  # type: ignore[assignment]
    INTEGRITY_ERRORS = (sqlite3.IntegrityError,)

DATABASE_PATH = os.environ.get('DATABASE_PATH', str(BASE_DIR / 'database_app_details.db'))
DIST_DIR = (BASE_DIR / 'dist').resolve()
PUBLIC_DIR = (BASE_DIR / 'public').resolve()

VALID_ACCOUNT_TYPES = {'تطبيق', 'بريد', 'موقع'}
USERNAME_PATTERN = re.compile(r'^[A-Za-z0-9_.\-]{3,32}$')
EMAIL_PATTERN = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')

DEFAULT_ARTICLE_SLUGS = [
    'how-to-create-strong-password',
    'two-factor-authentication-guide',
    'password-manager-benefits',
    'email-security-tips',
    'cybersecurity-for-beginners',
    'protect-social-media-accounts',
]


def _require_secret(name: str, dev_factory: Callable[[], str]) -> str:
    value = os.environ.get(name, '').strip()
    if value:
        return value
    if IS_PRODUCTION:
        print(
            f'FATAL: Missing required environment variable "{name}" in production mode. '
            f'Set "{name}" in your hosting environment before starting the server.',
            file=sys.stderr,
        )
        raise RuntimeError(f'Missing required environment variable: {name}')
    return dev_factory()


def _load_allowed_origins() -> set[str]:
    raw = os.environ.get('ALLOWED_ORIGINS', '').strip()
    origins = {SITE_URL} if SITE_URL else set()
    if not IS_PRODUCTION:
        origins.update({'http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5000', 'http://127.0.0.1:5000'})
    if raw:
        for item in raw.split(','):
            cleaned = item.strip().rstrip('/')
            if cleaned and cleaned != '*':
                origins.add(cleaned)
    return origins


SECRET_KEY = _require_secret('SECRET_KEY', lambda: secrets.token_hex(32))
RAW_ENCRYPTION_KEY = _require_secret('ENCRYPTION_KEY', lambda: Fernet.generate_key().decode('utf-8'))

try:
    cipher_suite = Fernet(RAW_ENCRYPTION_KEY.encode('utf-8'))
except Exception as exc:
    print(
        'FATAL: Invalid ENCRYPTION_KEY format. Generate a valid Fernet key using: '
        'python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"',
        file=sys.stderr,
    )
    raise RuntimeError('Invalid ENCRYPTION_KEY format') from exc

ALLOWED_ORIGINS = _load_allowed_origins()

app = Flask(__name__, static_folder=None)
app.secret_key = SECRET_KEY
app.config.update(
    SESSION_COOKIE_NAME='pwm_session',
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SECURE=IS_PRODUCTION,
    SESSION_COOKIE_SAMESITE='Lax',
    PERMANENT_SESSION_LIFETIME=SESSION_TIMEOUT_SECONDS,
    MAX_CONTENT_LENGTH=1 * 1024 * 1024,  # 1 MB request size limit
)

# Simple in-memory per-IP login rate limiter (5-minute rolling window)
_LOGIN_ATTEMPTS: dict[str, list[float]] = {}
_LOGIN_WINDOW_SECONDS = 300
_LOGIN_MAX_ATTEMPTS = 15


# ==============================================================================
# 2. ENCRYPTION & TOKEN HELPERS
# ==============================================================================

def encrypt_password(plain: str) -> str:
    if not plain:
        return ''
    return cipher_suite.encrypt(plain.encode('utf-8')).decode('utf-8')


def decrypt_password(enc: str) -> str:
    if not enc:
        return ''
    try:
        return cipher_suite.decrypt(enc.encode('utf-8')).decode('utf-8')
    except (InvalidToken, ValueError, TypeError):
        return ''


def make_extension_token(user_id: int, token_version: int) -> str:
    payload = json.dumps({
        'uid': user_id,
        'tv': token_version,
        'exp': int(time.time()) + EXTENSION_TOKEN_TTL_SECONDS,
        'scope': 'extension',
    }, separators=(',', ':'))
    return cipher_suite.encrypt(payload.encode('utf-8')).decode('utf-8')


def parse_extension_token(token: str) -> dict[str, Any] | None:
    if not token or len(token) > 1024:
        return None
    try:
        decoded = cipher_suite.decrypt(token.encode('utf-8')).decode('utf-8')
        data = json.loads(decoded)
    except (InvalidToken, ValueError, TypeError):
        return None
    if not isinstance(data, dict):
        return None
    if data.get('scope') != 'extension':
        return None
    if int(data.get('exp', 0)) <= int(time.time()):
        return None
    if not isinstance(data.get('uid'), int) or not isinstance(data.get('tv'), int):
        return None
    return data


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def extract_domain(url: str) -> str:
    if not url:
        return ''
    candidate = url.strip().lower()
    if '://' not in candidate:
        candidate = 'https://' + candidate
    try:
        parsed = urlparse(candidate)
        host = (parsed.hostname or '').lower()
    except ValueError:
        return ''
    if host.startswith('www.'):
        host = host[4:]
    return host


def _sanitize_url(url: str) -> str:
    cleaned = (url or '').strip()
    if not cleaned:
        return ''
    parsed = urlparse(cleaned)
    if parsed.scheme not in {'http', 'https'}:
        return ''
    return cleaned[:500]


def _check_rate_limit(client_key: str) -> bool:
    now = time.time()
    attempts = [ts for ts in _LOGIN_ATTEMPTS.get(client_key, []) if now - ts < _LOGIN_WINDOW_SECONDS]
    if len(attempts) >= _LOGIN_MAX_ATTEMPTS:
        _LOGIN_ATTEMPTS[client_key] = attempts
        return False
    attempts.append(now)
    _LOGIN_ATTEMPTS[client_key] = attempts
    return True


def _clear_rate_limit(client_key: str) -> None:
    _LOGIN_ATTEMPTS.pop(client_key, None)


# ==============================================================================
# 3. DATABASE LAYER (PostgreSQL/Neon Pooler & local SQLite dev wrapper)
# ==============================================================================

_ALLOWED_MIGRATION_TABLES = {'users', 'app_accounts', 'contact_messages'}
_IDENT_PATTERN = re.compile(r'^[a-z_][a-z0-9_]*$')


def _convert_qmark_to_pyformat(sql: str, has_params: bool) -> str:
    """Safely convert SQLite '?' placeholders to PostgreSQL '%s' outside string literals and comments."""
    out: list[str] = []
    i = 0
    n = len(sql)
    in_single = False
    in_double = False
    in_line_comment = False
    in_block_comment = False

    while i < n:
        ch = sql[i]
        nxt = sql[i + 1] if i + 1 < n else ''

        if in_line_comment:
            out.append('%%' if (has_params and ch == '%') else ch)
            if ch == '\n':
                in_line_comment = False
            i += 1
            continue

        if in_block_comment:
            out.append('%%' if (has_params and ch == '%') else ch)
            if ch == '*' and nxt == '/':
                out.append('/')
                in_block_comment = False
                i += 2
                continue
            i += 1
            continue

        if in_single:
            if ch == "'" and nxt == "'":
                out.append("''")
                i += 2
                continue
            if ch == "'":
                in_single = False
            out.append('%%' if (has_params and ch == '%') else ch)
            i += 1
            continue

        if in_double:
            if ch == '"' and nxt == '"':
                out.append('""')
                i += 2
                continue
            if ch == '"':
                in_double = False
            out.append('%%' if (has_params and ch == '%') else ch)
            i += 1
            continue

        if ch == '-' and nxt == '-':
            out.append('--')
            in_line_comment = True
            i += 2
            continue
        if ch == '/' and nxt == '*':
            out.append('/*')
            in_block_comment = True
            i += 2
            continue
        if ch == "'":
            in_single = True
            out.append(ch)
            i += 1
            continue
        if ch == '"':
            in_double = True
            out.append(ch)
            i += 1
            continue
        if ch == '?':
            out.append('%s')
            i += 1
            continue
        if has_params and ch == '%':
            out.append('%%')
            i += 1
            continue

        out.append(ch)
        i += 1

    return ''.join(out)


class _PGCursor:
    """Thin cursor wrapper exposing fetchone/fetchall/rowcount and closing cursors promptly."""

    def __init__(self, cur: Any) -> None:
        self._cur = cur

    @property
    def rowcount(self) -> int:
        return int(self._cur.rowcount)

    def fetchone(self) -> Any:
        try:
            return self._cur.fetchone()
        finally:
            self._cur.close()

    def fetchall(self) -> list[Any]:
        try:
            return list(self._cur.fetchall())
        finally:
            self._cur.close()

    def close(self) -> None:
        try:
            self._cur.close()
        except Exception:
            pass


class _DBConnection:
    """Lightweight wrapper normalizing SQLite and PostgreSQL (Neon Pooler) operations."""

    def __init__(self, raw_conn: Any, is_postgres: bool) -> None:
        self._conn = raw_conn
        self.is_postgres = is_postgres
        self._closed = False

    def execute(self, sql: str, params: tuple[Any, ...] | list[Any] = ()) -> Any:
        if self.is_postgres:
            pg_sql = _convert_qmark_to_pyformat(sql, bool(params))
            cur = self._conn.cursor(cursor_factory=RealDictCursor)
            try:
                if params:
                    cur.execute(pg_sql, params)
                else:
                    cur.execute(pg_sql)
            except Exception:
                try:
                    cur.close()
                except Exception:
                    pass
                raise
            return _PGCursor(cur)
        return self._conn.execute(sql, params)

    def insert_returning_id(self, sql: str, params: tuple[Any, ...] | list[Any] = ()) -> int:
        """Execute an INSERT statement and return the newly generated id."""
        if self.is_postgres:
            stmt = sql.rstrip().rstrip(';')
            if 'RETURNING' not in stmt.upper():
                stmt += ' RETURNING id'
            row = self.execute(stmt, params).fetchone()
            if row is None or row['id'] is None:
                raise RuntimeError('Database INSERT did not return a generated id.')
            return int(row['id'])
        cur = self.execute(sql, params)
        return int(cur.lastrowid)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        try:
            if self.is_postgres and not self._conn.closed:
                try:
                    if self._conn.info.transaction_status != pg_extensions.TRANSACTION_STATUS_IDLE:
                        self._conn.rollback()
                except Exception:
                    pass
            self._conn.close()
        except Exception:
            pass


def get_db() -> _DBConnection:
    if USE_POSTGRES:
        try:
            raw_conn = psycopg2.connect(DATABASE_URL, connect_timeout=10)
        except Exception as exc:
            err_type = type(exc).__name__
            raise RuntimeError(f'Failed to connect to PostgreSQL database ({err_type}).') from None
        return _DBConnection(raw_conn, is_postgres=True)

    conn = sqlite3.connect(DATABASE_PATH, timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys = ON;')
    return _DBConnection(conn, is_postgres=False)


def _ensure_column(conn: _DBConnection, table: str, column: str, definition: str) -> None:
    if table not in _ALLOWED_MIGRATION_TABLES or not _IDENT_PATTERN.match(column):
        raise ValueError('Invalid table or column identifier for migration.')
    if conn.is_postgres:
        row = conn.execute(
            'SELECT 1 FROM information_schema.columns '
            'WHERE table_schema = current_schema() AND table_name = ? AND column_name = ?',
            (table, column),
        ).fetchone()
        if not row:
            conn.execute(f'ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {column} {definition}').close()
        return

    rows = conn.execute(f'PRAGMA table_info({table})').fetchall()
    existing_cols = {row['name'] for row in rows}
    if column not in existing_cols:
        conn.execute(f'ALTER TABLE {table} ADD COLUMN {column} {definition}').close()


def init_db() -> None:
    if not USE_POSTGRES:
        db_parent = Path(DATABASE_PATH).resolve().parent
        db_parent.mkdir(parents=True, exist_ok=True)

    pk_def = 'SERIAL PRIMARY KEY' if USE_POSTGRES else 'INTEGER PRIMARY KEY AUTOINCREMENT'
    conn = get_db()
    try:
        conn.execute(f"""
            CREATE TABLE IF NOT EXISTS users (
                id {pk_def},
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                email TEXT DEFAULT '',
                role TEXT NOT NULL DEFAULT 'user',
                token_version INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL DEFAULT ''
            )
        """)
        conn.execute(f"""
            CREATE TABLE IF NOT EXISTS app_accounts (
                id {pk_def},
                user_id INTEGER NOT NULL,
                app_name TEXT NOT NULL DEFAULT '',
                account_type TEXT NOT NULL DEFAULT 'موقع',
                app_username TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL DEFAULT '',
                password TEXT NOT NULL DEFAULT '',
                app_url TEXT NOT NULL DEFAULT '',
                remind_6_months INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT '',
                password_updated_at TEXT NOT NULL DEFAULT '',
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
        """)
        conn.execute(f"""
            CREATE TABLE IF NOT EXISTS contact_messages (
                id {pk_def},
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'استفسار عام',
                subject TEXT NOT NULL,
                message TEXT NOT NULL,
                is_read INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
        """)

        # Backward-compatible migrations for pre-existing databases
        _ensure_column(conn, 'users', 'role', "TEXT NOT NULL DEFAULT 'user'")
        _ensure_column(conn, 'users', 'token_version', 'INTEGER NOT NULL DEFAULT 1')
        _ensure_column(conn, 'users', 'created_at', "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, 'app_accounts', 'app_url', "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, 'app_accounts', 'remind_6_months', 'INTEGER NOT NULL DEFAULT 0')
        _ensure_column(conn, 'app_accounts', 'created_at', "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, 'app_accounts', 'password_updated_at', "TEXT NOT NULL DEFAULT ''")

        # Optional environment-configured admin account (server-side only, never hardcoded)
        admin_username = os.environ.get('ADMIN_USERNAME', '').strip()
        admin_password = os.environ.get('ADMIN_PASSWORD', '')
        if admin_username and admin_password and len(admin_password) >= 8:
            existing = conn.execute(
                'SELECT id FROM users WHERE lower(username)=lower(?)',
                (admin_username,),
            ).fetchone()
            hashed = generate_password_hash(admin_password)
            if existing:
                conn.execute(
                    "UPDATE users SET password_hash=?, role='admin' WHERE id=?",
                    (hashed, existing['id']),
                )
            else:
                conn.execute(
                    "INSERT INTO users (username, password_hash, email, role, created_at) VALUES (?, ?, ?, 'admin', ?)",
                    (admin_username, hashed, CONTACT_EMAIL, _utc_now_iso()),
                )

        conn.commit()
    except Exception as exc:
        try:
            conn.rollback()
        except Exception:
            pass
        if USE_POSTGRES:
            err_type = type(exc).__name__
            raise RuntimeError(f'Database initialization failed on PostgreSQL ({err_type}).') from None
        raise
    finally:
        conn.close()


init_db()


# ==============================================================================
# 4. AUTHENTICATION, AUTHORIZATION & CSRF PROTECTION
# ==============================================================================

def _serialize_user(row: sqlite3.Row) -> dict[str, Any]:
    return {
        'id': row['id'],
        'username': row['username'],
        'email': row['email'] or '',
        'role': row['role'] or 'user',
        'createdAt': row['created_at'] or '',
    }


def _serialize_account_metadata(row: sqlite3.Row) -> dict[str, Any]:
    return {
        'id': row['id'],
        'userId': row['user_id'],
        'accountType': row['account_type'] or 'موقع',
        'appName': row['app_name'] or '',
        'appUsername': row['app_username'] or '',
        'email': row['email'] or '',
        'appUrl': row['app_url'] or '',
        'hasPassword': bool(row['password']),
        'remind6Months': bool(row['remind_6_months']),
        'createdAt': row['created_at'] or '',
        'passwordUpdatedAt': row['password_updated_at'] or row['created_at'] or '',
    }


def get_current_user() -> tuple[dict[str, Any] | None, str]:
    """Return (user_dict, auth_source) where auth_source is 'bearer', 'session', or ''."""
    auth_header = request.headers.get('Authorization', '')
    if auth_header.startswith('Bearer '):
        raw_token = auth_header.split(' ', 1)[1].strip()
        parsed = parse_extension_token(raw_token)
        if not parsed:
            return None, ''
        conn = get_db()
        try:
            row = conn.execute(
                'SELECT id, username, email, role, token_version, created_at FROM users WHERE id=?',
                (parsed['uid'],),
            ).fetchone()
        finally:
            conn.close()
        if row and row['token_version'] == parsed['tv']:
            return _serialize_user(row), 'bearer'
        return None, ''

    uid = session.get('user_id')
    if uid is not None:
        now = time.time()
        last_active = float(session.get('last_active', now))
        if now - last_active > SESSION_TIMEOUT_SECONDS:
            session.clear()
            return None, ''
        conn = get_db()
        try:
            row = conn.execute(
                'SELECT id, username, email, role, token_version, created_at FROM users WHERE id=?',
                (uid,),
            ).fetchone()
        finally:
            conn.close()
        if row and row['token_version'] == session.get('token_version', row['token_version']):
            session['last_active'] = now
            return _serialize_user(row), 'session'
        session.clear()

    return None, ''


def _is_csrf_safe() -> bool:
    """Validate Origin/Host and custom header for cookie-authenticated state-changing requests."""
    if request.method not in {'POST', 'PUT', 'PATCH', 'DELETE'}:
        return True
    # Requests carrying an explicit Bearer token are immune to cookie CSRF
    if request.headers.get('Authorization', '').startswith('Bearer '):
        return True
    origin = request.headers.get('Origin', '').rstrip('/')
    if origin:
        expected_host = request.headers.get('X-Forwarded-Host') or request.host
        parsed_origin = urlparse(origin)
        if parsed_origin.netloc == expected_host or origin in ALLOWED_ORIGINS:
            return True
        return False
    # Fall back to requiring a non-simple header for non-Origin requests
    if request.headers.get('X-Requested-With') == 'XMLHttpRequest':
        return True
    return request.path in {'/api/auth/login', '/api/auth/register', '/api/extension/login', '/api/contact'}


def require_auth(fn: Callable[..., Any]) -> Callable[..., Any]:
    @functools.wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        user, auth_source = get_current_user()
        if not user:
            return jsonify({'success': False, 'error': 'يجب تسجيل الدخول للوصول إلى هذا المورد.'}), 401
        if auth_source == 'session' and not _is_csrf_safe():
            return jsonify({'success': False, 'error': 'تم رفض الطلب لأسباب أمنية (تحقق CSRF).'}), 403
        request.current_user = user  # type: ignore[attr-defined]
        request.auth_source = auth_source  # type: ignore[attr-defined]
        return fn(*args, **kwargs)
    return wrapper


def require_admin(fn: Callable[..., Any]) -> Callable[..., Any]:
    @functools.wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        user, auth_source = get_current_user()
        if not user:
            return jsonify({'success': False, 'error': 'يجب تسجيل الدخول أولاً.'}), 401
        if user.get('role') != 'admin':
            return jsonify({'success': False, 'error': 'غير مصرح. هذه العملية مخصصة للمشرفين فقط.'}), 403
        if auth_source == 'session' and not _is_csrf_safe():
            return jsonify({'success': False, 'error': 'تم رفض الطلب لأسباب أمنية (تحقق CSRF).'}), 403
        request.current_user = user  # type: ignore[attr-defined]
        request.auth_source = auth_source  # type: ignore[attr-defined]
        return fn(*args, **kwargs)
    return wrapper


# ==============================================================================
# 5. SECURITY HEADERS, CSP & SCOPED CORS
# ==============================================================================

def _is_origin_allowed(origin: str) -> bool:
    if not origin:
        return False
    normalized = origin.rstrip('/')
    if normalized in ALLOWED_ORIGINS:
        return True
    # Allow browser extension origins strictly on /api/extension/* Bearer-token routes
    if request.path.startswith('/api/extension/') and normalized.startswith(('chrome-extension://', 'moz-extension://')):
        return True
    return False


@app.after_request
def apply_security_headers(response: Response) -> Response:
    # Scoped CORS (never wildcard '*' on authenticated routes)
    if request.path.startswith('/api/'):
        origin = request.headers.get('Origin', '').rstrip('/')
        if _is_origin_allowed(origin):
            response.headers['Access-Control-Allow-Origin'] = origin
            response.headers['Vary'] = 'Origin'
            response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
            response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With'
            if not request.path.startswith('/api/extension/'):
                response.headers['Access-Control-Allow-Credentials'] = 'true'
            response.headers['Access-Control-Max-Age'] = '86400'
        response.headers['Cache-Control'] = 'no-store'

    # Baseline HTTP security headers
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
    response.headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=(), payment=()'

    # Content Security Policy isolating private vault views from untrusted third-party scripts
    connect_sources = ["'self'", 'https://formsubmit.co']
    if not IS_PRODUCTION:
        connect_sources.extend(['http://localhost:5000', 'http://127.0.0.1:5000'])
    csp = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: https:; "
        "font-src 'self' data:; "
        f"connect-src {' '.join(connect_sources)}; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "form-action 'self'"
    )
    response.headers['Content-Security-Policy'] = csp

    if IS_PRODUCTION:
        response.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'

    return response


# ==============================================================================
# 6. PUBLIC & SEO ROUTES
# ==============================================================================

@app.route('/api/<path:subpath>', methods=['OPTIONS'])
def api_preflight(subpath: str) -> tuple[str, int]:
    return ('', 204)


@app.route('/api/health', methods=['GET'])
def api_health() -> Response:
    return jsonify({
        'status': 'ok',
        'service': SITE_NAME,
        'env': APP_ENV,
        'timestamp': int(time.time()),
    })


@app.route('/robots.txt', methods=['GET'])
def robots_txt() -> Response:
    body = f'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: {SITE_URL}/sitemap.xml\n'
    return Response(body, status=200, mimetype='text/plain; charset=utf-8')


@app.route('/sitemap.xml', methods=['GET'])
def sitemap_xml() -> Response:
    urls = [
        f'{SITE_URL}/',
        f'{SITE_URL}/blog',
        f'{SITE_URL}/about',
        f'{SITE_URL}/privacy',
        f'{SITE_URL}/terms',
        f'{SITE_URL}/contact',
        f'{SITE_URL}/extension',
    ] + [f'{SITE_URL}/article/{slug}' for slug in DEFAULT_ARTICLE_SLUGS]
    entries = '\n'.join(
        f'  <url>\n    <loc>{url}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>'
        for url in urls
    )
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f'{entries}\n'
        '</urlset>\n'
    )
    return Response(xml, status=200, mimetype='application/xml; charset=utf-8')


# ==============================================================================
# 7. AUTHENTICATION & ACCOUNT REST API
# ==============================================================================

@app.route('/api/auth/me', methods=['GET'])
def api_auth_me() -> Response:
    user, _ = get_current_user()
    if not user:
        return jsonify({'authenticated': False, 'user': None}), 200
    return jsonify({'authenticated': True, 'user': user}), 200


@app.route('/api/auth/register', methods=['POST'])
def api_auth_register() -> tuple[Response, int]:
    if not _is_csrf_safe():
        return jsonify({'success': False, 'error': 'تم رفض الطلب لأسباب أمنية.'}), 403
    data = request.get_json(silent=True) or {}
    username = str(data.get('username') or '').strip()
    password = str(data.get('password') or '')
    email = str(data.get('email') or '').strip()

    if not USERNAME_PATTERN.match(username):
        return jsonify({
            'success': False,
            'error': 'اسم المستخدم يجب أن يكون بين 3 و32 حرفاً (أحرف إنجليزية، أرقام، _ . - بدون مسافات).',
        }), 400
    if len(password) < 8:
        return jsonify({'success': False, 'error': 'كلمة المرور الرئيسية يجب أن تكون 8 أحرف على الأقل.'}), 400
    if email and not EMAIL_PATTERN.match(email):
        return jsonify({'success': False, 'error': 'صيغة البريد الإلكتروني غير صحيحة.'}), 400

    password_hash = generate_password_hash(password)
    conn = get_db()
    try:
        # Always assign least-privilege 'user' role regardless of client input
        conn.insert_returning_id(
            "INSERT INTO users (username, password_hash, email, role, created_at) VALUES (?, ?, ?, 'user', ?)",
            (username, password_hash, email, _utc_now_iso()),
        )
        conn.commit()
    except INTEGRITY_ERRORS:
        try:
            conn.rollback()
        except Exception:
            pass
        return jsonify({'success': False, 'error': 'اسم المستخدم مستخدم بالفعل.'}), 409
    finally:
        conn.close()

    return jsonify({'success': True, 'message': 'تم إنشاء الحساب بنجاح! يمكنك تسجيل الدخول الآن.'}), 201


@app.route('/api/auth/login', methods=['POST'])
def api_auth_login() -> tuple[Response, int]:
    if not _is_csrf_safe():
        return jsonify({'success': False, 'error': 'تم رفض الطلب لأسباب أمنية.'}), 403
    client_ip = request.headers.get('X-Forwarded-For', request.remote_addr or 'unknown').split(',')[0].strip()
    if not _check_rate_limit(f'login:{client_ip}'):
        return jsonify({'success': False, 'error': 'محاولات دخول كثيرة. يرجى الانتظار بضع دقائق.'}), 429

    data = request.get_json(silent=True) or {}
    username = str(data.get('username') or '').strip()
    password = str(data.get('password') or '')

    if not username or not password:
        return jsonify({'success': False, 'error': 'يرجى إدخال اسم المستخدم وكلمة المرور.'}), 400

    conn = get_db()
    try:
        row = conn.execute(
            'SELECT id, username, password_hash, email, role, token_version, created_at '
            'FROM users WHERE lower(username)=lower(?)',
            (username,),
        ).fetchone()
    finally:
        conn.close()

    if not row or not check_password_hash(row['password_hash'], password):
        return jsonify({'success': False, 'error': 'اسم المستخدم أو كلمة المرور غير صحيحة.'}), 401

    _clear_rate_limit(f'login:{client_ip}')
    session.clear()
    session.permanent = True
    session['user_id'] = row['id']
    session['token_version'] = row['token_version']
    session['last_active'] = time.time()

    return jsonify({
        'success': True,
        'user': _serialize_user(row),
        'message': f'مرحباً {row["username"]}! تم تسجيل دخولك بنجاح.',
    }), 200


@app.route('/api/auth/logout', methods=['POST'])
@require_auth
def api_auth_logout() -> Response:
    session.clear()
    return jsonify({'success': True, 'message': 'تم تسجيل الخروج بنجاح.'})


@app.route('/api/auth/profile', methods=['PUT'])
@require_auth
def api_auth_update_profile() -> tuple[Response, int]:
    current_user = request.current_user  # type: ignore[attr-defined]
    data = request.get_json(silent=True) or {}
    email = str(data.get('email') or '').strip()
    if email and not EMAIL_PATTERN.match(email):
        return jsonify({'success': False, 'error': 'صيغة البريد الإلكتروني غير صحيحة.'}), 400

    conn = get_db()
    try:
        conn.execute('UPDATE users SET email=? WHERE id=?', (email, current_user['id']))
        conn.commit()
        row = conn.execute(
            'SELECT id, username, email, role, created_at FROM users WHERE id=?',
            (current_user['id'],),
        ).fetchone()
    finally:
        conn.close()

    return jsonify({
        'success': True,
        'user': _serialize_user(row),
        'message': 'تم تحديث الملف الشخصي بنجاح.',
    }), 200


@app.route('/api/auth/change-password', methods=['POST'])
@require_auth
def api_auth_change_password() -> tuple[Response, int]:
    current_user = request.current_user  # type: ignore[attr-defined]
    data = request.get_json(silent=True) or {}
    current_password = str(data.get('currentPassword') or '')
    new_password = str(data.get('newPassword') or '')

    if len(new_password) < 8:
        return jsonify({'success': False, 'error': 'يجب أن تكون كلمة المرور الجديدة 8 أحرف على الأقل.'}), 400

    conn = get_db()
    try:
        row = conn.execute('SELECT password_hash, token_version FROM users WHERE id=?', (current_user['id'],)).fetchone()
        if not row or not check_password_hash(row['password_hash'], current_password):
            return jsonify({'success': False, 'error': 'كلمة المرور الحالية غير صحيحة.'}), 400

        new_version = int(row['token_version']) + 1
        conn.execute(
            'UPDATE users SET password_hash=?, token_version=? WHERE id=?',
            (generate_password_hash(new_password), new_version, current_user['id']),
        )
        conn.commit()
        session['token_version'] = new_version
    finally:
        conn.close()

    return jsonify({
        'success': True,
        'message': 'تم تحديث كلمة المرور الرئيسية وإلغاء جميع رموز الإضافات القديمة بنجاح.',
    }), 200


@app.route('/api/auth/account', methods=['DELETE'])
@require_auth
def api_auth_delete_account() -> Response:
    current_user = request.current_user  # type: ignore[attr-defined]
    conn = get_db()
    try:
        conn.execute('DELETE FROM app_accounts WHERE user_id=?', (current_user['id'],))
        conn.execute('DELETE FROM users WHERE id=?', (current_user['id'],))
        conn.commit()
    finally:
        conn.close()
    session.clear()
    return jsonify({'success': True, 'message': 'تم حذف حسابك وجميع بياناتك نهائياً.'})


# ==============================================================================
# 8. VAULT ACCOUNTS REST API (STRICTLY OWNER-SCOPED)
# ==============================================================================

@app.route('/api/accounts', methods=['GET'])
@require_auth
def api_list_accounts() -> Response:
    current_user = request.current_user  # type: ignore[attr-defined]
    category = request.args.get('category', '').strip()
    conn = get_db()
    try:
        if category in VALID_ACCOUNT_TYPES:
            rows = conn.execute(
                'SELECT * FROM app_accounts WHERE user_id=? AND account_type=? ORDER BY id DESC',
                (current_user['id'], category),
            ).fetchall()
        else:
            rows = conn.execute(
                'SELECT * FROM app_accounts WHERE user_id=? ORDER BY id DESC',
                (current_user['id'],),
            ).fetchall()
    finally:
        conn.close()

    return jsonify({
        'success': True,
        'accounts': [_serialize_account_metadata(r) for r in rows],
    })


@app.route('/api/accounts', methods=['POST'])
@require_auth
def api_create_account() -> tuple[Response, int]:
    current_user = request.current_user  # type: ignore[attr-defined]
    data = request.get_json(silent=True) or {}
    account_type = str(data.get('accountType') or '').strip()
    app_name = str(data.get('appName') or '').strip()[:120]
    app_username = str(data.get('appUsername') or '').strip()[:120]
    email = str(data.get('email') or '').strip()[:180]
    app_url = _sanitize_url(str(data.get('appUrl') or ''))
    plain_password = str(data.get('password') or '')
    remind_6_months = 1 if data.get('remind6Months') else 0

    if account_type not in VALID_ACCOUNT_TYPES:
        return jsonify({'success': False, 'error': 'نوع الحساب غير صالح.'}), 400
    if not plain_password:
        return jsonify({'success': False, 'error': 'كلمة المرور مطلوبة.'}), 400
    if email and not EMAIL_PATTERN.match(email):
        return jsonify({'success': False, 'error': 'صيغة البريد الإلكتروني غير صحيحة.'}), 400

    now_iso = _utc_now_iso()
    enc_password = encrypt_password(plain_password)

    conn = get_db()
    try:
        new_id = conn.insert_returning_id(
            'INSERT INTO app_accounts '
            '(user_id, account_type, app_name, app_username, email, password, app_url, remind_6_months, created_at, password_updated_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (
                current_user['id'],
                account_type,
                app_name,
                app_username,
                email,
                enc_password,
                app_url,
                remind_6_months,
                now_iso,
                now_iso,
            ),
        )
        conn.commit()
        row = conn.execute(
            'SELECT * FROM app_accounts WHERE id=? AND user_id=?',
            (new_id, current_user['id']),
        ).fetchone()
    finally:
        conn.close()

    return jsonify({
        'success': True,
        'account': _serialize_account_metadata(row),
        'message': 'تم حفظ الحساب وتشفير كلمة المرور بنجاح.',
    }), 201


@app.route('/api/accounts/<int:item_id>', methods=['GET'])
@require_auth
def api_get_account(item_id: int) -> tuple[Response, int]:
    current_user = request.current_user  # type: ignore[attr-defined]
    conn = get_db()
    try:
        row = conn.execute(
            'SELECT * FROM app_accounts WHERE id=? AND user_id=?',
            (item_id, current_user['id']),
        ).fetchone()
    finally:
        conn.close()

    if not row:
        return jsonify({'success': False, 'error': 'الحساب غير موجود.'}), 404

    payload = _serialize_account_metadata(row)
    return jsonify({'success': True, 'account': payload}), 200


@app.route('/api/accounts/<int:item_id>/reveal', methods=['POST'])
@require_auth
def api_reveal_password(item_id: int) -> tuple[Response, int]:
    current_user = request.current_user  # type: ignore[attr-defined]
    conn = get_db()
    try:
        row = conn.execute(
            'SELECT password FROM app_accounts WHERE id=? AND user_id=?',
            (item_id, current_user['id']),
        ).fetchone()
    finally:
        conn.close()

    if not row:
        return jsonify({'success': False, 'error': 'الحساب غير موجود.'}), 404

    plain = decrypt_password(row['password'])
    if not plain and row['password']:
        return jsonify({'success': False, 'error': 'تعذر فك تشفير كلمة المرور. تحقق من مفتاح التشفير في الخادم.'}), 500
    return jsonify({'success': True, 'password': plain}), 200


@app.route('/api/accounts/<int:item_id>', methods=['PUT'])
@require_auth
def api_update_account(item_id: int) -> tuple[Response, int]:
    current_user = request.current_user  # type: ignore[attr-defined]
    data = request.get_json(silent=True) or {}

    conn = get_db()
    try:
        existing = conn.execute(
            'SELECT * FROM app_accounts WHERE id=? AND user_id=?',
            (item_id, current_user['id']),
        ).fetchone()
        if not existing:
            return jsonify({'success': False, 'error': 'الحساب غير موجود.'}), 404

        app_name = str(data.get('appName', existing['app_name']) or '').strip()[:120]
        app_username = str(data.get('appUsername', existing['app_username']) or '').strip()[:120]
        email = str(data.get('email', existing['email']) or '').strip()[:180]
        app_url = _sanitize_url(str(data.get('appUrl', existing['app_url']) or ''))
        remind_6_months = 1 if data.get('remind6Months', bool(existing['remind_6_months'])) else 0
        if email and not EMAIL_PATTERN.match(email):
            return jsonify({'success': False, 'error': 'صيغة البريد الإلكتروني غير صحيحة.'}), 400

        new_password_raw = data.get('password')
        if new_password_raw is not None and str(new_password_raw) != '':
            enc_password = encrypt_password(str(new_password_raw))
            password_updated_at = _utc_now_iso()
        else:
            enc_password = existing['password']
            password_updated_at = existing['password_updated_at'] or existing['created_at']

        conn.execute(
            'UPDATE app_accounts SET app_name=?, app_username=?, email=?, app_url=?, password=?, '
            'remind_6_months=?, password_updated_at=? WHERE id=? AND user_id=?',
            (
                app_name,
                app_username,
                email,
                app_url,
                enc_password,
                remind_6_months,
                password_updated_at,
                item_id,
                current_user['id'],
            ),
        )
        conn.commit()
        updated = conn.execute(
            'SELECT * FROM app_accounts WHERE id=? AND user_id=?',
            (item_id, current_user['id']),
        ).fetchone()
    finally:
        conn.close()

    return jsonify({
        'success': True,
        'account': _serialize_account_metadata(updated),
        'message': 'تم تحديث بيانات الحساب بنجاح.',
    }), 200


@app.route('/api/accounts/<int:item_id>', methods=['DELETE'])
@require_auth
def api_delete_account(item_id: int) -> tuple[Response, int]:
    current_user = request.current_user  # type: ignore[attr-defined]
    conn = get_db()
    try:
        cur = conn.execute(
            'DELETE FROM app_accounts WHERE id=? AND user_id=?',
            (item_id, current_user['id']),
        )
        conn.commit()
        deleted = cur.rowcount
    finally:
        conn.close()

    if deleted == 0:
        return jsonify({'success': False, 'error': 'الحساب غير موجود.'}), 404
    return jsonify({'success': True, 'message': 'تم حذف الحساب بنجاح.'}), 200


# ==============================================================================
# 9. CONTACT MESSAGES API (honest error handling + SQLite persistence)
# ==============================================================================

@app.route('/api/contact', methods=['POST'])
def api_contact() -> tuple[Response, int]:
    data = request.get_json(silent=True) or {}
    name = str(data.get('name') or '').strip()[:120]
    email = str(data.get('email') or '').strip()[:180]
    category = str(data.get('category') or 'استفسار عام').strip()[:80]
    subject = str(data.get('subject') or '').strip()[:160]
    message = str(data.get('message') or '').strip()[:4000]

    if not name or not email or not subject or not message:
        return jsonify({'success': False, 'error': 'يرجى تعبئة جميع الحقول المطلوبة.'}), 400
    if not EMAIL_PATTERN.match(email):
        return jsonify({'success': False, 'error': 'صيغة البريد الإلكتروني غير صحيحة.'}), 400

    created_at = _utc_now_iso()
    conn = get_db()
    try:
        msg_id = conn.insert_returning_id(
            'INSERT INTO contact_messages (name, email, category, subject, message, is_read, created_at) '
            'VALUES (?, ?, ?, ?, ?, 0, ?)',
            (name, email, category, subject, message, created_at),
        )
        conn.commit()
    finally:
        conn.close()

    email_relayed = False
    if ENABLE_FORMSUBMIT_RELAY and CONTACT_EMAIL:
        try:
            payload = json.dumps({
                'name': name,
                'email': email,
                'category': category,
                '_subject': f'[{SITE_NAME}] {category}: {subject}',
                'message': message,
                '_replyto': email,
            }).encode('utf-8')
            req = urllib.request.Request(
                f'https://formsubmit.co/ajax/{CONTACT_EMAIL}',
                data=payload,
                headers={'Content-Type': 'application/json', 'Accept': 'application/json'},
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                email_relayed = 200 <= resp.status < 300
        except (urllib.error.URLError, OSError, TimeoutError):
            email_relayed = False

    return jsonify({
        'success': True,
        'id': msg_id,
        'emailRelayed': email_relayed,
        'createdAt': created_at,
        'message': (
            'تم استلام رسالتك وحفظها بنجاح وإرسال إشعار بالبريد.'
            if email_relayed
            else 'تم حفظ رسالتك في صندوق الإدارة بنجاح. (لم يُفعَّل الإرسال البريدي الخارجي حالياً).'
        ),
    }), 201


# ==============================================================================
# 10. ADMIN REST API (strictly server-side enforced, ZERO password access)
# ==============================================================================

@app.route('/api/admin/users', methods=['GET'])
@require_admin
def api_admin_users() -> Response:
    """Return non-sensitive user metadata and account counts ONLY. Never returns hashes or vault data."""
    conn = get_db()
    try:
        rows = conn.execute(
            'SELECT u.id, u.username, u.email, u.role, u.created_at, '
            'COUNT(a.id) AS accounts_count '
            'FROM users u '
            'LEFT JOIN app_accounts a ON a.user_id = u.id '
            'GROUP BY u.id, u.username, u.email, u.role, u.created_at '
            'ORDER BY u.id DESC'
        ).fetchall()
        total_accounts_row = conn.execute('SELECT COUNT(*) AS total FROM app_accounts').fetchone()
    finally:
        conn.close()

    users = [
        {
            'id': r['id'],
            'username': r['username'],
            'email': r['email'] or '',
            'role': r['role'] or 'user',
            'createdAt': r['created_at'] or '',
            'accountsCount': int(r['accounts_count']),
        }
        for r in rows
    ]
    return jsonify({
        'success': True,
        'users': users,
        'totalAccounts': int(total_accounts_row['total'] if total_accounts_row else 0),
    })


@app.route('/api/admin/users/<int:target_user_id>', methods=['DELETE'])
@require_admin
def api_admin_delete_user(target_user_id: int) -> tuple[Response, int]:
    current_user = request.current_user  # type: ignore[attr-defined]
    if target_user_id == current_user['id']:
        return jsonify({'success': False, 'error': 'لا يمكن للمشرف حذف حسابه الخاص من لوحة الإدارة.'}), 400

    conn = get_db()
    try:
        target = conn.execute('SELECT id, role FROM users WHERE id=?', (target_user_id,)).fetchone()
        if not target:
            return jsonify({'success': False, 'error': 'المستخدم غير موجود.'}), 404
        if target['role'] == 'admin':
            return jsonify({'success': False, 'error': 'لا يمكن حذف حساب مشرف آخر.'}), 403
        conn.execute('DELETE FROM app_accounts WHERE user_id=?', (target_user_id,))
        conn.execute('DELETE FROM users WHERE id=?', (target_user_id,))
        conn.commit()
    finally:
        conn.close()

    return jsonify({'success': True, 'message': 'تم حذف المستخدم وبياناته بنجاح.'}), 200


@app.route('/api/admin/messages', methods=['GET'])
@require_admin
def api_admin_messages() -> Response:
    conn = get_db()
    try:
        rows = conn.execute('SELECT * FROM contact_messages ORDER BY id DESC').fetchall()
    finally:
        conn.close()

    messages = [
        {
            'id': str(r['id']),
            'name': r['name'],
            'email': r['email'],
            'category': r['category'],
            'subject': r['subject'],
            'message': r['message'],
            'read': bool(r['is_read']),
            'createdAt': r['created_at'],
        }
        for r in rows
    ]
    return jsonify({'success': True, 'messages': messages})


@app.route('/api/admin/messages/<int:msg_id>/read', methods=['PATCH'])
@require_admin
def api_admin_mark_message_read(msg_id: int) -> tuple[Response, int]:
    conn = get_db()
    try:
        cur = conn.execute('UPDATE contact_messages SET is_read=1 WHERE id=?', (msg_id,))
        conn.commit()
        updated = cur.rowcount
    finally:
        conn.close()
    if updated == 0:
        return jsonify({'success': False, 'error': 'الرسالة غير موجودة.'}), 404
    return jsonify({'success': True}), 200


@app.route('/api/admin/messages/<int:msg_id>', methods=['DELETE'])
@require_admin
def api_admin_delete_message(msg_id: int) -> tuple[Response, int]:
    conn = get_db()
    try:
        cur = conn.execute('DELETE FROM contact_messages WHERE id=?', (msg_id,))
        conn.commit()
        deleted = cur.rowcount
    finally:
        conn.close()
    if deleted == 0:
        return jsonify({'success': False, 'error': 'الرسالة غير موجودة.'}), 404
    return jsonify({'success': True, 'message': 'تم حذف الرسالة بنجاح.'}), 200


# ==============================================================================
# 11. BROWSER EXTENSION REST API (Bearer token auth, strict owner scoping)
# ==============================================================================

@app.route('/api/extension/status', methods=['GET'])
def api_extension_status() -> Response:
    user, _ = get_current_user()
    return jsonify({
        'status': 'online',
        'site_name': SITE_NAME,
        'authenticated': bool(user),
        'user': user,
        'time': int(time.time()),
    })


@app.route('/api/extension/login', methods=['POST'])
def api_extension_login() -> tuple[Response, int]:
    client_ip = request.headers.get('X-Forwarded-For', request.remote_addr or 'unknown').split(',')[0].strip()
    if not _check_rate_limit(f'ext_login:{client_ip}'):
        return jsonify({'success': False, 'error': 'محاولات دخول كثيرة. يرجى الانتظار.'}), 429

    data = request.get_json(silent=True) or {}
    username = str(data.get('username') or '').strip()
    password = str(data.get('password') or '')
    if not username or not password:
        return jsonify({'success': False, 'error': 'يرجى إدخال اسم المستخدم وكلمة المرور.'}), 400

    conn = get_db()
    try:
        row = conn.execute(
            'SELECT id, username, password_hash, email, role, token_version, created_at '
            'FROM users WHERE lower(username)=lower(?)',
            (username,),
        ).fetchone()
    finally:
        conn.close()

    if row and check_password_hash(row['password_hash'], password):
        _clear_rate_limit(f'ext_login:{client_ip}')
        token = make_extension_token(row['id'], int(row['token_version']))
        return jsonify({
            'success': True,
            'token': token,
            'user': _serialize_user(row),
            'message': 'تم تسجيل الدخول بنجاح.',
        }), 200

    return jsonify({'success': False, 'error': 'اسم المستخدم أو كلمة المرور غير صحيحة.'}), 401


@app.route('/api/extension/verify', methods=['GET'])
@require_auth
def api_extension_verify() -> Response:
    return jsonify({'success': True, 'user': request.current_user})  # type: ignore[attr-defined]


@app.route('/api/extension/match', methods=['GET'])
@require_auth
def api_extension_match() -> Response:
    user = request.current_user  # type: ignore[attr-defined]
    raw_url = request.args.get('url', '')
    domain = extract_domain(raw_url) or extract_domain(request.args.get('domain', ''))
    if not domain:
        return jsonify({'success': True, 'domain': '', 'matches_count': 0, 'accounts': []})

    domain_core = domain.split('.')[0] if '.' in domain else domain
    conn = get_db()
    try:
        rows = conn.execute(
            'SELECT id, app_name, account_type, app_username, email, password, app_url '
            'FROM app_accounts WHERE user_id=?',
            (user['id'],),
        ).fetchall()
    finally:
        conn.close()

    results = []
    for r in rows:
        stored_domain = extract_domain(r['app_url'] or '')
        name_str = (r['app_name'] or '').lower()
        is_match = False
        if stored_domain and (stored_domain == domain or domain.endswith('.' + stored_domain)):
            is_match = True
        elif domain in name_str or (len(domain_core) >= 4 and hmac.compare_digest(name_str, domain_core)):
            is_match = True

        if is_match:
            results.append({
                'id': r['id'],
                'app_name': r['app_name'] or domain,
                'account_type': r['account_type'] or 'موقع',
                'app_username': r['app_username'] or '',
                'email': r['email'] or '',
                'password': decrypt_password(r['password']),
                'app_url': r['app_url'] or '',
            })

    return jsonify({
        'success': True,
        'domain': domain,
        'matches_count': len(results),
        'accounts': results,
    })


@app.route('/api/extension/accounts', methods=['GET'])
@require_auth
def api_extension_accounts() -> Response:
    user = request.current_user  # type: ignore[attr-defined]
    q = (request.args.get('q') or '').lower().strip()
    conn = get_db()
    try:
        rows = conn.execute(
            'SELECT id, app_name, account_type, app_username, email, app_url '
            'FROM app_accounts WHERE user_id=? ORDER BY id DESC',
            (user['id'],),
        ).fetchall()
    finally:
        conn.close()

    accounts = []
    for r in rows:
        name_str = (r['app_name'] or '').lower()
        uname_str = (r['app_username'] or '').lower()
        email_str = (r['email'] or '').lower()
        if q and q not in name_str and q not in uname_str and q not in email_str:
            continue
        accounts.append({
            'id': r['id'],
            'app_name': r['app_name'] or 'بدون اسم',
            'account_type': r['account_type'] or 'موقع',
            'app_username': r['app_username'] or '',
            'email': r['email'] or '',
            'app_url': r['app_url'] or '',
        })

    return jsonify({'success': True, 'count': len(accounts), 'accounts': accounts})


@app.route('/api/extension/save', methods=['POST'])
@require_auth
def api_extension_save() -> tuple[Response, int]:
    user = request.current_user  # type: ignore[attr-defined]
    data = request.get_json(silent=True) or {}
    app_name = str(data.get('app_name') or '').strip()[:120]
    raw_url = _sanitize_url(str(data.get('url') or ''))
    app_username = str(data.get('app_username') or '').strip()[:120]
    email = str(data.get('email') or '').strip()[:180]
    password = str(data.get('password') or '')
    account_type = str(data.get('account_type') or 'موقع').strip()
    if account_type not in VALID_ACCOUNT_TYPES:
        account_type = 'موقع'

    if not password:
        return jsonify({'success': False, 'error': 'كلمة المرور مطلوبة.'}), 400

    domain = extract_domain(raw_url)
    if not app_name:
        app_name = domain.capitalize() if domain else 'موقع غير معروف'

    enc_pass = encrypt_password(password)
    now_iso = _utc_now_iso()

    conn = get_db()
    try:
        existing = None
        # Match strictly only on non-empty identifier values to prevent overwriting unrelated accounts
        if app_username:
            existing = conn.execute(
                'SELECT id FROM app_accounts '
                'WHERE user_id=? AND lower(app_name)=lower(?) AND lower(app_username)=lower(?)',
                (user['id'], app_name, app_username),
            ).fetchone()
        elif email:
            existing = conn.execute(
                'SELECT id FROM app_accounts '
                'WHERE user_id=? AND lower(app_name)=lower(?) AND lower(email)=lower(?)',
                (user['id'], app_name, email),
            ).fetchone()

        if existing:
            acc_id = existing['id']
            conn.execute(
                'UPDATE app_accounts SET password=?, app_username=?, email=?, app_url=?, app_name=?, '
                'password_updated_at=? WHERE id=? AND user_id=?',
                (enc_pass, app_username, email, raw_url, app_name, now_iso, acc_id, user['id']),
            )
            conn.commit()
            return jsonify({
                'success': True,
                'action': 'updated',
                'id': acc_id,
                'app_name': app_name,
                'message': f'تم تحديث كلمة المرور لـ {app_name} بنجاح.',
            }), 200

        new_id = conn.insert_returning_id(
            'INSERT INTO app_accounts '
            '(user_id, account_type, app_name, app_username, email, password, app_url, created_at, password_updated_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (user['id'], account_type, app_name, app_username, email, enc_pass, raw_url, now_iso, now_iso),
        )
        conn.commit()
    finally:
        conn.close()

    return jsonify({
        'success': True,
        'action': 'created',
        'id': new_id,
        'app_name': app_name,
        'message': f'تم حفظ بيانات الدخول لـ {app_name} بنجاح.',
    }), 201


# ==============================================================================
# 12. STATIC REACT SPA SERVING (Unified Single-Service Deployment)
# ==============================================================================

@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve_spa(path: str) -> Response:
    if path.startswith('api/'):
        return jsonify({'success': False, 'error': 'المسار غير موجود.'}), 404  # type: ignore[return-value]

    if not DIST_DIR.is_dir():
        return jsonify({
            'status': 'api_only',
            'message': 'واجهة React غير مبنية بعد. شغّل npm run build لخدمة الواجهة الموحدة.',
        }), 200  # type: ignore[return-value]

    if path:
        candidate = (DIST_DIR / path).resolve()
        if str(candidate).startswith(str(DIST_DIR) + os.sep) and candidate.is_file():
            return send_from_directory(str(DIST_DIR), path)

    return send_from_directory(str(DIST_DIR), 'index.html')


if __name__ == '__main__':
    port = int(os.environ.get('PORT', '5000'))
    app.run(host='0.0.0.0', port=port, debug=not IS_PRODUCTION)

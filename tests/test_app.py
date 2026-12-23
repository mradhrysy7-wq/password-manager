"""
اختبارات وحدة وتكامل للخادم الخلفي (app.py) — مدير الحسابات الشامل.
تشغيل الاختبارات:
    pip install -r requirements.txt
    python3 -m unittest discover -s tests -v
"""
import importlib
import os
import tempfile
import unittest

from cryptography.fernet import Fernet


class PasswordManagerApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmpdir = tempfile.TemporaryDirectory()
        cls.db_path = os.path.join(cls._tmpdir.name, 'test_vault.db')
        os.environ['APP_ENV'] = 'testing'
        os.environ.pop('DATABASE_URL', None)
        os.environ['SECRET_KEY'] = 'test-secret-key-for-unit-tests-only-1234567890'
        os.environ['ENCRYPTION_KEY'] = Fernet.generate_key().decode('utf-8')
        os.environ['DATABASE_PATH'] = cls.db_path
        os.environ['ADMIN_USERNAME'] = 'admin_tester'
        os.environ['ADMIN_PASSWORD'] = 'AdminStrongPass!2026'
        os.environ['ENABLE_FORMSUBMIT_RELAY'] = 'false'

        import app as backend_app
        cls.backend = importlib.reload(backend_app)

    @classmethod
    def tearDownClass(cls) -> None:
        cls._tmpdir.cleanup()

    def setUp(self) -> None:
        conn = self.backend.get_db()
        try:
            conn.execute('DELETE FROM app_accounts')
            conn.execute('DELETE FROM contact_messages')
            conn.execute("DELETE FROM users WHERE username != 'admin_tester'")
            conn.commit()
        finally:
            conn.close()
        self.backend._LOGIN_ATTEMPTS.clear()

    def _new_client(self):
        return self.backend.app.test_client()

    def _register_and_login(self, client, username: str, password: str, email: str = ''):
        reg = client.post(
            '/api/auth/register',
            json={'username': username, 'password': password, 'email': email},
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(reg.status_code, 201, reg.get_data(as_text=True))
        login = client.post(
            '/api/auth/login',
            json={'username': username, 'password': password},
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(login.status_code, 200, login.get_data(as_text=True))
        return login.get_json()['user']

    def test_encryption_roundtrip(self) -> None:
        secret_value = 'P@ssw0rd!عربي#2026'
        encrypted = self.backend.encrypt_password(secret_value)
        self.assertNotEqual(encrypted, secret_value)
        self.assertNotIn(secret_value, encrypted)
        self.assertEqual(self.backend.decrypt_password(encrypted), secret_value)
        self.assertEqual(self.backend.decrypt_password('corrupted-token'), '')

    def test_password_is_hashed_not_plaintext(self) -> None:
        client = self._new_client()
        raw_pw = 'MyMasterPassword!99'
        self._register_and_login(client, 'alice_hash', raw_pw, 'alice@example.com')

        conn = self.backend.get_db()
        try:
            row = conn.execute(
                'SELECT password_hash, role FROM users WHERE username=?',
                ('alice_hash',),
            ).fetchone()
        finally:
            conn.close()

        self.assertIsNotNone(row)
        self.assertNotEqual(row['password_hash'], raw_pw)
        self.assertNotIn(raw_pw, row['password_hash'])
        self.assertEqual(row['role'], 'user')

    def test_register_ignores_client_supplied_admin_role(self) -> None:
        client = self._new_client()
        resp = client.post(
            '/api/auth/register',
            json={'username': 'mallory', 'password': 'ValidPassword!1', 'role': 'admin'},
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(resp.status_code, 201)
        login = client.post(
            '/api/auth/login',
            json={'username': 'mallory', 'password': 'ValidPassword!1'},
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(login.get_json()['user']['role'], 'user')

    def test_cross_user_vault_isolation(self) -> None:
        alice = self._new_client()
        bob = self._new_client()
        self._register_and_login(alice, 'alice_iso', 'AlicePass!123')
        self._register_and_login(bob, 'bob_iso', 'BobPass!12345')

        create_resp = alice.post(
            '/api/accounts',
            json={
                'accountType': 'موقع',
                'appName': 'GitHub',
                'appUsername': 'alice-dev',
                'email': 'alice@example.com',
                'appUrl': 'https://github.com',
                'password': 'GitHubSecretValue!99',
                'remind6Months': True,
            },
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(create_resp.status_code, 201)
        created = create_resp.get_json()['account']
        self.assertNotIn('password', created)
        self.assertTrue(created['hasPassword'])
        acc_id = created['id']

        # Owner can reveal password
        owner_reveal = alice.post(
            f'/api/accounts/{acc_id}/reveal',
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(owner_reveal.status_code, 200)
        self.assertEqual(owner_reveal.get_json()['password'], 'GitHubSecretValue!99')

        # Another user cannot read, reveal, edit, or delete Alice's account
        self.assertEqual(bob.get(f'/api/accounts/{acc_id}').status_code, 404)
        self.assertEqual(
            bob.post(f'/api/accounts/{acc_id}/reveal', headers={'X-Requested-With': 'XMLHttpRequest'}).status_code,
            404,
        )
        self.assertEqual(
            bob.put(
                f'/api/accounts/{acc_id}',
                json={'appName': 'Hacked'},
                headers={'X-Requested-With': 'XMLHttpRequest'},
            ).status_code,
            404,
        )
        self.assertEqual(
            bob.delete(f'/api/accounts/{acc_id}', headers={'X-Requested-With': 'XMLHttpRequest'}).status_code,
            404,
        )

    def test_admin_rbac_and_no_password_exposure(self) -> None:
        user_client = self._new_client()
        admin_client = self._new_client()
        self._register_and_login(user_client, 'regular_u', 'UserPass!1234', 'user@example.com')

        create_resp = user_client.post(
            '/api/accounts',
            json={
                'accountType': 'بريد',
                'email': 'secret@example.com',
                'password': 'TopSecretEmailPassword!',
            },
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(create_resp.status_code, 201)
        user_account_id = create_resp.get_json()['account']['id']

        # Non-admin denied on admin endpoints
        self.assertEqual(user_client.get('/api/admin/users').status_code, 403)
        self.assertEqual(user_client.get('/api/admin/messages').status_code, 403)

        # Admin login succeeds
        admin_login = admin_client.post(
            '/api/auth/login',
            json={'username': 'admin_tester', 'password': 'AdminStrongPass!2026'},
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(admin_login.status_code, 200)
        self.assertEqual(admin_login.get_json()['user']['role'], 'admin')

        # Admin sees counts and safe metadata ONLY — zero hashes or passwords
        admin_users_resp = admin_client.get('/api/admin/users')
        self.assertEqual(admin_users_resp.status_code, 200)
        body = admin_users_resp.get_json()
        for entry in body['users']:
            self.assertNotIn('password', entry)
            self.assertNotIn('password_hash', entry)
            self.assertNotIn('passwordHash', entry)
        regular_row = next(u for u in body['users'] if u['username'] == 'regular_u')
        self.assertEqual(regular_row['accountsCount'], 1)

        # Admin STILL cannot reveal another user's vault password
        admin_reveal = admin_client.post(
            f'/api/accounts/{user_account_id}/reveal',
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(admin_reveal.status_code, 404)

    def test_csrf_protection_blocks_cross_origin_mutation(self) -> None:
        client = self._new_client()
        self._register_and_login(client, 'csrf_user', 'CsrfPass!1234')

        blocked = client.post(
            '/api/accounts',
            json={'accountType': 'موقع', 'appName': 'Evil', 'password': 'evil'},
            headers={'Origin': 'https://attacker.example'},
        )
        self.assertEqual(blocked.status_code, 403)

    def test_extension_token_revoked_on_password_change(self) -> None:
        web = self._new_client()
        ext = self._new_client()
        self._register_and_login(web, 'ext_user', 'OldMaster!123')

        login_ext = ext.post(
            '/api/extension/login',
            json={'username': 'ext_user', 'password': 'OldMaster!123'},
        )
        self.assertEqual(login_ext.status_code, 200)
        token = login_ext.get_json()['token']
        auth_headers = {'Authorization': f'Bearer {token}'}

        self.assertEqual(ext.get('/api/extension/verify', headers=auth_headers).status_code, 200)

        # Change master password on web session -> increments token_version
        chg = web.post(
            '/api/auth/change-password',
            json={'currentPassword': 'OldMaster!123', 'newPassword': 'NewMaster!456'},
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(chg.status_code, 200)

        # Old extension token is immediately invalidated
        self.assertEqual(ext.get('/api/extension/verify', headers=auth_headers).status_code, 401)

    def test_contact_message_persists_honestly(self) -> None:
        anon = self._new_client()
        resp = anon.post(
            '/api/contact',
            json={
                'name': 'سارة',
                'email': 'sara@example.com',
                'category': 'استفسار عام',
                'subject': 'اختبار التواصل',
                'message': 'هذه رسالة تجريبية.',
            },
            headers={'X-Requested-With': 'XMLHttpRequest'},
        )
        self.assertEqual(resp.status_code, 201)
        data = resp.get_json()
        self.assertTrue(data['success'])
        self.assertFalse(data['emailRelayed'])


if __name__ == '__main__':
    unittest.main()

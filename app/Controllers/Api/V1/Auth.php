<?php

namespace App\Controllers\Api\V1;

use App\Controllers\BaseController;
use App\Models\UserModel;
use App\Models\UserSessionModel;
use CodeIgniter\API\ResponseTrait;

class Auth extends BaseController
{
    use ResponseTrait;

    private function jsonInput(): array
    {
        $data = $this->request->getJSON(true);
        return is_array($data) ? $data : $this->request->getPost();
    }

    private function issueToken(int $userId): string
    {
        $token = bin2hex(random_bytes(32));
        $sessions = new UserSessionModel();

        $sessions->insert([
            'user_id' => $userId,
            'token_hash' => hash('sha256', $token),
            'device_name' => substr((string) ($this->request->getUserAgent()->getPlatform() . ' / ' . $this->request->getUserAgent()->getBrowser()), 0, 150),
            'ip_address' => $this->request->getIPAddress(),
            'user_agent' => substr((string) $this->request->getUserAgent(), 0, 1000),
            'expires_at' => gmdate('Y-m-d H:i:s', time() + 60 * 60 * 24 * 30),
            'last_used_at' => gmdate('Y-m-d H:i:s'),
            'created_at' => gmdate('Y-m-d H:i:s'),
        ]);

        return $token;
    }

    private function userPayload(array $user): array
    {
        $db = db_connect();
        $roles = $db->table('user_roles ur')
            ->select('r.slug')
            ->join('roles r', 'r.id = ur.role_id')
            ->where('ur.user_id', $user['id'])
            ->get()->getResultArray();

        return [
            'id' => (int) $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'roles' => array_column($roles, 'slug'),
        ];
    }

    public function register()
    {
        $data = $this->jsonInput();
        $rules = [
            'name' => 'required|min_length[2]|max_length[150]',
            'email' => 'required|valid_email|max_length[150]',
            'password' => 'required|min_length[8]|max_length[72]',
        ];

        if (! $this->validateData($data, $rules)) {
            return $this->failValidationErrors($this->validator->getErrors());
        }

        $users = new UserModel();
        $email = strtolower(trim($data['email']));
        if ($users->where('email', $email)->first()) {
            return $this->fail('Email sudah terdaftar.', 409);
        }

        $db = db_connect();
        $db->transStart();

        $userId = $users->insert([
            'name' => trim($data['name']),
            'email' => $email,
            'phone' => isset($data['phone']) ? trim($data['phone']) : null,
            'password' => password_hash($data['password'], PASSWORD_DEFAULT),
            'status' => 'active',
            'created_at' => gmdate('Y-m-d H:i:s'),
            'updated_at' => gmdate('Y-m-d H:i:s'),
        ], true);

        $role = $db->table('roles')->where('slug', 'customer')->get()->getRowArray();
        if (! $role) {
            $db->transRollback();
            return $this->failServerError('Role customer belum tersedia.');
        }

        $db->table('user_roles')->insert([
            'user_id' => $userId,
            'role_id' => $role['id'],
            'created_at' => gmdate('Y-m-d H:i:s'),
        ]);

        $db->transComplete();
        if ($db->transStatus() === false) {
            return $this->failServerError('Registrasi gagal disimpan.');
        }

        $user = $users->find($userId);
        $token = $this->issueToken((int) $userId);

        return $this->respondCreated([
            'success' => true,
            'message' => 'Registrasi berhasil.',
            'data' => ['user' => $this->userPayload($user), 'token' => $token],
        ]);
    }

    public function login()
    {
        $data = $this->jsonInput();
        if (empty($data['email']) || empty($data['password'])) {
            return $this->failValidationErrors(['email' => 'Email dan password wajib diisi.']);
        }

        $users = new UserModel();
        $user = $users->where('email', strtolower(trim($data['email'])))->first();

        if (! $user || ! password_verify($data['password'], $user['password'])) {
            return $this->fail('Email atau password salah.', 401);
        }
        if ($user['status'] !== 'active') {
            return $this->fail('Akun tidak aktif. Hubungi administrator.', 403);
        }

        $token = $this->issueToken((int) $user['id']);

        return $this->respond([
            'success' => true,
            'message' => 'Login berhasil.',
            'data' => ['user' => $this->userPayload($user), 'token' => $token],
        ]);
    }

    public function me()
    {
        $user = $this->authenticatedUser();
        if (! $user) {
            return $this->failUnauthorized('Sesi tidak valid atau sudah kedaluwarsa.');
        }

        return $this->respond([
            'success' => true,
            'data' => ['user' => $this->userPayload($user)],
        ]);
    }

    public function logout()
    {
        $token = $this->bearerToken();
        if (! $token) {
            return $this->failUnauthorized('Token tidak ditemukan.');
        }

        $sessions = new UserSessionModel();
        $sessions->where('token_hash', hash('sha256', $token))
            ->where('revoked_at', null)
            ->set(['revoked_at' => gmdate('Y-m-d H:i:s')])
            ->update();

        return $this->respond(['success' => true, 'message' => 'Logout berhasil.']);
    }

    private function bearerToken(): ?string
    {
        $header = $this->request->getHeaderLine('Authorization');
        if (preg_match('/Bearer\s+(.+)/i', $header, $matches)) {
            return trim($matches[1]);
        }
        return null;
    }

    private function authenticatedUser(): ?array
    {
        $token = $this->bearerToken();
        if (! $token) {
            return null;
        }

        $session = (new UserSessionModel())
            ->where('token_hash', hash('sha256', $token))
            ->where('revoked_at', null)
            ->where('expires_at >', gmdate('Y-m-d H:i:s'))
            ->first();

        if (! $session) {
            return null;
        }

        (new UserSessionModel())->update($session['id'], [
            'last_used_at' => gmdate('Y-m-d H:i:s'),
        ]);

        return (new UserModel())->where('status', 'active')->find($session['user_id']);
    }
}

<?php

namespace App\Models;

use CodeIgniter\Model;

class UserSessionModel extends Model
{
    protected $table = 'user_sessions';
    protected $primaryKey = 'id';
    protected $returnType = 'array';
    protected $allowedFields = [
        'user_id', 'token_hash', 'device_name', 'ip_address',
        'user_agent', 'expires_at', 'last_used_at', 'revoked_at', 'created_at',
    ];
    protected $useTimestamps = false;
}

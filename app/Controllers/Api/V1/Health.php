<?php

namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class Health extends ResourceController
{
    public function index()
    {
        return $this->response->setJSON([
            'success' => true,
            'message' => 'Eventra API is running.',
            'data' => [
                'service' => 'eventra-backend',
                'status' => 'ok',
            ],
        ]);
    }
}

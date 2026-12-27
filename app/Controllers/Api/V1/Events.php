<?php

namespace App\Controllers\Api\V1;

use App\Controllers\BaseController;
use CodeIgniter\API\ResponseTrait;

class Events extends BaseController
{
    use ResponseTrait;

    public function index()
    {
        $db = db_connect();
        $builder = $db->table('events e')
            ->select('e.id,e.title,e.slug,e.description,e.organizer_name,e.venue_name,e.address,e.city,e.province,e.start_at,e.end_at,e.status,e.is_featured,c.name AS category_name,c.slug AS category_slug')
            // Keep aggregate expressions and the scalar subquery raw. CI4 otherwise
            // escapes ASC/DESC inside the subquery as if they were column names.
            ->select('MIN(tt.price) AS min_price, SUM(GREATEST(tt.quota-tt.sold_count,0)) AS remaining_quota, (SELECT ei.image_path FROM event_images ei WHERE ei.event_id=e.id ORDER BY ei.is_cover DESC,ei.sort_order ASC,ei.id ASC LIMIT 1) AS image', false)
            ->join('categories c', 'c.id=e.category_id', 'left')
            ->join('ticket_types tt', "tt.event_id=e.id AND tt.status='active'", 'left')
            ->where('e.status', 'published')
            ->where('e.deleted_at', null)
            ->groupBy('e.id')
            ->orderBy('e.is_featured', 'DESC')
            ->orderBy('e.start_at', 'ASC');

        $q = trim((string) $this->request->getGet('q'));
        $category = trim((string) $this->request->getGet('category'));
        if ($q !== '') {
            $builder->groupStart()->like('e.title', $q)->orLike('e.venue_name', $q)->orLike('e.city', $q)->orLike('c.name', $q)->groupEnd();
        }
        if ($category !== '' && strtolower($category) !== 'semua') {
            $builder->groupStart()->where('c.slug', $category)->orWhere('c.name', $category)->groupEnd();
        }

        return $this->respond(['success' => true, 'data' => ['events' => $builder->get()->getResultArray()]]);
    }

    public function show(string $slug)
    {
        $db = db_connect();
        $event = $db->table('events e')
            ->select('e.*,c.name AS category_name,c.slug AS category_slug')
            ->join('categories c', 'c.id=e.category_id', 'left')
            ->where('e.slug', $slug)->where('e.status', 'published')->where('e.deleted_at', null)
            ->get()->getRowArray();
        if (! $event) return $this->failNotFound('Event tidak ditemukan.');

        $event['images'] = $db->table('event_images')->where('event_id', $event['id'])->orderBy('is_cover', 'DESC')->orderBy('sort_order', 'ASC')->get()->getResultArray();
        $event['ticket_types'] = $db->table('ticket_types')->select('id,name,description,price,quota,sold_count,max_per_order,sales_start_at,sales_end_at')
            ->where('event_id', $event['id'])->where('status', 'active')->orderBy('price', 'ASC')->get()->getResultArray();
        return $this->respond(['success' => true, 'data' => ['event' => $event]]);
    }
}

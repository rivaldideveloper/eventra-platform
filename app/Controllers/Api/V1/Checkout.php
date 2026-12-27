<?php

namespace App\Controllers\Api\V1;

use App\Controllers\BaseController;
use App\Models\UserModel;
use App\Models\UserSessionModel;
use CodeIgniter\API\ResponseTrait;

class Checkout extends BaseController
{
    use ResponseTrait;

    private function currentUser(): ?array
    {
        $header = $this->request->getHeaderLine('Authorization');
        if (! preg_match('/Bearer\s+(.+)/i', $header, $matches)) return null;
        $session = (new UserSessionModel())->where('token_hash', hash('sha256', trim($matches[1])))
            ->where('revoked_at', null)->where('expires_at >', gmdate('Y-m-d H:i:s'))->first();
        if (! $session) return null;
        return (new UserModel())->where('status', 'active')->find($session['user_id']);
    }

    private function duitkuConfig(): array
    {
        $merchantCode = trim((string) env('duitku.merchantCode'));
        $apiKey = trim((string) env('duitku.apiKey'));
        if ($merchantCode === '' || $apiKey === '') throw new \RuntimeException('DUITKU_MERCHANT_CODE dan DUITKU_API_KEY belum diatur pada .env backend.');
        if (! function_exists('curl_init')) throw new \RuntimeException('Ekstensi PHP cURL belum aktif.');
        $production = filter_var(env('duitku.isProduction', false), FILTER_VALIDATE_BOOLEAN);
        return [
            'merchantCode' => $merchantCode, 'apiKey' => $apiKey, 'production' => $production,
            'apiBase' => $production ? 'https://api-prod.duitku.com' : 'https://api-sandbox.duitku.com',
            'statusBase' => $production ? 'https://passport.duitku.com' : 'https://sandbox.duitku.com',
        ];
    }

    private function createInvoice(array $order, array $ticket, int $quantity, int $unitPrice, int $fee, int $total): array
    {
        $cfg = $this->duitkuConfig();
        $timestamp = (string) round(microtime(true) * 1000);
        $nameParts = preg_split('/\\s+/', trim($order['buyer_name']), 2) ?: [$order['buyer_name']];
        $frontendUrl = rtrim((string) env('eventra.frontendUrl', 'http://localhost:5173'), '/');
        $items = [[ 'name' => substr($ticket['event_title'] . ' - ' . $ticket['name'], 0, 100), 'price' => $unitPrice, 'quantity' => $quantity ]];
        if ($fee > 0) $items[] = ['name' => 'Biaya layanan Eventra', 'price' => $fee, 'quantity' => 1];
        $payload = [
            'paymentAmount' => $total, 'merchantOrderId' => $order['order_code'],
            'productDetails' => substr($ticket['event_title'] . ' - ' . $ticket['name'], 0, 255),
            'additionalParam' => '', 'merchantUserInfo' => (string) $order['user_id'], 'paymentMethod' => '',
            'customerVaName' => substr($order['buyer_name'], 0, 20), 'email' => $order['buyer_email'], 'phoneNumber' => $order['buyer_phone'],
            'itemDetails' => $items,
            'customerDetail' => [
                'firstName' => $nameParts[0] ?? $order['buyer_name'], 'lastName' => $nameParts[1] ?? '',
                'email' => $order['buyer_email'], 'phoneNumber' => $order['buyer_phone'],
                'merchantCustomerId' => (string) $order['user_id'],
            ],
            'callbackUrl' => site_url('api/v1/checkout/notification'),
            'returnUrl' => $frontendUrl . '/my-tickets?order=' . rawurlencode($order['order_code']),
            'expiryPeriod' => 15,
        ];
        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false) throw new \RuntimeException('Gagal membentuk request Duitku.');
        // Duitku POP V2: HMAC-SHA256(merchantCode + timestamp + SHA256(minified JSON), API key).
        $signature = hash_hmac('sha256', $cfg['merchantCode'] . $timestamp . hash('sha256', $json), $cfg['apiKey']);
        $ch = curl_init($cfg['apiBase'] . '/api/merchant/createInvoice');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true, CURLOPT_POSTFIELDS => $json,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json',
                'x-duitku-merchantcode: ' . $cfg['merchantCode'], 'x-duitku-timestamp: ' . $timestamp,
                'x-duitku-signature-version: 2', 'x-duitku-signature: ' . $signature],
            CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 30,
        ]);
        $body = curl_exec($ch); $http = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE); $error = curl_error($ch); curl_close($ch);
        if ($body === false) throw new \RuntimeException('Koneksi ke Duitku gagal: ' . $error);
        $response = json_decode($body, true);
        if ($http < 200 || $http >= 300 || ! is_array($response)) throw new \RuntimeException('Respons Duitku tidak valid (HTTP ' . $http . ').');
        if (($response['statusCode'] ?? '') !== '00' || empty($response['paymentUrl']) || empty($response['reference']))
            throw new \RuntimeException($response['statusMessage'] ?? 'Duitku tidak mengembalikan URL pembayaran.');
        return $response;
    }

    public function create()
    {
        $user = $this->currentUser();
        if (! $user) return $this->failUnauthorized('Silakan login sebelum memesan tiket.');
        $data = $this->request->getJSON(true) ?? [];
        $ticketTypeId = (int) ($data['ticket_type_id'] ?? 0); $quantity = (int) ($data['quantity'] ?? 0);
        $buyerName = trim((string) ($data['buyer_name'] ?? $user['name']));
        $buyerEmail = trim((string) ($data['buyer_email'] ?? $user['email']));
        $buyerPhone = trim((string) ($data['buyer_phone'] ?? $user['phone'] ?? ''));
        if ($ticketTypeId < 1 || $quantity < 1 || $quantity > 10 || $buyerName === '' || ! filter_var($buyerEmail, FILTER_VALIDATE_EMAIL) || $buyerPhone === '')
            return $this->failValidationErrors(['checkout' => 'Jenis tiket, jumlah (1–10), nama, email valid, dan nomor telepon wajib diisi.']);
        $db = db_connect(); $db->transBegin();
        try {
            $ticket = $db->query('SELECT tt.*,e.id AS event_id,e.title AS event_title,e.status AS event_status,e.sales_start_at AS event_sales_start,e.sales_end_at AS event_sales_end FROM ticket_types tt JOIN events e ON e.id=tt.event_id WHERE tt.id=? FOR UPDATE', [$ticketTypeId])->getRowArray();
            if (! $ticket || $ticket['status'] !== 'active' || $ticket['event_status'] !== 'published') throw new \RuntimeException('Jenis tiket tidak tersedia.');
            $now = date('Y-m-d H:i:s');
            foreach (['sales_start_at', 'event_sales_start'] as $field) if (! empty($ticket[$field]) && $ticket[$field] > $now) throw new \RuntimeException('Penjualan tiket belum dibuka.');
            foreach (['sales_end_at', 'event_sales_end'] as $field) if (! empty($ticket[$field]) && $ticket[$field] < $now) throw new \RuntimeException('Penjualan tiket sudah ditutup.');
            if ($quantity > (int) $ticket['max_per_order']) throw new \RuntimeException('Jumlah tiket melebihi batas pembelian per transaksi.');
            $reserved = (int) $db->table('order_items oi')->selectSum('oi.quantity', 'qty')->join('orders o', 'o.id=oi.order_id')
                ->where('oi.ticket_type_id', $ticketTypeId)->where('o.status', 'pending')->where('o.expires_at >', $now)->get()->getRow('qty');
            $available = (int) $ticket['quota'] - (int) $ticket['sold_count'] - $reserved;
            if ($available < $quantity) throw new \RuntimeException('Kuota tiket tidak mencukupi. Sisa tersedia: ' . max(0, $available));
            $unitPrice = (int) round((float) $ticket['price']); $subtotal = $unitPrice * $quantity;
            $feeRate = (float) env('eventra.serviceFeeRate', 0.05); $feeFixed = (int) env('eventra.serviceFeeFixed', 0);
            $fee = (int) round($subtotal * max(0, $feeRate)) + max(0, $feeFixed); $total = $subtotal + $fee;
            $orderCode = 'EVT-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(5))); $expiresAt = date('Y-m-d H:i:s', time() + 15 * 60);
            $db->table('orders')->insert(['order_code'=>$orderCode,'user_id'=>$user['id'],'buyer_name'=>$buyerName,'buyer_email'=>$buyerEmail,'buyer_phone'=>$buyerPhone,'subtotal'=>$subtotal,'service_fee'=>$fee,'total_amount'=>$total,'status'=>'pending','expires_at'=>$expiresAt,'created_at'=>$now,'updated_at'=>$now]);
            $orderId = (int) $db->insertID();
            $db->table('order_items')->insert(['order_id'=>$orderId,'event_id'=>$ticket['event_id'],'ticket_type_id'=>$ticketTypeId,'ticket_name'=>$ticket['name'],'unit_price'=>$unitPrice,'quantity'=>$quantity,'line_total'=>$subtotal,'created_at'=>$now]);
            $db->transCommit();
        } catch (\Throwable $e) { $db->transRollback(); return $this->fail($e->getMessage(), 422); }
        try {
            $order = $db->table('orders')->where('id', $orderId)->get()->getRowArray();
            $invoice = $this->createInvoice($order, $ticket, $quantity, $unitPrice, $fee, $total);
            $db->table('payments')->insert(['order_id'=>$orderId,'provider'=>'duitku','provider_order_id'=>$orderCode,'transaction_id'=>$invoice['reference'],'redirect_url'=>$invoice['paymentUrl'],'transaction_status'=>'pending','gross_amount'=>$total,'raw_response'=>json_encode($invoice),'created_at'=>date('Y-m-d H:i:s'),'updated_at'=>date('Y-m-d H:i:s')]);
            return $this->respondCreated(['success'=>true,'data'=>['order_code'=>$orderCode,'payment_url'=>$invoice['paymentUrl'],'reference'=>$invoice['reference'],'subtotal'=>$subtotal,'service_fee'=>$fee,'total_amount'=>$total,'expires_at'=>$expiresAt]]);
        } catch (\Throwable $e) {
            $db->table('orders')->where('id',$orderId)->update(['status'=>'cancelled','updated_at'=>date('Y-m-d H:i:s')]);
            return $this->failServerError('Order tersimpan tetapi invoice Duitku gagal dibuat: '.$e->getMessage());
        }
    }

    private function checkDuitkuStatus(string $orderCode): array
    {
        $cfg = $this->duitkuConfig();
        $payload = [
            'merchantCode' => $cfg['merchantCode'],
            'merchantOrderId' => $orderCode,
            'signature' => hash_hmac('sha256', $cfg['merchantCode'] . $orderCode, $cfg['apiKey']),
        ];
        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $ch = curl_init($cfg['statusBase'] . '/webapi/api/merchant/transactionStatus');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $json,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => 20,
        ]);
        $body=curl_exec($ch); $http=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE); $error=curl_error($ch); curl_close($ch);
        if($body===false) throw new \RuntimeException('Gagal memeriksa status Duitku: '.$error);
        $result=json_decode($body,true);
        if($http<200||$http>=300||!is_array($result)) throw new \RuntimeException('Respons status Duitku tidak valid (HTTP '.$http.').');
        return $result;
    }

    public function notification()
    {
        $payload=$this->request->getPost(); if(empty($payload)) $payload=$this->request->getRawInput();
        $cfg=$this->duitkuConfig(); $merchantCode=(string)($payload['merchantCode']??''); $amountRaw=(string)($payload['amount']??'');
        $orderCode=(string)($payload['merchantOrderId']??''); $reference=(string)($payload['reference']??'');
        $paymentCode=(string)($payload['paymentCode']??''); $resultCode=(string)($payload['resultCode']??'');
        $publisherOrderId=(string)($payload['publisherOrderId']??''); $signature=(string)($payload['signature']??'');
        if($merchantCode!==$cfg['merchantCode']||$orderCode===''||$amountRaw===''||$signature==='') return $this->failValidationErrors(['notification'=>'Parameter callback Duitku tidak lengkap atau merchant tidak cocok.']);
        // Duitku POP signature V2 callback; use the original amount string without formatting.
        $expected=hash_hmac('sha256',$merchantCode.$amountRaw.$orderCode.$reference.$paymentCode.$resultCode.$publisherOrderId,$cfg['apiKey']);
        if(!hash_equals($expected,$signature)) return $this->failUnauthorized('Signature callback Duitku tidak valid.');
        $db=db_connect(); $payment=$db->table('payments')->where('provider','duitku')->where('provider_order_id',$orderCode)->get()->getRowArray();
        if(!$payment) return $this->failNotFound('Order pembayaran tidak ditemukan.');
        if((int)round((float)$amountRaw)!==(int)$payment['gross_amount']) return $this->failValidationErrors(['amount'=>'Nominal callback tidak cocok.']);
        try { $verified=$this->checkDuitkuStatus($orderCode); }
        catch(\Throwable $e) { log_message('error','Duitku callback verification failed: {message}',['message'=>$e->getMessage()]); return $this->failServerError('Verifikasi status Duitku gagal.'); }
        $paid=($verified['statusCode']??'')==='00'&&(int)round((float)($verified['amount']??0))===(int)$payment['gross_amount'];
        $this->applyPaymentResult($payment,$paid,$reference,$paymentCode,$payload);
        return $this->respond(['success'=>true,'message'=>'Callback Duitku diproses.']);
    }

    private function applyPaymentResult(array $payment,bool $paid,string $reference,string $paymentCode,array $raw): void
    {
        $db=db_connect(); $db->transBegin();
        try {
            $order=$db->query('SELECT * FROM orders WHERE id=? FOR UPDATE',[$payment['order_id']])->getRowArray();
            $db->table('payments')->where('id',$payment['id'])->update(['transaction_id'=>$reference!==''?$reference:$payment['transaction_id'],'payment_type'=>$paymentCode!==''?$paymentCode:null,'transaction_status'=>$paid?'success':'pending','raw_response'=>json_encode($raw),'updated_at'=>date('Y-m-d H:i:s')]);
            if($order&&$order['status']!=='paid'&&$paid){
                $db->table('orders')->where('id',$order['id'])->update(['status'=>'paid','paid_at'=>date('Y-m-d H:i:s'),'updated_at'=>date('Y-m-d H:i:s')]);
                $this->issueTickets((int)$order['id'],(int)$order['user_id']);
                $items=$db->table('order_items')->where('order_id',$order['id'])->get()->getResultArray();
                foreach($items as $item) $db->table('ticket_types')->set('sold_count','sold_count+'.(int)$item['quantity'],false)->where('id',$item['ticket_type_id'])->update();
            }
            $db->transCommit();
        } catch(\Throwable $e){$db->transRollback();throw $e;}
    }

    private function issueTickets(int $orderId,int $userId): void
    {
        $db=db_connect(); $order=$db->table('orders')->where('id',$orderId)->get()->getRowArray(); $items=$db->table('order_items')->where('order_id',$orderId)->get()->getResultArray();
        foreach($items as $item) for($i=0;$i<(int)$item['quantity'];$i++) $db->table('tickets')->insert(['order_id'=>$orderId,'order_item_id'=>$item['id'],'user_id'=>$userId,'ticket_code'=>'TKT-'.strtoupper(bin2hex(random_bytes(8))),'status'=>'active','attendee_name'=>$order['buyer_name']??null,'attendee_email'=>$order['buyer_email']??null,'attendee_phone'=>$order['buyer_phone']??null,'created_at'=>date('Y-m-d H:i:s')]);
    }

    public function myTickets()
    {
        $user = $this->currentUser();
        if (! $user) return $this->failUnauthorized();

        $db = db_connect();
        // Orders are created before payment. Return them independently from issued tickets.
        $orders = $db->table('orders o')
            ->select('o.id,o.order_code,o.status,o.subtotal,o.service_fee,o.total_amount,o.expires_at,o.paid_at,o.created_at,oi.ticket_name,oi.quantity,oi.unit_price,oi.line_total,e.title AS event_title,e.slug AS event_slug,e.start_at,e.venue_name,e.city,p.redirect_url AS payment_url,p.transaction_status AS payment_status')
            ->join('order_items oi', 'oi.order_id=o.id')
            ->join('events e', 'e.id=oi.event_id')
            ->join('payments p', 'p.order_id=o.id AND p.provider="duitku"', 'left')
            ->where('o.user_id', $user['id'])
            ->orderBy('o.created_at', 'DESC')
            ->get()->getResultArray();

        $tickets = $db->table('tickets t')
            ->select('t.ticket_code,t.status,t.attendee_name,t.attendee_email,t.created_at,o.order_code,e.title AS event_title,e.slug AS event_slug,e.start_at,e.venue_name,e.city,oi.ticket_name')
            ->join('orders o', 'o.id=t.order_id')
            ->join('order_items oi', 'oi.id=t.order_item_id')
            ->join('events e', 'e.id=oi.event_id')
            ->where('t.user_id', $user['id'])
            ->orderBy('e.start_at', 'ASC')
            ->get()->getResultArray();

        return $this->respond(['success' => true, 'data' => ['orders' => $orders, 'tickets' => $tickets]]);
    }

    public function status(string $orderCode)
    {
        $user=$this->currentUser(); if(!$user) return $this->failUnauthorized(); $db=db_connect();
        $order=$db->table('orders')->where('order_code',$orderCode)->where('user_id',$user['id'])->get()->getRowArray();
        if(!$order) return $this->failNotFound('Pesanan tidak ditemukan.');
        $payment=$db->table('payments')->where('order_id',$order['id'])->where('provider','duitku')->get()->getRowArray();
        if($payment&&$order['status']!=='paid'){
            try{
                $remote=$this->checkDuitkuStatus($orderCode); $paid=($remote['statusCode']??'')==='00'&&(int)round((float)($remote['amount']??0))===(int)$payment['gross_amount'];
                if($paid){$this->applyPaymentResult($payment,true,(string)($remote['reference']??''),'',$remote);$order=$db->table('orders')->where('id',$order['id'])->get()->getRowArray();$payment=$db->table('payments')->where('id',$payment['id'])->get()->getRowArray();}
                elseif(($remote['statusCode']??'')==='02') $db->table('orders')->where('id',$order['id'])->where('status','pending')->update(['status'=>'cancelled','updated_at'=>date('Y-m-d H:i:s')]);
            }catch(\Throwable $e){log_message('warning','Duitku status inquiry failed: {message}',['message'=>$e->getMessage()]);}
        }
        return $this->respond(['success'=>true,'data'=>['order'=>$order,'payment'=>$payment]]);
    }
}

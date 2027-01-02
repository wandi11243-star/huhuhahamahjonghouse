<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Auth\SupervisorApproval;
use App\Exceptions\DomainFail;
use App\Models\Staff;
use App\Modules\Venue\Services\SettingsService;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Tagihan terbuka: buat, ganti member/label, tambah dan kurangi item, item manual, dan diskon.
 */
class BillService
{
    public function __construct(
        private readonly BillCalculator $calculator,
        private readonly OrderItems $items,
        private readonly SettingsService $settings,
        private readonly SupervisorApproval $approval,
        private readonly AuditLogger $audit,
    ) {}

    public function create(string $label, ?int $memberId, Staff $staff): int
    {
        return DB::table('bills')->insertGetId([
            'label' => $label === '' ? 'Bawa pulang' : mb_substr($label, 0, 40), 'member_id' => $memberId,
            'opened_at' => now(), 'staff_id' => $staff->id,
        ]);
    }

    /**
     * Pesanan tanpa meja: tagihan, nomor urut hari ini, dan semua menunya dibuat sekaligus, jadi tidak pernah ada tagihan kosong.
     *
     * @param  list<array{product_id: int, qty: int, note?: string|null, options?: array<string, mixed>|null}>  $items
     * @return array{bill_id: int, order_no: int}
     */
    public function createOrder(string $name, string $type, array $items, Staff $staff): array
    {
        $day = $this->settings->today();

        return DB::transaction(function () use ($name, $type, $items, $staff, $day): array {
            $no = (int) DB::table('bills')->where('order_day', $day)->lockForUpdate()->max('order_no') + 1;
            $id = DB::table('bills')->insertGetId([
                'label' => $name, 'order_day' => $day, 'order_no' => $no, 'order_type' => $type, 'opened_at' => now(), 'staff_id' => $staff->id,
            ]);
            foreach ($items as $it) {
                $this->items->add($id, (int) $it['product_id'], (int) $it['qty'], ['note' => $it['note'] ?? null, 'options' => $it['options'] ?? []]);
            }
            $this->calculator->recalc($id);

            return ['bill_id' => $id, 'order_no' => $no];
        }, 3);
    }

    /**
     * Tagihan harus ada dan masih terbuka.
     */
    public function open(int $id): object
    {
        $bill = DB::table('bills')->where('id', $id)->first();
        if ($bill === null) {
            throw DomainFail::notFound('Tagihan tidak ditemukan.');
        }
        if ($bill->status !== 'open') {
            throw DomainFail::conflict('Tagihan ini sudah ditutup.');
        }

        return $bill;
    }

    public function setMember(int $id, ?int $memberId): void
    {
        $this->open($id);
        if (DB::table('bill_adjustments')->where('bill_id', $id)->whereIn('kind', ['reward', 'voucher'])->exists()) {
            throw DomainFail::conflict('Hapus hadiah atau voucher di tagihan ini dulu sebelum mengganti member.');
        }
        if ($memberId !== null && ! DB::table('members')->where('id', $memberId)->where('blocked', false)->exists()) {
            throw DomainFail::notFound('Member tidak ditemukan atau diblokir.');
        }
        DB::table('bills')->where('id', $id)->update(['member_id' => $memberId]);
        $this->calculator->recalc($id);
    }

    /**
     * Siapa duduk kapan menurut kasir, dasar bagi tagihan. Null = kembali ke catatan kursi.
     *
     * @param  array<string, mixed>|null  $split
     */
    public function setSplit(int $id, ?array $split): void
    {
        $this->open($id);
        DB::table('bills')->where('id', $id)->update(['split' => $split === null ? null : json_encode($split, JSON_THROW_ON_ERROR)]);
    }

    public function setLabel(int $id, ?string $label, ?string $guestName): void
    {
        $this->open($id);
        $update = [];
        if ($label !== null) {
            $update['label'] = mb_substr($label, 0, 40);
        }
        if ($guestName !== null) {
            $update['guest_name'] = mb_substr($guestName, 0, 40);
        }
        if ($update !== []) {
            DB::table('bills')->where('id', $id)->update($update);
        }
    }

    /**
     * @param  array<string, mixed>|null  $options
     */
    public function addItem(int $id, int $productId, int $qty, ?string $note, ?array $options): void
    {
        $this->open($id);
        DB::transaction(function () use ($id, $productId, $qty, $note, $options): void {
            $this->items->add($id, $productId, max(1, $qty), ['note' => $note, 'options' => $options ?? []]);
            $this->calculator->recalc($id);
        });
    }

    public function addCustom(int $id, string $name, int $price, int $qty): void
    {
        $this->open($id);
        $name = trim($name);
        DB::transaction(function () use ($id, $name, $price, $qty): void {
            DB::table('bill_items')->insert([
                'bill_id' => $id, 'product_id' => null, 'name' => $name, 'category' => 'Lain-lain', 'price' => $price,
                'qty' => max(1, $qty), 'status' => 'diantar', 'added_at' => now(),
            ]);
            $this->audit->record('item_manual', "tagihan #{$id}: {$name} {$qty}x {$price}");
            $this->calculator->recalc($id);
        });
    }

    /**
     * Tambah (+1) atau kurangi (-1) jumlah satu item. Mengurangi item yang sudah diantar dicatat di audit.
     */
    public function changeQty(int $id, int $itemId, int $delta): void
    {
        $this->open($id);
        DB::transaction(function () use ($id, $itemId, $delta): void {
            $i = DB::table('bill_items as i')->leftJoin('products as p', 'p.id', '=', 'i.product_id')
                ->where('i.id', $itemId)->where('i.bill_id', $id)->where('i.voided', false)->lockForUpdate()
                ->first(['i.*', 'p.stock']);
            if ($i === null) {
                throw DomainFail::notFound('Item tidak ditemukan.');
            }

            if ($delta > 0) {
                if ($i->product_id === null) {
                    DB::table('bill_items')->where('id', $itemId)->increment('qty');
                } elseif ($i->status === 'baru' && $i->source === 'staf' && $i->sent_at === null) {
                    if ($i->stock !== null && $i->stock < 1) {
                        throw DomainFail::conflict("Stok {$i->name} habis.");
                    }
                    DB::table('bill_items')->where('id', $itemId)->increment('qty');
                    if ($i->stock !== null) {
                        DB::table('products')->where('id', $i->product_id)->decrement('stock');
                        $this->items->stockMove((int) $i->product_id, -1, 'jual');
                    }
                } else {
                    throw DomainFail::conflict('Tambah lewat menu supaya masuk ke dapur sebagai pesanan baru.');
                }
            } else {
                if ($i->partner_id !== null && ($i->sent_at !== null || ! in_array($i->status, ['baru', 'menunggu'], true))) {
                    throw DomainFail::conflict('Pesanan sudah dikirim ke tetangga. Kabari tetangga, lalu tekan Hapus dan isi alasannya.');
                }
                if ($i->qty > 1) {
                    DB::table('bill_items')->where('id', $itemId)->decrement('qty');
                } else {
                    DB::table('bill_items')->where('id', $itemId)->update(['voided' => true]);
                }
                if ($i->stock !== null && $i->product_id !== null && $i->partner_id === null && $i->status !== 'menunggu') {
                    DB::table('products')->where('id', $i->product_id)->increment('stock');
                    $this->items->stockMove((int) $i->product_id, 1, 'batal');
                }
                $this->audit->record(in_array($i->status, ['siap', 'diantar'], true) ? 'kurangi_item_terantar' : 'kurangi_item', "{$i->name} tagihan #{$id}");
            }
            $this->calculator->recalc($id);
        });
    }

    /**
     * Pasang diskon manual (nominal atau persen). Di atas batas kasir butuh supervisor; di atas batas maksimum hanya pemilik.
     *
     * @param  array{staff_id?: mixed, pin?: mixed}|null  $approval
     */
    public function discount(int $id, int $amount, ?float $percent, ?string $label, ?array $approval, Staff $staff): void
    {
        $this->open($id);
        $s = $this->settings->all();
        $bill = DB::table('bills')->where('id', $id)->first(['table_amount', 'self_amount', 'other_amount']);
        $base = (int) $bill->table_amount + (int) $bill->self_amount + (int) $bill->other_amount;
        $value = max(0, $amount);
        if ($percent !== null && $percent > 0) {
            $value = (int) round($base * min(100.0, $percent) / 100);
        }
        $pct = $base > 0 ? $value / $base * 100 : 0;

        if ($staff->role !== 'owner' && $pct > (float) $s['max_discount_pct']) {
            throw DomainFail::forbidden("Diskon maksimal {$s['max_discount_pct']}%. Lebih dari itu hanya pemilik.");
        }
        $approver = $staff->id;
        if ($pct > (float) $s['kasir_discount_pct'] || $value === 0) {
            $approver = $this->approval->require($staff, $approval, "Diskon di atas {$s['kasir_discount_pct']}%");
        }

        DB::transaction(function () use ($id, $value, $percent, $label, $approver, $pct): void {
            DB::table('bill_adjustments')->where('bill_id', $id)->where('kind', 'diskon')->delete();
            if ($value > 0) {
                DB::table('bill_adjustments')->insert([
                    'bill_id' => $id, 'kind' => 'diskon', 'amount' => $value, 'approved_by' => $approver,
                    'label' => mb_substr($label ?: ($percent ? "Diskon {$percent}%" : 'Diskon'), 0, 255),
                ]);
            }
            $this->audit->record('diskon', "tagihan #{$id} Rp{$value} (".round($pct).'%)');
            $this->calculator->recalc($id);
        });
    }
}

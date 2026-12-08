<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Exceptions\DomainFail;
use App\Modules\Venue\Services\SettingsService;
use App\Support\BusinessDay;
use Illuminate\Support\Facades\DB;

/**
 * Salinan tarif yang disimpan di sesi saat meja dibuka, supaya perubahan harga tidak mengubah meja yang sedang jalan.
 */
class PricingSnapshot
{
    public function __construct(private readonly SettingsService $settings) {}

    /**
     * @return array<string, mixed>
     */
    public function build(int $tableId, ?int $packageId): array
    {
        $t = DB::table('venue_tables as t')->join('table_types as ty', 'ty.id', '=', 't.type_id')->where('t.id', $tableId)
            ->first(['t.type_id', 'ty.name as type_name', 'ty.rate_weekday', 'ty.rate_weekend', 'ty.rate_holiday']);
        if ($t === null) {
            throw DomainFail::notFound('Meja tidak ditemukan.');
        }

        $cutoff = (int) $this->settings->get('day_cutoff', 0);
        $today = BusinessDay::of(now(), $cutoff);
        $holidays = DB::table('holidays')->whereBetween('day', [BusinessDay::addDays($today, -1), BusinessDay::addDays($today, 2)])
            ->pluck('day')->map(fn ($d): string => substr((string) $d, 0, 10))->all();

        $happy = [];
        foreach (DB::table('happy_hours')->where('active', true)->get() as $h) {
            $rates = json_decode((string) $h->rates, true) ?: [];
            $rate = (int) ($rates[$t->type_id] ?? 0);
            if ($rate > 0) {
                $happy[] = [
                    'name' => $h->name, 'days' => json_decode((string) $h->days, true) ?: [],
                    'start_min' => (int) $h->start_min, 'end_min' => (int) $h->end_min, 'rate' => $rate,
                ];
            }
        }

        $package = null;
        if ($packageId !== null) {
            $row = DB::table('packages')->where('id', $packageId)->where('active', true)->first();
            if ($row !== null) {
                $types = json_decode((string) $row->type_ids, true) ?: [];
                if ($types !== [] && ! in_array((int) $t->type_id, array_map('intval', $types), true)) {
                    throw new DomainFail("{$row->name} tidak berlaku untuk meja {$t->type_name}.", 422, 'validasi');
                }
                $package = [
                    'id' => (int) $row->id, 'name' => $row->name, 'minutes' => (int) $row->minutes,
                    'prices' => ['weekday' => (int) $row->price_weekday, 'weekend' => (int) $row->price_weekend, 'holiday' => (int) $row->price_holiday],
                ];
            }
        }

        return [
            'type_id' => (int) $t->type_id, 'type_name' => $t->type_name,
            'rates' => ['weekday' => (int) $t->rate_weekday, 'weekend' => (int) $t->rate_weekend, 'holiday' => (int) $t->rate_holiday],
            'happy' => $happy, 'holidays' => $holidays, 'cutoff' => $cutoff,
            'block' => (int) $this->settings->get('bill_block', 15), 'min_rent' => (int) $this->settings->get('min_rent_min', 0),
            'grace' => (int) $this->settings->get('grace_min', 0), 'package' => $package,
        ];
    }
}

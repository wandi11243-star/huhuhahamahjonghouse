<?php

declare(strict_types=1);

namespace App\Modules\Pos\Services;

use App\Support\BusinessDay;
use Carbon\CarbonImmutable;

/**
 * Tarif sewa meja: hari kerja / akhir pekan / libur, happy hour, paket, blok tagihan dan toleransi.
 * Murni: hanya membaca "salinan tarif" ($pricing) yang disimpan saat meja dibuka, tidak menyentuh database.
 *
 * @phpstan-type Pricing array{
 *     type_name?: string,
 *     rates?: array{weekday: int, weekend: int, holiday: int},
 *     happy?: list<array{name: string, days: list<int>, start_min: int, end_min: int, rate: int}>,
 *     holidays?: list<string>,
 *     cutoff?: int,
 *     block?: int,
 *     min_rent?: int,
 *     grace?: int,
 *     package?: array{name: string, minutes: int, prices: array{weekday: int, weekend: int, holiday: int}}|null
 * }
 */
final class TablePricing
{
    public const KIND_LABEL = ['weekday' => 'Hari kerja', 'weekend' => 'Akhir pekan', 'holiday' => 'Hari libur'];

    /**
     * Jenis hari untuk satu saat: weekday, weekend, atau holiday.
     *
     * @param  Pricing  $p
     */
    public static function dayKind(CarbonImmutable $at, array $p): string
    {
        $day = BusinessDay::of($at, (int) ($p['cutoff'] ?? 0));
        if (in_array($day, $p['holidays'] ?? [], true)) {
            return 'holiday';
        }
        $dow = CarbonImmutable::parse($day, 'UTC')->dayOfWeek;

        return $dow === 0 || $dow === 6 ? 'weekend' : 'weekday';
    }

    /**
     * Menit yang ditagih untuk durasi tertentu: per blok, dengan toleransi dan sewa minimal.
     *
     * @param  Pricing  $p
     */
    public static function billedMinutes(float $elapsed, array $p, bool $withMin = true): int
    {
        $block = max(1, (int) ($p['block'] ?? 1));
        $units = (int) floor($elapsed / $block);
        // Per menit: 1 jam 29 menit ditagih 89 menit. Detik yang belum genap semenit tidak ditagih.
        if ($block > 1 && $elapsed - $units * $block > (int) ($p['grace'] ?? 0)) {
            $units++;
        }

        return max($withMin ? (int) ($p['min_rent'] ?? 0) : 0, $units * $block);
    }

    /**
     * Hitung tagihan waktu meja sampai $end.
     *
     * @param  array{mode: string, planned_min?: int, pricing: Pricing|string|null}  $session
     * @return array<string, mixed>
     */
    public static function charge(array $session, CarbonImmutable $start, CarbonImmutable $end): array
    {
        $p = $session['pricing'];
        if (is_string($p)) {
            $p = json_decode($p === '' ? '{}' : $p, true) ?: [];
        }
        if (! is_array($p) || empty($p['rates'])) {
            return ['minutes' => 0, 'amount' => 0, 'lines' => [], 'hh_amount' => 0];
        }

        $elapsed = max(0.0, ((float) $end->getPreciseTimestamp(3) - (float) $start->getPreciseTimestamp(3)) / 60000);
        $out = ['mode' => $session['mode'], 'elapsed' => (int) floor($elapsed), 'lines' => [], 'amount' => 0];
        $grace = (int) ($p['grace'] ?? 0);

        if ($session['mode'] === 'terbuka') {
            $billed = self::billedMinutes($elapsed, $p);
            $span = self::priceSpan($start, 0, $billed, $p);
            $out['minutes'] = $billed;
            $out['lines'] = $span['lines'];
            $out['amount'] = $span['amount'];
        } else {
            $planned = (int) ($session['planned_min'] ?? 0);
            $pkg = $session['mode'] === 'paket' ? ($p['package'] ?? null) : null;
            $lines = [];
            $amount = 0;
            if ($pkg !== null) {
                $kind = self::dayKind($start, $p);
                $price = $pkg['prices'][$kind];
                $lines[] = ['label' => $pkg['name'].' · '.self::KIND_LABEL[$kind], 'minutes' => $pkg['minutes'], 'rate' => null, 'amount' => $price, 'package' => true];
                $amount += $price;
            }
            $paidFrom = $pkg !== null ? $pkg['minutes'] : 0;
            if ($planned > $paidFrom) {
                $span = self::priceSpan($start, $paidFrom, $planned, $p);
                array_push($lines, ...$span['lines']);
                $amount += $span['amount'];
            }
            $over = $elapsed - $planned;
            if ($over > $grace) {
                $extra = self::billedMinutes($over, $p, false);
                $span = self::priceSpan($start, $planned, $planned + $extra, $p);
                foreach ($span['lines'] as $line) {
                    $line['label'] .= ' (lewat waktu)';
                    $lines[] = $line;
                }
                $amount += $span['amount'];
            }
            $elapsedMinutes = (int) ($p['block'] ?? 1) <= 1 ? $out['elapsed'] : (int) ceil($elapsed);
            $out['minutes'] = max($planned, $elapsedMinutes);
            $out['lines'] = $lines;
            $out['amount'] = $amount;
            $out['ends_at'] = (int) $start->getPreciseTimestamp(3) + $planned * 60000;
            $out['remaining_min'] = (int) floor($planned - $elapsed + 0.5);
        }

        $out['hh_amount'] = (int) array_sum(array_map(
            fn (array $l): int => ! empty($l['hh']) ? $l['amount'] : 0,
            $out['lines'],
        ));

        return $out;
    }

    /**
     * Tarif yang berlaku pada satu saat: tarif dasar, atau happy hour bila cocok (tidak di hari libur).
     *
     * @param  Pricing  $p
     * @return array{rate: int, label: string, hh: bool, kind: string}
     */
    public static function rateAt(CarbonImmutable $at, array $p): array
    {
        $kind = self::dayKind($at, $p);
        $base = ['rate' => $p['rates'][$kind], 'label' => ($p['type_name'] ?? '').' · '.self::KIND_LABEL[$kind], 'hh' => false, 'kind' => $kind];
        if ($kind === 'holiday') {
            return $base;
        }
        $local = $at->setTimezone(BusinessDay::ZONE);
        $minute = $local->hour * 60 + $local->minute;
        foreach ($p['happy'] ?? [] as $h) {
            if (in_array($local->dayOfWeek, $h['days'], true) && $minute >= $h['start_min'] && $minute < $h['end_min'] && $h['rate']) {
                return ['rate' => $h['rate'], 'label' => $h['name'], 'hh' => true, 'kind' => $kind];
            }
        }

        return $base;
    }

    /**
     * Harga waktu dari menit ke-$from sampai ke-$to sejak mulai, dikelompokkan per tarif.
     *
     * @param  Pricing  $p
     * @return array{lines: list<array<string, mixed>>, amount: int}
     */
    private static function priceSpan(CarbonImmutable $start, int $from, int $to, array $p): array
    {
        $lines = [];
        for ($m = $from; $m < $to; $m++) {
            $r = self::rateAt($start->addMinutes($m), $p);
            $last = count($lines) - 1;
            if ($last >= 0 && $lines[$last]['label'] === $r['label'] && $lines[$last]['rate'] === $r['rate']) {
                $lines[$last]['minutes']++;
            } else {
                $lines[] = ['label' => $r['label'], 'rate' => $r['rate'], 'minutes' => 1, 'hh' => $r['hh']];
            }
        }
        $amount = 0;
        foreach ($lines as &$line) {
            $line['amount'] = (int) round($line['rate'] * $line['minutes'] / 60);
            $amount += $line['amount'];
        }
        unset($line);

        return ['lines' => $lines, 'amount' => $amount];
    }
}

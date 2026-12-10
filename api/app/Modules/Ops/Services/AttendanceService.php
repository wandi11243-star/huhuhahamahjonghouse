<?php

declare(strict_types=1);

namespace App\Modules\Ops\Services;

use App\Modules\Venue\Services\SettingsService;
use App\Support\BusinessDay;
use Illuminate\Support\Facades\DB;

/**
 * Absen staf: masuk dan pulang dengan satu tombol.
 */
class AttendanceService
{
    public function __construct(private readonly SettingsService $settings) {}

    /**
     * @return array<string, mixed>
     */
    public function day(int $staffId, ?string $day): array
    {
        $day ??= $this->settings->today();

        return [
            'day' => $day,
            'rows' => DB::table('attendance as a')->join('staff as st', 'st.id', '=', 'a.staff_id')->where('a.business_day', $day)->orderBy('a.clock_in')->get(['a.*', 'st.name', 'st.role'])->all(),
            'mine' => DB::table('attendance')->where('staff_id', $staffId)->whereNull('clock_out')->orderByDesc('id')->first(),
        ];
    }

    /**
     * Mengembalikan true bila sekarang masuk, false bila pulang.
     */
    public function clock(int $staffId): bool
    {
        return DB::transaction(function () use ($staffId): bool {
            $mine = DB::table('attendance')->where('staff_id', $staffId)->whereNull('clock_out')->orderByDesc('id')->lockForUpdate()->first();
            if ($mine !== null) {
                DB::table('attendance')->where('id', $mine->id)->update(['clock_out' => now()]);

                return false;
            }
            DB::table('attendance')->insert(['staff_id' => $staffId, 'business_day' => BusinessDay::of(now(), (int) $this->settings->get('day_cutoff', 0)), 'clock_in' => now()]);

            return true;
        });
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function summary(string $from, string $to): array
    {
        return DB::table('attendance as a')->join('staff as st', 'st.id', '=', 'a.staff_id')->whereBetween('a.business_day', [$from, $to])
            ->groupBy('st.id', 'st.name')->orderBy('st.name')
            ->selectRaw('st.name, COUNT(DISTINCT a.business_day) AS days, COALESCE(SUM(TIMESTAMPDIFF(MINUTE, a.clock_in, COALESCE(a.clock_out, UTC_TIMESTAMP(3)))), 0) AS minutes')
            ->get()->map(fn (object $r): array => (array) $r)->all();
    }
}

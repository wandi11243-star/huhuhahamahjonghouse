<?php

declare(strict_types=1);

namespace App\Modules\Game\Services;

use App\Exceptions\DomainFail;
use App\Modules\Game\Mahjong\HandEvaluator;
use App\Modules\Game\Mahjong\Scoring;

/**
 * Mengubah masukan pemain (menang, seri, kong, penalti, skor bebas) menjadi poin per kursi.
 * Murni hitungan: tidak menyentuh database.
 */
class HandComputer
{
    /**
     * @param  array{round_wind: int, dealer: int}  $pos
     * @param  array<string, mixed>  $input
     * @return array{kind: string, winner?: int, from?: int|null, faan: int, scores: list<int>, detail: array<string, mixed>}
     */
    public function compute(string $ruleset, array $pos, array $input): array
    {
        $rule = RuleBook::get($ruleset);
        $kind = (string) ($input['kind'] ?? '');

        return match ($kind) {
            'seri' => ['kind' => 'seri', 'faan' => 0, 'scores' => [0, 0, 0, 0], 'detail' => []],
            'kong' => $this->kong($rule, $input),
            'penalti' => $this->penalty($rule, $input),
            'manual' => $this->manual($input),
            'menang' => $this->win($rule, $pos, $input),
            default => throw new DomainFail('Jenis hand tidak dikenal.', 422, 'validasi'),
        };
    }

    /**
     * @param  array<string, mixed>  $rule
     * @param  array<string, mixed>  $input
     * @return array{kind: string, winner: int, faan: int, scores: list<int>, detail: array<string, mixed>}
     */
    private function kong(array $rule, array $input): array
    {
        $seat = $this->seat($input['seat'] ?? null, 'Pilih siapa yang kong.');
        $type = ($input['kong'] ?? '') === 'tertutup' ? 'tertutup' : 'terbuka';
        if ($rule['kong'] === null) {
            throw DomainFail::conflict("Aturan {$rule['name']} tidak memberi poin kong.");
        }

        return ['kind' => 'kong', 'winner' => $seat, 'faan' => 0, 'scores' => Scoring::kongScores($rule, $seat, $type), 'detail' => ['kong' => $type]];
    }

    /**
     * @param  array<string, mixed>  $rule
     * @param  array<string, mixed>  $input
     * @return array{kind: string, winner: int, faan: int, scores: list<int>, detail: array<string, mixed>}
     */
    private function penalty(array $rule, array $input): array
    {
        $seat = $this->seat($input['seat'] ?? null, 'Pilih pemain yang kena penalti.');
        if ($rule['penalty'] <= 0) {
            throw DomainFail::conflict("Aturan {$rule['name']} tidak memakai penalti poin.");
        }
        $note = mb_substr((string) (($input['note'] ?? '') !== '' ? $input['note'] : 'Salah Hu'), 0, 60);

        return ['kind' => 'penalti', 'winner' => $seat, 'faan' => 0, 'scores' => Scoring::penaltyScores($rule, $seat), 'detail' => ['note' => $note]];
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array{kind: string, faan: int, scores: list<int>, detail: array<string, mixed>}
     */
    private function manual(array $input): array
    {
        // Lembar skor: boleh di semua aturan. Pemain mengisi skor tiap ronde sendiri, totalnya harus nol.
        $scores = array_map('intval', array_slice(array_values((array) ($input['scores'] ?? [])), 0, 4));
        $scores = array_pad($scores, 4, 0);
        if (array_sum($scores) !== 0) {
            throw new DomainFail('Total skor harus nol. Sekarang '.array_sum($scores).'.', 422, 'validasi');
        }
        foreach ($scores as $v) {
            if (abs($v) > 100000) {
                throw new DomainFail('Skor satu ronde terlalu besar.', 422, 'validasi');
            }
        }

        return ['kind' => 'manual', 'faan' => 0, 'scores' => $scores, 'detail' => []];
    }

    /**
     * @param  array<string, mixed>  $rule
     * @param  array{round_wind: int, dealer: int}  $pos
     * @param  array<string, mixed>  $input
     * @return array{kind: string, winner: int, from: int|null, faan: int, scores: list<int>, detail: array<string, mixed>}
     */
    private function win(array $rule, array $pos, array $input): array
    {
        $winner = $this->seat($input['winner'] ?? null, 'Pilih siapa yang menang.');
        $rawFrom = $input['from'] ?? null;
        $from = $rawFrom === null || $rawFrom === '' ? null : (int) $rawFrom;
        if ($from !== null && ($from < 0 || $from > 3 || $from === $winner)) {
            throw new DomainFail('Pilih siapa yang membuang ubin menang.', 422, 'validasi');
        }
        if (! $rule['faan']) {
            return ['kind' => 'menang', 'winner' => $winner, 'from' => $from, 'faan' => 0,
                'scores' => Scoring::handScores($rule, $winner, $from, 0), 'detail' => ['lines' => []]];
        }

        $src = (array) ($input['input'] ?? []);
        $mode = (string) ($src['mode'] ?? 'combos');
        $selfDrawn = $from === null;
        $tiles = null;
        $jokerAs = [];
        $picks = null;

        if ($rule['combos'] === 'entry') {
            $points = (int) ($src['points'] ?? 0);
            if ($mode !== 'points' || $points < 1) {
                throw new DomainFail("Isi {$rule['unit']} tangan pemenang.", 422, 'validasi');
            }
            $result = ['lines' => [['id' => 0, 'name' => 'Poin tangan', 'n' => 1, 'points' => $points]], 'faan' => $points, 'dropped' => []];
            $mode = 'points';
        } elseif ($rule['combos'] !== 'orama' && $mode !== 'combos') {
            throw new DomainFail("Aturan {$rule['name']} dicatat dengan memilih kombinasi.", 422, 'validasi');
        } elseif ($mode === 'instant') {
            if ($from !== null) {
                throw new DomainFail('Menang instan hanya di giliran sendiri.', 422, 'validasi');
            }
            $result = Scoring::instantHand(($src['instant'] ?? '') === '8bunga' ? '8bunga' : '4joker', $rule);
        } elseif ($mode === 'tiles') {
            $tiles = array_map('strval', array_slice(array_values((array) ($src['tiles'] ?? [])), 0, 26));
            $jokerAs = array_map('strval', array_slice(array_values((array) ($src['jokerAs'] ?? [])), 0, 4));
            $result = HandEvaluator::evaluate($tiles, [
                'jokerAs' => $jokerAs,
                'selfDrawn' => $selfDrawn, 'seatWind' => ($winner - $pos['dealer'] + 4) % 4, 'roundWind' => $pos['round_wind'],
                'concealed' => (bool) ($src['concealed'] ?? false), 'noFlowers' => (bool) ($src['noFlowers'] ?? false), 'rule' => $rule,
            ]);
            if (! $result['ok']) {
                throw new DomainFail($result['reason'], 422, 'validasi');
            }
        } else {
            $picks = $this->picks($rule, (array) ($src['picks'] ?? []), $selfDrawn, $winner === $pos['dealer']);
            $result = Scoring::scoreCombos($picks, max(0, (int) ($src['jokers'] ?? 0)), $rule);
        }

        $unit = $rule['unit'];
        if ($result['faan'] < 1) {
            throw new DomainFail('Pilih kombinasinya dulu.', 422, 'validasi');
        }
        if ($result['faan'] < $rule['minFaan']) {
            throw new DomainFail("Baru {$result['faan']} {$unit}. Minimal {$rule['minFaan']} {$unit} untuk menang. Kalau ini salah hu, catat sebagai penalti.", 422, 'validasi');
        }
        $faan = Scoring::capFaan($rule, $result['faan']);

        return [
            'kind' => 'menang', 'winner' => $winner, 'from' => $from, 'faan' => $faan,
            'scores' => Scoring::handScores($rule, $winner, $from, $faan, 4, $pos['dealer']),
            'detail' => ['lines' => $result['lines'], 'tiles' => $tiles, 'joker_as' => $tiles === null || $jokerAs === [] ? null : $jokerAs, 'picks' => $picks, 'mode' => $mode, 'concealed' => (bool) ($src['concealed'] ?? false)],
        ];
    }

    /**
     * Combo pilihan yang sah untuk aturan ini dan cara menangnya. Tarik sendiri ditambahkan otomatis saat zimo.
     *
     * @param  array<string, mixed>  $rule
     * @param  array<array-key, mixed>  $raw
     * @return array<int, int>
     */
    private function picks(array $rule, array $raw, bool $selfDrawn, bool $isDealer): array
    {
        $catalog = Scoring::combosFor($rule);
        $picks = [];
        foreach ($raw as $k => $v) {
            $combo = $catalog[(int) $k] ?? null;
            if ($combo === null || (int) $v <= 0) {
                continue;
            }
            $win = $combo['win'] ?? null;
            $seat = $combo['seat'] ?? null;
            if (($win === 'zimo' && ! $selfDrawn) || ($win === 'buang' && $selfDrawn)
                || ($seat === 'dealer' && ! $isDealer) || ($seat === 'other' && $isDealer)) {
                continue;
            }
            $picks[(int) $k] = min(8, (int) $v);
        }

        if ($rule['combos'] === 'hk') {
            if ($selfDrawn) {
                $picks[Scoring::HK_SELF_DRAW] = 1;
            }

            return $picks;
        }
        if (! $selfDrawn) {
            unset($picks[19]);
        }

        return Scoring::withWinType($picks, $selfDrawn);
    }

    private function seat(mixed $value, string $message): int
    {
        if (! is_numeric($value) || (int) $value < 0 || (int) $value > 3) {
            throw new DomainFail($message, 422, 'validasi');
        }

        return (int) $value;
    }
}

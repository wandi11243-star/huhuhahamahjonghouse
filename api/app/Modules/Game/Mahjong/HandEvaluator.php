<?php

declare(strict_types=1);

namespace App\Modules\Game\Mahjong;

/**
 * Membaca 14 ubin (+ kuartet + bunga) dan memilih susunan dengan poin tertinggi.
 *
 * Konteks ($ctx): selfDrawn, concealed (bool), seatWind 0-3, roundWind 0-3, noFlowers, rule (kunci atau aturan lengkap; nilai combo ikut aturan ini).
 */
final class HandEvaluator
{
    /**
     * @param  list<string>  $tiles
     * @param  array<string, mixed>  $ctx
     * @return array{ok: false, reason: string, need?: int}|array{ok: true, lines: list<array{id: int, name: string, n: int, points: int}>, faan: int, dropped: list<int>, picks: array<int, int>, form: string, jokers: int, flowers: int}
     */
    public static function evaluate(array $tiles, array $ctx = []): array
    {
        $flowers = array_values(array_filter($tiles, Tiles::isFlower(...)));
        $body = array_values(array_filter($tiles, fn (string $t): bool => ! Tiles::isFlower($t)));
        $allJokers = count(array_filter($body, fn (string $t): bool => $t === 'jk'));
        $types = Tiles::types();
        $idx = Tiles::index();
        // Joker yang sudah dipilih jadi ubin tertentu dibaca sebagai ubin itu. Sisanya bebas dibaca otomatis.
        $fixed = array_slice(array_values(array_filter(
            array_map('strval', (array) ($ctx['jokerAs'] ?? [])),
            fn (string $t): bool => isset($idx[$t]),
        )), 0, $allJokers);
        $jokers = $allJokers - count($fixed);
        $real = [...array_values(array_filter($body, fn (string $t): bool => $t !== 'jk')), ...$fixed];

        $counts = array_fill(0, count($types), 0);
        foreach ($real as $t) {
            if (! isset($idx[$t])) {
                return ['ok' => false, 'reason' => "Ubin {$t} tidak dikenal."];
            }
            $counts[$idx[$t]]++;
        }
        if (max($counts) > 4) {
            return ['ok' => false, 'reason' => $fixed === [] ? 'Ada ubin yang lebih dari 4.' : 'Joker tidak bisa jadi ubin yang sudah ada 4.'];
        }
        if ($allJokers > 4) {
            return ['ok' => false, 'reason' => 'Joker paling banyak 4.'];
        }
        $quads = count($body) - 14;
        if (count($body) < 14) {
            $need = 14 - count($body);

            return ['ok' => false, 'need' => $need, 'reason' => "Kurang {$need} ubin."];
        }
        if ($quads > 4) {
            return ['ok' => false, 'reason' => 'Ubinnya terlalu banyak.'];
        }

        $base = self::flowerCombos($flowers, (int) ($ctx['seatWind'] ?? 0));
        $definition = Scoring::def($ctx['rule'] ?? 'orama108');
        $patterns = $definition['patterns'] ?? [];
        $hasHonor = count(array_filter($real, Tiles::isHonor(...))) > 0;
        $candidates = [];

        $add = function (array $picks, string $form) use (&$candidates, $base, $ctx, $allJokers, $flowers, $hasHonor): void {
            $all = array_replace($picks, $base);
            if (! empty($ctx['concealed'])) {
                $all[18] = 1;
            }
            $all = Scoring::withWinType($all, ! empty($ctx['selfDrawn']));
            if ($allJokers > 0) {
                $all[25] = $allJokers;
            } else {
                $all[26] = 1;
            }
            if (! empty($ctx['noFlowers']) && count($flowers) === 0 && ! $hasHonor) {
                $all[35] = 1;
            }
            /** @var string|array<string, mixed> $rule */
            $rule = $ctx['rule'] ?? 'orama108';
            $score = Scoring::scoreCombos($all, $allJokers, $rule);
            $candidates[] = [...$score, 'picks' => $all, 'form' => $form];
        };

        $standard = [];
        foreach (Decomposer::run($counts, $jokers, $quads) as $d) {
            $picks = self::structurePicks($d, $real, $counts, $jokers, $ctx);
            if ($patterns !== []) {
                $full = [$d['pair']['type'], $d['pair']['type']];
                foreach ($d['sets'] as $set) {
                    $tile = $set['type'];
                    if ($set['kind'] === 'chi') {
                        array_push($full, ...array_slice($types, $idx[$tile], 3));
                    } else {
                        array_push($full, ...array_fill(0, $set['kind'] === 'kong' ? 4 : 3, $tile));
                    }
                }
                $picks += self::patternPicks($patterns, $full);
            }
            $standard[] = $picks;
        }
        if ($quads === 0) {
            $pairs = self::sevenPairs($counts, $jokers);
            if ($pairs !== null) {
                // Pasangan yang juga terbaca sebagai empat deret (223344 667788 99) ikut dapat 4 Deret Urut.
                $runs = array_filter($standard, fn (array $p): bool => ! empty($p[1])) === [] ? [] : [1 => 1];
                $odd = array_filter($types, fn (string $t): bool => $counts[$idx[$t]] % 2 === 1);
                $add([7 => 1] + $runs + self::flushPicks($real, $pairs['honorsOnly']) + self::patternPicks($patterns, [...$real, ...$odd]), 'pairs');
            }
            if (self::thirteenOrphans($counts, $jokers)) {
                $missing = array_filter($types, fn (string $t): bool => (Tiles::isTerminal($t) || Tiles::isHonor($t)) && $counts[$idx[$t]] === 0);
                $add([14 => 1] + self::patternPicks($patterns, [...$real, ...$missing]), 'orphans');
            }
        }
        foreach ($standard as $picks) {
            $add($picks, 'standard');
        }

        if ($candidates === []) {
            return ['ok' => false, 'reason' => 'Ubin ini belum membentuk tangan menang. Cek lagi ubinnya.'];
        }
        usort($candidates, fn (array $a, array $b): int => $b['faan'] <=> $a['faan']);

        return ['ok' => true, ...$candidates[0], 'jokers' => $allJokers, 'flowers' => count($flowers)];
    }

    /**
     * @param  list<array{id: int, honorPair: bool, tiles: list<string>}>  $patterns
     * @param  list<string>  $tiles
     * @return array<int, int>
     */
    private static function patternPicks(array $patterns, array $tiles): array
    {
        $available = array_count_values($tiles);
        $picks = [];
        foreach ($patterns as $pattern) {
            $matches = ! $pattern['honorPair'];
            foreach (array_count_values($pattern['tiles']) as $tile => $need) {
                $count = $available[$tile] ?? 0;
                if ($pattern['honorPair'] && $count === 2) {
                    $matches = true;
                    break;
                }
                if (! $pattern['honorPair'] && $count < $need) {
                    $matches = false;
                    break;
                }
            }
            if ($matches) {
                $picks[$pattern['id']] = 1;
            }
        }

        return $picks;
    }

    /**
     * @param  list<string>  $flowers
     * @return array<int, int>
     */
    private static function flowerCombos(array $flowers, int $seat): array
    {
        $red = array_values(array_filter($flowers, fn (string $f): bool => (int) $f[1] <= 4));
        $black = array_values(array_filter($flowers, fn (string $f): bool => (int) $f[1] >= 5));
        if (count($flowers) === 8) {
            return [34 => 1];
        }
        $out = [];
        if (count($red) === 4) {
            $out[33] = 1;
        } elseif (count($red) > 0) {
            $out[30] = count($red);
        }
        if (count($black) === 4) {
            $out[32] = 1;
        }
        $seatFlowers = array_filter($flowers, fn (string $f): bool => Tiles::flowerNo($f) === $seat + 1
            && ! (count($red) === 4 && (int) $f[1] <= 4)
            && ! (count($black) === 4 && (int) $f[1] >= 5));
        if (count($seatFlowers) > 0) {
            $out[31] = count($seatFlowers);
        }

        return $out;
    }

    /**
     * @param  list<string>  $real
     * @return array<int, int>
     */
    private static function flushPicks(array $real, bool $honorsOnly): array
    {
        $suits = array_unique(array_map(fn (string $t): string => $t[0], array_filter($real, Tiles::isSuit(...))));
        $honors = count(array_filter($real, Tiles::isHonor(...))) > 0;
        $out = [];
        if ($honorsOnly || (count($suits) === 0 && $honors)) {
            $out[10] = 1;
        } elseif (count($suits) === 1 && $honors) {
            $out[3] = 1;
        } elseif (count($suits) === 1 && ! $honors) {
            $out[8] = 1;
        }
        $allEdge = $real !== [] && count(array_filter($real, fn (string $t): bool => Tiles::isTerminal($t) || Tiles::isHonor($t))) === count($real);
        if ($allEdge) {
            if ($honors && count(array_filter($real, Tiles::isTerminal(...))) > 0) {
                $out[5] = 1;
            } elseif (count(array_filter($real, Tiles::isTerminal(...))) === count($real)) {
                $out[11] = 1;
            }
        }

        return $out;
    }

    /**
     * @param  list<int>  $counts
     * @return array{honorsOnly: bool}|null
     */
    private static function sevenPairs(array $counts, int $jokers): ?array
    {
        $singles = 0;
        foreach ($counts as $n) {
            $singles += $n % 2;
        }
        if ($singles > $jokers) {
            return null;
        }
        $types = Tiles::types();
        $honorsOnly = true;
        $any = false;
        foreach ($counts as $i => $n) {
            if ($n > 0) {
                $any = true;
                if (! Tiles::isHonor($types[$i])) {
                    $honorsOnly = false;
                }
            }
        }

        return ['honorsOnly' => $honorsOnly && $any];
    }

    /**
     * @param  list<int>  $counts
     */
    private static function thirteenOrphans(array $counts, int $jokers): bool
    {
        $types = Tiles::types();
        $idx = Tiles::index();
        $need = array_values(array_filter($types, fn (string $t): bool => Tiles::isTerminal($t) || Tiles::isHonor($t)));
        foreach ($counts as $i => $n) {
            if ($n > 0 && ! in_array($types[$i], $need, true)) {
                return false;
            }
        }
        $pairs = 0;
        $missing = 0;
        foreach ($need as $t) {
            $n = $counts[$idx[$t]];
            if ($n > 2) {
                return false;
            }
            if ($n === 0) {
                $missing++;
            }
            if ($n === 2) {
                $pairs++;
            }
        }
        if ($pairs > 1) {
            return false;
        }

        return $missing + ($pairs > 0 ? 0 : 1) <= $jokers;
    }

    /**
     * @param  array{sets: list<array{kind: string, type: string, jokers: int}>, pair: array{type: string, jokers: int}}  $d
     * @param  list<string>  $real
     * @param  list<int>  $counts
     * @param  array<string, mixed>  $ctx
     * @return array<int, int>
     */
    private static function structurePicks(array $d, array $real, array $counts, int $jokers, array $ctx): array
    {
        $sets = $d['sets'];
        $pair = $d['pair'];
        $picks = [];
        $roundWind = Tiles::WINDS[(int) ($ctx['roundWind'] ?? 0)];
        $seatWind = Tiles::WINDS[(int) ($ctx['seatWind'] ?? 0)];

        $pongs = array_values(array_filter($sets, fn (array $s): bool => $s['kind'] !== 'chi' && $s['type'] !== 'jk'));
        $chis = array_values(array_filter($sets, fn (array $s): bool => $s['kind'] === 'chi'));

        if (count($chis) === 4 && ! in_array($pair['type'], Tiles::DRAGONS, true) && $pair['type'] !== $roundWind && $pair['type'] !== $seatWind) {
            $picks[1] = 1;
        }
        if (count($chis) === 0) {
            $picks[2] = 1;
        }
        $picks = array_replace($picks, self::flushPicks($real, false));

        foreach (Tiles::SUITS as $suit) {
            $starts = [];
            foreach ($chis as $s) {
                if ($s['type'][0] === $suit) {
                    $starts[] = (int) $s['type'][1];
                }
            }
            if (in_array(1, $starts, true) && in_array(4, $starts, true) && in_array(7, $starts, true)) {
                $picks[4] = 1;
            }
        }

        $dragonSets = array_values(array_filter($pongs, fn (array $s): bool => in_array($s['type'], Tiles::DRAGONS, true)));
        $windSets = array_values(array_filter($pongs, fn (array $s): bool => in_array($s['type'], Tiles::WINDS, true)));
        $pairIsDragon = in_array($pair['type'], Tiles::DRAGONS, true);
        $pairIsWind = in_array($pair['type'], Tiles::WINDS, true);

        if (count($dragonSets) === 2 && $pairIsDragon) {
            $picks[6] = 1;
        }
        if (count($dragonSets) === 3) {
            $picks[9] = 1;
        }
        if (count($windSets) === 3 && $pairIsWind) {
            $picks[12] = 1;
        }
        if (count($windSets) === 4) {
            $picks[13] = 1;
        }
        if (count(array_filter($sets, fn (array $s): bool => $s['kind'] === 'kong')) === 4) {
            $picks[16] = 1;
        }
        if (count(array_filter($dragonSets, fn (array $s): bool => $s['type'] === 'dr')) > 0) {
            $picks[20] = 1;
        }
        $otherDragons = count(array_filter($dragonSets, fn (array $s): bool => $s['type'] !== 'dr'));
        if ($otherDragons > 0) {
            $picks[21] = $otherDragons;
        }
        if (count(array_filter($windSets, fn (array $s): bool => $s['type'] === $roundWind)) > 0) {
            $picks[22] = 1;
        }
        if (count(array_filter($windSets, fn (array $s): bool => $s['type'] === $seatWind)) > 0) {
            $picks[23] = 1;
        }
        if (Tiles::isSuit($pair['type']) && ($pair['type'][1] === '2' || $pair['type'][1] === '8')) {
            $picks[24] = 1;
        }
        if ($pair['type'] === 'jk') {
            $picks[27] = 1;
        }
        if (count(array_filter($sets, fn (array $s): bool => $s['type'] === 'jk' && $s['kind'] === 'pong')) > 0) {
            $picks[28] = 1;
        }

        // 9 Pintu: satu jenis, pola 1112345678999 plus satu ubin.
        if (($ctx['concealed'] ?? null) !== false && ! empty($picks[8])) {
            $suit = null;
            foreach ($real as $t) {
                if (Tiles::isSuit($t)) {
                    $suit = $t[0];
                    break;
                }
            }
            if ($suit !== null) {
                $idx = Tiles::index();
                $pattern = [3, 1, 1, 1, 1, 1, 1, 1, 3];
                $deficit = 0;
                foreach ($pattern as $k => $n) {
                    $deficit += max(0, $n - $counts[$idx[$suit.($k + 1)]]);
                }
                if ($deficit <= $jokers && count($real) + $jokers === 14) {
                    $picks[15] = 1;
                }
            }
        }

        return $picks;
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Game\Mahjong;

/**
 * Mencari semua cara memecah ubin menjadi 4 kelompok dan 1 pasangan. Joker mengisi kekurangan.
 * Port langsung dari mesin lama; urutan percobaan dijaga sama supaya hasilnya identik.
 *
 * @phpstan-type SetShape array{kind: string, type: string, jokers: int}
 * @phpstan-type PairShape array{type: string, jokers: int}
 */
final class Decomposer
{
    /** @var list<string> */
    private array $types;

    /** @var array<string, int> */
    private array $idx;

    /** @var list<int> */
    private array $c;

    /** @var list<SetShape> */
    private array $sets = [];

    /** @var PairShape|null */
    private ?array $pair = null;

    /** @var list<array{sets: list<SetShape>, pair: PairShape}> */
    private array $out = [];

    /** @var array<string, true> */
    private array $seen = [];

    /**
     * @param  list<int>  $counts
     */
    private function __construct(array $counts)
    {
        $this->types = Tiles::types();
        $this->idx = Tiles::index();
        $this->c = $counts;
    }

    /**
     * @param  list<int>  $counts  jumlah tiap jenis ubin menurut Tiles::types()
     * @return list<array{sets: list<SetShape>, pair: PairShape}>
     */
    public static function run(array $counts, int $jokers, int $quads): array
    {
        $self = new self($counts);
        $self->walk($jokers, $quads);

        return $self->out;
    }

    private function walk(int $j, int $q): void
    {
        $i = null;
        foreach ($this->c as $k => $n) {
            if ($n > 0) {
                $i = $k;
                break;
            }
        }

        if ($i === null) {
            $this->finish($j, $q);

            return;
        }

        $t = $this->types[$i];

        if (count($this->sets) < 4) {
            if ($q > 0) {
                for ($r = min(4, $this->c[$i]); $r >= 1; $r--) {
                    if (4 - $r > $j) {
                        continue;
                    }
                    $this->c[$i] -= $r;
                    $this->sets[] = ['kind' => 'kong', 'type' => $t, 'jokers' => 4 - $r];
                    $this->walk($j - (4 - $r), $q - 1);
                    array_pop($this->sets);
                    $this->c[$i] += $r;
                }
            }

            for ($r = min(3, $this->c[$i]); $r >= 1; $r--) {
                if (3 - $r > $j) {
                    continue;
                }
                $this->c[$i] -= $r;
                $this->sets[] = ['kind' => 'pong', 'type' => $t, 'jokers' => 3 - $r];
                $this->walk($j - (3 - $r), $q);
                array_pop($this->sets);
                $this->c[$i] += $r;
            }

            if (Tiles::isSuit($t) && (int) $t[1] <= 7) {
                $b = $i + 1;
                $d = $i + 2;
                $useB = $this->c[$b] > 0 ? 1 : 0;
                $useD = $this->c[$d] > 0 ? 1 : 0;
                $need = 2 - $useB - $useD;
                if ($need <= $j) {
                    $this->c[$i]--;
                    $this->c[$b] -= $useB;
                    $this->c[$d] -= $useD;
                    $this->sets[] = ['kind' => 'chi', 'type' => $t, 'jokers' => $need];
                    $this->walk($j - $need, $q);
                    array_pop($this->sets);
                    $this->c[$i]++;
                    $this->c[$b] += $useB;
                    $this->c[$d] += $useD;
                }
            }

            if (Tiles::isSuit($t) && $j > 0) {
                foreach ([(int) $t[1] - 1, (int) $t[1] - 2] as $start) {
                    if ($start < 1 || $start > 7) {
                        continue;
                    }
                    $s0 = $this->idx[$t[0].$start];
                    $idx = [$s0, $s0 + 1, $s0 + 2];
                    $blocked = false;
                    foreach ($idx as $k) {
                        if ($k < $i && $this->c[$k] > 0) {
                            $blocked = true;
                        }
                    }
                    if ($blocked) {
                        continue;
                    }
                    $use = array_map(fn (int $k): int => $k >= $i && $this->c[$k] > 0 ? 1 : 0, $idx);
                    $pos = array_search($i, $idx, true);
                    if ($pos === false || $use[$pos] === 0) {
                        continue;
                    }
                    $need = 3 - array_sum($use);
                    if ($need > $j || $need === 0) {
                        continue;
                    }
                    foreach ($idx as $n => $k) {
                        $this->c[$k] -= $use[$n];
                    }
                    $this->sets[] = ['kind' => 'chi', 'type' => $this->types[$s0], 'jokers' => $need];
                    $this->walk($j - $need, $q);
                    array_pop($this->sets);
                    foreach ($idx as $n => $k) {
                        $this->c[$k] += $use[$n];
                    }
                }
            }
        }

        if ($this->pair === null) {
            for ($r = min(2, $this->c[$i]); $r >= 1; $r--) {
                if (2 - $r > $j) {
                    continue;
                }
                $this->c[$i] -= $r;
                $this->pair = ['type' => $t, 'jokers' => 2 - $r];
                $this->walk($j - (2 - $r), $q);
                $this->pair = null;
                $this->c[$i] += $r;
            }
        }
    }

    /**
     * Semua ubin nyata sudah terpakai; sisa joker menjadi kelompok joker murni.
     */
    private function finish(int $j, int $q): void
    {
        $needSets = 4 - count($this->sets);
        $rest = $j;
        $extra = [];
        $pair = $this->pair;

        if ($pair === null) {
            if ($rest < 2) {
                return;
            }
            $pair = ['type' => 'jk', 'jokers' => 2];
            $rest -= 2;
        }

        for ($k = 0; $k < $needSets; $k++) {
            if ($q > 0 && $rest >= 4) {
                $extra[] = ['kind' => 'kong', 'type' => 'jk', 'jokers' => 4];
                $rest -= 4;
                $q--;
            } elseif ($rest >= 3) {
                $extra[] = ['kind' => 'pong', 'type' => 'jk', 'jokers' => 3];
                $rest -= 3;
            } else {
                return;
            }
        }

        if ($rest !== 0 || $q !== 0) {
            return;
        }

        $all = [...$this->sets, ...$extra];
        $parts = array_map(fn (array $s): string => $s['kind'].$s['type'].$s['jokers'], $all);
        sort($parts, SORT_STRING);
        $key = implode('|', $parts).'#'.$pair['type'].$pair['jokers'];
        if (isset($this->seen[$key])) {
            return;
        }
        $this->seen[$key] = true;
        $this->out[] = ['sets' => $all, 'pair' => $pair];
    }
}

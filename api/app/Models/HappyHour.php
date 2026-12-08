<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `happy_hours`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class HappyHour extends Model
{
    public $timestamps = false;

    protected $table = 'happy_hours';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'days',
        'start_min',
        'end_min',
        'rates',
        'active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'days' => 'array',
            'rates' => 'array',
            'active' => 'boolean',
        ];
    }
}

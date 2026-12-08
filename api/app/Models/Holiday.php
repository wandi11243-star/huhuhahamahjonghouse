<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `holidays`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Holiday extends Model
{
    public $timestamps = false;

    protected $table = 'holidays';

    protected $primaryKey = 'day';

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'day',
        'name',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'day' => 'date:Y-m-d',
        ];
    }
}

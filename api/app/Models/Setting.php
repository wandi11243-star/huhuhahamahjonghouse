<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `settings`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class Setting extends Model
{
    public $timestamps = false;

    protected $table = 'settings';

    protected $primaryKey = 'name';

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'value',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [

        ];
    }
}

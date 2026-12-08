<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `menu_categories`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class MenuCategory extends Model
{
    public $timestamps = false;

    protected $table = 'menu_categories';

    protected $primaryKey = 'name';

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'sort',
        'active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'active' => 'boolean',
        ];
    }
}

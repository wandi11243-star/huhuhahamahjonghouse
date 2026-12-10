<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `journal_lines`. Dibuat dari skema (lihat migration); waktu disimpan UTC.
 */
class JournalLine extends Model
{
    public $timestamps = false;

    protected $table = 'journal_lines';

    /** @var list<string> */
    protected $fillable = [
        'journal_id',
        'account',
        'debit',
        'credit',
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

<?php

declare(strict_types=1);

namespace App\Enums;

/**
 * Peran staf. Sifat supervisor adalah tanda terpisah (staff.supervisor), bukan peran.
 */
enum StaffRole: string
{
    case Owner = 'owner';
    case Kasir = 'kasir';
    case Floor = 'floor';
}

<?php

declare(strict_types=1);

namespace App\Enums;

/**
 * Gambar ubin untuk avatar member.
 */
enum Avatar: string
{
    case Chun = 'chun';
    case Hatsu = 'hatsu';
    case Haku = 'haku';
    case East = 'east';
    case South = 'south';
    case West = 'west';
    case North = 'north';
}

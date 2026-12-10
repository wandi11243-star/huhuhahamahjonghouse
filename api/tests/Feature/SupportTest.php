<?php

declare(strict_types=1);

use App\Auth\PinHasher;
use App\Support\Phone;

it('normalizes Indonesian phone numbers', function (): void {
    expect(Phone::normalize('0812-3456-7890'))->toBe('6281234567890')
        ->and(Phone::normalize('+62 812 3456 7890'))->toBe('6281234567890')
        ->and(Phone::isValid('6281234567890'))->toBeTrue()
        ->and(Phone::isValid('123'))->toBeFalse();
});

it('hashes PINs with a pepper and verifies them', function (): void {
    $hasher = app(PinHasher::class);
    $hash = $hasher->make('123456');

    expect($hash)->not->toContain('123456')
        ->and($hasher->check('123456', $hash))->toBeTrue()
        ->and($hasher->check('654321', $hash))->toBeFalse()
        ->and($hasher->isValid('12345'))->toBeFalse()
        ->and($hasher->isValid('123456'))->toBeTrue();
});

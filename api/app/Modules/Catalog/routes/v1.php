<?php

declare(strict_types=1);

use App\Modules\Catalog\Http\Controllers\CatalogController;
use App\Modules\Catalog\Http\Controllers\PartnerController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos')->middleware('staff')->group(function (): void {
    Route::get('products', [CatalogController::class, 'products']);
    Route::middleware('area:harga')->group(function (): void {
        Route::post('products/{product}/soldout', [CatalogController::class, 'soldOut'])->whereNumber('product');
        Route::get('purchases', [CatalogController::class, 'purchases']);
        Route::post('purchases', [CatalogController::class, 'purchase']);
        Route::post('purchases/{purchase}/void', [CatalogController::class, 'voidPurchase'])->whereNumber('purchase');
        Route::post('products/{product}/stock', [CatalogController::class, 'adjustStock'])->whereNumber('product');
        Route::get('partners', [PartnerController::class, 'index']);
    });

    Route::middleware('owner:harga')->group(function (): void {
        Route::post('products', [CatalogController::class, 'saveProduct']);
        Route::post('products/{product}/price', [CatalogController::class, 'price'])->whereNumber('product');
        Route::post('categories', [CatalogController::class, 'categories']);
        Route::post('partners', [PartnerController::class, 'save']);
        Route::post('partners/{partner}/settle', [PartnerController::class, 'settle'])->whereNumber('partner');
    });
});

<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Modules\Catalog\Http\Requests\CategoriesRequest;
use App\Modules\Catalog\Http\Requests\ProductRequest;
use App\Modules\Catalog\Http\Requests\PurchaseRequest;
use App\Modules\Catalog\Http\Requests\SoldOutRequest;
use App\Modules\Catalog\Http\Requests\StockAdjustRequest;
use App\Modules\Catalog\Services\CatalogService;
use App\Modules\Catalog\Services\StockService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class CatalogController extends Controller
{
    public function __construct(private readonly CatalogService $catalog, private readonly StockService $stock) {}

    public function products(): JsonResponse
    {
        return ApiResponse::ok($this->catalog->menu());
    }

    public function saveProduct(ProductRequest $request): JsonResponse
    {
        $this->catalog->save($request->validated());

        return ApiResponse::ok(['saved' => true]);
    }

    public function soldOut(SoldOutRequest $request, int $product): JsonResponse
    {
        $this->catalog->setSoldOut($product, (bool) $request->validated('sold_out'));

        return ApiResponse::ok(['saved' => true]);
    }

    public function categories(CategoriesRequest $request): JsonResponse
    {
        $this->catalog->saveCategories($request->validated('list'));

        return ApiResponse::ok(['saved' => true]);
    }

    public function purchase(PurchaseRequest $request): JsonResponse
    {
        /** @var Staff $staff */
        $staff = $request->user('staff');
        $cost = $this->stock->purchase(
            (int) $request->validated('product_id'), (int) $request->validated('qty'), (int) $request->validated('total'),
            (string) ($request->validated('method') ?? 'tunai'), (string) $request->validated('supplier', ''), $staff,
        );

        return ApiResponse::ok(['cost' => $cost], status: 201);
    }

    public function purchases(): JsonResponse
    {
        return ApiResponse::ok(DB::table('purchases as pu')->join('products as p', 'p.id', '=', 'pu.product_id')
            ->leftJoin('staff as st', 'st.id', '=', 'pu.staff_id')->orderByDesc('pu.id')->limit(50)
            ->get(['pu.*', 'p.name', 'st.name as staff_name']));
    }

    public function adjustStock(StockAdjustRequest $request, int $product): JsonResponse
    {
        $this->stock->adjust($product, (int) $request->validated('qty'), trim((string) $request->validated('reason')));

        return ApiResponse::ok(['saved' => true]);
    }
}

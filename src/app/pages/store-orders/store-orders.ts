import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, map, of, switchMap, timer } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MasterService } from '../../services/auth.service';
import { OrderModel } from '../../models/order.model';
import { ProductModel } from '../../models/products.model';
import {
  escapeReceiptText,
  formatReceiptCurrency,
  formatReceiptDate,
  printThermalReceipt,
} from '../../shared/thermal-receipt';

@Component({
  selector: 'app-store-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './store-orders.html',
  styleUrl: './store-orders.css',
})
export class StoreOrders implements OnInit {
  orders: OrderModel[] = [];
  selectedOrder: OrderModel | null = null;
  readonly productImages = new Map<number, string>();
  private readonly destroyRef = inject(DestroyRef);
  private readonly orderRequests = new Subject<{ page: number; delay: number }>();
  searchTerm = '';
  page = 1;
  totalOrders = 0;
  hasPrevious = false;
  hasNext = false;
  loading = false;
  errorMessage = '';

  constructor(private readonly masterService: MasterService, private readonly cdf: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.orderRequests.pipe(
      switchMap(({ page, delay }) => {
        const search = this.searchTerm.trim();
        return timer(delay).pipe(
          switchMap(() => this.masterService.getStoreSales(page, search)),
          map(response => ({ page, response })),
          catchError(() => of({ page, response: null })),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ page, response }) => {
      this.loading = false;
      if (response) {
        this.page = page;
        this.orders = response.results;
        this.totalOrders = response.count;
        this.hasPrevious = Boolean(response.previous);
        this.hasNext = Boolean(response.next);
      } else {
        this.errorMessage = 'Could not load store orders. Please try again.';
      }
      this.cdf.markForCheck();
    });

    this.loadOrders();
    this.masterService.getAllProducts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        const products: ProductModel[] = Array.isArray(response) ? response : response?.results ?? [];
        for (const product of products) {
          if (product.image) this.productImages.set(Number(product.id), product.image);
        }
        this.cdf.markForCheck();
      },
      error: () => this.productImages.clear(),
    });
  }

  loadOrders(page = 1, delay = 0): void {
    this.loading = true;
    this.errorMessage = '';
    this.selectedOrder = null;
    this.orderRequests.next({ page, delay });
  }

  searchOrders(search: string): void {
    this.searchTerm = search;
    this.loadOrders(1, 250);
  }

  totalItems(order: OrderModel): number {
    return (order.items ?? []).reduce((total, item) => total + Number(item.quantity || 0), 0);
  }

  printBill(order: OrderModel): void {
    const items = (order.items ?? []).map(item => `
      <div class="item">
        <div>${escapeReceiptText(item.product_name)}</div>
        <div class="row">
          <span>${escapeReceiptText(item.quantity)} × ${formatReceiptCurrency(item.price)}</span>
          <strong>${formatReceiptCurrency(item.total_price)}</strong>
        </div>
      </div>
    `).join('');
    const adjustments = [
      { label: 'Discount', amount: order.discount_amount, prefix: '−' },
      { label: 'Packaging', amount: order.packaging_charge, prefix: '' },
      { label: 'GST', amount: order.gst, prefix: '' },
    ].map(({ label, amount, prefix }) => amount && Number(amount) !== 0
      ? `<div class="row"><span>${label}</span><span>${prefix}${formatReceiptCurrency(amount)}</span></div>`
      : ''
    ).join('');

    printThermalReceipt(`Stope And Shop - Store Order ${order.id}`, `
      <h1>Stope And Shop</h1>
      <p class="center">Taherpur rail Quater more</p>
      <p class="center">Phone: 9609937467</p>
      <p class="center">Store bill #${escapeReceiptText(order.id)}</p>
      <p class="center muted">${formatReceiptDate(order.created_at)}</p>
      <p>Customer: ${escapeReceiptText(order.customer_name || 'Walk-in customer')}</p>
      <div class="divider"></div>
      ${items}
      <div class="divider"></div>
      ${adjustments}
      <div class="row total"><span>Total</span><span>${formatReceiptCurrency(order.total_amount)}</span></div>
      <p>Payment mode: ${escapeReceiptText(order.payment_method_label || order.payment_method || order.payment_mode || 'Cash')}</p>
    `);
  }

  toggleOrder(order: OrderModel): void {
    this.selectedOrder = this.selectedOrder?.id === order.id ? null : order;
  }

  closeOrder(): void {
    this.selectedOrder = null;
  }

  trackByOrderId(_index: number, order: OrderModel): number {
    return order.id;
  }
}

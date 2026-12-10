import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { interval, Subject, startWith, Subscription, switchMap, takeUntil } from 'rxjs';
import { MasterService } from '../../services/auth.service';
import { OrderItem, OrderModel } from '../../models/order.model';
import { AdminUser } from '../../models/user.model';
import { ProductModel } from '../../models/products.model';
import { ApiErrorService } from '../../services/api-error.service';
import { getVisiblePageNumbers } from '../../shared/pagination';
import {
  escapeReceiptText,
  formatReceiptCurrency,
  formatReceiptDate,
  printThermalReceipt,
} from '../../shared/thermal-receipt';

@Component({
  selector: 'app-order',
  standalone: false,
  templateUrl: './order.html',
  styleUrls: ['./order.css']
})
export class OrdersComponent implements OnInit, OnDestroy {

  selectedTab: string = 'all';

  orders: OrderModel[] = [];
  filteredOrders: OrderModel[] = [];
  paginatedOrders: OrderModel[] = [];

  loading: boolean = false;
  showModal = false;
  selectedOrder: OrderModel | null = null;
  packingOrder: OrderModel | null = null;
  packingCode = '';
  packingFeedback = '';
  packingFeedbackIsError = false;
  packingNotice = '';
  loadingPackingCodes = false;
  packingCodesError = '';
  scannedPieces = new Map<number, number>();
  packingCodes = new Map<number, string>();
  @ViewChild('packingCodeInput') private packingCodeInput?: ElementRef<HTMLInputElement>;

  driverOrder: OrderModel | null = null;
  drivers: AdminUser[] = [];
  driverId: number | null = null;
  loadingDrivers = false;
  assigningDriver = false;
  driverError = '';
  driverNotice = '';
  private driverRequest?: Subscription;

  notificationMessage = '';
  notificationVisible = false;
  lastOrderCount = 0;
  highlightedOrderIds = new Set<number>();
  private destroy$ = new Subject<void>();

  currentPage = 1;
  itemsPerPage = 10;
  totalPages = 1;

  items: { product: number; quantity: number }[] = [
    { product: 0, quantity: 1 }
  ];

  coupon_code: string = '';

  constructor(
    private masterService: MasterService,
    private cdf: ChangeDetectorRef,
    private apiErrorService: ApiErrorService
  ) {}

  ngOnInit(): void {
    this.masterService.newOrderIds$
      .pipe(takeUntil(this.destroy$))
      .subscribe((ids: number[]) => {
        this.highlightedOrderIds = new Set(ids);
        this.cdf.detectChanges();
      });

    this.startOrderPolling();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  startOrderPolling() {
    interval(5000)
      .pipe(
        startWith(0),
        switchMap(() => this.masterService.getOrders()),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (data: OrderModel[]) => {
          this.orders = data || [];

          this.applyFilter();
          this.updatePagination();
          this.cdf.detectChanges();
        },
        error: err => console.error(err)
      });
  }

  // ✅ LOAD ORDERS
  loadOrders() {
    this.masterService.getOrders().subscribe({
      next: (data: OrderModel[]) => {
        this.orders = data;

        this.applyFilter();
        this.updatePagination();

        this.cdf.detectChanges();
      },
      error: err => console.error(err)
    });
  }

  // ✅ FILTER
  filterOrders(tab: string) {
    this.selectedTab = tab;
    this.currentPage = 1;

    this.applyFilter();
    this.updatePagination();
  }

  // ✅ FILTER LOGIC
  applyFilter() {
    if (this.selectedTab === 'all') {
      this.filteredOrders = this.orders;
    } else {
      this.filteredOrders = this.orders.filter(
        o => o.order_status.toLowerCase() === this.selectedTab
      );
    }
  }

  // =========================
  // PAGINATION
  // =========================

  updatePagination() {
    this.totalPages = Math.max(1, Math.ceil(this.filteredOrders.length / this.itemsPerPage));

    // clamp to last valid page instead of resetting to page 1
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }

    this.updatePaginatedOrders();
  }

  updatePaginatedOrders() {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    const end = start + this.itemsPerPage;

    this.paginatedOrders = this.filteredOrders.slice(start, end);
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages) return;

    this.currentPage = page;
    this.updatePaginatedOrders();
  }

  get pages(): number[] {
    return getVisiblePageNumbers(this.currentPage, this.totalPages);
  }

  viewOrderItems(order: OrderModel): void {
    this.selectedOrder = order;
  }

  closeOrderItems(): void {
    if (this.packingOrder && this.loading) return;
    this.selectedOrder = null;
    this.packingOrder = null;
  }

  canAssignDriver(order: OrderModel): boolean {
    return (!order.order_channel || order.order_channel === 'ONLINE') &&
      order.order_status !== 'DELIVERED' && order.order_status !== 'CANCELLED';
  }

  openDriverAssignment(order: OrderModel): void {
    if (!this.canAssignDriver(order) || this.assigningDriver) return;
    this.driverOrder = order;
    this.driverNotice = '';
    this.loadDrivers();
  }

  loadDrivers(): void {
    this.driverRequest?.unsubscribe();
    this.drivers = [];
    this.driverId = null;
    this.driverError = '';
    this.loadingDrivers = true;
    this.driverRequest = this.masterService.getDeliveryDrivers().pipe(takeUntil(this.destroy$)).subscribe({
      next: drivers => {
        this.drivers = drivers;
        this.driverId = drivers.find(driver => driver.id === this.driverOrder?.driver_id)?.id ?? null;
        this.loadingDrivers = false;
        this.cdf.markForCheck();
      },
      error: error => {
        this.loadingDrivers = false;
        this.driverError = this.apiErrorService.getMessage(error);
        this.cdf.markForCheck();
      },
    });
  }

  driverName(driver: AdminUser): string {
    return `${driver.first_name ?? ''} ${driver.last_name ?? ''}`.trim() || driver.username;
  }

  closeDriverAssignment(): void {
    if (this.assigningDriver) return;
    this.driverRequest?.unsubscribe();
    this.driverOrder = null;
  }

  assignDriver(): void {
    const order = this.driverOrder;
    const driver = this.drivers.find(candidate => candidate.id === this.driverId);
    if (!order || !driver || !this.canAssignDriver(order) || this.loadingDrivers || this.assigningDriver) return;

    this.assigningDriver = true;
    this.driverError = '';
    this.masterService.assignGroceryDriver(order.id, driver.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.assigningDriver = false;
        this.closeDriverAssignment();
        this.driverNotice = `Order #${order.id} assigned to ${this.driverName(driver)}.`;
        this.loadOrders();
        this.cdf.markForCheck();
      },
      error: error => {
        this.assigningDriver = false;
        this.driverError = this.apiErrorService.getMessage(error);
        this.cdf.markForCheck();
      },
    });
  }

  canStartPacking(order: OrderModel): boolean {
    return order.order_status === 'CONFIRMED' && (!order.order_channel || order.order_channel === 'ONLINE');
  }

  openPacking(order: OrderModel): void {
    if (!this.canStartPacking(order) || this.loading) return;
    this.viewOrderItems(order);
    this.packingOrder = { ...order };
    this.packingCode = '';
    this.packingFeedback = '';
    this.packingFeedbackIsError = false;
    this.packingNotice = '';
    this.scannedPieces.clear();
    this.packingCodes.clear();
    this.loadPackingCodes();
  }

  loadPackingCodes(): void {
    const order = this.packingOrder;
    if (!order) return;
    this.loadingPackingCodes = true;
    this.packingCodesError = '';
    this.masterService.getAllProducts().pipe(takeUntil(this.destroy$)).subscribe({
      next: (products: ProductModel[]) => {
        if (this.packingOrder !== order) return;
        this.packingCodes.clear();
        for (const product of products) {
          const code = product.barcode?.trim();
          if (code) this.packingCodes.set(product.id, code);
        }
        this.loadingPackingCodes = false;
        this.cdf.detectChanges();
        this.packingCodeInput?.nativeElement.focus();
      },
      error: () => {
        if (this.packingOrder !== order) return;
        this.loadingPackingCodes = false;
        this.packingCodesError = 'Could not load product codes. Try again before scanning.';
        this.cdf.detectChanges();
      },
    });
  }

  piecesToPack(item: OrderItem): number {
    return item.total_pieces ?? (item.quantity + (item.free_qty ?? 0));
  }

  get packingComplete(): boolean {
    const items = this.packingOrder?.items ?? [];
    return items.length > 0 && items.every(item =>
      this.piecesToPack(item) > 0 && this.scannedPieces.get(item.id) === this.piecesToPack(item)
    );
  }

  scanPackingCode(): void {
    const order = this.packingOrder;
    if (!order || this.loading || this.loadingPackingCodes || this.packingCodesError) return;
    const code = this.packingCode.trim();
    this.packingCode = '';
    this.packingCodeInput?.nativeElement.focus();
    if (!code) return;

    const matchingItems = order.items.filter(item => this.packingCodes.get(item.product) === code);
    const item = matchingItems.find(line => (this.scannedPieces.get(line.id) ?? 0) < this.piecesToPack(line));
    if (!item) {
      this.packingFeedbackIsError = true;
      this.packingFeedback = matchingItems.length
        ? `All required pieces of ${matchingItems[0].product_name} are already scanned.`
        : `This code does not match a product in order #${order.id}.`;
      return;
    }

    const scanned = (this.scannedPieces.get(item.id) ?? 0) + 1;
    this.scannedPieces.set(item.id, scanned);
    this.packingFeedbackIsError = false;
    this.packingFeedback = this.packingComplete
      ? 'All pieces verified. You can now mark the order as packed.'
      : `${item.product_name} scanned · ${scanned} of ${this.piecesToPack(item)} pieces.`;
  }

  markPacked(): void {
    if (this.packingOrder) this.updateStatus(this.packingOrder, 'PACKED');
  }

  deliveryDetails(order: OrderModel): { name: string; address: string } {
    const address = order.address ?? order.delivery_address;
    if (!address || typeof address === 'string') {
      return { name: order.customer_name?.trim() || '', address: address?.trim() || '' };
    }

    const name = [address['name'], address['full_name'], address['recipient_name'], order.customer_name]
      .find(value => typeof value === 'string' && value.trim());
    const parts = [
      address['house_number'] ?? address['house_no'] ?? address['flat_no'],
      address['full_address'] ?? address['address_line'] ?? address['address_line1'] ?? address['address_line_1'] ?? address['address'],
      address['address_line2'] ?? address['address_line_2'],
      address['street'],
      address['area'] ?? address['locality'],
      address['landmark'],
      address['city'],
      address['state'],
      address['pincode'] ?? address['postal_code'] ?? address['zip_code'],
    ].filter(value => typeof value === 'string' || typeof value === 'number')
      .map(value => String(value).trim())
      .filter(Boolean);

    return { name: typeof name === 'string' ? name.trim() : '', address: parts.join(', ') };
  }

  printReceipt(order: OrderModel): void {
    const items = order.items.map(item => `
      <div class="item">
        <div>${escapeReceiptText(item.product_name)}</div>
        ${item.subcategory_name ? `<div class="muted">${escapeReceiptText(item.subcategory_name)}</div>` : ''}
        <div class="row">
          <span>${escapeReceiptText(item.quantity)} × ${formatReceiptCurrency(item.price)}</span>
          <strong>${formatReceiptCurrency(item.total_price)}</strong>
        </div>
      </div>
    `).join('');
    const itemTotal = order.item_total ?? String(
      order.items.reduce((total, item) => total + Number(item.total_price || 0), 0)
    );
    const coupon = order.coupon_code
      ? `<p>Coupon: ${escapeReceiptText(order.coupon_code)}</p>`
      : '';
    const delivery = this.deliveryDetails(order);
    const customerDetails = [
      delivery.name ? `<p>Customer: ${escapeReceiptText(delivery.name)}</p>` : '',
      order.customer_phone ? `<p>Phone: ${escapeReceiptText(order.customer_phone)}</p>` : '',
      delivery.address ? `<p>Deliver to: ${escapeReceiptText(delivery.address)}</p>` : '',
    ].join('');
    const additionalCharges = [
      order.delivery_fee !== undefined
        ? `<div class="row"><span>Delivery fee</span><span>${formatReceiptCurrency(order.delivery_fee)}</span></div>`
        : '',
      order.packaging_charge !== undefined
        ? `<div class="row"><span>Packaging</span><span>${formatReceiptCurrency(order.packaging_charge)}</span></div>`
        : '',
      order.gst !== undefined
        ? `<div class="row"><span>GST</span><span>${formatReceiptCurrency(order.gst)}</span></div>`
        : '',
    ].join('');

    printThermalReceipt(`Instant Delivery - Order ${order.id}`, `
      <h1>Instant Delivery</h1>
      <p class="center">Order Receipt</p>
      <p class="center">Order #${escapeReceiptText(order.id)}</p>
      <p class="center muted">${formatReceiptDate(order.created_at)}</p>
      ${customerDetails}
      <div class="divider"></div>
      <h2>Items</h2>
      ${items}
      <div class="divider"></div>
      <div class="row"><span>Items</span><span>${formatReceiptCurrency(itemTotal)}</span></div>
      <div class="row"><span>Discount</span><span>−${formatReceiptCurrency(order.discount_amount)}</span></div>
      ${coupon}
      ${additionalCharges}
      <div class="row total"><span>Total</span><span>${formatReceiptCurrency(order.total_amount)}</span></div>
      <div class="divider"></div>
      <p>Status: ${escapeReceiptText(order.order_status)}</p>
      <p>Payment mode: ${escapeReceiptText(order.payment_method_label || order.payment_method || order.payment_mode || 'Not recorded')}</p>
      <p class="center">Thank you</p>
    `);
  }

  // =========================
  // ORDER STATUS UPDATE
  // =========================

  updateStatus(order: OrderModel, newStatus: string) {
    if (this.loading) return;
    if (newStatus === 'PACKED') {
      if (this.packingOrder?.id !== order.id || !this.packingComplete) return;
      const latest = this.orders.find(entry => entry.id === order.id);
      if (!latest || !this.canStartPacking(latest) || latest.items.length !== order.items.length ||
          !order.items.every(item => latest.items.some(line => line.id === item.id &&
            line.product === item.product && this.piecesToPack(line) === this.piecesToPack(item)))) {
        this.packingFeedbackIsError = true;
        this.packingFeedback = 'This order changed. Close the checklist and reopen it from the order list.';
        return;
      }
    }
    this.masterService.stopOrderNotification();
    this.highlightedOrderIds.delete(order.id);
    this.cdf.detectChanges();
    this.loading = true;

    this.masterService.updateOrderStatus(order.id, { status: newStatus }).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.loading = false;
        if (newStatus === 'PACKED') {
          this.packingNotice = `Order #${order.id} marked as packed.`;
          this.closeOrderItems();
        }
        this.loadOrders();
        this.cdf.detectChanges();
      },
      error: err => {
        console.error(err);
        this.loading = false;
        if (newStatus === 'PACKED') {
          this.packingFeedbackIsError = true;
          this.packingFeedback = this.apiErrorService.getMessage(err);
        }
        this.cdf.detectChanges();
      }
    });
  }

  // =========================
  // MODAL
  // =========================

  openCreateModal() {
    this.items = [{ product: 0, quantity: 1 }];
    this.coupon_code = '';
    this.showModal = true;
  }

  addItem() {
    this.items.push({ product: 0, quantity: 1 });
  }

  removeItem(index: number) {
    this.items.splice(index, 1);
    // ✅ removed loadOrders() — unrelated to the create-order form array
  }
}

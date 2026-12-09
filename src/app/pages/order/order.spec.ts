import { ChangeDetectorRef } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { OrderModel } from '../../models/order.model';
import { ApiErrorService } from '../../services/api-error.service';
import { MasterService } from '../../services/auth.service';
import { OrdersComponent } from './order';

describe('Online order packing', () => {
  const updateOrderStatus = vi.fn();
  const assignGroceryDriver = vi.fn();
  let component: OrdersComponent;
  let order: OrderModel;

  beforeEach(() => {
    order = {
      id: 12, order_status: 'CONFIRMED', order_channel: 'ONLINE',
      payment_status: 'PAID', total_amount: '110.00', discount_amount: '0.00', created_at: '',
      items: [
        { id: 4, product: 7, product_name: 'Milk', quantity: 2, total_pieces: 3, price: 45, total_price: 90, batch_no: 'A' },
        { id: 5, product: 8, product_name: 'Bread', quantity: 1, price: 20, total_price: 20, batch_no: 'B' },
      ],
    };
    updateOrderStatus.mockReset().mockReturnValue(of({}));
    assignGroceryDriver.mockReset().mockReturnValue(of({ driver_id: 23 }));
    const service = {
      updateOrderStatus,
      assignGroceryDriver,
      getDeliveryDrivers: () => of([{ id: 23, username: 'driver' }]),
      getOrders: () => of([{ ...order, order_status: 'PACKED' }]),
      getAllProducts: () => of([
        { id: 7, barcode: '01007' },
        { id: 8, barcode: '01008' },
        { id: 9, barcode: '01009' },
      ]),
      stopOrderNotification: () => {},
    } as unknown as MasterService;
    const changeDetector = { detectChanges: () => {}, markForCheck: () => {} } as ChangeDetectorRef;
    component = new OrdersComponent(service, changeDetector, new ApiErrorService());
    component.orders = [order];
  });

  it('assigns the selected driver only when confirmed for an open online order', () => {
    component.openDriverAssignment({ ...order, order_status: 'DELIVERED' });
    expect(component.driverOrder).toBeNull();
    component.openDriverAssignment(order);
    component.assignDriver();
    expect(assignGroceryDriver).not.toHaveBeenCalled();

    component.driverId = 23;
    component.assignDriver();
    expect(assignGroceryDriver).toHaveBeenCalledWith(12, 23);
    expect(component.driverNotice).toBe('Order #12 assigned to driver.');
    expect(component.driverOrder).toBeNull();
  });

  function scan(code: string): void {
    component.packingCode = code;
    component.scanPackingCode();
  }

  it('requires each matching piece including the extra combo piece before packing', () => {
    component.openPacking(order);
    scan('01009');
    expect(component.scannedPieces.size).toBe(0);
    expect(component.packingFeedbackIsError).toBe(true);

    scan('01007');
    scan('01007');
    scan('01008');
    component.markPacked();
    expect(component.packingComplete).toBe(false);
    expect(updateOrderStatus).not.toHaveBeenCalled();

    scan(' 01007 ');
    scan('01007');
    expect(component.scannedPieces.get(4)).toBe(3);
    expect(component.packingFeedbackIsError).toBe(true);
    component.markPacked();

    expect(updateOrderStatus).toHaveBeenCalledExactlyOnceWith(12, { status: 'PACKED' });
    expect(component.packingNotice).toBe('Order #12 marked as packed.');
  });

  it('keeps counts scoped to the open order and blocks unconfirmed orders', () => {
    component.openPacking({ ...order, order_status: 'PENDING' });
    expect(component.packingOrder).toBeNull();
    component.openPacking(order);
    scan('01007');
    component.closeOrderItems();
    component.openPacking({ ...order, id: 13 });
    expect(component.scannedPieces.size).toBe(0);
    expect(component.packingComplete).toBe(false);
  });

  it('blocks a packing update when the latest order has changed', () => {
    component.openPacking(order);
    for (const code of ['01007', '01007', '01007', '01008']) scan(code);
    component.orders = [{ ...order, order_status: 'CANCELLED' }];
    component.markPacked();

    expect(updateOrderStatus).not.toHaveBeenCalled();
    expect(component.packingFeedback).toContain('This order changed');
  });
});

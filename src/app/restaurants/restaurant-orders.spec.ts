import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth.service';
import { RestaurantOrdersComponent } from './restaurant-orders.component';

describe('Restaurant order driver assignment', () => {
  it('assigns a selected active driver even when offline', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: AuthService, useValue: { isRestaurant: () => false, isStaff: () => true } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(RestaurantOrdersComponent);
    const component = fixture.componentInstance;
    const order = {
      id: 42, order_number: 'R42', status: 'ready', driver_id: null,
      restaurant: { id: 1, name: 'Restaurant', phone: '1111111111', image: null },
      customer_phone: '2222222222',
      delivery_address: { full_address: '12 Market Street, Taherpur', city: 'Taherpur', address_type: 'HOME' },
      total_amount: '100.00', created_at: '2026-12-09T00:00:00Z',
    };
    fixture.detectChanges();
    http.expectOne(request => request.url === `${environment.apiUrl}/restaurants/admin/restaurants/`).flush([]);
    http.expectOne(request => request.url === `${environment.apiUrl}/restaurants/admin/orders/`).flush([order]);
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('tr.click') as HTMLTableRowElement;
    row.click();
    fixture.detectChanges();
    const details = fixture.nativeElement.querySelector('tr.detail').textContent;
    expect(details).toContain('12 Market Street, Taherpur');
    expect(details).toContain('2222222222');
    expect(details).not.toContain('1111111111');
    expect(details).not.toContain('Taherpur, Taherpur');
    expect(details).not.toContain('HOME');

    const assignButton = fixture.nativeElement.querySelector('.assign-driver-action button') as HTMLButtonElement;
    expect(assignButton.textContent?.trim()).toBe('Assign driver');
    assignButton.click();
    http.expectOne(request =>
      request.url === `${environment.apiUrl}/accounts/users/` && request.params.get('role') === 'DELIVERY'
    ).flush({
      next: '/api/accounts/users/?role=DELIVERY&page=2',
      results: [{ id: 13, username: 'inactive', role: 'DELIVERY', is_active: false }],
    });
    http.expectOne(request =>
      request.url === `${environment.apiUrl}/accounts/users/` &&
      request.params.get('role') === 'DELIVERY' && request.params.get('page') === '2'
    ).flush({ next: null, results: [
      { id: 12, username: 'driver', role: 'DELIVERY', is_active: true, is_online: false },
    ] });
    expect(component.drivers().map(driver => driver.id)).toEqual([12]);

    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    const select = dialog.querySelector('select') as HTMLSelectElement;
    expect(Array.from(select.options, option => option.textContent?.trim()))
      .toEqual(['Select a driver', 'driver (#12)']);
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.selectedDriverId).toBe(12);
    (dialog.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    const post = http.expectOne({
      method: 'POST', url: `${environment.apiUrl}/restaurants/admin/orders/42/assign-driver/`,
    });
    expect(post.request.body).toEqual({ driver_id: 12 });
    post.flush({ driver_id: 12 });
    http.expectOne(request => request.url === `${environment.apiUrl}/restaurants/admin/orders/`)
      .flush([{ ...order, driver_id: 12 }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.assign-driver-action')).toBeNull();
    expect(component.assignmentNotice()).toContain('Order R42 assigned to driver.');
    http.verify();
  });
});

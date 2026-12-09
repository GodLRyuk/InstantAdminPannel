import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth.service';
import { RestaurantOrdersComponent } from './restaurant-orders.component';
import { RestaurantOrder } from './restaurant.models';

describe('Restaurant order driver assignment', () => {
  it('assigns a selected active driver even when offline', () => {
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
      id: 42, order_number: 'R42', status: 'ready', restaurant: { name: 'Restaurant' },
      total_amount: '100.00', created_at: '2026-12-09T00:00:00Z',
    } as RestaurantOrder;
    fixture.detectChanges();
    http.expectOne(request => request.url === `${environment.apiUrl}/restaurants/admin/restaurants/`).flush([]);
    http.expectOne(request => request.url === `${environment.apiUrl}/restaurants/admin/orders/`).flush([order]);
    fixture.detectChanges();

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

    component.selectedDriverId = 12;
    component.assignDriver();
    const post = http.expectOne({
      method: 'POST', url: `${environment.apiUrl}/restaurants/admin/orders/42/assign-driver/`,
    });
    expect(post.request.body).toEqual({ driver_id: 12 });
    post.flush({});
    http.expectOne(request => request.url === `${environment.apiUrl}/restaurants/admin/orders/`).flush([]);
    expect(component.assignmentNotice()).toContain('Order R42 assigned to driver.');
    http.verify();
  });
});

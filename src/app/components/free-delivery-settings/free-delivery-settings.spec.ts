import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { AuthInterceptor } from '../../interceptors/auth-interceptor';
import { DeliverySettings } from '../../pages/delivery-settings/delivery-settings';
import { RestaurantDeliverySettings } from '../../restaurants/restaurant-delivery-settings.component';

describe('Free delivery settings', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.setItem('token', 'staff-access');
    localStorage.setItem('refresh', 'staff-refresh');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true },
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ restaurant: '7' }) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.clear();
    http.verify();
  });

  it('saves a positive grocery threshold with two decimal places and sends null when disabled', () => {
    const fixture = TestBed.createComponent(DeliverySettings);
    const url = `${environment.apiUrl}/promotions/admin/delivery-settings/`;
    fixture.detectChanges();
    const load = http.expectOne({ method: 'GET', url });
    expect(load.request.headers.get('Authorization')).toBe('Bearer staff-access');
    load.flush(null, { status: 401, statusText: 'Unauthorized' });
    const refresh = http.expectOne({ method: 'POST', url: `${environment.apiUrl}/token/refresh/` });
    expect(refresh.request.body).toEqual({ refresh: 'staff-refresh' });
    refresh.flush({ access: 'refreshed-staff-access' });
    const retry = http.expectOne({ method: 'GET', url });
    expect(retry.request.headers.get('Authorization')).toBe('Bearer refreshed-staff-access');
    retry.flush({ free_delivery_threshold: null });
    fixture.detectChanges();

    const editor: HTMLElement = fixture.nativeElement.querySelector('app-free-delivery-settings');
    const toggle = editor.querySelector<HTMLInputElement>('input[role="switch"]')!;
    expect(toggle.checked).toBe(false);
    toggle.click();
    fixture.detectChanges();

    const amount = editor.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
    const submit = editor.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    for (const value of ['', '0', '-1.00', '1000.001', '1e3']) {
      amount.value = value;
      amount.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(submit.disabled).toBe(true);
    }

    amount.value = '1000';
    amount.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    submit.click();
    const enabled = http.expectOne({ method: 'PATCH', url });
    expect(enabled.request.headers.get('Authorization')).toBe('Bearer refreshed-staff-access');
    expect(enabled.request.body).toEqual({ free_delivery_threshold: '1000.00' });
    enabled.flush({ free_delivery_threshold: '1000.00' });
    fixture.detectChanges();

    toggle.click();
    fixture.detectChanges();
    submit.click();
    const disabled = http.expectOne({ method: 'PATCH', url });
    expect(disabled.request.body).toEqual({ free_delivery_threshold: null });
    disabled.flush({ free_delivery_threshold: null });
  });

  it('patches the grocery base delivery fee as a two-decimal string', () => {
    const fixture = TestBed.createComponent(DeliverySettings);
    const url = `${environment.apiUrl}/promotions/admin/delivery-settings/`;
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush({
      free_delivery_threshold: null,
      base_delivery_fee: '25.00',
    });
    fixture.detectChanges();

    const fee: HTMLInputElement = fixture.nativeElement.querySelector('#base_delivery_fee');
    expect(fee.value).toBe('25');
    fee.value = '35';
    fee.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fee.form!.querySelector('button')!.click();

    const save = http.expectOne({ method: 'PATCH', url });
    expect(save.request.headers.get('Authorization')).toBe('Bearer staff-access');
    expect(save.request.body).toEqual({ base_delivery_fee: '35.00' });
    save.flush({ base_delivery_fee: '35.00' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.rates-card [role="status"]').textContent)
      .toContain('Delivery settings saved.');
  });

  it('loads each selected restaurant and patches only the selected restaurant', () => {
    const fixture = TestBed.createComponent(RestaurantDeliverySettings);
    const url = `${environment.apiUrl}/restaurants/admin/restaurants/`;
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush([{ id: 7, name: 'First' }, { id: 8, name: 'Second' }]);
    fixture.detectChanges();

    const first = http.expectOne({ method: 'GET', url: `${url}7/` });
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(select.value).toBe('7');
    select.value = '8';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(first.cancelled).toBe(true);
    http.expectOne({ method: 'GET', url: `${url}8/` }).flush({ free_delivery_threshold: '500.00' });
    fixture.detectChanges();

    const toggle: HTMLInputElement = fixture.nativeElement.querySelector('input[role="switch"]');
    const amount: HTMLInputElement = fixture.nativeElement.querySelector('input[inputmode="decimal"]');
    expect(toggle.checked).toBe(true);
    expect(amount.value).toBe('500.00');
    toggle.click();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(select.disabled).toBe(true);
    const save = http.expectOne({ method: 'PATCH', url: `${url}8/` });
    expect(save.request.body).toEqual({ free_delivery_threshold: null });
    save.flush({ free_delivery_threshold: null });
    fixture.detectChanges();
    expect(select.disabled).toBe(false);
  });
});

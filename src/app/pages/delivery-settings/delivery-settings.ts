import { HttpClient, HttpContext } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FreeDeliverySettings } from '../../components/free-delivery-settings/free-delivery-settings';
import { LOCAL_API_ERROR } from '../../services/http-context';

interface DeliveryRates {
  base_delivery_fee: string;
  base_delivery_km: string;
  per_km_charge: string;
}

@Component({
  selector: 'app-delivery-settings',
  imports: [ReactiveFormsModule, FreeDeliverySettings],
  templateUrl: './delivery-settings.html',
  styleUrl: './delivery-settings.css',
})
export class DeliverySettings {
  private readonly http = inject(HttpClient);
  private readonly options = { context: new HttpContext().set(LOCAL_API_ERROR, true) };

  readonly freeDeliveryEndpoint = `${environment.apiUrl}/promotions/admin/delivery-settings/`;

  readonly saving = signal(false);
  readonly loaded = signal(false);
  readonly error = signal('');
  readonly saved = signal(false);
  readonly fields = [
    { key: 'base_delivery_fee', label: 'Base delivery fee (₹)', max: 9999.99 },
    { key: 'base_delivery_km', label: 'Distance included in the base fee (km)', max: 999.99 },
    { key: 'per_km_charge', label: 'Charge per extra kilometer (₹)', max: 9999.99 },
  ] as const;
  readonly form = new FormGroup({
    base_delivery_fee: this.rateControl(9999.99),
    base_delivery_km: this.rateControl(999.99),
    per_km_charge: this.rateControl(9999.99),
  });

  loadRates(settings: Record<string, unknown> | null): boolean {
    const { base_delivery_fee, base_delivery_km, per_km_charge } = settings ?? {};
    if (typeof base_delivery_fee === 'string' && typeof base_delivery_km === 'string' &&
        typeof per_km_charge === 'string') {
      this.setRates({ base_delivery_fee, base_delivery_km, per_km_charge });
      this.loaded.set(true);
      return true;
    }
    return false;
  }

  save(): void {
    if (!this.loaded() || this.saving() || this.form.invalid || this.form.pristine) return;

    this.saving.set(true);
    this.error.set('');
    this.saved.set(false);
    this.form.disable();
    this.http.patch<Record<string, unknown>>(this.freeDeliveryEndpoint, this.form.getRawValue(), this.options)
      .pipe(finalize(() => {
        this.form.enable();
        this.saving.set(false);
      }))
      .subscribe({
        next: rates => {
          if (this.loadRates(rates)) {
            this.saved.set(true);
          } else {
            this.error.set('The server did not confirm the saved delivery rates.');
          }
        },
        error: () => this.error.set('Could not save grocery delivery settings. Please try again.'),
      });
  }

  private rateControl(max: number): FormControl<number | null> {
    return new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(0),
      Validators.max(max),
      Validators.pattern(/^\d+(\.\d{1,2})?$/),
    ]);
  }

  private setRates(rates: DeliveryRates): void {
    this.form.reset({
      base_delivery_fee: Number(rates.base_delivery_fee),
      base_delivery_km: Number(rates.base_delivery_km),
      per_km_charge: Number(rates.per_km_charge),
    });
  }
}

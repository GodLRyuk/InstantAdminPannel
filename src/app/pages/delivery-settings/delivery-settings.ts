import { HttpClient, HttpContext } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FreeDeliverySettings } from '../../components/free-delivery-settings/free-delivery-settings';
import { LOCAL_API_ERROR } from '../../services/http-context';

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
  readonly availableFields = signal<readonly (typeof this.fields)[number][]>([]);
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

  loadRates(settings: Record<string, unknown>): void {
    const available = this.fields.filter(({ key, max }) => {
      const value = settings[key];
      const valid = (typeof value === 'number' || typeof value === 'string') &&
        /^\d+(\.\d{1,2})?$/.test(String(value)) && Number(value) <= max;
      this.form.controls[key].reset(valid ? Number(value) : null);
      return valid || key === 'base_delivery_fee';
    });
    for (const { key } of this.fields) {
      if (available.some(field => field.key === key)) {
        this.form.controls[key].enable();
      } else {
        this.form.controls[key].disable();
      }
    }
    this.availableFields.set(available);
  }

  save(): void {
    if (!this.availableFields().length || this.saving() || this.form.invalid || this.form.pristine) return;

    const changes: Record<string, string> = {};
    for (const { key } of this.availableFields()) {
      const { dirty, value } = this.form.controls[key];
      if (dirty && value !== null) changes[key] = value.toFixed(2);
    }
    if (!Object.keys(changes).length) return;

    this.saving.set(true);
    this.error.set('');
    this.saved.set(false);
    for (const { key } of this.availableFields()) this.form.controls[key].disable();
    this.http.patch(this.freeDeliveryEndpoint, changes, this.options)
      .pipe(finalize(() => {
        for (const { key } of this.availableFields()) this.form.controls[key].enable();
        this.saving.set(false);
      }))
      .subscribe({
        next: () => {
          this.form.markAsPristine();
          this.saved.set(true);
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
}

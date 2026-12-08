import { HttpClient, HttpContext } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { LOCAL_API_ERROR } from '../../services/http-context';

interface FreeDeliverySettingsResponse {
  free_delivery_threshold: string | null;
}

const validThreshold = (value: string): boolean =>
  /^\d+(\.\d{1,2})?$/.test(value) && /[1-9]/.test(value);

@Component({
  selector: 'app-free-delivery-settings',
  imports: [ReactiveFormsModule],
  templateUrl: './free-delivery-settings.html',
  styleUrl: './free-delivery-settings.css',
})
export class FreeDeliverySettings implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly options = { context: new HttpContext().set(LOCAL_API_ERROR, true) };

  readonly endpoint = input.required<string>();
  readonly settingsLoaded = output<FreeDeliverySettingsResponse & Record<string, unknown>>();
  readonly savingChange = output<boolean>();
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly error = signal('');

  readonly form = new FormGroup({
    enabled: new FormControl(false, { nonNullable: true }),
    threshold: new FormControl('', { nonNullable: true }),
  }, {
    validators: control => {
      const enabled = control.get('enabled')?.value;
      const threshold = control.get('threshold')?.value;
      return enabled && !validThreshold(threshold) ? { invalidThreshold: true } : null;
    },
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.http.get<FreeDeliverySettingsResponse & Record<string, unknown>>(this.endpoint(), this.options)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: response => {
          if (response) this.settingsLoaded.emit(response);
          const threshold = response?.free_delivery_threshold;
          if (threshold === undefined) {
            this.error.set('The server did not return a free delivery threshold.');
            return;
          }
          this.setThreshold(threshold);
          this.loaded.set(true);
        },
        error: () => this.error.set('Could not load free delivery settings.'),
      });
  }

  save(): void {
    if (!this.loaded() || this.saving() || this.form.invalid || this.form.pristine) return;

    const { enabled, threshold } = this.form.getRawValue();
    const [whole, fraction = ''] = threshold.split('.');
    const value = enabled ? `${whole.replace(/^0+(?=\d)/, '')}.${fraction.padEnd(2, '0')}` : null;

    this.error.set('');
    this.saved.set(false);
    this.saving.set(true);
    this.savingChange.emit(true);
    this.form.disable();
    this.http.patch(this.endpoint(), { free_delivery_threshold: value }, this.options)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.form.enable();
        this.saving.set(false);
        if (!this.destroyRef.destroyed) this.savingChange.emit(false);
      }))
      .subscribe({
        next: () => {
          this.setThreshold(value);
          this.saved.set(true);
        },
        error: () => this.error.set('Could not save free delivery settings. Please try again.'),
      });
  }

  private setThreshold(threshold: string | null): void {
    this.form.reset({ enabled: threshold !== null, threshold: threshold ?? '' });
  }
}
